import { type NextRequest } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import {
  getAuthenticatedContext,
  isSameOriginMutationSafe,
  revokeSessionById,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";
import { getClientIp, getRequestId, jsonAdmin, jsonError } from "@/lib/http";

export async function POST(request: NextRequest) {
  const requestId = getRequestId(request);
  if (!isSameOriginMutationSafe(request)) {
    return jsonError(403, "CSRF_REJECTED", "Cross-origin request rejected.", requestId);
  }

  const ctx = await getAuthenticatedContext(request);
  if (ctx) {
    await revokeSessionById(ctx.sessionId);
    await recordAuditLog({
      actorUserId: ctx.user.id,
      action: "AUTH_LOGOUT",
      targetType: "AUTH",
      targetId: ctx.user.id,
      beforeState: null,
      afterState: { outcome: "SUCCESS" },
      requestId,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent"),
    });
  }

  const res = jsonAdmin({ ok: true }, 200, requestId);
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
  return res;
}
