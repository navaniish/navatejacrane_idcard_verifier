import { NextResponse, type NextRequest } from "next/server";
import { recordAuditLog } from "@/lib/audit";
import { getAuthenticatedContext } from "@/lib/auth";
import { generateDriverCr80Pdf } from "@/lib/card-pdf";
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
  const includeBleed = request.nextUrl.searchParams.get("bleed") === "1";
  const download = request.nextUrl.searchParams.get("download") === "1";

  try {
    const generated = await generateDriverCr80Pdf({ driverId: id, includeBleed });
    if (!generated) {
      return jsonError(404, "NOT_FOUND", "Driver record not found.", requestId);
    }

    await recordAuditLog({
      actorUserId: ctx.user.id,
      action: "CARD_PDF_EXPORTED",
      targetType: "DRIVER",
      targetId: id,
      beforeState: null,
      afterState: { includeBleed, engine: generated.engine, outcome: "SUCCESS" },
      requestId,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent"),
    });

    const disposition = download ? "attachment" : "inline";
    return new NextResponse(new Uint8Array(generated.pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${disposition}; filename="${generated.filename}"`,
        "Cache-Control": "no-store, private",
        "X-Card-Engine": generated.engine,
        "X-Request-Id": requestId,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to generate CR80 PDF.";
    return jsonError(500, "PDF_GENERATION_FAILED", msg, requestId);
  }
}
