import { NextResponse, type NextRequest } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getAuthenticatedContext } from "@/lib/auth";
import { generateDriverCr80Png } from "@/lib/card-pdf";
import { getClientIp, getRequestId, jsonError } from "@/lib/http";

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
  const sideParam = request.nextUrl.searchParams.get("side");
  const side = sideParam === "back" ? "back" : "front";
  const download = request.nextUrl.searchParams.get("download") === "1";

  try {
    const generated = await generateDriverCr80Png({ driverId: id, side });
    if (!generated) {
      return jsonError(404, "NOT_FOUND", "Driver record not found or image engine unavailable.", requestId);
    }

    await recordAuditLog({
      actorUserId: ctx.user.id,
      action: "CARD_PNG_EXPORTED",
      targetType: "DRIVER",
      targetId: id,
      beforeState: null,
      afterState: { side, outcome: "SUCCESS" },
      requestId,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent"),
    });

    const disposition = download ? "attachment" : "inline";
    return new NextResponse(new Uint8Array(generated.pngBuffer), {
      status: 200,
      headers: {
        "Content-Type": "image/png",
        "Content-Disposition": `${disposition}; filename="${generated.filename}"`,
        "Cache-Control": "no-store, private",
        "X-Request-Id": requestId,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to generate CR80 PNG.";
    return jsonError(500, "PNG_GENERATION_FAILED", msg, requestId);
  }
}
