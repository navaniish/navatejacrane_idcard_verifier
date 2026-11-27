import { type NextRequest } from "next/server";
import { getAuthenticatedContext } from "@/lib/auth";
import { getDashboardSummary } from "@/lib/drivers";
import { getRequestId, jsonAdmin, jsonError } from "@/lib/http";

export async function GET(request: NextRequest) {
  const requestId = getRequestId(request);
  const ctx = await getAuthenticatedContext(request);
  if (!ctx) {
    return jsonError(401, "UNAUTHORIZED", "Authentication required.", requestId);
  }
  const summary = await getDashboardSummary();
  return jsonAdmin(summary, 200, requestId);
}
