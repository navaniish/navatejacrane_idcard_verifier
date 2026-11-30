import crypto from "node:crypto";
import { type NextRequest } from "next/server";
import { getAuthenticatedContext, hasRole, isSameOriginMutationSafe } from "@/lib/auth";
import { getDriverById } from "@/lib/drivers";
import { getEnv } from "@/lib/env";
import { getRequestId, jsonAdmin, jsonError } from "@/lib/http";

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

  const { id } = await context.params;
  const found = await getDriverById(id);
  if (!found) {
    return jsonError(404, "NOT_FOUND", "Driver record not found.", requestId);
  }

  const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
  const uploadToken = crypto.randomBytes(16).toString("base64url");
  const env = getEnv();

  return jsonAdmin(
    {
      uploadUrl: `${env.appUrl}/api/drivers/${id}/photo`,
      relativeUploadUrl: `/api/drivers/${id}/photo`,
      method: "POST",
      maxBytes: 5 * 1024 * 1024,
      acceptedMimeTypes: ["image/jpeg", "image/png", "image/webp"],
      uploadToken,
      expiresAt,
      storageDriver: env.storageDriver,
    },
    200,
    requestId
  );
}
