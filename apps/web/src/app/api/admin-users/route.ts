import crypto from "node:crypto";
import { type NextRequest } from "next/server";
import { createAdminUserSchema, type UserRole } from "@navateja/validation";
import { recordAuditLog } from "@/lib/audit";
import { getAuthenticatedContext, hasRole, isSameOriginMutationSafe } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { dbQuery } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { getFirebaseAdminServices, hasFirebaseServiceCredentials } from "@/lib/firebase-admin";
import { getClientIp, getRequestId, jsonAdmin, jsonError } from "@/lib/http";

interface UserRow {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  last_login_at: string | Date | null;
  created_at: string | Date;
}

export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const ctx = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(401, "UNAUTHORIZED", "Authentication required.", requestId);
  }
  if (!hasRole(ctx.user, ["ADMIN"])) {
    return jsonError(403, "FORBIDDEN", "Only ADMIN may manage admin users.", requestId);
  }

  if (getEnv().dataBackend === "firestore") {
    const snap = await getFirebaseAdminServices()
      .firestore.collection("users")
      .orderBy("createdAt", "asc")
      .get();
    return jsonAdmin(
      {
        items: snap.docs.map((doc) => {
          const d = doc.data();
          return {
            id: doc.id,
            email: String(d.email),
            fullName: String(d.fullName),
            role: d.role as UserRole,
            isActive: Boolean(d.isActive),
            lastLoginAt: d.lastLoginAt ? String(d.lastLoginAt) : null,
            createdAt: String(d.createdAt || new Date().toISOString()),
          };
        }),
      },
      200,
      requestId
    );
  }

  const res = await dbQuery<UserRow>(
    `SELECT "id", "email", "full_name", "role", "is_active", "last_login_at", "created_at"
     FROM "users" ORDER BY "created_at" ASC`
  );

  return jsonAdmin(
    {
      items: res.rows.map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.full_name,
        role: u.role,
        isActive: u.is_active,
        lastLoginAt: u.last_login_at ? new Date(u.last_login_at).toISOString() : null,
        createdAt: new Date(u.created_at).toISOString(),
      })),
    },
    200,
    requestId
  );
}

export async function POST(request: NextRequest) {
  const requestId = getRequestId(request);
  if (!isSameOriginMutationSafe(request)) {
    return jsonError(403, "CSRF_REJECTED", "Cross-origin request rejected.", requestId);
  }

  const ctx = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(401, "UNAUTHORIZED", "Authentication required.", requestId);
  }
  if (!hasRole(ctx.user, ["ADMIN"])) {
    return jsonError(403, "FORBIDDEN", "Only ADMIN may create admin users.", requestId);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.", requestId);
  }

  const parsed = createAdminUserSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "Check the admin user details.", requestId, {
      issues: parsed.error.flatten(),
    });
  }

  const env = getEnv();
  if (env.dataBackend === "firestore") {
    const { auth, firestore } = getFirebaseAdminServices();
    const existing = await firestore
      .collection("users")
      .where("email", "==", parsed.data.email)
      .limit(1)
      .get();
    if (!existing.empty) {
      return jsonError(409, "CONFLICT", "An admin user with that email already exists.", requestId);
    }

    try {
      const fbUser = await auth.createUser({
        email: parsed.data.email,
        password: parsed.data.password,
        displayName: parsed.data.fullName,
        emailVerified: true,
        disabled: false,
      });
      await auth.setCustomUserClaims(fbUser.uid, { role: parsed.data.role });

      const now = new Date().toISOString();
      await firestore.collection("users").doc(fbUser.uid).set({
        email: parsed.data.email,
        fullName: parsed.data.fullName,
        role: parsed.data.role,
        isActive: true,
        lastLoginAt: null,
        createdAt: now,
        updatedAt: now,
      });

      await recordAuditLog({
        actorUserId: ctx.user.id,
        action: "ADMIN_USER_CREATED",
        targetType: "USER",
        targetId: fbUser.uid,
        beforeState: null,
        afterState: { email: parsed.data.email, role: parsed.data.role, outcome: "SUCCESS" },
        requestId,
        ip: getClientIp(request),
        userAgent: request.headers.get("user-agent"),
      });

      return jsonAdmin(
        {
          user: {
            id: fbUser.uid,
            email: parsed.data.email,
            fullName: parsed.data.fullName,
            role: parsed.data.role,
            isActive: true,
            lastLoginAt: null,
          },
        },
        201,
        requestId
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || "";
      if (code.includes("email-already-exists")) {
        return jsonError(409, "CONFLICT", "An admin user with that email already exists in Firebase Auth.", requestId);
      }
      return jsonError(500, "INTERNAL_ERROR", "Unable to create Firebase admin user.", requestId);
    }
  }

  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(parsed.data.password);

  try {
    const res = await dbQuery<UserRow>(
      `INSERT INTO "users" ("id", "email", "full_name", "password_hash", "role", "is_active")
       VALUES ($1, $2, $3, $4, $5::"UserRole", TRUE)
       RETURNING "id", "email", "full_name", "role", "is_active", "last_login_at", "created_at"`,
      [userId, parsed.data.email, parsed.data.fullName, passwordHash, parsed.data.role]
    );
    const created = res.rows[0]!;

    if (hasFirebaseServiceCredentials() && env.nodeEnv !== "test") {
      try {
        const { auth } = getFirebaseAdminServices();
        const fbUser = await auth.createUser({
          email: created.email,
          password: parsed.data.password,
          displayName: created.full_name,
          emailVerified: true,
        });
        await auth.setCustomUserClaims(fbUser.uid, { role: created.role });
      } catch {
        // Optional Firebase Auth sync when local DB is primary
      }
    }

    await recordAuditLog({
      actorUserId: ctx.user.id,
      action: "ADMIN_USER_CREATED",
      targetType: "USER",
      targetId: created.id,
      beforeState: null,
      afterState: { email: created.email, role: created.role, outcome: "SUCCESS" },
      requestId,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent"),
    });

    return jsonAdmin(
      {
        user: {
          id: created.id,
          email: created.email,
          fullName: created.full_name,
          role: created.role,
          isActive: created.is_active,
          lastLoginAt: null,
        },
      },
      201,
      requestId
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "";
    if (message.toLowerCase().includes("unique") || message.toLowerCase().includes("duplicate")) {
      return jsonError(409, "CONFLICT", "An admin user with that email already exists.", requestId);
    }
    return jsonError(500, "INTERNAL_ERROR", "Unable to create admin user.", requestId);
  }
}
