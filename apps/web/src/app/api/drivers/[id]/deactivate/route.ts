import { type NextRequest } from "next/server";
import { driverActionReasonSchema } from "@navateja/validation";
import { getAuthenticatedContext, hasRole, isSameOriginMutationSafe } from "@/lib/auth";
import { transitionDriverStatus } from "@/lib/drivers";
import { getClientIp, getRequestId, jsonAdmin, jsonError } from "@/lib/http";

export async function POST(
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
  if (!hasRole(ctx.user, ["ADMIN", "OPERATOR"])) {
    return jsonError(403, "FORBIDDEN", "Insufficient role permissions.", requestId);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = driverActionReasonSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "Provide a deactivation reason (at least 3 characters).", requestId);
  }

  const { id } = await context.params;
  const updated = await transitionDriverStatus({
    driverId: id,
    targetStatus: "DEACTIVATED",
    reason: parsed.data.reason,
    actorUserId: ctx.user.id,
    requestId,
    ip: getClientIp(request),
    userAgent: request.headers.get("user-agent"),
  });
  if (!updated) {
    return jsonError(404, "NOT_FOUND", "Driver record not found.", requestId);
  }
  return jsonAdmin({ driver: updated }, 200, requestId);
}
