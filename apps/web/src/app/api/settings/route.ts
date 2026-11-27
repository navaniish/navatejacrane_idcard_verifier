import { type NextRequest } from "next/server";
import { updateSettingsSchema } from "@navateja/validation";
import { recordAuditLog } from "@/lib/audit";
import { getAuthenticatedContext, hasRole, isSameOriginMutationSafe } from "@/lib/auth";
import { getClientIp, getRequestId, jsonAdmin, jsonError } from "@/lib/http";
import { getSystemSettings, updateSystemSettings } from "@/lib/settings";

export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const ctx = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(401, "UNAUTHORIZED", "Authentication required.", requestId);
  }
  const settings = await getSystemSettings();
  return jsonAdmin({ settings }, 200, requestId);
}

export async function PATCH(request: NextRequest) {
  const requestId = getRequestId(request);
  if (!isSameOriginMutationSafe(request)) {
    return jsonError(403, "CSRF_REJECTED", "Cross-origin request rejected.", requestId);
  }
  const ctx = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(401, "UNAUTHORIZED", "Authentication required.", requestId);
  }
  if (!hasRole(ctx.user, ["ADMIN"])) {
    return jsonError(403, "FORBIDDEN", "Only ADMIN may change system settings.", requestId);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.", requestId);
  }

  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "Check system settings fields.", requestId, {
      issues: parsed.error.flatten(),
    });
  }

  const { before, after } = await updateSystemSettings(parsed.data, ctx.user.id);

  await recordAuditLog({
    actorUserId: ctx.user.id,
    action: "SETTINGS_UPDATED",
    targetType: "SYSTEM_SETTINGS",
    targetId: after.id,
    beforeState: {
      companyName: before.companyName,
      driverNumberPrefix: before.driverNumberPrefix,
      driverNumberPadding: before.driverNumberPadding,
      cardTemplateVersion: before.cardTemplateVersion,
      showPhotoOnPublicVerify: before.showPhotoOnPublicVerify,
      showEmergencyOnCard: before.showEmergencyOnCard,
    },
    afterState: {
      companyName: after.companyName,
      driverNumberPrefix: after.driverNumberPrefix,
      driverNumberPadding: after.driverNumberPadding,
      cardTemplateVersion: after.cardTemplateVersion,
      showPhotoOnPublicVerify: after.showPhotoOnPublicVerify,
      showEmergencyOnCard: after.showEmergencyOnCard,
      outcome: "SUCCESS",
    },
    requestId,
    ip: getClientIp(request),
    userAgent: request.headers.get("user-agent"),
  });

  return jsonAdmin({ settings: after }, 200, requestId);
}
