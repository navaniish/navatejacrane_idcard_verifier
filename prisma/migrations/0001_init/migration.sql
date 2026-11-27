-- Initial PostgreSQL schema for NAVATEJA CRANES EV Driver ID Verification

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE "UserRole" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'VIEWER');
CREATE TYPE "DriverStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'DEACTIVATED', 'REVOKED');
CREATE TYPE "VerificationResult" AS ENUM ('VALID', 'EXPIRED', 'REVOKED', 'INVALID', 'RATE_LIMITED');
CREATE TYPE "SessionClientType" AS ENUM ('WEB', 'ANDROID');

CREATE TABLE "users" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" TEXT NOT NULL UNIQUE,
  "full_name" TEXT NOT NULL,
  "password_hash" TEXT NOT NULL,
  "role" "UserRole" NOT NULL DEFAULT 'VIEWER',
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "last_login_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "sessions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" TEXT NOT NULL UNIQUE,
  "refresh_token_hash" TEXT UNIQUE,
  "client_type" "SessionClientType" NOT NULL DEFAULT 'WEB',
  "ip_hash" TEXT,
  "user_agent_summary" TEXT,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "revoked_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX "idx_sessions_user_id" ON "sessions"("user_id");

CREATE TABLE "drivers" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "full_name" TEXT NOT NULL,
  "employee_number" TEXT NOT NULL UNIQUE,
  "driver_number" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'EV CAR DRIVER',
  "work_location" TEXT NOT NULL DEFAULT 'SUNAPARALLA PALLE (V), JAMMALAMADUGU (M)',
  "photo_object_key" TEXT,
  "blood_group" TEXT NOT NULL,
  "mobile_number_encrypted" TEXT NOT NULL,
  "valid_until" TIMESTAMPTZ NOT NULL,
  "emergency_contact_name_encrypted" TEXT NOT NULL,
  "emergency_contact_phone_encrypted" TEXT NOT NULL,
  "status" "DriverStatus" NOT NULL DEFAULT 'ACTIVE',
  "notes_encrypted" TEXT,
  "issued_at" TIMESTAMPTZ,
  "deactivated_at" TIMESTAMPTZ,
  "revoked_at" TIMESTAMPTZ,
  "created_by" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "updated_by" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX "idx_drivers_driver_number" ON "drivers"("driver_number");
CREATE INDEX "idx_drivers_status" ON "drivers"("status");

CREATE TABLE "verification_tokens" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "driver_id" UUID NOT NULL REFERENCES "drivers"("id") ON DELETE CASCADE,
  "token_hash" TEXT NOT NULL UNIQUE,
  "token_encrypted" TEXT,
  "token_prefix" TEXT NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "rotation_reason" TEXT,
  "issued_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "revoked_at" TIMESTAMPTZ,
  "expires_at" TIMESTAMPTZ,
  "rotated_from_token_id" UUID
);

CREATE INDEX "idx_verification_tokens_driver_active" ON "verification_tokens"("driver_id", "is_active");

CREATE TABLE "audit_logs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "actor_user_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "action" TEXT NOT NULL,
  "target_type" TEXT NOT NULL,
  "target_id" TEXT NOT NULL,
  "before_state" JSONB,
  "after_state" JSONB,
  "request_id" TEXT NOT NULL,
  "ip_hash" TEXT,
  "user_agent_summary" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX "idx_audit_logs_actor" ON "audit_logs"("actor_user_id");
CREATE INDEX "idx_audit_logs_target" ON "audit_logs"("target_type", "target_id");
CREATE INDEX "idx_audit_logs_created" ON "audit_logs"("created_at");

CREATE TABLE "verification_events" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "verification_token_id" UUID REFERENCES "verification_tokens"("id") ON DELETE SET NULL,
  "result" "VerificationResult" NOT NULL,
  "ip_hash" TEXT,
  "user_agent_summary" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX "idx_verification_events_token" ON "verification_events"("verification_token_id");
CREATE INDEX "idx_verification_events_created" ON "verification_events"("created_at");

CREATE TABLE "system_settings" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "company_name" TEXT NOT NULL DEFAULT 'NAVATEJA CRANES',
  "company_tagline" TEXT NOT NULL DEFAULT 'LIFTING STRENGTH. BUILDING TRUST.',
  "work_location" TEXT NOT NULL DEFAULT 'SUNAPARALLA PALLE (V), JAMMALAMADUGU (M)',
  "driver_number_prefix" TEXT NOT NULL DEFAULT '',
  "driver_number_padding" INTEGER NOT NULL DEFAULT 2,
  "next_driver_sequence" INTEGER NOT NULL DEFAULT 1,
  "card_template_version" TEXT NOT NULL DEFAULT 'CR80-WHITE-V1',
  "show_photo_on_public_verify" BOOLEAN NOT NULL DEFAULT FALSE,
  "show_emergency_on_card" BOOLEAN NOT NULL DEFAULT TRUE,
  "show_authorized_signature_box" BOOLEAN NOT NULL DEFAULT FALSE,
  "audit_retention_days" INTEGER NOT NULL DEFAULT 365,
  "verification_event_retention_days" INTEGER NOT NULL DEFAULT 180,
  "revoked_token_retention_days" INTEGER NOT NULL DEFAULT 365,
  "updated_by" UUID,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
