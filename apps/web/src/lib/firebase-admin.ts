import fs from "node:fs";
import path from "node:path";
import { applicationDefault, cert, getApps, initializeApp, type App, type ServiceAccount } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getStorage, type Storage } from "firebase-admin/storage";

const FIREBASE_PROJECT_ID =
  process.env.FIREBASE_PROJECT_ID ||
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
  "navateja-cranes-idverification";

const FIREBASE_STORAGE_BUCKET =
  process.env.FIREBASE_STORAGE_BUCKET ||
  process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
  "navateja-cranes-idverification.firebasestorage.app";

function resolveServiceAccount(): ServiceAccount | null {
  const inline = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (inline) {
    const raw = inline.trim().startsWith("{")
      ? inline
      : Buffer.from(inline, "base64").toString("utf8");
    return JSON.parse(raw) as ServiceAccount;
  }

  const gac = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (gac && fs.existsSync(gac)) {
    return JSON.parse(fs.readFileSync(gac, "utf8")) as ServiceAccount;
  }

  const localSaCandidates = [
    path.resolve(process.cwd(), ".data/firebase-service-account.json"),
    path.resolve(process.cwd(), "../../.data/firebase-service-account.json"),
  ];
  for (const candidate of localSaCandidates) {
    if (fs.existsSync(candidate)) {
      return JSON.parse(fs.readFileSync(candidate, "utf8")) as ServiceAccount;
    }
  }
  return null;
}

export function hasFirebaseServiceCredentials(): boolean {
  return Boolean(
    process.env.FIRESTORE_EMULATOR_HOST ||
      process.env.FIREBASE_AUTH_EMULATOR_HOST ||
      process.env.K_SERVICE ||
      process.env.FUNCTION_TARGET ||
      resolveServiceAccount()
  );
}

export function getFirebaseAdminApp(): App {
  if (getApps().length > 0) {
    return getApps()[0]!;
  }

  const sa = resolveServiceAccount();
  if (sa) {
    return initializeApp({
      credential: cert(sa),
      projectId: FIREBASE_PROJECT_ID,
      storageBucket: FIREBASE_STORAGE_BUCKET,
    });
  }

  // In Cloud Run / Firebase App Hosting / Emulator, ADC or projectId works directly
  if (
    process.env.FIRESTORE_EMULATOR_HOST ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST ||
    process.env.K_SERVICE ||
    process.env.GOOGLE_CLOUD_PROJECT
  ) {
    return initializeApp({
      credential: applicationDefault(),
      projectId: FIREBASE_PROJECT_ID,
      storageBucket: FIREBASE_STORAGE_BUCKET,
    });
  }

  // No credentials available — throw a clear error so callers can return 503 JSON
  throw new Error(
    "Firebase Admin credentials not configured. Set FIREBASE_SERVICE_ACCOUNT_JSON on Vercel (Project Settings → Environment Variables)."
  );
}

export function getFirebaseAdminServices(): {
  app: App;
  auth: Auth;
  firestore: Firestore;
  storage: Storage;
  storageBucketName: string;
} {
  const app = getFirebaseAdminApp();
  return {
    app,
    auth: getAuth(app),
    firestore: getFirestore(app),
    storage: getStorage(app),
    storageBucketName: FIREBASE_STORAGE_BUCKET,
  };
}
