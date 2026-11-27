import fs from "node:fs";
import path from "node:path";

function hasFirebaseServiceCredentials(): boolean {
  if (
    process.env.FIRESTORE_EMULATOR_HOST ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST ||
    process.env.K_SERVICE ||
    process.env.FUNCTION_TARGET ||
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON
  ) {
    return true;
  }
  const gac = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (gac && fs.existsSync(gac)) {
    return true;
  }
  const localSaCandidates = [
    path.resolve(process.cwd(), ".data/firebase-service-account.json"),
    path.resolve(process.cwd(), "../../.data/firebase-service-account.json"),
  ];
  return localSaCandidates.some((c) => fs.existsSync(c));
}

export type DataBackend = "pglite" | "postgres" | "firestore";
export type StorageDriver = "local" | "s3" | "firebase";

export interface AppEnv {
  nodeEnv: string;
  appUrl: string;
  databaseUrl: string;
  dataBackend: DataBackend;
  sessionSecret: string;
  tokenPepper: string;
  fieldEncryptionKey: string;
  storageDriver: StorageDriver;
  localStorageDir: string;
  firebaseProjectId: string;
  firebaseStorageBucket: string;
  logLevel: string;
}

function getWorkspaceRoot(): string {
  const cwd = process.cwd();
  if (cwd.endsWith(`${path.sep}apps${path.sep}web`)) {
    return path.resolve(cwd, "..", "..");
  }
  return cwd;
}

export function getEnv(): AppEnv {
  const nodeEnv = process.env.NODE_ENV || "development";
  const isProd = nodeEnv === "production";

  const sessionSecret = process.env.SESSION_SECRET || "";
  const tokenPepper = process.env.TOKEN_PEPPER || "";
  const fieldEncryptionKey = process.env.FIELD_ENCRYPTION_KEY || "";

  // On Vercel (serverless), we never throw at module-init / RSC render time for missing secrets.
  // Instead, routes that need real secrets will return 503 JSON; unauthenticated routes still work.
  const isVercelRuntime = Boolean(process.env.VERCEL);
  if (isProd && !isVercelRuntime) {
    if (sessionSecret.length < 32 || sessionSecret.includes("replace-with")) {
      throw new Error("SESSION_SECRET must be set to a strong 32+ char secret in production.");
    }
    if (tokenPepper.length < 32 || tokenPepper.includes("replace-with")) {
      throw new Error("TOKEN_PEPPER must be set to a strong 32+ char secret in production.");
    }
    if (fieldEncryptionKey.length < 32 || fieldEncryptionKey.includes("replace-with")) {
      throw new Error("FIELD_ENCRYPTION_KEY must be set to a strong 32+ char key in production.");
    }
  }

  const root = getWorkspaceRoot();
  const isVercel = Boolean(process.env.VERCEL);
  const rawLocalStorage =
    process.env.LOCAL_STORAGE_DIR ||
    (isVercel ? "/tmp/navateja-cranes/private-storage" : ".data/private-storage");
  const localStorageDir =
    isVercel && !path.isAbsolute(rawLocalStorage)
      ? "/tmp/navateja-cranes/private-storage"
      : path.isAbsolute(rawLocalStorage)
        ? rawLocalStorage
        : path.resolve(root, rawLocalStorage);

  const defaultPgLiteDir = isVercel
    ? "/tmp/navateja-cranes/pglite"
    : path.resolve(root, ".data/pglite");
  const defaultPgLitePath = `pglite://${defaultPgLiteDir}`;
  let databaseUrl = process.env.DATABASE_URL || defaultPgLitePath;
  if (
    isVercel &&
    databaseUrl.startsWith("pglite://") &&
    !databaseUrl.startsWith("pglite:///") &&
    databaseUrl !== "pglite://:memory:" &&
    !databaseUrl.startsWith("pglite://memory://")
  ) {
    databaseUrl = defaultPgLitePath;
  }

  let dataBackend: DataBackend = "pglite";
  if (process.env.DATA_BACKEND === "firestore") {
    dataBackend = "firestore";
  } else if (process.env.DATA_BACKEND === "postgres" || databaseUrl.startsWith("postgres")) {
    dataBackend = "postgres";
  } else if (
    !process.env.DATA_BACKEND &&
    process.env.NODE_ENV !== "test" &&
    hasFirebaseServiceCredentials() &&
    !process.env.DATABASE_URL
  ) {
    dataBackend = "firestore";
  }

  let storageDriver: StorageDriver = "local";
  if (process.env.STORAGE_DRIVER === "firebase") {
    storageDriver = "firebase";
  } else if (process.env.STORAGE_DRIVER === "s3") {
    storageDriver = "s3";
  } else if (dataBackend === "firestore" && !process.env.STORAGE_DRIVER) {
    storageDriver = "firebase";
  }

  const fallbackAppUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000";

  const configuredAppUrl = process.env.APP_URL?.trim();
  const isLocalhostUrl = Boolean(
    configuredAppUrl && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(configuredAppUrl)
  );
  const resolvedAppUrl = (
    !configuredAppUrl || (isVercel && isLocalhostUrl) ? fallbackAppUrl : configuredAppUrl
  ).replace(/\/+$/, "");

  return {
    nodeEnv,
    appUrl: resolvedAppUrl,
    databaseUrl,
    dataBackend,
    sessionSecret: sessionSecret || "dev-only-navateja-session-secret-change-in-production-32bytes",
    tokenPepper: tokenPepper || "dev-only-navateja-token-pepper-change-in-production-32bytes",
    fieldEncryptionKey:
      fieldEncryptionKey || "dev-only-navateja-field-encryption-key-change-in-prod-32",
    storageDriver,
    localStorageDir,
    firebaseProjectId:
      process.env.FIREBASE_PROJECT_ID ||
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
      "navateja-cranes-idverification",
    firebaseStorageBucket:
      process.env.FIREBASE_STORAGE_BUCKET ||
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
      "navateja-cranes-idverification.firebasestorage.app",
    logLevel: process.env.LOG_LEVEL || "info",
  };
}
