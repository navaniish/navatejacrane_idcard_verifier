# NAVATEJA CRANES — EV Driver ID Verification

## Build Specification for Web App and Android APK

**Project purpose:** Build a secure system for NAVATEJA CRANES to issue, manage, verify, and print EV Car Driver identification cards.

**Vendor:** NAVATEJA CRANES  
**Driver category:** EV CAR DRIVER  
**Work location:** SUNAPARALLA PALLE (V), JAMMALAMADUGU (M)  
**Brand direction:** Navy/black, safety yellow, and white. Do **not** use the JSW logo.

---

## 1. Products to Deliver

### A. Web application

1. Secure admin portal for authorised NAVATEJA CRANES personnel.
2. Public, mobile-friendly QR verification page.
3. Printable CR80 portrait driver ID card front and back as PDF.
4. Audit trail of administrative activity and public verification events.

### B. Android APK

An Android companion app for authorised admins. It should:

1. Use the same secured backend/API as the web application.
2. Allow admin login and logout.
3. Search and view driver records.
4. Create, edit, deactivate, or revoke drivers according to role permissions.
5. Capture/upload a driver photograph from camera or gallery.
6. Scan a printed QR code and open the public verification result.
7. Generate/download/share a driver’s ID-card PDF where permitted.
8. Work well on current Android devices; support Android 10+ at minimum.

The first release does not need offline record editing. If offline mode is added later, it must encrypt local data and synchronise safely.

---

## 2. Recommended Technology Stack

Use a maintainable monorepo so the website and APK share types, validation rules, and API documentation.

| Layer | Recommended choice |
| --- | --- |
| Admin/public web | Next.js (TypeScript) with responsive UI |
| Server/API | Next.js route handlers or a separate NestJS/Fastify TypeScript API |
| Database | PostgreSQL |
| ORM/migrations | Prisma |
| Authentication | Secure server-side session cookies or short-lived JWT + refresh-token rotation |
| Password hashing | Argon2id (preferred) or bcrypt with an appropriate cost factor |
| Validation | Zod schemas shared by web/API/app |
| File storage | Private S3-compatible object storage for photographs and generated PDFs |
| QR generation | Server-side QR package; QR contains verification URL only |
| PDF cards | HTML/CSS print template rendered with Playwright/Puppeteer, or a tested PDF library |
| Android app | React Native + Expo development build, or native Kotlin if required by the organisation |
| Android QR scanner | Expo Camera / ML Kit equivalent |
| Monitoring | Structured logs, error tracking, uptime monitoring |
| Deployment | Docker containers behind HTTPS reverse proxy or managed cloud platform |

Avoid storing files on the public web server filesystem in production.

---

## 3. Roles and Access Control

| Role | Permissions |
| --- | --- |
| `SUPER_ADMIN` | Manage admin users, all drivers, all records, audit logs, system settings |
| `ADMIN` | Create, edit, deactivate/revoke drivers; generate cards; view relevant audit logs |
| `VIEWER` | Search/view approved driver records and export cards if explicitly granted; cannot change records |

Implement role checks on the server for every protected API endpoint. Hiding a button in the interface is not sufficient access control.

---

## 4. Driver Record Requirements

### Required fields

- Full name
- Employee / ID number (unique)
- Driver number (default format `01`, `02`, but configurable)
- Photograph
- Blood group
- Mobile number
- Validity date
- Emergency contact name and number
- Status

### Optional fields

- Notes
- Issue date
- Department / assignment, if needed later

### Status values

- `ACTIVE`
- `EXPIRED` (calculated when validity date is in the past)
- `DEACTIVATED`
- `REVOKED`

Do not use production-looking personal information as seed data. Any supplied examples must be visibly labelled **DEMO DATA — NOT A REAL DRIVER**.

---

## 5. QR Verification Design

1. Create a cryptographically secure, random, opaque token for every driver card.
2. Store only a hash of that token in the database where practical; retain the original only long enough to create the QR image.
3. QR code content must be a verification URL such as:

   ```text
   https://verify.example.com/v/<opaque-token>
   ```

4. Never include employee number, mobile number, blood group, name, photo path, or other personal data inside QR text.
5. Allow QR rotation/regeneration. Rotating a QR invalidates the old token and logs the reason.
6. Public verification response must report only the minimal approved information:
   - Driver full name (or a privacy-reduced display name if policy later requires it)
   - Driver category: EV CAR DRIVER
   - Card/driver number
   - Validity date
   - Current verification state: **Valid**, **Expired**, or **Revoked / Inactive**
   - Photo only if approved by the organisation’s privacy policy
7. Never display mobile number, emergency contact, blood group, internal notes, employee/ID number, or audit history publicly.

### Public verification protection

- Rate-limit by IP and token route (for example, 30 requests/minute/IP with sensible burst handling).
- Return generic 404-style responses for missing/invalid/revoked tokens where policy requires reduced information disclosure.
- Record a privacy-safe verification audit event: token/card identifier, outcome, timestamp, IP hash/truncated address, user agent summary, and rate-limit decision. Do not store raw sensitive data unnecessarily.
- Add bot protection only if abuse is observed; do not make normal site-gate verification needlessly difficult.

---

## 6. Web Application Pages

### Public pages

1. **Verification page** — `GET /v/:token`
   - Optimised for mobile scanning.
   - Shows clear status colour and text: valid, expired, revoked, invalid.
   - Shows only the approved fields listed above.
   - Has loading, unavailable, invalid-link, and rate-limited states.

### Admin pages

1. **Login** — secure admin sign-in.
2. **Dashboard** — driver totals, active/expired/revoked counts, recently changed records, and quick actions.
3. **Drivers list** — search by name, employee/ID number, driver number, and status; filter and paginate.
4. **Create driver** — validated form and photo upload.
5. **Driver detail/edit** — editable fields, card preview, verification status, QR rotation, and change history.
6. **Card export** — individual front/back CR80 PDF download/print.
7. **Audit log** — filter by actor, action, target, date, and outcome.
8. **Admin users** — SUPER_ADMIN only.
9. **Settings** — company display information, driver-number configuration, card template version, and retention options.

Every page must have purposeful empty, loading, success, and error states.

---

## 7. CR80 ID Card Specification

### Card size and output

- CR80 portrait: **85.60 mm × 53.98 mm**.
- Export a printable PDF containing front and back at exact physical size.
- Use high-resolution photo and QR assets suitable for print.
- Include bleed/safe-area rules if the printing vendor needs them.

### Front of card

- NAVATEJA CRANES wordmark/text identity (no JSW logo)
- “EV CAR DRIVER” designation
- Driver photograph
- Full name
- Driver number
- Employee/ID number (card-only; not public verification)
- Blood group
- Validity date
- Safety-yellow visual accents on navy/black and white layout

### Back of card

- QR code with short verification instruction
- Work location: SUNAPARALLA PALLE (V), JAMMALAMADUGU (M)
- Emergency contact only if business policy permits it on a physical card
- Exactly three concise Terms & Conditions, for example:
  1. This card is issued to the named NAVATEJA CRANES EV Car Driver and remains company property.
  2. Carry this card while on duty and present it when requested by authorised personnel.
  3. Lost, damaged, expired, or revoked cards are invalid and must be reported immediately.

Do not fabricate signatures, seals, or any verification values. Reserve an editable placeholder region only if the business later supplies authorised artwork.

---

## 8. Database Schema (Initial)

Implement migrations for at least these tables:

### `users`

- `id` UUID primary key
- `email` unique, normalized
- `password_hash`
- `role` enum
- `is_active`
- `last_login_at`
- `created_at`, `updated_at`

### `drivers`

- `id` UUID primary key
- `full_name`
- `employee_number` unique
- `driver_number`
- `category` (default `EV CAR DRIVER`)
- `photo_object_key` (private object-storage key, not a public URL)
- `blood_group`
- `mobile_number_encrypted` or protected field
- `valid_until`
- `emergency_contact_name_encrypted`
- `emergency_contact_phone_encrypted`
- `status`
- `notes_encrypted` nullable
- `issued_at` nullable
- `deactivated_at` nullable
- `revoked_at` nullable
- `created_by`, `updated_by`
- `created_at`, `updated_at`

### `verification_tokens`

- `id` UUID primary key
- `driver_id` foreign key
- `token_hash` unique
- `token_prefix` for safe support lookup only
- `is_active`
- `issued_at`, `revoked_at`, `expires_at` nullable
- `rotated_from_token_id` nullable

### `audit_logs`

- `id` UUID primary key
- `actor_user_id` nullable for public events
- `action` enum/string
- `target_type`, `target_id`
- `before_state` JSONB, redacted/minimised
- `after_state` JSONB, redacted/minimised
- `request_id`, `ip_hash`, `user_agent_summary`
- `created_at`

### `verification_events`

- `id` UUID primary key
- `verification_token_id` nullable
- `result` (`VALID`, `EXPIRED`, `REVOKED`, `INVALID`, `RATE_LIMITED`)
- `ip_hash`
- `user_agent_summary`
- `created_at`

Encrypt sensitive personal fields at rest using a managed key system where available. Apply least-privilege database access and backups encryption.

---

## 9. API Outline

All admin routes require authentication and server-side role authorization.

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Admin login |
| `POST` | `/api/auth/logout` | End session |
| `GET` | `/api/drivers` | Search/list drivers |
| `POST` | `/api/drivers` | Create driver |
| `GET` | `/api/drivers/:id` | Driver detail |
| `PATCH` | `/api/drivers/:id` | Update driver |
| `POST` | `/api/drivers/:id/deactivate` | Deactivate driver |
| `POST` | `/api/drivers/:id/revoke` | Revoke driver/card |
| `POST` | `/api/drivers/:id/qr/rotate` | Rotate verification token |
| `POST` | `/api/drivers/:id/photo-upload-url` | Create limited upload URL |
| `GET` | `/api/drivers/:id/card.pdf` | Generate/download protected card PDF |
| `GET` | `/api/audit-logs` | Audit-log search (authorised roles only) |
| `GET` | `/v/:token` | Public verification page |

Use a consistent error body, request IDs, pagination, strict validation, and no-cache headers for sensitive admin responses.

---

## 10. Security and Privacy Acceptance Criteria

- Passwords are hashed with Argon2id or bcrypt; never stored or logged in plaintext.
- Admin session cookies are `HttpOnly`, `Secure`, `SameSite=Lax` or stricter, and have expiration/rotation policy.
- Login has rate limiting, generic credential errors, and optional MFA-ready design.
- Public verification is rate limited.
- Role authorization is tested server-side.
- All user-provided data is validated, size-limited, and output safely encoded.
- Photo uploads permit only validated image formats, strip dangerous metadata where feasible, enforce size limits, and are stored privately.
- Admin photo delivery uses signed, short-lived URLs or authenticated streaming.
- Do not expose private storage object keys or sensitive fields in APIs or logs.
- Application is HTTPS-ready: enforce HTTPS in production, set HSTS after validation, and configure trusted proxy headers correctly.
- Configure CORS narrowly; include CSRF protection for cookie-based mutations.
- Database and object-store credentials are secrets, never committed.
- Audit records are append-only at the application level and access-controlled.
- Include a retention policy for photos, old tokens, sessions, and audit/verification events.
- Use dependency scanning, automated backups, restore testing, and regular patching.

---

## 11. Environment Variables

Create `.env.example` only; never commit actual secrets.

```dotenv
NODE_ENV=development
APP_URL=http://localhost:3000
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/navateja_driver_ids

SESSION_SECRET=replace-with-a-long-random-secret
TOKEN_PEPPER=replace-with-a-separate-long-random-secret
FIELD_ENCRYPTION_KEY=replace-with-a-managed-or-32-byte-key

S3_ENDPOINT=
S3_REGION=
S3_BUCKET=navateja-driver-private
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=

RATE_LIMIT_REDIS_URL=
LOG_LEVEL=info
```

Production secrets must be stored in the deployment platform’s secret manager or a dedicated vault.

---

## 12. Seed Data

Provide a development-only seed script that creates:

- One clearly named demo administrator, with credentials supplied only through environment variables or setup output.
- One or more records labelled `DEMO DATA — NOT A REAL DRIVER`.
- Generated demo-only tokens/QR codes.

The seed script must not run automatically in production.

---

## 13. Testing Requirements

### Automated tests

- Unit tests: validation, status calculation, token generation/hashing, role checks.
- Integration tests: login, driver CRUD, deactivate/revoke, QR rotation, public verification, and rate-limit responses.
- End-to-end tests: create a demo driver, issue a QR, scan/open verification route, generate card PDF.
- Security regression tests: unauthorised admin APIs, sensitive field leakage, expired/revoked token behaviour, file-upload validation.

### Manual checks

- Check card output on physical CR80 printing workflow.
- Test verification page across Android Chrome and iPhone Safari.
- Test Android APK on at least one low/mid-range and one current device.
- Test camera permissions, QR scanning, upload failures, slow connections, and logout/session expiry.

---

## 14. Deployment Plan

1. Provision PostgreSQL, private object storage, Redis/rate-limit service, and secret manager.
2. Configure a production domain, for example `verify.<approved-domain>`.
3. Configure DNS and valid TLS certificate.
4. Set all production environment variables through the platform’s secret manager.
5. Run database migrations in a controlled deployment step.
6. Create the first SUPER_ADMIN securely; remove/bootstrap credentials immediately after use.
7. Build and deploy web/API containers.
8. Confirm HTTPS enforcement, security headers, logs, backups, and health checks.
9. Generate the Android release build with the production API base URL.
10. Sign the APK/AAB with an organisation-controlled Android signing key; keep the key in secure storage.
11. Distribute the APK through managed enterprise distribution or Google Play as approved.

### Release checklist

- [ ] No real data in seed/demo content
- [ ] No JSW logo or unauthorised brand assets
- [ ] Private images are not publicly listable
- [ ] QR has opaque random token only
- [ ] Public page excludes emergency contact and mobile number
- [ ] Active, expired, deactivated, and revoked states verified
- [ ] Card PDF size and QR scan verified after print
- [ ] Audit log captures required actions
- [ ] Backups and restore process tested
- [ ] Android signing and release configuration documented

---

## 15. Suggested Repository Layout

```text
navateja-driver-id/
├── apps/
│   ├── web/                 # Next.js admin + public verification site
│   └── mobile/              # Android app (React Native/Expo)
├── packages/
│   ├── api-contract/        # Shared API types and schemas
│   ├── validation/          # Shared Zod validation
│   ├── ui/                  # Shared visual tokens/components where appropriate
│   └── card-template/       # CR80 card rendering components/assets
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── infra/
│   ├── Dockerfile
│   ├── docker-compose.dev.yml
│   └── deployment-notes.md
├── docs/
│   ├── API.md
│   ├── SECURITY.md
│   ├── PRIVACY.md
│   └── RUNBOOK.md
├── .env.example
└── README.md
```

---

## 16. Definition of Done

The project is complete when an authorised admin can securely create a clearly labelled demo driver, upload a photo, generate a non-guessable QR, print a CR80 front/back PDF, and have a phone open a mobile-friendly public page that correctly reports the card’s valid/expired/revoked status without exposing sensitive data. The same essential workflow must be usable in the Android APK, all actions must be auditable, and setup/deployment documentation must enable a technical team to operate it safely.
