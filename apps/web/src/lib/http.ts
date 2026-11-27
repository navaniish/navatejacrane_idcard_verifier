import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import type { ApiErrorBody } from "@navateja/api-contract";

export function getRequestId(request?: NextRequest): string {
  return request?.headers.get("x-request-id")?.trim() || crypto.randomUUID();
}

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]!.trim();
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "127.0.0.1";
}

export function jsonAdmin<T>(data: T, status: number = 200, requestId?: string): NextResponse {
  const res = NextResponse.json(data, { status });
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.headers.set("Pragma", "no-cache");
  if (requestId) res.headers.set("X-Request-Id", requestId);
  return res;
}

export function jsonError(
  status: number,
  code: string,
  message: string,
  requestId: string,
  details?: Record<string, unknown>
): NextResponse<ApiErrorBody> {
  const res = NextResponse.json<ApiErrorBody>(
    {
      error: {
        code,
        message,
        ...(details ? { details } : {}),
        requestId,
      },
    },
    { status }
  );
  res.headers.set("Cache-Control", "no-store, private");
  res.headers.set("X-Request-Id", requestId);
  return res;
}
