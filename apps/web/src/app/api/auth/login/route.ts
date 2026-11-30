import { type NextRequest } from "next/server";
import type { LoginResponse } from "@navateja/api-contract";
import { loginSchema, USER_ROLES, type UserRole } from "@navateja/validation";
import { recordAuditLog } from "@/lib/audit";
import {
  createUserSession,
  getCookieAttributes,
  isSameOriginMutationSafe,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { verifyPassword } from "@/lib/crypto";
import { dbQuery } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { getFirebaseAdminServices, hasFirebaseServiceCredentials } from "@/lib/firebase-admin";
import { FIREBASE_WEB_CONFIG } from "@/lib/firebase-client";
import { getClientIp, getRequestId, jsonAdmin, jsonError } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

interface UserLoginRow {
  id: string;
  email: string;
  full_name: string;
  password_hash: string;
  role: UserRole;
  is_active: boolean;
  last_login_at: string | Date | null;
}

async function verifyViaFirebasePassword(email: string, password: string): Promise<string | null> {
  const apiKey = FIREBASE_WEB_CONFIG.apiKey;
  if (!apiKey) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, returnSecureToken: true }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as { localId?: string };
    return data.localId || null;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const requestId = getRequestId(request);
  if (!isSameOriginMutationSafe(request)) {
    return jsonError(403, "CSRF_REJECTED", "Cross-origin request rejected.", requestId);
  }

  const ip = getClientIp(request);
  const userAgent = request.headers.get("user-agent");
  const rate = checkRateLimit(`login:${ip}`, 15, 5 * 60 * 1000);
  if (!rate.allowed) {
    return jsonError(429, "RATE_LIMITED", "Too many login attempts. Please wait and try again.", requestId);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.", requestId);
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "Enter a valid email and password.", requestId, {
      issues: parsed.error.flatten(),
    });
  }

  const { email, password, clientType } = parsed.data;
  try {
    const env = getEnv();

    let matchedUser: {
      id: string;
      email: string;
      fullName: string;
      role: UserRole;
      isActive: boolean;
    } | null = null;
    let valid = false;

    if (env.dataBackend === "firestore") {
      const firebaseUid = await verifyViaFirebasePassword(email, password);
      if (firebaseUid) {
        const db = getFirebaseAdminServices().firestore;
        const byUid = await db.collection("users").doc(firebaseUid).get();
        const doc = byUid.exists
          ? byUid
          : (await db.collection("users").where("email", "==", email).limit(1).get()).docs[0];
        if (doc && doc.exists) {
          const d = doc.data()!;
          matchedUser = {
            id: doc.id,
            email: String(d.email),
            fullName: String(d.fullName),
            role: (USER_ROLES as readonly string[]).includes(String(d.role))
              ? (String(d.role) as UserRole)
              : "VIEWER",
            isActive: Boolean(d.isActive),
          };
          valid = matchedUser.isActive;
          if (valid) {
            await db
              .collection("users")
              .doc(doc.id)
              .set({ lastLoginAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, { merge: true });
          }
        }
      }
    } else {
      const userRes = await dbQuery<UserLoginRow>(
        `SELECT "id", "email", "full_name", "password_hash", "role", "is_active", "last_login_at"
         FROM "users" WHERE LOWER("email") = $1 LIMIT 1`,
        [email]
      );
      const user = userRes.rows[0];
      if (user && user.is_active) {
        const localOk = await verifyPassword(password, user.password_hash);
        if (localOk) {
          valid = true;
        } else if (process.env.NODE_ENV !== "test") {
          // Also permit Firebase Auth-verified password for accounts created directly in Firebase Auth
          const fbUid = await verifyViaFirebasePassword(email, password);
          valid = Boolean(fbUid);
        }
        if (valid) {
          matchedUser = {
            id: user.id,
            email: user.email,
            fullName: user.full_name,
            role: user.role,
            isActive: user.is_active,
          };
          await dbQuery(`UPDATE "users" SET "last_login_at" = NOW(), "updated_at" = NOW() WHERE "id" = $1`, [
            user.id,
          ]);
        }
      }
    }

    if (!matchedUser || !valid) {
      await recordAuditLog({
        actorUserId: matchedUser?.id ?? null,
        action: "AUTH_LOGIN_FAILED",
        targetType: "AUTH",
        targetId: email,
        beforeState: null,
        afterState: { outcome: "FAILURE", clientType },
        requestId,
        ip,
        userAgent,
      });
      return jsonError(401, "INVALID_CREDENTIALS", "Invalid email or password.", requestId);
    }

    if (hasFirebaseServiceCredentials() && env.dataBackend === "firestore") {
      await getFirebaseAdminServices()
        .auth.setCustomUserClaims(matchedUser.id, { role: matchedUser.role })
        .catch(() => {});
    }

    const session = await createUserSession({
      userId: matchedUser.id,
      clientType,
      ip,
      userAgent,
    });

    await recordAuditLog({
      actorUserId: matchedUser.id,
      action: "AUTH_LOGIN_SUCCESS",
      targetType: "AUTH",
      targetId: matchedUser.id,
      beforeState: null,
      afterState: { role: matchedUser.role, clientType, outcome: "SUCCESS" },
      requestId,
      ip,
      userAgent,
    });

    const payload: LoginResponse = {
      user: {
        id: matchedUser.id,
        email: matchedUser.email,
        fullName: matchedUser.fullName,
        role: matchedUser.role,
        isActive: matchedUser.isActive,
        lastLoginAt: new Date().toISOString(),
      },
      ...(clientType === "ANDROID"
        ? {
            accessToken: session.accessToken,
            refreshToken: session.refreshToken!,
          }
        : {}),
      expiresAt: session.expiresAt.toISOString(),
    };

    const res = jsonAdmin(payload, 200, requestId);
    if (clientType === "WEB") {
      res.cookies.set(SESSION_COOKIE_NAME, session.accessToken, getCookieAttributes(session.expiresAt));
    }
    return res;
  } catch (error) {
    return jsonError(
      503,
      "SERVER_CONFIG_ERROR",
      error instanceof Error ? error.message : "Authentication service unavailable.",
      requestId
    );
  }
}
