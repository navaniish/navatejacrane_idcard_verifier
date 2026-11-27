import crypto from "node:crypto";
import type {
  DashboardSummary,
  DriverDetail,
  DriverSummary,
  PublicVerificationResponse,
} from "@navateja/api-contract";
import {
  computeEffectiveDriverStatus,
  DEFAULT_DRIVER_CATEGORY,
  mapStatusToPublicVerification,
  type DriverStatus,
} from "@navateja/validation";
import { queryAuditLogs, recordAuditLog, recordVerificationEvent } from "./audit";
import {
  decryptField,
  encryptField,
  generateOpaqueToken,
  getTokenPrefix,
  hashVerificationToken,
} from "./crypto";
import { dbQuery, withTransaction, type DbClient } from "./db";
import { getEnv } from "./env";
import { allocateNextDriverNumber, getSystemSettings } from "./settings";
import { readDriverPhotoDataUrl } from "./storage";
import {
  fsCreateDriver,
  fsGetDashboardSummary,
  fsGetDriverById,
  fsListDrivers,
  fsRotateDriverQrToken,
  fsTransitionDriverStatus,
  fsUpdateDriver,
  fsUpdateDriverPhotoKey,
  fsVerifyPublicToken,
} from "./firebase-store";

interface DriverRow {
  id: string;
  full_name: string;
  employee_number: string;
  driver_number: string;
  category: string;
  work_location: string;
  photo_object_key: string | null;
  blood_group: string;
  mobile_number_encrypted: string;
  valid_until: string | Date;
  emergency_contact_name_encrypted: string;
  emergency_contact_phone_encrypted: string;
  status: DriverStatus;
  notes_encrypted: string | null;
  issued_at: string | Date | null;
  deactivated_at: string | Date | null;
  revoked_at: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
  token_prefix?: string | null;
  token_encrypted?: string | null;
  active_token_issued_at?: string | Date | null;
}

export function buildVerificationUrl(rawToken: string): string {
  return `${getEnv().appUrl}/v/${rawToken}`;
}

function mapSummary(row: DriverRow): DriverSummary {
  const validUntilIso = new Date(row.valid_until).toISOString();
  const effectiveStatus = computeEffectiveDriverStatus(row.status, validUntilIso);
  return {
    id: row.id,
    fullName: row.full_name,
    employeeNumber: row.employee_number,
    driverNumber: row.driver_number,
    category: row.category,
    workLocation: row.work_location,
    bloodGroup: row.blood_group,
    validUntil: validUntilIso,
    storedStatus: row.status,
    effectiveStatus,
    hasPhoto: Boolean(row.photo_object_key),
    hasActiveToken: Boolean(row.token_prefix),
    tokenPrefix: row.token_prefix ?? null,
    issuedAt: row.issued_at ? new Date(row.issued_at).toISOString() : null,
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function mapDetail(row: DriverRow): DriverDetail {
  const summary = mapSummary(row);
  let verificationUrl: string | null = null;
  if (row.token_encrypted) {
    try {
      const rawToken = decryptField(row.token_encrypted);
      verificationUrl = buildVerificationUrl(rawToken);
    } catch {
      verificationUrl = null;
    }
  }
  return {
    ...summary,
    mobileNumber: decryptField(row.mobile_number_encrypted),
    emergencyContactName: decryptField(row.emergency_contact_name_encrypted),
    emergencyContactPhone: decryptField(row.emergency_contact_phone_encrypted),
    notes: row.notes_encrypted ? decryptField(row.notes_encrypted) : null,
    deactivatedAt: row.deactivated_at ? new Date(row.deactivated_at).toISOString() : null,
    revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
    activeTokenIssuedAt: row.active_token_issued_at
      ? new Date(row.active_token_issued_at).toISOString()
      : null,
    photoUrl: row.photo_object_key ? `/api/drivers/${row.id}/photo` : null,
    verificationUrl,
  };
}

async function issueTokenForDriver(
  client: DbClient,
  driverId: string,
  rotatedFromTokenId: string | null = null,
  rotationReason: string | null = null
): Promise<{ tokenId: string; rawToken: string; tokenPrefix: string }> {
  const tokenId = crypto.randomUUID();
  const rawToken = generateOpaqueToken(24);
  const tokenHash = hashVerificationToken(rawToken);
  const tokenEncrypted = encryptField(rawToken);
  const tokenPrefix = getTokenPrefix(rawToken);

  await client.query(
    `INSERT INTO "verification_tokens" (
      "id", "driver_id", "token_hash", "token_encrypted", "token_prefix",
      "is_active", "rotation_reason", "rotated_from_token_id"
    ) VALUES ($1, $2, $3, $4, $5, TRUE, $6, $7)`,
    [tokenId, driverId, tokenHash, tokenEncrypted, tokenPrefix, rotationReason, rotatedFromTokenId]
  );

  return { tokenId, rawToken, tokenPrefix };
}

export async function listDrivers(params: {
  search: string;
  status: "ALL" | DriverStatus;
  page: number;
  pageSize: number;
}): Promise<{ items: DriverSummary[]; total: number }> {
  if (getEnv().dataBackend === "firestore") {
    return fsListDrivers(params);
  }
  const res = await dbQuery<DriverRow>(
    `SELECT d.*, vt.token_prefix, vt.issued_at AS active_token_issued_at
     FROM "drivers" d
     LEFT JOIN "verification_tokens" vt ON vt.driver_id = d.id AND vt.is_active = TRUE
     ORDER BY d.updated_at DESC`
  );

  const searchLower = params.search.trim().toLowerCase();
  const filtered = res.rows
    .map(mapSummary)
    .filter((item) => {
      if (params.status !== "ALL" && item.effectiveStatus !== params.status) {
        return false;
      }
      if (!searchLower) return true;
      return (
        item.fullName.toLowerCase().includes(searchLower) ||
        item.employeeNumber.toLowerCase().includes(searchLower) ||
        item.driverNumber.toLowerCase().includes(searchLower)
      );
    });

  const start = (params.page - 1) * params.pageSize;
  return {
    total: filtered.length,
    items: filtered.slice(start, start + params.pageSize),
  };
}

export async function getDriverById(driverId: string): Promise<{
  detail: DriverDetail;
  photoObjectKey: string | null;
  rawToken: string | null;
} | null> {
  if (getEnv().dataBackend === "firestore") {
    return fsGetDriverById(driverId);
  }
  const res = await dbQuery<DriverRow>(
    `SELECT d.*, vt.token_prefix, vt.token_encrypted, vt.issued_at AS active_token_issued_at
     FROM "drivers" d
     LEFT JOIN "verification_tokens" vt ON vt.driver_id = d.id AND vt.is_active = TRUE
     WHERE d.id = $1`,
    [driverId]
  );
  const row = res.rows[0];
  if (!row) return null;

  let rawToken: string | null = null;
  if (row.token_encrypted) {
    try {
      rawToken = decryptField(row.token_encrypted);
    } catch {
      rawToken = null;
    }
  }
  return {
    detail: mapDetail(row),
    photoObjectKey: row.photo_object_key,
    rawToken,
  };
}

export async function createDriver(params: {
  input: {
    fullName: string;
    employeeNumber: string;
    driverNumber?: string;
    category?: string;
    workLocation?: string;
    bloodGroup: string;
    mobileNumber: string;
    validUntil: string;
    emergencyContactName: string;
    emergencyContactPhone: string;
    notes?: string | null;
    issuedAt?: string | null;
  };
  actorUserId: string;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<DriverDetail> {
  if (getEnv().dataBackend === "firestore") {
    return fsCreateDriver(params);
  }
  const driverId = crypto.randomUUID();

  await withTransaction(async (tx) => {
    const settings = await getSystemSettings(tx);
    const driverNumber = params.input.driverNumber?.trim()
      ? params.input.driverNumber.trim()
      : await allocateNextDriverNumber(tx);

    const issuedAt = params.input.issuedAt
      ? new Date(params.input.issuedAt).toISOString()
      : new Date().toISOString();

    await tx.query(
      `INSERT INTO "drivers" (
        "id", "full_name", "employee_number", "driver_number", "category", "work_location",
        "blood_group", "mobile_number_encrypted", "valid_until",
        "emergency_contact_name_encrypted", "emergency_contact_phone_encrypted",
        "status", "notes_encrypted", "issued_at", "created_by", "updated_by"
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'ACTIVE'::"DriverStatus", $12, $13, $14, $14)`,
      [
        driverId,
        params.input.fullName,
        params.input.employeeNumber,
        driverNumber,
        params.input.category || DEFAULT_DRIVER_CATEGORY,
        params.input.workLocation || settings.workLocation,
        params.input.bloodGroup,
        encryptField(params.input.mobileNumber),
        new Date(params.input.validUntil).toISOString(),
        encryptField(params.input.emergencyContactName),
        encryptField(params.input.emergencyContactPhone),
        params.input.notes ? encryptField(params.input.notes) : null,
        issuedAt,
        params.actorUserId,
      ]
    );

    const token = await issueTokenForDriver(tx, driverId, null, "Initial card issuance");

    await recordAuditLog(
      {
        actorUserId: params.actorUserId,
        action: "DRIVER_CREATED",
        targetType: "DRIVER",
        targetId: driverId,
        beforeState: null,
        afterState: {
          fullName: params.input.fullName,
          employeeNumber: params.input.employeeNumber,
          driverNumber,
          status: "ACTIVE",
          tokenPrefix: token.tokenPrefix,
          outcome: "SUCCESS",
        },
        requestId: params.requestId,
        ip: params.ip,
        userAgent: params.userAgent,
      },
      tx
    );
  });

  const created = await getDriverById(driverId);
  return created!.detail;
}

export async function updateDriver(params: {
  driverId: string;
  input: {
    fullName?: string;
    employeeNumber?: string;
    driverNumber?: string;
    category?: string;
    workLocation?: string;
    bloodGroup?: string;
    mobileNumber?: string;
    validUntil?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    notes?: string | null;
    issuedAt?: string | null;
    status?: "ACTIVE";
  };
  actorUserId: string;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<DriverDetail | null> {
  if (getEnv().dataBackend === "firestore") {
    return fsUpdateDriver(params);
  }
  const existing = await getDriverById(params.driverId);
  if (!existing) return null;

  await withTransaction(async (tx) => {
    const sets: string[] = [];
    const values: unknown[] = [];

    const add = (col: string, val: unknown, cast: string = "") => {
      values.push(val);
      sets.push(`"${col}" = $${values.length}${cast}`);
    };

    if (params.input.fullName !== undefined) add("full_name", params.input.fullName);
    if (params.input.employeeNumber !== undefined) add("employee_number", params.input.employeeNumber);
    if (params.input.driverNumber !== undefined) add("driver_number", params.input.driverNumber);
    if (params.input.category !== undefined) add("category", params.input.category);
    if (params.input.workLocation !== undefined) add("work_location", params.input.workLocation);
    if (params.input.bloodGroup !== undefined) add("blood_group", params.input.bloodGroup);
    if (params.input.mobileNumber !== undefined) {
      add("mobile_number_encrypted", encryptField(params.input.mobileNumber));
    }
    if (params.input.validUntil !== undefined) {
      add("valid_until", new Date(params.input.validUntil).toISOString());
    }
    if (params.input.emergencyContactName !== undefined) {
      add("emergency_contact_name_encrypted", encryptField(params.input.emergencyContactName));
    }
    if (params.input.emergencyContactPhone !== undefined) {
      add("emergency_contact_phone_encrypted", encryptField(params.input.emergencyContactPhone));
    }
    if (params.input.notes !== undefined) {
      add("notes_encrypted", params.input.notes ? encryptField(params.input.notes) : null);
    }
    if (params.input.issuedAt !== undefined) {
      add("issued_at", params.input.issuedAt ? new Date(params.input.issuedAt).toISOString() : null);
    }
    if (params.input.status === "ACTIVE") {
      add("status", "ACTIVE", '::"DriverStatus"');
      add("deactivated_at", null);
      add("revoked_at", null);
    }

    add("updated_by", params.actorUserId);
    sets.push(`"updated_at" = NOW()`);

    values.push(params.driverId);
    await tx.query(
      `UPDATE "drivers" SET ${sets.join(", ")} WHERE "id" = $${values.length}`,
      values
    );

    if (params.input.status === "ACTIVE" && existing.detail.storedStatus !== "ACTIVE") {
      // Ensure driver has an active verification token upon reactivation
      const activeTok = await tx.query<{ id: string }>(
        `SELECT "id" FROM "verification_tokens" WHERE "driver_id" = $1 AND "is_active" = TRUE`,
        [params.driverId]
      );
      if (activeTok.rows.length === 0) {
        await issueTokenForDriver(tx, params.driverId, null, "Reactivated driver card");
      }
    }

    await recordAuditLog(
      {
        actorUserId: params.actorUserId,
        action: "DRIVER_UPDATED",
        targetType: "DRIVER",
        targetId: params.driverId,
        beforeState: {
          fullName: existing.detail.fullName,
          employeeNumber: existing.detail.employeeNumber,
          driverNumber: existing.detail.driverNumber,
          bloodGroup: existing.detail.bloodGroup,
          validUntil: existing.detail.validUntil,
          status: existing.detail.storedStatus,
        },
        afterState: {
          ...params.input,
          outcome: "SUCCESS",
        },
        requestId: params.requestId,
        ip: params.ip,
        userAgent: params.userAgent,
      },
      tx
    );
  });

  const updated = await getDriverById(params.driverId);
  return updated!.detail;
}

export async function transitionDriverStatus(params: {
  driverId: string;
  targetStatus: "DEACTIVATED" | "REVOKED";
  reason: string;
  actorUserId: string;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<DriverDetail | null> {
  if (getEnv().dataBackend === "firestore") {
    return fsTransitionDriverStatus(params);
  }
  const existing = await getDriverById(params.driverId);
  if (!existing) return null;

  await withTransaction(async (tx) => {
    const col = params.targetStatus === "REVOKED" ? "revoked_at" : "deactivated_at";
    await tx.query(
      `UPDATE "drivers"
       SET "status" = $1::"DriverStatus", "${col}" = NOW(), "updated_by" = $2, "updated_at" = NOW()
       WHERE "id" = $3`,
      [params.targetStatus, params.actorUserId, params.driverId]
    );

    if (params.targetStatus === "REVOKED") {
      // Revoking a card also marks active tokens inactive for explicit audit trail while preserving lookup for Revoked state
      await tx.query(
        `UPDATE "verification_tokens"
         SET "revoked_at" = NOW(), "rotation_reason" = COALESCE("rotation_reason", $1)
         WHERE "driver_id" = $2 AND "revoked_at" IS NULL`,
        [params.reason, params.driverId]
      );
    }

    await recordAuditLog(
      {
        actorUserId: params.actorUserId,
        action: params.targetStatus === "REVOKED" ? "DRIVER_REVOKED" : "DRIVER_DEACTIVATED",
        targetType: "DRIVER",
        targetId: params.driverId,
        beforeState: { status: existing.detail.storedStatus },
        afterState: { status: params.targetStatus, reason: params.reason, outcome: "SUCCESS" },
        requestId: params.requestId,
        ip: params.ip,
        userAgent: params.userAgent,
      },
      tx
    );
  });

  const updated = await getDriverById(params.driverId);
  return updated!.detail;
}

export async function rotateDriverQrToken(params: {
  driverId: string;
  reason: string;
  actorUserId: string;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<{ detail: DriverDetail; newVerificationUrl: string } | null> {
  if (getEnv().dataBackend === "firestore") {
    return fsRotateDriverQrToken(params);
  }
  const existing = await getDriverById(params.driverId);
  if (!existing) return null;

  let newRawToken = "";

  await withTransaction(async (tx) => {
    const prevRes = await tx.query<{ id: string; token_prefix: string }>(
      `SELECT "id", "token_prefix" FROM "verification_tokens"
       WHERE "driver_id" = $1 AND "is_active" = TRUE`,
      [params.driverId]
    );
    const prev = prevRes.rows[0] ?? null;

    if (prev) {
      await tx.query(
        `UPDATE "verification_tokens"
         SET "is_active" = FALSE, "revoked_at" = NOW(), "rotation_reason" = $1
         WHERE "id" = $2`,
        [params.reason, prev.id]
      );
    }

    const issued = await issueTokenForDriver(
      tx,
      params.driverId,
      prev?.id ?? null,
      params.reason
    );
    newRawToken = issued.rawToken;

    await recordAuditLog(
      {
        actorUserId: params.actorUserId,
        action: "QR_ROTATED",
        targetType: "DRIVER",
        targetId: params.driverId,
        beforeState: { tokenPrefix: prev?.token_prefix ?? null },
        afterState: {
          tokenPrefix: issued.tokenPrefix,
          reason: params.reason,
          outcome: "SUCCESS",
        },
        requestId: params.requestId,
        ip: params.ip,
        userAgent: params.userAgent,
      },
      tx
    );
  });

  const updated = await getDriverById(params.driverId);
  return {
    detail: updated!.detail,
    newVerificationUrl: buildVerificationUrl(newRawToken),
  };
}

export async function updateDriverPhotoKey(params: {
  driverId: string;
  photoObjectKey: string;
  actorUserId: string;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<string | null> {
  if (getEnv().dataBackend === "firestore") {
    return fsUpdateDriverPhotoKey(params);
  }
  const existing = await getDriverById(params.driverId);
  if (!existing) return null;

  await dbQuery(
    `UPDATE "drivers" SET "photo_object_key" = $1, "updated_by" = $2, "updated_at" = NOW() WHERE "id" = $3`,
    [params.photoObjectKey, params.actorUserId, params.driverId]
  );

  await recordAuditLog({
    actorUserId: params.actorUserId,
    action: "DRIVER_PHOTO_UPDATED",
    targetType: "DRIVER",
    targetId: params.driverId,
    beforeState: { hasPhoto: Boolean(existing.photoObjectKey) },
    afterState: { hasPhoto: true, outcome: "SUCCESS" },
    requestId: params.requestId,
    ip: params.ip,
    userAgent: params.userAgent,
  });

  return existing.photoObjectKey;
}

interface PublicLookupRow {
  token_id: string;
  token_active: boolean;
  full_name: string;
  category: string;
  driver_number: string;
  valid_until: string | Date;
  status: DriverStatus;
  photo_object_key: string | null;
  employee_number: string;
  blood_group: string;
  work_location: string;
  issued_at: string | Date | null;
}

export async function verifyPublicToken(params: {
  rawToken: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<PublicVerificationResponse> {
  if (getEnv().dataBackend === "firestore") {
    return fsVerifyPublicToken(params);
  }
  const settings = await getSystemSettings();
  const checkedAt = new Date().toISOString();

  if (!params.rawToken || params.rawToken.length < 16 || params.rawToken.length > 128) {
    await recordVerificationEvent({
      verificationTokenId: null,
      result: "INVALID",
      ip: params.ip,
      userAgent: params.userAgent,
    });
    return {
      found: false,
      state: "Invalid",
      result: "INVALID",
      companyName: settings.companyName,
      companyTagline: settings.companyTagline,
      driver: null,
      checkedAt,
    };
  }

  const tokenHash = hashVerificationToken(params.rawToken);
  const res = await dbQuery<PublicLookupRow>(
    `SELECT vt.id AS token_id, vt.is_active AS token_active,
            d.full_name, d.category, d.driver_number, d.valid_until, d.status, d.photo_object_key,
            d.employee_number, d.blood_group, d.work_location, d.issued_at
     FROM "verification_tokens" vt
     JOIN "drivers" d ON d.id = vt.driver_id
     WHERE vt.token_hash = $1`,
    [tokenHash]
  );

  const row = res.rows[0];
  if (!row || !row.token_active) {
    await recordVerificationEvent({
      verificationTokenId: row?.token_id ?? null,
      result: row && !row.token_active ? "REVOKED" : "INVALID",
      ip: params.ip,
      userAgent: params.userAgent,
    });
    return {
      found: false,
      state: row && !row.token_active ? "Revoked / Inactive" : "Invalid",
      result: row && !row.token_active ? "REVOKED" : "INVALID",
      companyName: settings.companyName,
      companyTagline: settings.companyTagline,
      driver: null,
      checkedAt,
    };
  }

  const effective = computeEffectiveDriverStatus(row.status, row.valid_until);
  const mapped = mapStatusToPublicVerification(effective);

  await recordVerificationEvent({
    verificationTokenId: row.token_id,
    result: mapped.result,
    ip: params.ip,
    userAgent: params.userAgent,
  });

  const photoDataUrl = row.photo_object_key
    ? await readDriverPhotoDataUrl(row.photo_object_key)
    : null;

  return {
    found: true,
    state: mapped.state,
    result: mapped.result,
    companyName: settings.companyName,
    companyTagline: settings.companyTagline,
    driver: {
      fullName: row.full_name,
      category: row.category,
      driverNumber: row.driver_number,
      validUntil: new Date(row.valid_until).toISOString(),
      photoDataUrl,
      employeeNumber: row.employee_number,
      bloodGroup: row.blood_group,
      workLocation: row.work_location,
      issuedAt: row.issued_at ? new Date(row.issued_at).toISOString() : null,
    },
    checkedAt,
  };
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  if (getEnv().dataBackend === "firestore") {
    return fsGetDashboardSummary();
  }
  const drivers = await listDrivers({ search: "", status: "ALL", page: 1, pageSize: 5000 });
  const counts = {
    total: drivers.total,
    active: 0,
    expired: 0,
    deactivated: 0,
    revoked: 0,
  };

  for (const d of drivers.items) {
    if (d.effectiveStatus === "ACTIVE") counts.active += 1;
    else if (d.effectiveStatus === "EXPIRED") counts.expired += 1;
    else if (d.effectiveStatus === "DEACTIVATED") counts.deactivated += 1;
    else if (d.effectiveStatus === "REVOKED") counts.revoked += 1;
  }

  const recentAudit = await queryAuditLogs({ page: 1, pageSize: 8 });
  const eventsRes = await dbQuery<{
    id: string;
    result: "VALID" | "EXPIRED" | "REVOKED" | "INVALID" | "RATE_LIMITED";
    user_agent_summary: string | null;
    created_at: string | Date;
  }>(
    `SELECT "id", "result", "user_agent_summary", "created_at"
     FROM "verification_events"
     ORDER BY "created_at" DESC
     LIMIT 8`
  );

  return {
    counts,
    recentChanges: recentAudit.items,
    recentVerifications: eventsRes.rows.map((e) => ({
      id: e.id,
      result: e.result,
      userAgentSummary: e.user_agent_summary,
      createdAt: new Date(e.created_at).toISOString(),
    })),
  };
}
