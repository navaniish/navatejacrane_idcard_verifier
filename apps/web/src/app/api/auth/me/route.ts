import { type NextRequest } from "next/server";
import { getAuthenticatedContext } from "@/lib/auth";
import { getRequestId, jsonAdmin, jsonError } from "@/lib/http";

export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const ctx = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(401, "UNAUTHORIZED", "Authentication required.", requestId);
  }
  return jsonAdmin({ user: ctx.user }, 200, requestId);
}
