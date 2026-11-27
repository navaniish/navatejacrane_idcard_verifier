# Security Architecture

- **Password & Identity Authentication:**
  - Local/PostgreSQL sessions verify passwords hashed with `bcryptjs` (cost factor 12).
  - Firebase Authentication mode signs users in with Firebase Auth (`signInWithEmailAndPassword` / Auth REST) and exchanges the verified Firebase ID token via `POST /api/auth/firebase` (`firebase-admin` `verifyIdToken`), enforcing the `ADMIN` role and syncing Firebase custom `role` claims when Admin credentials are configured.
- **Session & Token Design:**
  - Web sessions use `HttpOnly`, `SameSite=Lax`, and `Secure` (in production) cookies backed by HMAC-SHA256 hashed tokens in the `sessions` table / Firestore `sessions` collection.
  - Android companion clients use short-lived Bearer access tokens paired with rotating refresh tokens stored in Android Keystore (`expo-secure-store`).
  - Mutation endpoints check same-origin headers (`Origin` / `Referer` / `Sec-Fetch-Site`) for cookie requests.
- **Firebase Rules Defense-in-Depth (`firestore.rules` & `storage.rules`):**
  - `firestore.rules` denies client `list` everywhere, denies all client reads/writes on `drivers`, `verification_tokens`, `sessions`, `audit_logs`, and `verification_events`, and allows only authenticated self or active `ADMIN` `get` on `users/{userId}` plus authenticated active `ADMIN` `get` on `system_settings/{settingId}`.
  - `storage.rules` denies all direct client Cloud Storage access (`allow read, write: if false;`); EXIF-stripped driver photos are written and served exclusively via authenticated Next.js API routes using Firebase Admin SDK.
- **Opaque QR Tokens:** Each driver card receives a 192-bit random base64url token (`generateOpaqueToken(24)`). Lookup uses HMAC-SHA256 with `TOKEN_PEPPER`; authorized PDF re-printing decrypts `token_encrypted` (AES-256-GCM via `FIELD_ENCRYPTION_KEY`) strictly server-side.
- **Field Encryption at Rest:** `mobile_number_encrypted`, `emergency_contact_name_encrypted`, `emergency_contact_phone_encrypted`, and `notes_encrypted` are encrypted with AES-256-GCM before persisting in either SQL or Firestore.
- **Private Media Hygiene:** Uploaded photographs are verified via `sharp` image decoding (JPEG/PNG/WebP only, <= 5 MB), auto-oriented, resized, and re-encoded without EXIF/GPS metadata into private storage (`.data/private-storage`, S3, or Firebase Cloud Storage) outside `public/`.
- **Rate Limiting & Audit Trail:** Login and `/v/:token` + `/api/verify/:token` are rate-limited; administrative actions write append-only records to `audit_logs` with sensitive keys redacted.
