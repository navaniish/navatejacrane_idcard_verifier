import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import type { AuthUser } from "@navateja/api-contract";
import type { UserRole } from "@navateja/validation";
import { generateOpaqueToken, hashIp, hashSessionToken, summarizeUserAgent } from "./crypto";
import { dbQuery } from "./db";
import { getEnv } from "./env";
import {
  fsCreateSession,
  fsResolveSessionFromToken,
  fsRevokeSessionById,
  fsRotateAndroidRefreshToken,
} from "./firebase-store";

export const SESSION_COOKIE_NAME = "navateja_session";
const WEB_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const ANDROID_ACCESS_TTL_MS = 4 * 60 * 60 * 1000;

interface SessionRow {
  session_id: string;
  user_id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  last_login_at: string | Date | null;
  client_type: "WEB" | "ANDROID";
  expires_at: string | Date;
}

export async function createUserSession(params: {
  userId: string;
  clientType: "WEB" | "ANDROID";
  ip: string | null;
  userAgent: string | null;
}): Promise<{
  sessionId: string;
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date;
}> {
  if (getEnv().dataBackend === "firestore") {
    return fsCreateSession(params);
  }
  const sessionId = crypto.randomUUID();
  const accessToken = generateOpaqueToken(32);
  const refreshToken = params.clientType === "ANDROID" ? generateOpaqueToken(32) : null;
  const ttl = params.clientType === "ANDROID" ? ANDROID_ACCESS_TTL_MS : WEB_SESSION_TTL_MS;
  const expiresAt = new Date(Date.now() + ttl);

  await dbQuery(
    `INSERT INTO "sessions" ("id", "user_id", "token_hash", "refresh_token_hash", "client_type", "ip_hash", "user_agent_summary", "expires_at")
     VALUES ($1, $2, $3, $4, $5::"SessionClientType", $6, $7, $8)`,
    [
      sessionId,
      params.userId,
      hashSessionToken(accessToken),
      refreshToken ? hashSessionToken(refreshToken) : null,
      params.clientType,
      hashIp(params.ip),
      summarizeUserAgent(params.userAgent),
      expiresAt.toISOString(),
    ]
  );

  return { sessionId, accessToken, refreshToken, expiresAt };
}

export async function rotateAndroidRefreshToken(params: {
  refreshToken: string;
  ip: string | null;
  userAgent: string | null;
}): Promise<{
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
} | null> {
  if (getEnv().dataBackend === "firestore") {
    return fsRotateAndroidRefreshToken(params);
  }
  const refreshHash = hashSessionToken(params.refreshToken);
  const res = await dbQuery<SessionRow>(
    `SELECT s.id AS session_id, u.id AS user_id, u.email, u.full_name, u.role, u.is_active, u.last_login_at, s.client_type, s.expires_at
     FROM "sessions" s
     JOIN "users" u ON u.id = s.user_id
     WHERE s.refresh_token_hash = $1 AND s.revoked_at IS NULL AND u.is_active = TRUE`,
    [refreshHash]
  );

  const row = res.rows[0];
  if (!row) return null;

  await dbQuery(`UPDATE "sessions" SET "revoked_at" = NOW() WHERE "id" = $1`, [row.session_id]);
  const next = await createUserSession({
    userId: row.user_id,
    clientType: "ANDROID",
    ip: params.ip,
    userAgent: params.userAgent,
  });

  return {
    user: {
      id: row.user_id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      isActive: row.is_active,
      lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
    },
    accessToken: next.accessToken,
    refreshToken: next.refreshToken!,
    expiresAt: next.expiresAt,
  };
}

export async function resolveSessionFromToken(
  rawToken: string | null | undefined
): Promise<{ user: AuthUser; sessionId: string; clientType: "WEB" | "ANDROID" } | null> {
  if (!rawToken) return null;
  if (getEnv().dataBackend === "firestore") {
    return fsResolveSessionFromToken(rawToken);
  }
  const tokenHash = hashSessionToken(rawToken);
  const res = await dbQuery<SessionRow>(
    `SELECT s.id AS session_id, u.id AS user_id, u.email, u.full_name, u.role, u.is_active, u.last_login_at, s.client_type, s.expires_at
     FROM "sessions" s
     JOIN "users" u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW() AND u.is_active = TRUE`,
    [tokenHash]
  );
  const row = res.rows[0];
  if (!row) return null;

  return {
    sessionId: row.session_id,
    clientType: row.client_type,
    user: {
      id: row.user_id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      isActive: row.is_active,
      lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
    },
  };
}

export async function getAuthenticatedContext(
  request?: NextRequest
): Promise<{ user: AuthUser; sessionId: string; authMethod: "cookie" | "bearer" } | null> {
  if (request) {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const bearer = authHeader.slice(7).trim();
      try {
        const resolved = await resolveSessionFromToken(bearer);
        if (resolved) {
          return { user: resolved.user, sessionId: resolved.sessionId, authMethod: "bearer" };
        }
      } catch {
        return null;
      }
      return null;
    }

    const cookieVal = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    try {
      const resolved = await resolveSessionFromToken(cookieVal);
      if (resolved) {
        return { user: resolved.user, sessionId: resolved.sessionId, authMethod: "cookie" };
      }
    } catch {
      return null;
    }
    return null;
  }

  const cookieStore = await cookies();
  const cookieVal = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  try {
    const resolved = await resolveSessionFromToken(cookieVal);
    if (!resolved) return null;
    return { user: resolved.user, sessionId: resolved.sessionId, authMethod: "cookie" };
  } catch {
    return null;
  }
}

export async function revokeSessionById(sessionId: string): Promise<void> {
  if (getEnv().dataBackend === "firestore") {
    return fsRevokeSessionById(sessionId);
  }
  await dbQuery(`UPDATE "sessions" SET "revoked_at" = NOW() WHERE "id" = $1`, [sessionId]);
}

export function isSameOriginMutationSafe(request: NextRequest): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    // Bearer tokens are not automatically attached by browsers, eliminating ambient CSRF risk
    return true;
  }

  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const expectedAppHost = (() => {
    try {
      return new URL(getEnv().appUrl).host;
    } catch {
      return "";
    }
  })();

  const candidate = origin || referer;
  if (!candidate) {
    // Allow non-browser / test client requests only when Sec-Fetch-Site isn't cross-site
    const fetchSite = request.headers.get("sec-fetch-site");
    return fetchSite !== "cross-site";
  }

  try {
    const parsedHost = new URL(candidate).host;
    return parsedHost === host || parsedHost === expectedAppHost;
  } catch {
    return false;
  }
}

export function hasRole(user: AuthUser, allowed: readonly UserRole[]): boolean {
  return allowed.includes(user.role);
}

export function getCookieAttributes(expiresAt: Date) {
  const isProd = getEnv().nodeEnv === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
  };
}
