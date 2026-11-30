import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";
import { getEnv } from "./env";

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbClient {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
}

const SCHEMA_SQL = `
DO $$ BEGIN
  CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'OPERATOR', 'VIEWER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'OPERATOR';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'VIEWER';
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "DriverStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'DEACTIVATED', 'REVOKED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "VerificationResult" AS ENUM ('VALID', 'EXPIRED', 'REVOKED', 'INVALID', 'RATE_LIMITED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "SessionClientType" AS ENUM ('WEB', 'ANDROID');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "users" (
  "id" UUID PRIMARY KEY,
  "email" TEXT NOT NULL UNIQUE,
  "full_name" TEXT NOT NULL,
  "password_hash" TEXT NOT NULL,
  "role" "UserRole" NOT NULL DEFAULT 'ADMIN',
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "last_login_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$ BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    WHERE t.typname = 'UserRole'
      AND e.enumlabel <> 'ADMIN'
  ) THEN
    UPDATE "users" SET "role" = 'ADMIN' WHERE "role"::text <> 'ADMIN';
    CREATE TYPE "UserRole_new" AS ENUM ('ADMIN');
    ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;
    ALTER TABLE "users" ALTER COLUMN "role" TYPE "UserRole_new" USING ('ADMIN'::"UserRole_new");
    ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'ADMIN';
    DROP TYPE "UserRole";
    ALTER TYPE "UserRole_new" RENAME TO "UserRole";
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "sessions" (
  "id" UUID PRIMARY KEY,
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
CREATE INDEX IF NOT EXISTS "idx_sessions_user_id" ON "sessions"("user_id");

CREATE TABLE IF NOT EXISTS "drivers" (
  "id" UUID PRIMARY KEY,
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
CREATE INDEX IF NOT EXISTS "idx_drivers_driver_number" ON "drivers"("driver_number");
CREATE INDEX IF NOT EXISTS "idx_drivers_status" ON "drivers"("status");

CREATE TABLE IF NOT EXISTS "verification_tokens" (
  "id" UUID PRIMARY KEY,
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
CREATE INDEX IF NOT EXISTS "idx_verification_tokens_driver_active" ON "verification_tokens"("driver_id", "is_active");

CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" UUID PRIMARY KEY,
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
CREATE INDEX IF NOT EXISTS "idx_audit_logs_actor" ON "audit_logs"("actor_user_id");
CREATE INDEX IF NOT EXISTS "idx_audit_logs_target" ON "audit_logs"("target_type", "target_id");
CREATE INDEX IF NOT EXISTS "idx_audit_logs_created" ON "audit_logs"("created_at");

CREATE TABLE IF NOT EXISTS "verification_events" (
  "id" UUID PRIMARY KEY,
  "verification_token_id" UUID REFERENCES "verification_tokens"("id") ON DELETE SET NULL,
  "result" "VerificationResult" NOT NULL,
  "ip_hash" TEXT,
  "user_agent_summary" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS "idx_verification_events_token" ON "verification_events"("verification_token_id");
CREATE INDEX IF NOT EXISTS "idx_verification_events_created" ON "verification_events"("created_at");

CREATE TABLE IF NOT EXISTS "system_settings" (
  "id" UUID PRIMARY KEY,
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
`;

type DbState = {
  pglite?: PGlite;
  pool?: Pool;
  initPromise?: Promise<void>;
  lastDatabaseUrl?: string;
};

const globalForDb = globalThis as unknown as { __navatejaDbState?: DbState };

function getState(): DbState {
  if (!globalForDb.__navatejaDbState) {
    globalForDb.__navatejaDbState = {};
  }
  return globalForDb.__navatejaDbState;
}

async function ensureInitialized(): Promise<DbState> {
  const env = getEnv();
  const state = getState();

  if (state.lastDatabaseUrl !== env.databaseUrl) {
    if (state.pglite) {
      await state.pglite.close().catch(() => {});
      state.pglite = undefined;
    }
    if (state.pool) {
      await state.pool.end().catch(() => {});
      state.pool = undefined;
    }
    state.initPromise = undefined;
    state.lastDatabaseUrl = env.databaseUrl;
  }

  if (!state.initPromise) {
    state.initPromise = (async () => {
      if (env.databaseUrl.startsWith("postgres://") || env.databaseUrl.startsWith("postgresql://")) {
        state.pool = new Pool({ connectionString: env.databaseUrl });
      } else {
        const rawPath = env.databaseUrl.replace(/^pglite:\/\//, "");
        if (rawPath !== ":memory:" && !rawPath.startsWith("memory://")) {
          fs.mkdirSync(path.dirname(rawPath), { recursive: true });
          fs.mkdirSync(rawPath, { recursive: true });
        }
        state.pglite = new PGlite(rawPath === ":memory:" ? undefined : rawPath);
        await state.pglite.exec(SCHEMA_SQL);
      }
    })();
  }

  await state.initPromise;
  return state;
}

export async function dbQuery<T = Record<string, unknown>>(
  sql: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  const state = await ensureInitialized();
  if (state.pool) {
    const res = await state.pool.query(sql, params);
    return { rows: res.rows as T[], rowCount: res.rowCount ?? res.rows.length };
  }
  if (!state.pglite) {
    throw new Error("Database client not initialized");
  }
  const res = await state.pglite.query<T>(sql, params);
  return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
}

export async function withTransaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
  const state = await ensureInitialized();
  if (state.pool) {
    const conn = await state.pool.connect();
    try {
      await conn.query("BEGIN");
      const result = await fn({
        async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []) {
          const res = await conn.query(sql, params);
          return { rows: res.rows as R[], rowCount: res.rowCount ?? res.rows.length };
        },
      });
      await conn.query("COMMIT");
      return result;
    } catch (err) {
      await conn.query("ROLLBACK");
      throw err;
    } finally {
      conn.release();
    }
  }

  if (!state.pglite) {
    throw new Error("Database client not initialized");
  }
  return state.pglite.transaction(async (tx) => {
    return fn({
      async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []) {
        const res = await tx.query<R>(sql, params);
        return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
      },
    });
  });
}

export async function closeDbForTests(): Promise<void> {
  const state = getState();
  if (state.pglite) {
    await state.pglite.close().catch(() => {});
    state.pglite = undefined;
  }
  if (state.pool) {
    await state.pool.end().catch(() => {});
    state.pool = undefined;
  }
  state.initPromise = undefined;
  state.lastDatabaseUrl = undefined;
}
