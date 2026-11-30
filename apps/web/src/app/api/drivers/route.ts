import { type NextRequest } from "next/server";
import { createDriverSchema, driverListQuerySchema } from "@navateja/validation";
import { getAuthenticatedContext, hasRole, isSameOriginMutationSafe } from "@/lib/auth";
import { createDriver, listDrivers } from "@/lib/drivers";
import { getClientIp, getRequestId, jsonAdmin, jsonError } from "@/lib/http";

export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const ctx = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(401, "UNAUTHORIZED", "Authentication required.", requestId);
  }

  const sp = request.nextUrl.searchParams;
  const parsed = driverListQuerySchema.safeParse({
    search: sp.get("search") ?? "",
    status: sp.get("status") ?? "ALL",
    page: sp.get("page") ?? 1,
    pageSize: sp.get("pageSize") ?? 20,
  });

  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "Invalid query parameters.", requestId, {
      issues: parsed.error.flatten(),
    });
  }

  const result = await listDrivers(parsed.data);
  return jsonAdmin(
    {
      items: result.items,
      total: result.total,
      page: parsed.data.page,
      pageSize: parsed.data.pageSize,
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
  if (!hasRole(ctx.user, ["ADMIN", "OPERATOR"])) {
    return jsonError(403, "FORBIDDEN", "Insufficient role permissions to create driver records.", requestId);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.", requestId);
  }

  const parsed = createDriverSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "Please fix the highlighted driver fields.", requestId, {
      issues: parsed.error.flatten(),
    });
  }

  try {
    const created = await createDriver({
      input: parsed.data,
      actorUserId: ctx.user.id,
      requestId,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent"),
    });
    return jsonAdmin({ driver: created }, 201, requestId);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "";
    if (message.toLowerCase().includes("unique") || message.toLowerCase().includes("duplicate")) {
      return jsonError(409, "CONFLICT", "A driver with this Employee / ID number already exists.", requestId);
    }
    return jsonError(500, "INTERNAL_ERROR", "Unable to create driver record.", requestId);
  }
}
