import crypto from "node:crypto";
import type { SystemSettingsDto } from "@navateja/api-contract";
import {
  DEFAULT_COMPANY_NAME,
  DEFAULT_COMPANY_TAGLINE,
  DEFAULT_WORK_LOCATION,
  formatDriverNumber,
} from "@navateja/validation";
import { dbQuery, type DbClient } from "./db";
import { getEnv } from "./env";
import { fsGetSystemSettings, fsUpdateSystemSettings } from "./firebase-store";

interface SettingsRow {
  id: string;
  company_name: string;
  company_tagline: string;
  work_location: string;
  driver_number_prefix: string;
  driver_number_padding: number;
  next_driver_sequence: number;
  card_template_version: string;
  show_photo_on_public_verify: boolean;
  show_emergency_on_card: boolean;
  show_authorized_signature_box: boolean;
  audit_retention_days: number;
  verification_event_retention_days: number;
  revoked_token_retention_days: number;
  updated_at: string | Date;
}

function mapRow(r: SettingsRow): SystemSettingsDto {
  return {
    id: r.id,
    companyName: r.company_name,
    companyTagline: r.company_tagline,
    workLocation: r.work_location,
    driverNumberPrefix: r.driver_number_prefix,
    driverNumberPadding: Number(r.driver_number_padding),
    nextDriverSequence: Number(r.next_driver_sequence),
    cardTemplateVersion: r.card_template_version,
    showPhotoOnPublicVerify: Boolean(r.show_photo_on_public_verify),
    showEmergencyOnCard: Boolean(r.show_emergency_on_card),
    showAuthorizedSignatureBox: Boolean(r.show_authorized_signature_box),
    auditRetentionDays: Number(r.audit_retention_days),
    verificationEventRetentionDays: Number(r.verification_event_retention_days),
    revokedTokenRetentionDays: Number(r.revoked_token_retention_days),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

export async function getSystemSettings(client?: DbClient): Promise<SystemSettingsDto> {
  if (!client && getEnv().dataBackend === "firestore") {
    return fsGetSystemSettings();
  }
  const exec = client ? client.query.bind(client) : dbQuery;
  const existing = await exec<SettingsRow>(
    `SELECT * FROM "system_settings" ORDER BY "updated_at" ASC LIMIT 1`
  );
  if (existing.rows[0]) {
    return mapRow(existing.rows[0]);
  }

  const id = crypto.randomUUID();
  const inserted = await exec<SettingsRow>(
    `INSERT INTO "system_settings" (
      "id", "company_name", "company_tagline", "work_location"
    ) VALUES ($1, $2, $3, $4)
    RETURNING *`,
    [id, DEFAULT_COMPANY_NAME, DEFAULT_COMPANY_TAGLINE, DEFAULT_WORK_LOCATION]
  );
  return mapRow(inserted.rows[0]!);
}

export async function allocateNextDriverNumber(client: DbClient): Promise<string> {
  const settings = await getSystemSettings(client);
  const formatted = formatDriverNumber(
    settings.nextDriverSequence,
    settings.driverNumberPrefix,
    settings.driverNumberPadding
  );
  await client.query(
    `UPDATE "system_settings" SET "next_driver_sequence" = "next_driver_sequence" + 1, "updated_at" = NOW() WHERE "id" = $1`,
    [settings.id]
  );
  return formatted;
}

export async function updateSystemSettings(
  input: Omit<SystemSettingsDto, "id" | "updatedAt">,
  actorUserId: string
): Promise<{ before: SystemSettingsDto; after: SystemSettingsDto }> {
  if (getEnv().dataBackend === "firestore") {
    return fsUpdateSystemSettings(input, actorUserId);
  }
  const before = await getSystemSettings();
  const res = await dbQuery<SettingsRow>(
    `UPDATE "system_settings"
     SET "company_name" = $1,
         "company_tagline" = $2,
         "work_location" = $3,
         "driver_number_prefix" = $4,
         "driver_number_padding" = $5,
         "next_driver_sequence" = $6,
         "card_template_version" = $7,
         "show_photo_on_public_verify" = $8,
         "show_emergency_on_card" = $9,
         "show_authorized_signature_box" = $10,
         "audit_retention_days" = $11,
         "verification_event_retention_days" = $12,
         "revoked_token_retention_days" = $13,
         "updated_by" = $14,
         "updated_at" = NOW()
     WHERE "id" = $15
     RETURNING *`,
    [
      input.companyName,
      input.companyTagline,
      input.workLocation,
      input.driverNumberPrefix,
      input.driverNumberPadding,
      input.nextDriverSequence,
      input.cardTemplateVersion,
      input.showPhotoOnPublicVerify,
      input.showEmergencyOnCard,
      input.showAuthorizedSignatureBox,
      input.auditRetentionDays,
      input.verificationEventRetentionDays,
      input.revokedTokenRetentionDays,
      actorUserId,
      before.id,
    ]
  );
  return { before, after: mapRow(res.rows[0]!) };
}
