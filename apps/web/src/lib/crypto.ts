import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { getEnv } from "./env";

const BCRYPT_ROUNDS = 12;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  if (!password || !passwordHash) return false;
  return bcrypt.compare(password, passwordHash);
}

export function generateOpaqueToken(bytes: number = 24): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function hashVerificationToken(token: string): string {
  const { tokenPepper } = getEnv();
  return crypto.createHmac("sha256", tokenPepper).update(token).digest("hex");
}

export function getTokenPrefix(token: string): string {
  return token.slice(0, 8);
}

export function hashSessionToken(token: string): string {
  const { sessionSecret } = getEnv();
  return crypto.createHmac("sha256", sessionSecret).update(token).digest("hex");
}

function getEncryptionKeyBytes(): Buffer {
  const { fieldEncryptionKey } = getEnv();
  if (/^[0-9a-fA-F]{64}$/.test(fieldEncryptionKey)) {
    return Buffer.from(fieldEncryptionKey, "hex");
  }
  return crypto.createHash("sha256").update(fieldEncryptionKey).digest();
}

export function encryptField(plaintext: string): string {
  const key = getEncryptionKeyBytes();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptField(payload: string): string {
  if (!payload) return "";
  if (!payload.startsWith("v1:")) {
    return payload;
  }
  const parts = payload.split(":");
  if (parts.length !== 4) {
    throw new Error("Malformed encrypted field payload");
  }
  const [, ivB64, tagB64, dataB64] = parts;
  const key = getEncryptionKeyBytes();
  const iv = Buffer.from(ivB64!, "base64url");
  const tag = Buffer.from(tagB64!, "base64url");
  const data = Buffer.from(dataB64!, "base64url");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString("utf8");
}

export function hashIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  const { tokenPepper } = getEnv();
  return crypto.createHmac("sha256", tokenPepper).update(ip).digest("hex").slice(0, 20);
}

export function summarizeUserAgent(ua: string | null | undefined): string | null {
  if (!ua) return null;
  const cleaned = ua.replace(/[\r\n\t]+/g, " ").trim();
  return cleaned.slice(0, 120);
}

const REDACTED_KEYS = new Set([
  "password",
  "passwordHash",
  "mobileNumber",
  "mobileNumberEncrypted",
  "emergencyContactPhone",
  "emergencyContactPhoneEncrypted",
  "emergencyContactName",
  "emergencyContactNameEncrypted",
  "notes",
  "notesEncrypted",
  "token",
  "rawToken",
  "tokenEncrypted",
  "accessToken",
  "refreshToken",
]);

export function redactAuditState(
  state: Record<string, unknown> | null | undefined
): Record<string, unknown> | null {
  if (!state) return null;
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(state)) {
    if (REDACTED_KEYS.has(key)) {
      clean[key] = "[REDACTED]";
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      clean[key] = redactAuditState(value as Record<string, unknown>);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}
