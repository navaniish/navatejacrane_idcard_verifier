import crypto from "node:crypto";
import type {
  AuditLogEntry,
  AuthUser,
  DashboardSummary,
  DriverDetail,
  DriverSummary,
  PublicVerificationResponse,
  SystemSettingsDto,
} from "@navateja/api-contract";
import {
  computeEffectiveDriverStatus,
  DEFAULT_COMPANY_NAME,
  DEFAULT_COMPANY_TAGLINE,
  DEFAULT_DRIVER_CATEGORY,
  DEFAULT_WORK_LOCATION,
  formatDriverNumber,
  mapStatusToPublicVerification,
  type DriverStatus,
  type UserRole,
  type VerificationResult,
  USER_ROLES,
} from "@navateja/validation";

function normalizeUserRole(raw: unknown): UserRole {
  return typeof raw === "string" && (USER_ROLES as readonly string[]).includes(raw)
    ? (raw as UserRole)
    : "VIEWER";
}
import {
  decryptField,
  encryptField,
  generateOpaqueToken,
  getTokenPrefix,
  hashIp,
  hashSessionToken,
  hashVerificationToken,
  redactAuditState,
  summarizeUserAgent,
} from "./crypto";
import { getEnv } from "./env";
import { getFirebaseAdminServices } from "./firebase-admin";
import { readDriverPhotoDataUrl } from "./storage";

const SETTINGS_DOC_ID = "default";

function fsDb() {
  return getFirebaseAdminServices().firestore;
}

function toIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === "string") return new Date(val).toISOString();
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "object" && val !== null && "toDate" in val && typeof (val as { toDate: () => Date }).toDate === "function") {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function fsGetSystemSettings(): Promise<SystemSettingsDto> {
  const ref = fsDb().collection("system_settings").doc(SETTINGS_DOC_ID);
  const snap = await ref.get();
  if (snap.exists) {
    const d = snap.data()!;
    return {
      id: snap.id,
      companyName: String(d.companyName || DEFAULT_COMPANY_NAME),
      companyTagline: String(d.companyTagline || DEFAULT_COMPANY_TAGLINE),
      workLocation: String(d.workLocation || DEFAULT_WORK_LOCATION),
      driverNumberPrefix: String(d.driverNumberPrefix || ""),
      driverNumberPadding: Number(d.driverNumberPadding ?? 2),
      nextDriverSequence: Number(d.nextDriverSequence ?? 1),
      cardTemplateVersion: String(d.cardTemplateVersion || "CR80-WHITE-V1"),
      showPhotoOnPublicVerify: Boolean(d.showPhotoOnPublicVerify ?? false),
      showEmergencyOnCard: Boolean(d.showEmergencyOnCard ?? true),
      showAuthorizedSignatureBox: Boolean(d.showAuthorizedSignatureBox ?? false),
      auditRetentionDays: Number(d.auditRetentionDays ?? 365),
      verificationEventRetentionDays: Number(d.verificationEventRetentionDays ?? 180),
      revokedTokenRetentionDays: Number(d.revokedTokenRetentionDays ?? 365),
      updatedAt: toIso(d.updatedAt),
    };
  }

  const now = new Date().toISOString();
  const defaults = {
    companyName: DEFAULT_COMPANY_NAME,
    companyTagline: DEFAULT_COMPANY_TAGLINE,
    workLocation: DEFAULT_WORK_LOCATION,
    driverNumberPrefix: "",
    driverNumberPadding: 2,
    nextDriverSequence: 1,
    cardTemplateVersion: "CR80-WHITE-V1",
    showPhotoOnPublicVerify: false,
    showEmergencyOnCard: true,
    showAuthorizedSignatureBox: false,
    auditRetentionDays: 365,
    verificationEventRetentionDays: 180,
    revokedTokenRetentionDays: 365,
    updatedBy: null,
    updatedAt: now,
  };
  await ref.set(defaults);
  return { id: SETTINGS_DOC_ID, ...defaults };
}

export async function fsUpdateSystemSettings(
  input: Omit<SystemSettingsDto, "id" | "updatedAt">,
  actorUserId: string
): Promise<{ before: SystemSettingsDto; after: SystemSettingsDto }> {
  const before = await fsGetSystemSettings();
  const updatedAt = new Date().toISOString();
  await fsDb()
    .collection("system_settings")
    .doc(SETTINGS_DOC_ID)
    .set({ ...input, updatedBy: actorUserId, updatedAt }, { merge: true });
  return {
    before,
    after: { id: SETTINGS_DOC_ID, ...input, updatedAt },
  };
}

export async function fsRecordAuditLog(input: {
  actorUserId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<void> {
  const id = crypto.randomUUID();
  let actorEmail: string | null = null;
  let actorName: string | null = null;
  if (input.actorUserId) {
    const uSnap = await fsDb().collection("users").doc(input.actorUserId).get();
    if (uSnap.exists) {
      actorEmail = (uSnap.data()?.email as string) || null;
      actorName = (uSnap.data()?.fullName as string) || null;
    }
  }
  await fsDb()
    .collection("audit_logs")
    .doc(id)
    .set({
      actorUserId: input.actorUserId,
      actorEmail,
      actorName,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId,
      beforeState: input.beforeState ? redactAuditState(input.beforeState) : null,
      afterState: input.afterState ? redactAuditState(input.afterState) : null,
      requestId: input.requestId,
      ipHash: hashIp(input.ip),
      userAgentSummary: summarizeUserAgent(input.userAgent),
      createdAt: new Date().toISOString(),
    });
}

export async function fsRecordVerificationEvent(params: {
  verificationTokenId: string | null;
  result: VerificationResult;
  ip: string | null;
  userAgent: string | null;
}): Promise<void> {
  await fsDb()
    .collection("verification_events")
    .doc(crypto.randomUUID())
    .set({
      verificationTokenId: params.verificationTokenId,
      result: params.result,
      ipHash: hashIp(params.ip),
      userAgentSummary: summarizeUserAgent(params.userAgent),
      createdAt: new Date().toISOString(),
    });
}

export async function fsQueryAuditLogs(filters: {
  actor?: string;
  action?: string;
  target?: string;
  outcome?: string;
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
}): Promise<{ items: AuditLogEntry[]; total: number }> {
  const snap = await fsDb()
    .collection("audit_logs")
    .orderBy("createdAt", "desc")
    .limit(500)
    .get();

  const actorF = (filters.actor || "").toLowerCase();
  const actionF = (filters.action || "").toLowerCase();
  const targetF = (filters.target || "").toLowerCase();
  const outcomeF = (filters.outcome || "").toLowerCase();
  const fromTs = filters.from && !Number.isNaN(Date.parse(filters.from)) ? Date.parse(filters.from) : null;
  const toTs = filters.to && !Number.isNaN(Date.parse(filters.to)) ? Date.parse(filters.to) : null;

  const all: AuditLogEntry[] = snap.docs
    .map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        actorUserId: (d.actorUserId as string | null) ?? null,
        actorEmail: (d.actorEmail as string | null) ?? null,
        actorName: (d.actorName as string | null) ?? null,
        action: String(d.action),
        targetType: String(d.targetType),
        targetId: String(d.targetId),
        beforeState: (d.beforeState as Record<string, unknown> | null) ?? null,
        afterState: (d.afterState as Record<string, unknown> | null) ?? null,
        requestId: String(d.requestId),
        ipHash: (d.ipHash as string | null) ?? null,
        userAgentSummary: (d.userAgentSummary as string | null) ?? null,
        createdAt: toIso(d.createdAt),
      };
    })
    .filter((entry) => {
      if (actorF) {
        const em = (entry.actorEmail || "").toLowerCase();
        const nm = (entry.actorName || "").toLowerCase();
        if (!em.includes(actorF) && !nm.includes(actorF)) return false;
      }
      if (actionF && !entry.action.toLowerCase().includes(actionF)) return false;
      if (
        targetF &&
        !entry.targetId.toLowerCase().includes(targetF) &&
        !entry.targetType.toLowerCase().includes(targetF)
      ) {
        return false;
      }
      if (outcomeF) {
        const out = String(entry.afterState?.outcome || "").toLowerCase();
        if (out !== outcomeF) return false;
      }
      const ts = Date.parse(entry.createdAt);
      if (fromTs !== null && ts < fromTs) return false;
      if (toTs !== null && ts > toTs) return false;
      return true;
    });

  const start = (filters.page - 1) * filters.pageSize;
  return { total: all.length, items: all.slice(start, start + filters.pageSize) };
}

export async function fsCreateSession(params: {
  userId: string;
  clientType: "WEB" | "ANDROID";
  ip: string | null;
  userAgent: string | null;
}) {
  const sessionId = crypto.randomUUID();
  const accessToken = generateOpaqueToken(32);
  const refreshToken = params.clientType === "ANDROID" ? generateOpaqueToken(32) : null;
  const ttl = params.clientType === "ANDROID" ? 4 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
  const expiresAt = new Date(Date.now() + ttl);

  await fsDb()
    .collection("sessions")
    .doc(sessionId)
    .set({
      userId: params.userId,
      tokenHash: hashSessionToken(accessToken),
      refreshTokenHash: refreshToken ? hashSessionToken(refreshToken) : null,
      clientType: params.clientType,
      ipHash: hashIp(params.ip),
      userAgentSummary: summarizeUserAgent(params.userAgent),
      expiresAt: expiresAt.toISOString(),
      revokedAt: null,
      createdAt: new Date().toISOString(),
    });

  return { sessionId, accessToken, refreshToken, expiresAt };
}

export async function fsResolveSessionFromToken(
  rawToken: string
): Promise<{ user: AuthUser; sessionId: string; clientType: "WEB" | "ANDROID" } | null> {
  const tokenHash = hashSessionToken(rawToken);
  const snap = await fsDb()
    .collection("sessions")
    .where("tokenHash", "==", tokenHash)
    .limit(1)
    .get();

  const doc = snap.docs[0];
  if (!doc) return null;
  const s = doc.data();
  if (s.revokedAt || Date.parse(String(s.expiresAt)) <= Date.now()) {
    return null;
  }

  const userSnap = await fsDb().collection("users").doc(String(s.userId)).get();
  if (!userSnap.exists) return null;
  const u = userSnap.data()!;
  if (!u.isActive) return null;

  return {
    sessionId: doc.id,
    clientType: s.clientType === "ANDROID" ? "ANDROID" : "WEB",
    user: {
      id: userSnap.id,
      email: String(u.email),
      fullName: String(u.fullName),
      role: normalizeUserRole(u.role),
      isActive: Boolean(u.isActive),
      lastLoginAt: u.lastLoginAt ? toIso(u.lastLoginAt) : null,
    },
  };
}

export async function fsRevokeSessionById(sessionId: string): Promise<void> {
  await fsDb()
    .collection("sessions")
    .doc(sessionId)
    .set({ revokedAt: new Date().toISOString() }, { merge: true });
}

export async function fsRotateAndroidRefreshToken(params: {
  refreshToken: string;
  ip: string | null;
  userAgent: string | null;
}) {
  const refreshHash = hashSessionToken(params.refreshToken);
  const snap = await fsDb()
    .collection("sessions")
    .where("refreshTokenHash", "==", refreshHash)
    .limit(1)
    .get();

  const doc = snap.docs[0];
  if (!doc) return null;
  const s = doc.data();
  if (s.revokedAt) return null;

  const userSnap = await fsDb().collection("users").doc(String(s.userId)).get();
  if (!userSnap.exists || !userSnap.data()?.isActive) return null;

  await fsRevokeSessionById(doc.id);
  const next = await fsCreateSession({
    userId: userSnap.id,
    clientType: "ANDROID",
    ip: params.ip,
    userAgent: params.userAgent,
  });

  const u = userSnap.data()!;
  return {
    user: {
      id: userSnap.id,
      email: String(u.email),
      fullName: String(u.fullName),
      role: normalizeUserRole(u.role),
      isActive: Boolean(u.isActive),
      lastLoginAt: u.lastLoginAt ? toIso(u.lastLoginAt) : null,
    },
    accessToken: next.accessToken,
    refreshToken: next.refreshToken!,
    expiresAt: next.expiresAt,
  };
}

function buildUrl(rawToken: string): string {
  return `${getEnv().appUrl}/v/${rawToken}`;
}

export async function fsListDrivers(params: {
  search: string;
  status: "ALL" | DriverStatus;
  page: number;
  pageSize: number;
}): Promise<{ items: DriverSummary[]; total: number }> {
  const driversSnap = await fsDb().collection("drivers").orderBy("updatedAt", "desc").get();
  const tokensSnap = await fsDb()
    .collection("verification_tokens")
    .where("isActive", "==", true)
    .get();

  const activeTokenByDriver = new Map<string, { tokenPrefix: string }>();
  for (const t of tokensSnap.docs) {
    const td = t.data();
    activeTokenByDriver.set(String(td.driverId), {
      tokenPrefix: String(td.tokenPrefix || ""),
    });
  }

  const searchLower = params.search.trim().toLowerCase();
  const filtered: DriverSummary[] = driversSnap.docs
    .map((doc) => {
      const d = doc.data();
      const validUntilIso = toIso(d.validUntil);
      const storedStatus = (d.status as DriverStatus) || "ACTIVE";
      const effectiveStatus = computeEffectiveDriverStatus(storedStatus, validUntilIso);
      const tok = activeTokenByDriver.get(doc.id);
      return {
        id: doc.id,
        fullName: String(d.fullName),
        employeeNumber: String(d.employeeNumber),
        driverNumber: String(d.driverNumber),
        category: String(d.category || DEFAULT_DRIVER_CATEGORY),
        workLocation: String(d.workLocation || DEFAULT_WORK_LOCATION),
        bloodGroup: String(d.bloodGroup),
        validUntil: validUntilIso,
        storedStatus,
        effectiveStatus,
        hasPhoto: Boolean(d.photoObjectKey),
        hasActiveToken: Boolean(tok),
        tokenPrefix: tok?.tokenPrefix ?? null,
        issuedAt: d.issuedAt ? toIso(d.issuedAt) : null,
        updatedAt: toIso(d.updatedAt),
      };
    })
    .filter((item) => {
      if (params.status !== "ALL" && item.effectiveStatus !== params.status) return false;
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

export async function fsGetDriverById(driverId: string): Promise<{
  detail: DriverDetail;
  photoObjectKey: string | null;
  rawToken: string | null;
} | null> {
  const doc = await fsDb().collection("drivers").doc(driverId).get();
  if (!doc.exists) return null;
  const d = doc.data()!;

  const tokSnap = await fsDb()
    .collection("verification_tokens")
    .where("driverId", "==", driverId)
    .where("isActive", "==", true)
    .limit(1)
    .get();
  const tokDoc = tokSnap.docs[0];
  const tokData = tokDoc?.data();

  let rawToken: string | null = null;
  if (tokData?.tokenEncrypted) {
    try {
      rawToken = decryptField(String(tokData.tokenEncrypted));
    } catch {
      rawToken = null;
    }
  }

  const validUntilIso = toIso(d.validUntil);
  const storedStatus = (d.status as DriverStatus) || "ACTIVE";
  const effectiveStatus = computeEffectiveDriverStatus(storedStatus, validUntilIso);
  const photoObjectKey = (d.photoObjectKey as string | null) ?? null;

  return {
    photoObjectKey,
    rawToken,
    detail: {
      id: doc.id,
      fullName: String(d.fullName),
      employeeNumber: String(d.employeeNumber),
      driverNumber: String(d.driverNumber),
      category: String(d.category || DEFAULT_DRIVER_CATEGORY),
      workLocation: String(d.workLocation || DEFAULT_WORK_LOCATION),
      bloodGroup: String(d.bloodGroup),
      validUntil: validUntilIso,
      storedStatus,
      effectiveStatus,
      hasPhoto: Boolean(photoObjectKey),
      hasActiveToken: Boolean(tokDoc),
      tokenPrefix: tokData ? String(tokData.tokenPrefix || "") : null,
      issuedAt: d.issuedAt ? toIso(d.issuedAt) : null,
      updatedAt: toIso(d.updatedAt),
      mobileNumber: decryptField(String(d.mobileNumberEncrypted || "")),
      emergencyContactName: decryptField(String(d.emergencyContactNameEncrypted || "")),
      emergencyContactPhone: decryptField(String(d.emergencyContactPhoneEncrypted || "")),
      notes: d.notesEncrypted ? decryptField(String(d.notesEncrypted)) : null,
      deactivatedAt: d.deactivatedAt ? toIso(d.deactivatedAt) : null,
      revokedAt: d.revokedAt ? toIso(d.revokedAt) : null,
      createdAt: toIso(d.createdAt),
      activeTokenIssuedAt: tokData?.issuedAt ? toIso(tokData.issuedAt) : null,
      photoUrl: photoObjectKey ? `/api/drivers/${doc.id}/photo` : null,
      verificationUrl: rawToken ? buildUrl(rawToken) : null,
    },
  };
}

export async function fsCreateDriver(params: {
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
  const db = fsDb();
  const existingEmp = await db
    .collection("drivers")
    .where("employeeNumber", "==", params.input.employeeNumber)
    .limit(1)
    .get();
  if (!existingEmp.empty) {
    throw new Error("duplicate employeeNumber");
  }

  const driverId = crypto.randomUUID();
  const settings = await fsGetSystemSettings();

  const driverNumber = await db.runTransaction(async (tx) => {
    const settingsRef = db.collection("system_settings").doc(SETTINGS_DOC_ID);
    const sSnap = await tx.get(settingsRef);
    let assignedNo = params.input.driverNumber?.trim() || "";
    if (!assignedNo) {
      const sData = sSnap.exists ? sSnap.data()! : {};
      const seq = Number(sData.nextDriverSequence ?? settings.nextDriverSequence);
      const prefix = String(sData.driverNumberPrefix ?? settings.driverNumberPrefix);
      const pad = Number(sData.driverNumberPadding ?? settings.driverNumberPadding);
      assignedNo = formatDriverNumber(seq, prefix, pad);
      tx.set(settingsRef, { nextDriverSequence: seq + 1, updatedAt: new Date().toISOString() }, { merge: true });
    }

    const now = new Date().toISOString();
    const issuedAt = params.input.issuedAt ? new Date(params.input.issuedAt).toISOString() : now;

    tx.set(db.collection("drivers").doc(driverId), {
      fullName: params.input.fullName,
      employeeNumber: params.input.employeeNumber,
      driverNumber: assignedNo,
      category: params.input.category || DEFAULT_DRIVER_CATEGORY,
      workLocation: params.input.workLocation || settings.workLocation,
      photoObjectKey: null,
      bloodGroup: params.input.bloodGroup,
      mobileNumberEncrypted: encryptField(params.input.mobileNumber),
      validUntil: new Date(params.input.validUntil).toISOString(),
      emergencyContactNameEncrypted: encryptField(params.input.emergencyContactName),
      emergencyContactPhoneEncrypted: encryptField(params.input.emergencyContactPhone),
      status: "ACTIVE",
      notesEncrypted: params.input.notes ? encryptField(params.input.notes) : null,
      issuedAt,
      deactivatedAt: null,
      revokedAt: null,
      createdBy: params.actorUserId,
      updatedBy: params.actorUserId,
      createdAt: now,
      updatedAt: now,
    });

    const rawToken = generateOpaqueToken(24);
    const tokenId = crypto.randomUUID();
    tx.set(db.collection("verification_tokens").doc(tokenId), {
      driverId,
      tokenHash: hashVerificationToken(rawToken),
      tokenEncrypted: encryptField(rawToken),
      tokenPrefix: getTokenPrefix(rawToken),
      isActive: true,
      rotationReason: "Initial card issuance",
      issuedAt: now,
      revokedAt: null,
      expiresAt: null,
      rotatedFromTokenId: null,
    });

    return assignedNo;
  });

  await fsRecordAuditLog({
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
      outcome: "SUCCESS",
    },
    requestId: params.requestId,
    ip: params.ip,
    userAgent: params.userAgent,
  });

  return (await fsGetDriverById(driverId))!.detail;
}

export async function fsUpdateDriver(params: {
  driverId: string;
  input: Record<string, unknown>;
  actorUserId: string;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<DriverDetail | null> {
  const existing = await fsGetDriverById(params.driverId);
  if (!existing) return null;

  const updates: Record<string, unknown> = {
    updatedBy: params.actorUserId,
    updatedAt: new Date().toISOString(),
  };

  if (params.input.fullName !== undefined) updates.fullName = params.input.fullName;
  if (params.input.employeeNumber !== undefined) updates.employeeNumber = params.input.employeeNumber;
  if (params.input.driverNumber !== undefined) updates.driverNumber = params.input.driverNumber;
  if (params.input.category !== undefined) updates.category = params.input.category;
  if (params.input.workLocation !== undefined) updates.workLocation = params.input.workLocation;
  if (params.input.bloodGroup !== undefined) updates.bloodGroup = params.input.bloodGroup;
  if (params.input.mobileNumber !== undefined) {
    updates.mobileNumberEncrypted = encryptField(String(params.input.mobileNumber));
  }
  if (params.input.validUntil !== undefined) {
    updates.validUntil = new Date(String(params.input.validUntil)).toISOString();
  }
  if (params.input.emergencyContactName !== undefined) {
    updates.emergencyContactNameEncrypted = encryptField(String(params.input.emergencyContactName));
  }
  if (params.input.emergencyContactPhone !== undefined) {
    updates.emergencyContactPhoneEncrypted = encryptField(String(params.input.emergencyContactPhone));
  }
  if (params.input.notes !== undefined) {
    updates.notesEncrypted = params.input.notes ? encryptField(String(params.input.notes)) : null;
  }
  if (params.input.issuedAt !== undefined) {
    updates.issuedAt = params.input.issuedAt ? new Date(String(params.input.issuedAt)).toISOString() : null;
  }
  if (params.input.status === "ACTIVE") {
    updates.status = "ACTIVE";
    updates.deactivatedAt = null;
    updates.revokedAt = null;
  }

  await fsDb().collection("drivers").doc(params.driverId).set(updates, { merge: true });

  await fsRecordAuditLog({
    actorUserId: params.actorUserId,
    action: "DRIVER_UPDATED",
    targetType: "DRIVER",
    targetId: params.driverId,
    beforeState: {
      fullName: existing.detail.fullName,
      employeeNumber: existing.detail.employeeNumber,
      driverNumber: existing.detail.driverNumber,
      status: existing.detail.storedStatus,
    },
    afterState: { ...params.input, outcome: "SUCCESS" },
    requestId: params.requestId,
    ip: params.ip,
    userAgent: params.userAgent,
  });

  return (await fsGetDriverById(params.driverId))!.detail;
}

export async function fsTransitionDriverStatus(params: {
  driverId: string;
  targetStatus: "DEACTIVATED" | "REVOKED";
  reason: string;
  actorUserId: string;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<DriverDetail | null> {
  const existing = await fsGetDriverById(params.driverId);
  if (!existing) return null;

  const now = new Date().toISOString();
  await fsDb()
    .collection("drivers")
    .doc(params.driverId)
    .set(
      {
        status: params.targetStatus,
        ...(params.targetStatus === "REVOKED" ? { revokedAt: now } : { deactivatedAt: now }),
        updatedBy: params.actorUserId,
        updatedAt: now,
      },
      { merge: true }
    );

  await fsRecordAuditLog({
    actorUserId: params.actorUserId,
    action: params.targetStatus === "REVOKED" ? "DRIVER_REVOKED" : "DRIVER_DEACTIVATED",
    targetType: "DRIVER",
    targetId: params.driverId,
    beforeState: { status: existing.detail.storedStatus },
    afterState: { status: params.targetStatus, reason: params.reason, outcome: "SUCCESS" },
    requestId: params.requestId,
    ip: params.ip,
    userAgent: params.userAgent,
  });

  return (await fsGetDriverById(params.driverId))!.detail;
}

export async function fsRotateDriverQrToken(params: {
  driverId: string;
  reason: string;
  actorUserId: string;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<{ detail: DriverDetail; newVerificationUrl: string } | null> {
  const existing = await fsGetDriverById(params.driverId);
  if (!existing) return null;

  const db = fsDb();
  const prevSnap = await db
    .collection("verification_tokens")
    .where("driverId", "==", params.driverId)
    .where("isActive", "==", true)
    .get();

  const now = new Date().toISOString();
  const batch = db.batch();
  let prevId: string | null = null;
  let prevPrefix: string | null = null;

  for (const doc of prevSnap.docs) {
    prevId = doc.id;
    prevPrefix = String(doc.data().tokenPrefix || "");
    batch.set(
      doc.ref,
      { isActive: false, revokedAt: now, rotationReason: params.reason },
      { merge: true }
    );
  }

  const rawToken = generateOpaqueToken(24);
  const newPrefix = getTokenPrefix(rawToken);
  batch.set(db.collection("verification_tokens").doc(crypto.randomUUID()), {
    driverId: params.driverId,
    tokenHash: hashVerificationToken(rawToken),
    tokenEncrypted: encryptField(rawToken),
    tokenPrefix: newPrefix,
    isActive: true,
    rotationReason: params.reason,
    issuedAt: now,
    revokedAt: null,
    expiresAt: null,
    rotatedFromTokenId: prevId,
  });
  await batch.commit();

  await fsRecordAuditLog({
    actorUserId: params.actorUserId,
    action: "QR_ROTATED",
    targetType: "DRIVER",
    targetId: params.driverId,
    beforeState: { tokenPrefix: prevPrefix },
    afterState: { tokenPrefix: newPrefix, reason: params.reason, outcome: "SUCCESS" },
    requestId: params.requestId,
    ip: params.ip,
    userAgent: params.userAgent,
  });

  const updated = (await fsGetDriverById(params.driverId))!.detail;
  return { detail: updated, newVerificationUrl: buildUrl(rawToken) };
}

export async function fsUpdateDriverPhotoKey(params: {
  driverId: string;
  photoObjectKey: string;
  actorUserId: string;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<string | null> {
  const existing = await fsGetDriverById(params.driverId);
  if (!existing) return null;

  await fsDb()
    .collection("drivers")
    .doc(params.driverId)
    .set(
      {
        photoObjectKey: params.photoObjectKey,
        updatedBy: params.actorUserId,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

  await fsRecordAuditLog({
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

export async function fsVerifyPublicToken(params: {
  rawToken: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<PublicVerificationResponse> {
  const settings = await fsGetSystemSettings();
  const checkedAt = new Date().toISOString();

  if (!params.rawToken || params.rawToken.length < 16 || params.rawToken.length > 128) {
    await fsRecordVerificationEvent({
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
  const tokSnap = await fsDb()
    .collection("verification_tokens")
    .where("tokenHash", "==", tokenHash)
    .limit(1)
    .get();
  const tokDoc = tokSnap.docs[0];

  if (!tokDoc || !tokDoc.data().isActive) {
    const isInactive = Boolean(tokDoc && !tokDoc.data().isActive);
    await fsRecordVerificationEvent({
      verificationTokenId: tokDoc?.id ?? null,
      result: isInactive ? "REVOKED" : "INVALID",
      ip: params.ip,
      userAgent: params.userAgent,
    });
    return {
      found: false,
      state: isInactive ? "Revoked / Inactive" : "Invalid",
      result: isInactive ? "REVOKED" : "INVALID",
      companyName: settings.companyName,
      companyTagline: settings.companyTagline,
      driver: null,
      checkedAt,
    };
  }

  const dSnap = await fsDb().collection("drivers").doc(String(tokDoc.data().driverId)).get();
  if (!dSnap.exists) {
    await fsRecordVerificationEvent({
      verificationTokenId: tokDoc.id,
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

  const d = dSnap.data()!;
  const effective = computeEffectiveDriverStatus(d.status as DriverStatus, toIso(d.validUntil));
  const mapped = mapStatusToPublicVerification(effective);

  await fsRecordVerificationEvent({
    verificationTokenId: tokDoc.id,
    result: mapped.result,
    ip: params.ip,
    userAgent: params.userAgent,
  });

  const photoDataUrl = d.photoObjectKey
    ? await readDriverPhotoDataUrl(String(d.photoObjectKey))
    : null;

  return {
    found: true,
    state: mapped.state,
    result: mapped.result,
    companyName: settings.companyName,
    companyTagline: settings.companyTagline,
    driver: {
      fullName: String(d.fullName),
      category: String(d.category || DEFAULT_DRIVER_CATEGORY),
      driverNumber: String(d.driverNumber),
      validUntil: toIso(d.validUntil),
      photoDataUrl,
      employeeNumber: d.employeeNumber ? String(d.employeeNumber) : undefined,
      bloodGroup: d.bloodGroup ? String(d.bloodGroup) : undefined,
      workLocation: d.workLocation ? String(d.workLocation) : DEFAULT_WORK_LOCATION,
      issuedAt: d.issuedAt ? toIso(d.issuedAt) : null,
    },
    checkedAt,
  };
}

export async function fsGetDashboardSummary(): Promise<DashboardSummary> {
  const drivers = await fsListDrivers({ search: "", status: "ALL", page: 1, pageSize: 5000 });
  const counts = { total: drivers.total, active: 0, expired: 0, deactivated: 0, revoked: 0 };
  for (const d of drivers.items) {
    if (d.effectiveStatus === "ACTIVE") counts.active += 1;
    else if (d.effectiveStatus === "EXPIRED") counts.expired += 1;
    else if (d.effectiveStatus === "DEACTIVATED") counts.deactivated += 1;
    else if (d.effectiveStatus === "REVOKED") counts.revoked += 1;
  }

  const recentAudit = await fsQueryAuditLogs({ page: 1, pageSize: 8 });
  const eventsSnap = await fsDb()
    .collection("verification_events")
    .orderBy("createdAt", "desc")
    .limit(8)
    .get();

  return {
    counts,
    recentChanges: recentAudit.items,
    recentVerifications: eventsSnap.docs.map((doc) => {
      const e = doc.data();
      return {
        id: doc.id,
        result: e.result as VerificationResult,
        userAgentSummary: (e.userAgentSummary as string | null) ?? null,
        createdAt: toIso(e.createdAt),
      };
    }),
  };
}
