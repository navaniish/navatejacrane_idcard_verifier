import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { getEnv } from "./env";
import { getFirebaseAdminServices } from "./firebase-admin";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp"]);
const FIRESTORE_PHOTO_PREFIX = "firestore:";

function firestorePhotoDocId(objectKey: string): string {
  return objectKey.replace(/[^a-zA-Z0-9_-]/g, "_");
}

export class InvalidPhotoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidPhotoError";
  }
}

export async function sanitizeAndStoreDriverPhoto(
  driverId: string,
  rawBuffer: Buffer
): Promise<{ objectKey: string; byteLength: number }> {
  if (!rawBuffer || rawBuffer.length === 0) {
    throw new InvalidPhotoError("Photo file is empty.");
  }
  if (rawBuffer.length > MAX_PHOTO_BYTES) {
    throw new InvalidPhotoError("Photo must be 5 MB or smaller.");
  }

  let meta: sharp.Metadata;
  try {
    meta = await sharp(rawBuffer, { failOn: "error" }).metadata();
  } catch {
    throw new InvalidPhotoError("Invalid or corrupted image file.");
  }

  if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) {
    throw new InvalidPhotoError("Only JPEG, PNG, and WebP driver photographs are permitted.");
  }
  if (!meta.width || !meta.height || meta.width < 80 || meta.height < 80) {
    throw new InvalidPhotoError("Photograph resolution must be at least 80x80 pixels.");
  }

  const sanitized = await sharp(rawBuffer)
    .rotate()
    .resize({
      width: 720,
      height: 900,
      fit: "cover",
      position: "attention",
    })
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();

  const fileId = crypto.randomUUID();
  const objectKey = `drivers/${driverId}/${fileId}.jpg`;
  const env = getEnv();

  if (env.storageDriver === "firebase") {
    const { firestore, storage, storageBucketName } = getFirebaseAdminServices();
    try {
      const bucket = storage.bucket(storageBucketName);
      await bucket.file(objectKey).save(sanitized, {
        resumable: false,
        contentType: "image/jpeg",
        metadata: {
          cacheControl: "private, no-store",
        },
      });
      return { objectKey, byteLength: sanitized.length };
    } catch (err) {
      // Fallback to Firestore `driver_photos` if the Cloud Storage bucket is not provisioned yet
      const fsKey = `${FIRESTORE_PHOTO_PREFIX}${objectKey}`;
      await firestore.collection("driver_photos").doc(firestorePhotoDocId(fsKey)).set({
        objectKey: fsKey,
        driverId,
        contentType: "image/jpeg",
        dataBase64: sanitized.toString("base64"),
        byteLength: sanitized.length,
        updatedAt: new Date().toISOString(),
        fallbackReason: err instanceof Error ? err.message : "storage_unavailable",
      });
      return { objectKey: fsKey, byteLength: sanitized.length };
    }
  }

  if (env.storageDriver === "s3") {
    const bucket = process.env.S3_BUCKET;
    if (!bucket) {
      throw new Error("S3_BUCKET must be configured when STORAGE_DRIVER=s3");
    }
  }

  const destPath = resolveSafeLocalPath(env.localStorageDir, objectKey);
  await fs.mkdir(path.dirname(destPath), { recursive: true });
  await fs.writeFile(destPath, sanitized, { mode: 0o600 });

  return { objectKey, byteLength: sanitized.length };
}

export async function readDriverPhotoBuffer(objectKey: string | null | undefined): Promise<Buffer | null> {
  if (!objectKey) return null;

  if (objectKey.startsWith(FIRESTORE_PHOTO_PREFIX)) {
    try {
      const { firestore } = getFirebaseAdminServices();
      const snap = await firestore.collection("driver_photos").doc(firestorePhotoDocId(objectKey)).get();
      if (!snap.exists) return null;
      const b64 = snap.data()?.dataBase64;
      return typeof b64 === "string" ? Buffer.from(b64, "base64") : null;
    } catch {
      return null;
    }
  }

  const env = getEnv();
  if (env.storageDriver === "firebase") {
    try {
      const { storage, storageBucketName } = getFirebaseAdminServices();
      const [buf] = await storage.bucket(storageBucketName).file(objectKey).download();
      return buf;
    } catch {
      return null;
    }
  }

  const fullPath = resolveSafeLocalPath(env.localStorageDir, objectKey);
  try {
    return await fs.readFile(fullPath);
  } catch {
    return null;
  }
}

export async function readDriverPhotoDataUrl(objectKey: string | null | undefined): Promise<string | null> {
  const buf = await readDriverPhotoBuffer(objectKey);
  if (!buf) return null;
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

export async function deleteStoredObject(objectKey: string | null | undefined): Promise<void> {
  if (!objectKey) return;

  if (objectKey.startsWith(FIRESTORE_PHOTO_PREFIX)) {
    try {
      const { firestore } = getFirebaseAdminServices();
      await firestore.collection("driver_photos").doc(firestorePhotoDocId(objectKey)).delete();
    } catch {
      // Ignore deletion errors for absent objects
    }
    return;
  }

  const env = getEnv();
  if (env.storageDriver === "firebase") {
    try {
      const { storage, storageBucketName } = getFirebaseAdminServices();
      await storage.bucket(storageBucketName).file(objectKey).delete({ ignoreNotFound: true });
    } catch {
      // Ignore deletion errors for absent objects
    }
    return;
  }

  const fullPath = resolveSafeLocalPath(env.localStorageDir, objectKey);
  await fs.unlink(fullPath).catch(() => {});
}

function resolveSafeLocalPath(baseDir: string, objectKey: string): string {
  const normalized = path.normalize(objectKey).replace(/^(\.\.(\/|\\|$))+/, "");
  const resolved = path.resolve(baseDir, normalized);
  const resolvedBase = path.resolve(baseDir);
  if (!resolved.startsWith(resolvedBase + path.sep) && resolved !== resolvedBase) {
    throw new Error("Invalid object key traversal attempt");
  }
  return resolved;
}
