import { type NextRequest } from "next/server";
import { updateDriverSchema } from "@navateja/validation";
import { getAuthenticatedContext, hasRole, isSameOriginMutationSafe } from "@/lib/auth";
import { getDriverById, updateDriver } from "@/lib/drivers";
import { getClientIp, getRequestId, jsonAdmin, jsonError } from "@/lib/http";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = getRequestId(request);
  const ctx = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(401, "UNAUTHORIZED", "Authentication required.", requestId);
  }

  const { id } = await context.params;
  const found = await getDriverById(id);
  if (!found) {
    return jsonError(404, "NOT_FOUND", "Driver record not found.", requestId);
  }

  return jsonAdmin({ driver: found.detail }, 200, requestId);
}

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
  if (!hasRole(ctx.user, ["ADMIN", "OPERATOR"])) {
    return jsonError(403, "FORBIDDEN", "Insufficient role permissions to edit driver records.", requestId);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.", requestId);
  }

  const parsed = updateDriverSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "Please fix the highlighted driver fields.", requestId, {
      issues: parsed.error.flatten(),
    });
  }

  const { id } = await context.params;
  try {
    const updated = await updateDriver({
      driverId: id,
      input: parsed.data,
      actorUserId: ctx.user.id,
      requestId,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent"),
    });
    if (!updated) {
      return jsonError(404, "NOT_FOUND", "Driver record not found.", requestId);
    }
    return jsonAdmin({ driver: updated }, 200, requestId);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "";
    if (message.toLowerCase().includes("unique") || message.toLowerCase().includes("duplicate")) {
      return jsonError(409, "CONFLICT", "Employee / ID number already assigned to another driver.", requestId);
    }
    return jsonError(500, "INTERNAL_ERROR", "Unable to update driver record.", requestId);
  }
}
