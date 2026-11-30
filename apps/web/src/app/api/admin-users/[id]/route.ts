import { type NextRequest } from "next/server";
import { updateAdminUserSchema, type UserRole } from "@navateja/validation";
import { recordAuditLog } from "@/lib/audit";
import { getAuthenticatedContext, hasRole, isSameOriginMutationSafe } from "@/lib/auth";
import { hashPassword } from "@/lib/crypto";
import { dbQuery } from "@/lib/db";
import { getEnv } from "@/lib/env";
import { getFirebaseAdminServices } from "@/lib/firebase-admin";
import { getClientIp, getRequestId, jsonAdmin, jsonError } from "@/lib/http";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(request);
  if (!isSameOriginMutationSafe(request)) {
    return jsonError(403, "CSRF_REJECTED", "Cross-origin request rejected.", requestId);
  }
  const ctx = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(401, "UNAUTHORIZED", "Authentication required.", requestId);
  }
  if (!hasRole(ctx.user, ["ADMIN"])) {
    return jsonError(403, "FORBIDDEN", "Only ADMIN may update admin users.", requestId);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.", requestId);
  }

  const parsed = updateAdminUserSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "Invalid admin user update payload.", requestId);
  }

  const { id } = await context.params;
  if (id === ctx.user.id && parsed.data.isActive === false) {
    return jsonError(400, "SELF_LOCKOUT", "You cannot deactivate your own active ADMIN account.", requestId);
  }
  if (id === ctx.user.id && parsed.data.role && parsed.data.role !== "ADMIN") {
    return jsonError(400, "SELF_LOCKOUT", "You cannot downgrade your own ADMIN role.", requestId);
  }

  if (getEnv().dataBackend === "firestore") {
    const { auth, firestore } = getFirebaseAdminServices();
    const userRef = firestore.collection("users").doc(id);
    const snap = await userRef.get();
    if (!snap.exists) {
      return jsonError(404, "NOT_FOUND", "Admin user not found.", requestId);
    }
    const before = snap.data()!;
    const updates: Record<string, unknown> = { updatedAt: new Date().toISOString() };
    if (parsed.data.fullName !== undefined) updates.fullName = parsed.data.fullName;
    if (parsed.data.role !== undefined) updates.role = parsed.data.role;
    if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive;

    await userRef.set(updates, { merge: true });

    await auth
      .updateUser(id, {
        ...(parsed.data.fullName !== undefined ? { displayName: parsed.data.fullName } : {}),
        ...(parsed.data.isActive !== undefined ? { disabled: !parsed.data.isActive } : {}),
        ...(parsed.data.password !== undefined ? { password: parsed.data.password } : {}),
      })
      .catch(() => {});

    if (parsed.data.role !== undefined) {
      await auth.setCustomUserClaims(id, { role: parsed.data.role }).catch(() => {});
    }

    if (parsed.data.isActive === false) {
      const sessSnap = await firestore.collection("sessions").where("userId", "==", id).get();
      const batch = firestore.batch();
      const now = new Date().toISOString();
      for (const s of sessSnap.docs) {
        batch.set(s.ref, { revokedAt: now }, { merge: true });
      }
      await batch.commit();
    }

    const updatedSnap = await userRef.get();
    const updated = updatedSnap.data()!;

    await recordAuditLog({
      actorUserId: ctx.user.id,
      action: "ADMIN_USER_UPDATED",
      targetType: "USER",
      targetId: id,
      beforeState: { role: before.role, isActive: before.isActive },
      afterState: {
        role: updated.role,
        isActive: updated.isActive,
        passwordChanged: Boolean(parsed.data.password),
        outcome: "SUCCESS",
      },
      requestId,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent"),
    });

    return jsonAdmin(
      {
        user: {
          id,
          email: String(updated.email),
          fullName: String(updated.fullName),
          role: updated.role as UserRole,
          isActive: Boolean(updated.isActive),
          lastLoginAt: updated.lastLoginAt ? String(updated.lastLoginAt) : null,
        },
      },
      200,
      requestId
    );
  }

  const existing = await dbQuery<{
    id: string;
    email: string;
    full_name: string;
    role: UserRole;
    is_active: boolean;
  }>(`SELECT "id", "email", "full_name", "role", "is_active" FROM "users" WHERE "id" = $1`, [id]);

  const before = existing.rows[0];
  if (!before) {
    return jsonError(404, "NOT_FOUND", "Admin user not found.", requestId);
  }

  const sets: string[] = [];
  const params: unknown[] = [];

  if (parsed.data.fullName !== undefined) {
    params.push(parsed.data.fullName);
    sets.push(`"full_name" = $${params.length}`);
  }
  if (parsed.data.role !== undefined) {
    params.push(parsed.data.role);
    sets.push(`"role" = $${params.length}::"UserRole"`);
  }
  if (parsed.data.isActive !== undefined) {
    params.push(parsed.data.isActive);
    sets.push(`"is_active" = $${params.length}`);
  }
  if (parsed.data.password !== undefined) {
    params.push(await hashPassword(parsed.data.password));
    sets.push(`"password_hash" = $${params.length}`);
  }

  if (sets.length === 0) {
    return jsonAdmin({ user: before }, 200, requestId);
  }

  sets.push(`"updated_at" = NOW()`);
  params.push(id);
  const res = await dbQuery<{
    id: string;
    email: string;
    full_name: string;
    role: UserRole;
    is_active: boolean;
    last_login_at: string | Date | null;
  }>(
    `UPDATE "users" SET ${sets.join(", ")} WHERE "id" = $${params.length}
     RETURNING "id", "email", "full_name", "role", "is_active", "last_login_at"`,
    params
  );

  if (parsed.data.isActive === false) {
    await dbQuery(`UPDATE "sessions" SET "revoked_at" = NOW() WHERE "user_id" = $1`, [id]);
  }

  const updated = res.rows[0]!;
  await recordAuditLog({
    actorUserId: ctx.user.id,
    action: "ADMIN_USER_UPDATED",
    targetType: "USER",
    targetId: id,
    beforeState: { role: before.role, isActive: before.is_active },
    afterState: {
      role: updated.role,
      isActive: updated.is_active,
      passwordChanged: Boolean(parsed.data.password),
      outcome: "SUCCESS",
    },
    requestId,
    ip: getClientIp(request),
    userAgent: request.headers.get("user-agent"),
  });

  return jsonAdmin(
    {
      user: {
        id: updated.id,
        email: updated.email,
        fullName: updated.full_name,
        role: updated.role,
        isActive: updated.is_active,
        lastLoginAt: updated.last_login_at ? new Date(updated.last_login_at).toISOString() : null,
      },
    },
    200,
    requestId
  );
}
