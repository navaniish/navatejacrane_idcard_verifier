import { type NextRequest } from "next/server";
import { driverActionReasonSchema } from "@navateja/validation";
import { getAuthenticatedContext, hasRole, isSameOriginMutationSafe } from "@/lib/auth";
import { rotateDriverQrToken } from "@/lib/drivers";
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
    return jsonError(403, "FORBIDDEN", "Insufficient role permissions to rotate QR tokens.", requestId);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = driverActionReasonSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "Provide a rotation reason (at least 3 characters).", requestId);
  }

  const { id } = await context.params;
  const rotated = await rotateDriverQrToken({
    driverId: id,
    reason: parsed.data.reason,
    actorUserId: ctx.user.id,
    requestId,
    ip: getClientIp(request),
    userAgent: request.headers.get("user-agent"),
  });
  if (!rotated) {
    return jsonError(404, "NOT_FOUND", "Driver record not found.", requestId);
  }
  return jsonAdmin(
    {
      driver: rotated.detail,
      verificationUrl: rotated.newVerificationUrl,
    },
    200,
    requestId
  );
}
