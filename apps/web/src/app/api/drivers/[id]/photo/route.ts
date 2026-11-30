import { NextResponse, type NextRequest } from "next/server";
import { getAuthenticatedContext, hasRole, isSameOriginMutationSafe } from "@/lib/auth";
import { getDriverById, updateDriverPhotoKey } from "@/lib/drivers";
import { getClientIp, getRequestId, jsonAdmin, jsonError } from "@/lib/http";
import {
  deleteStoredObject,
  InvalidPhotoError,
  readDriverPhotoBuffer,
  sanitizeAndStoreDriverPhoto,
} from "@/lib/storage";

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
  if (!found || !found.photoObjectKey) {
    return jsonError(404, "NOT_FOUND", "Driver photograph not found.", requestId);
  }

  const buf = await readDriverPhotoBuffer(found.photoObjectKey);
  if (!buf) {
    return jsonError(404, "NOT_FOUND", "Driver photograph file unavailable.", requestId);
  }

  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
      "X-Request-Id": requestId,
    },
  });
}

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
    return jsonError(403, "FORBIDDEN", "Insufficient role permissions to upload driver photos.", requestId);
  }

  const { id } = await context.params;
  const found = await getDriverById(id);
  if (!found) {
    return jsonError(404, "NOT_FOUND", "Driver record not found.", requestId);
  }

  let buffer: Buffer;
  const contentType = request.headers.get("content-type") || "";
  try {
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return jsonError(400, "MISSING_FILE", "Attach an image in the 'file' form field.", requestId);
      }
      buffer = Buffer.from(await file.arrayBuffer());
    } else {
      buffer = Buffer.from(await request.arrayBuffer());
    }
  } catch {
    return jsonError(400, "INVALID_UPLOAD", "Unable to read uploaded photograph.", requestId);
  }

  try {
    const stored = await sanitizeAndStoreDriverPhoto(id, buffer);
    const oldKey = await updateDriverPhotoKey({
      driverId: id,
      photoObjectKey: stored.objectKey,
      actorUserId: ctx.user.id,
      requestId,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent"),
    });
    if (oldKey && oldKey !== stored.objectKey) {
      await deleteStoredObject(oldKey);
    }

    return jsonAdmin(
      {
        ok: true,
        photoUrl: `/api/drivers/${id}/photo?v=${Date.now()}`,
        byteLength: stored.byteLength,
      },
      200,
      requestId
    );
  } catch (err) {
    if (err instanceof InvalidPhotoError) {
      return jsonError(400, "INVALID_PHOTO", err.message, requestId);
    }
    console.error("[driver-photo-upload]", err);
    return jsonError(
      500,
      "UPLOAD_FAILED",
      err instanceof Error ? err.message : "Unable to process driver photograph.",
      requestId
    );
  }
}
