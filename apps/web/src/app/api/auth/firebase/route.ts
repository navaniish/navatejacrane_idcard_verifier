import crypto from "node:crypto";
import { type NextRequest } from "next/server";
import { z } from "zod";
import type { LoginResponse } from "@navateja/api-contract";
import { USER_ROLES, type UserRole } from "@navateja/validation";
import { recordAuditLog } from "@/lib/audit";
import {
  createUserSession,
  getCookieAttributes,
  isSameOriginMutationSafe,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { getFirebaseAdminServices, hasFirebaseServiceCredentials } from "@/lib/firebase-admin";
import { getClientIp, getRequestId, jsonAdmin, jsonError } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

const firebaseSessionSchema = z.object({
  idToken: z.string().min(20),
  clientType: z.enum(["WEB", "ANDROID"]).optional().default("WEB"),
});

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

  const parsed = firebaseSessionSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "Valid Firebase ID token required.", requestId);
  }

  let decoded;
  try {
    decoded = await getFirebaseAdminServices().auth.verifyIdToken(parsed.data.idToken, true);
  } catch {
    return jsonError(401, "INVALID_TOKEN", "Invalid or expired Firebase authentication token.", requestId);
  }

  const email = (decoded.email || "").toLowerCase();
  if (!email) {
    return jsonError(401, "INVALID_TOKEN", "Firebase account must have an email address.", requestId);
  }

  let userRecord: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
    isActive: boolean;
  } | null = null;

  try {
    const env = getEnv();
    if (env.dataBackend === "firestore") {
      const db = getFirebaseAdminServices().firestore;
      const byUid = await db.collection("users").doc(decoded.uid).get();
      if (byUid.exists) {
        const d = byUid.data()!;
        userRecord = {
          id: byUid.id,
          email: String(d.email),
          fullName: String(d.fullName),
          role: (USER_ROLES as readonly string[]).includes(String(d.role))
            ? (String(d.role) as UserRole)
            : "VIEWER",
          isActive: Boolean(d.isActive),
        };
      } else {
        const byEmail = await db.collection("users").where("email", "==", email).limit(1).get();
        const doc = byEmail.docs[0];
        if (doc) {
          const d = doc.data();
          userRecord = {
            id: doc.id,
            email: String(d.email),
            fullName: String(d.fullName),
            role: (USER_ROLES as readonly string[]).includes(String(d.role))
            ? (String(d.role) as UserRole)
            : "VIEWER",
            isActive: Boolean(d.isActive),
          };
        }
      }
      if (userRecord && userRecord.isActive) {
        await db
          .collection("users")
          .doc(userRecord.id)
          .set({ lastLoginAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, { merge: true });
      }
    } else {
      const res = await dbQuery<{
        id: string;
        email: string;
        full_name: string;
        role: UserRole;
        is_active: boolean;
      }>(
        `SELECT "id", "email", "full_name", "role", "is_active" FROM "users" WHERE LOWER("email") = $1 LIMIT 1`,
        [email]
      );
      const row = res.rows[0];
      if (row) {
        userRecord = {
          id: row.id,
          email: row.email,
          fullName: row.full_name,
          role: row.role,
          isActive: row.is_active,
        };
        if (row.is_active) {
          await dbQuery(`UPDATE "users" SET "last_login_at" = NOW(), "updated_at" = NOW() WHERE "id" = $1`, [
            row.id,
          ]);
        }
      }
    }

    if (!userRecord || !userRecord.isActive) {
      await recordAuditLog({
        actorUserId: userRecord?.id ?? null,
        action: "AUTH_LOGIN_FAILED",
        targetType: "AUTH",
        targetId: email,
        beforeState: null,
        afterState: { outcome: "FAILURE", provider: "FIREBASE", clientType: parsed.data.clientType },
        requestId,
        ip,
        userAgent,
      });
      return jsonError(
        403,
        "ACCOUNT_NOT_PROVISIONED",
        "Your Firebase account is not authorised for the NAVATEJA CRANES portal.",
        requestId
      );
    }

    if (hasFirebaseServiceCredentials()) {
      await getFirebaseAdminServices()
        .auth.setCustomUserClaims(decoded.uid, { role: userRecord.role })
        .catch(() => {});
    }

    const session = await createUserSession({
      userId: userRecord.id,
      clientType: parsed.data.clientType,
      ip,
      userAgent,
    });

    await recordAuditLog({
      actorUserId: userRecord.id,
      action: "AUTH_LOGIN_SUCCESS",
      targetType: "AUTH",
      targetId: userRecord.id,
      beforeState: null,
      afterState: {
        role: userRecord.role,
        provider: "FIREBASE",
        clientType: parsed.data.clientType,
        outcome: "SUCCESS",
      },
      requestId,
      ip,
      userAgent,
    });

    const payload: LoginResponse = {
      user: {
        id: userRecord.id,
        email: userRecord.email,
        fullName: userRecord.fullName,
        role: userRecord.role,
        isActive: userRecord.isActive,
        lastLoginAt: new Date().toISOString(),
      },
      ...(parsed.data.clientType === "ANDROID"
        ? { accessToken: session.accessToken, refreshToken: session.refreshToken! }
        : {}),
      expiresAt: session.expiresAt.toISOString(),
    };

    const res = jsonAdmin(payload, 200, requestId);
    if (parsed.data.clientType === "WEB") {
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
