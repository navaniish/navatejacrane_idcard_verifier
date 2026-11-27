import { type NextRequest } from "next/server";
import { z } from "zod";
import { rotateAndroidRefreshToken } from "@/lib/auth";
import { getClientIp, getRequestId, jsonAdmin, jsonError } from "@/lib/http";

const refreshSchema = z.object({
  refreshToken: z.string().min(16),
});

export async function POST(request: NextRequest) {
  const requestId = getRequestId(request);
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "INVALID_JSON", "Request body must be valid JSON.", requestId);
  }

  const parsed = refreshSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", "Missing or invalid refresh token.", requestId);
  }

  const rotated = await rotateAndroidRefreshToken({
    refreshToken: parsed.data.refreshToken,
    ip: getClientIp(request),
    userAgent: request.headers.get("user-agent"),
  });

  if (!rotated) {
    return jsonError(401, "INVALID_REFRESH_TOKEN", "Session expired. Please sign in again.", requestId);
  }

  return jsonAdmin(
    {
      user: rotated.user,
      accessToken: rotated.accessToken,
      refreshToken: rotated.refreshToken,
      expiresAt: rotated.expiresAt.toISOString(),
    },
    200,
    requestId
  );
}
