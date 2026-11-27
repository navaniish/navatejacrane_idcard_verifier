import crypto from "node:crypto";
import type { AuditLogEntry } from "@navateja/api-contract";
import type { VerificationResult } from "@navateja/validation";
import { hashIp, redactAuditState, summarizeUserAgent } from "./crypto";
import { dbQuery, type DbClient } from "./db";
import { getEnv } from "./env";
import {
  fsQueryAuditLogs,
  fsRecordAuditLog,
  fsRecordVerificationEvent,
} from "./firebase-store";

export { redactAuditState };

export interface AuditWriteInput {
  actorUserId: string | null;
  action: string;
  targetType: string;
  targetId: string;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
  requestId: string;
  ip: string | null;
  userAgent: string | null;
}

export async function recordAuditLog(
  input: AuditWriteInput,
  client?: DbClient
): Promise<void> {
  if (!client && getEnv().dataBackend === "firestore") {
    return fsRecordAuditLog(input);
  }
  const exec = client ? client.query.bind(client) : dbQuery;
  await exec(
    `INSERT INTO "audit_logs" (
      "id", "actor_user_id", "action", "target_type", "target_id",
      "before_state", "after_state", "request_id", "ip_hash", "user_agent_summary"
    ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10)`,
    [
      crypto.randomUUID(),
      input.actorUserId,
      input.action,
      input.targetType,
      input.targetId,
      input.beforeState ? JSON.stringify(redactAuditState(input.beforeState)) : null,
      input.afterState ? JSON.stringify(redactAuditState(input.afterState)) : null,
      input.requestId,
      hashIp(input.ip),
      summarizeUserAgent(input.userAgent),
    ]
  );
}

export async function recordVerificationEvent(params: {
  verificationTokenId: string | null;
  result: VerificationResult;
  ip: string | null;
  userAgent: string | null;
}): Promise<void> {
  if (getEnv().dataBackend === "firestore") {
    return fsRecordVerificationEvent(params);
  }
  await dbQuery(
    `INSERT INTO "verification_events" ("id", "verification_token_id", "result", "ip_hash", "user_agent_summary")
     VALUES ($1, $2, $3::"VerificationResult", $4, $5)`,
    [
      crypto.randomUUID(),
      params.verificationTokenId,
      params.result,
      hashIp(params.ip),
      summarizeUserAgent(params.userAgent),
    ]
  );
}

interface AuditQueryRow {
  id: string;
  actor_user_id: string | null;
  actor_email: string | null;
  actor_name: string | null;
  action: string;
  target_type: string;
  target_id: string;
  before_state: Record<string, unknown> | null;
  after_state: Record<string, unknown> | null;
  request_id: string;
  ip_hash: string | null;
  user_agent_summary: string | null;
  created_at: string | Date;
}

export async function queryAuditLogs(filters: {
  actor?: string;
  action?: string;
  target?: string;
  outcome?: string;
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
}): Promise<{ items: AuditLogEntry[]; total: number }> {
  if (getEnv().dataBackend === "firestore") {
    return fsQueryAuditLogs(filters);
  }

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.actor) {
    params.push(`%${filters.actor.toLowerCase()}%`);
    const idx = params.length;
    conditions.push(`(LOWER(COALESCE(u.email, '')) LIKE $${idx} OR LOWER(COALESCE(u.full_name, '')) LIKE $${idx})`);
  }
  if (filters.action) {
    params.push(`%${filters.action.toLowerCase()}%`);
    conditions.push(`LOWER(a.action) LIKE $${params.length}`);
  }
  if (filters.target) {
    params.push(`%${filters.target.toLowerCase()}%`);
    const idx = params.length;
    conditions.push(`(LOWER(a.target_id) LIKE $${idx} OR LOWER(a.target_type) LIKE $${idx})`);
  }
  if (filters.outcome) {
    params.push(filters.outcome.toLowerCase());
    conditions.push(`LOWER(COALESCE(a.after_state->>'outcome', '')) = $${params.length}`);
  }
  if (filters.from && !Number.isNaN(Date.parse(filters.from))) {
    params.push(new Date(filters.from).toISOString());
    conditions.push(`a.created_at >= $${params.length}`);
  }
  if (filters.to && !Number.isNaN(Date.parse(filters.to))) {
    params.push(new Date(filters.to).toISOString());
    conditions.push(`a.created_at <= $${params.length}`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const countRes = await dbQuery<{ total: string | number }>(
    `SELECT COUNT(*)::int AS total FROM "audit_logs" a LEFT JOIN "users" u ON u.id = a.actor_user_id ${where}`,
    params
  );
  const total = Number(countRes.rows[0]?.total ?? 0);

  const offset = (filters.page - 1) * filters.pageSize;
  const rowsRes = await dbQuery<AuditQueryRow>(
    `SELECT a.id, a.actor_user_id, u.email AS actor_email, u.full_name AS actor_name,
            a.action, a.target_type, a.target_id, a.before_state, a.after_state,
            a.request_id, a.ip_hash, a.user_agent_summary, a.created_at
     FROM "audit_logs" a
     LEFT JOIN "users" u ON u.id = a.actor_user_id
     ${where}
     ORDER BY a.created_at DESC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, filters.pageSize, offset]
  );

  return {
    total,
    items: rowsRes.rows.map((r) => ({
      id: r.id,
      actorUserId: r.actor_user_id,
      actorEmail: r.actor_email,
      actorName: r.actor_name,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      beforeState: r.before_state,
      afterState: r.after_state,
      requestId: r.request_id,
      ipHash: r.ip_hash,
      userAgentSummary: r.user_agent_summary,
      createdAt: new Date(r.created_at).toISOString(),
    })),
  };
}
