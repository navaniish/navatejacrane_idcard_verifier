import { type NextRequest } from "next/server";
import { auditLogQuerySchema } from "@navateja/validation";
import { queryAuditLogs } from "@/lib/audit";
import { getAuthenticatedContext, hasRole } from "@/lib/auth";
import { getRequestId, jsonAdmin, jsonError } from "@/lib/http";

export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const ctx = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(401, "UNAUTHORIZED", "Authentication required.", requestId);
  }
  if (!hasRole(ctx.user, ["ADMIN"])) {
    return jsonError(403, "FORBIDDEN", "Insufficient role permissions to view audit logs.", requestId);
  }

  const sp = request.nextUrl.searchParams;
  const parsed = auditLogQuerySchema.safeParse({
    actor: sp.get("actor") ?? "",
    action: sp.get("action") ?? "",
    target: sp.get("target") ?? "",
    outcome: sp.get("outcome") ?? "",
    from: sp.get("from") ?? "",
    to: sp.get("to") ?? "",
    page: sp.get("page") ?? 1,
    pageSize: sp.get("pageSize") ?? 25,
  });

  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "Invalid audit log query filters.", requestId);
  }

  const data = await queryAuditLogs(parsed.data);
  return jsonAdmin(
    {
      items: data.items,
      total: data.total,
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
    },
    200,
    requestId
  );
}
