# Operations Runbook

## Local Development (Zero-External-DB Mode)
1. Copy `.env.example` to `.env` (defaults to `DATA_BACKEND=pglite` embedded PostgreSQL at `pglite://.data/pglite` and `.data/private-storage`).
2. Install packages: `npm install`
3. Bootstrap the initial `ADMIN` account (no mock driver records are seeded):
   `BOOTSTRAP_ADMIN_EMAIL="you@company.com" BOOTSTRAP_ADMIN_PASSWORD="<strong-password>" npm run db:seed`
4. Start web server: `npm run dev` (opens on `http://localhost:3000`).

## Firebase Backend Mode (`navateja-cranes-idverification`)
1. Deploy Firebase Security Rules, Firestore composite indexes, Authentication provider config, and Storage rules:
   - Rules & indexes: `npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes --project navateja-cranes-idverification`
   - Auth config: `npx -y firebase-tools@latest deploy --only auth --project navateja-cranes-idverification`
   - Storage rules: `npx -y firebase-tools@latest deploy --only storage --project navateja-cranes-idverification`
2. Enable Firestore + Firebase Cloud Storage in `.env` (or App Hosting / Cloud Run environment variables):
   - `DATA_BACKEND=firestore`
   - `STORAGE_DRIVER=firebase`
   - `FIREBASE_PROJECT_ID=navateja-cranes-idverification`
   - `FIREBASE_STORAGE_BUCKET=navateja-cranes-idverification.firebasestorage.app`
3. Server credentials:
   - In Cloud Run / Firebase App Hosting, Application Default Credentials (ADC) are used automatically.
   - From a local workstation, download a Firebase Admin SDK Service Account JSON key from Firebase Console and supply it via `GOOGLE_APPLICATION_CREDENTIALS=/absolute/path/to/service-account.json` (gitignored), `FIREBASE_SERVICE_ACCOUNT_JSON`, or `.data/firebase-service-account.json`.
   - Alternatively, use the Firebase Local Emulator Suite for offline integration testing:
     `npx -y firebase-tools@latest emulators:start` with `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`, `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`, `FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199`, and `NEXT_PUBLIC_USE_FIREBASE_EMULATORS=true`.

## Production PostgreSQL Setup
1. Provision PostgreSQL and set `DATA_BACKEND=postgres` and `DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/navateja_driver_ids`.
2. Run migrations: `npm run db:migrate` and `npm run db:generate`.
3. Create the initial `ADMIN` user using environment credentials and immediately unset bootstrap variables.

## Backup, Restore & Retention
- When running PostgreSQL, back up nightly (`pg_dump --format=custom`) and encrypt backups at rest. When running Firestore, enable scheduled Firestore exports to a restricted GCS bucket.
- Back up the private object store (`FIREBASE_STORAGE_BUCKET`, `S3_BUCKET`, or `.data/private-storage`).
- Test restore quarterly into a staging instance and verify CR80 card PDF generation and `/v/:token` scanning.
- Retention defaults configured in `/settings`: `auditRetentionDays=365`, `verificationEventRetentionDays=180`, `revokedTokenRetentionDays=365`.

## Android Companion Signing & Release
- `apps/mobile/google-services.json` is wired to Firebase Android app `com.navatejacranes.driverid`.
- Configure `EXPO_PUBLIC_API_BASE_URL` to the production HTTPS URL.
- Build release AAB/APK with Android 10+ (`minSdkVersion: 29`) signed using an organisation-controlled keystore stored in a secure vault.
