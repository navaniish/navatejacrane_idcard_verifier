import { NextResponse, type NextRequest } from "next/server";
import { recordVerificationEvent } from "@/lib/audit";
import { verifyPublicToken } from "@/lib/drivers";
import { getClientIp, getRequestId, jsonError } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const requestId = getRequestId(request);
  const ip = getClientIp(request);
  const userAgent = request.headers.get("user-agent");

  const rate = checkRateLimit(`verify:${ip}`, 30, 60 * 1000);
  if (!rate.allowed) {
    await recordVerificationEvent({
      verificationTokenId: null,
      result: "RATE_LIMITED",
      ip,
      userAgent,
    });
    const res = jsonError(
      429,
      "RATE_LIMITED",
      "Too many verification checks from this network. Please wait a minute and retry.",
      requestId
    );
    res.headers.set("Retry-After", String(rate.retryAfterSeconds));
    return res;
  }

  const { token } = await context.params;
  const result = await verifyPublicToken({ rawToken: token, ip, userAgent });

  const status = result.found ? 200 : 404;
  return NextResponse.json(result, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Request-Id": requestId,
    },
  });
}
