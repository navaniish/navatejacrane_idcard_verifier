# NAVATEJA CRANES — EV Driver ID Verification System

White-background web portal, public QR verification page, printable **CR80 portrait (`53.98 mm × 85.60 mm`)** front/back PDF generator, and Android companion app (`apps/mobile`) built from [ID.MD](./ID.MD) and the verified NavaTeja Cranes logo sheet.

## Key Features
- **White-Background Brand Identity:** Pure `#FFFFFF` surfaces with Industrial Charcoal (`#1F2937`), Safety Yellow (`#FFC107`), Steel Blue (`#0B4A6F`), and Light Gray (`#E5E7EB`) tokens plus official transparent-background logo cutouts in `assets/brand/` and `apps/web/public/brand/`.
- **Flexible Backend (Firebase + PostgreSQL/PGlite):** Supports Cloud Firestore + Firebase Auth + Firebase Cloud Storage (`navateja-cranes-idverification`) via `DATA_BACKEND=firestore` and `STORAGE_DRIVER=firebase`, alongside zero-config local PGlite or PostgreSQL.
- **Admin Portal:** Server-enforced single `ADMIN` role across all administrative routes, encrypted PII fields (AES-256-GCM), private photo storage with EXIF stripping, branded white-background 404 page, and append-only audit logs.
- **Public Mobile QR Verification (`/v/:token`):** Minimal-disclosure verification showing Valid / Expired / Revoked / Invalid states without leaking private employee numbers, mobile numbers, blood group, emergency contacts, or notes.
- **CR80 Portrait PDF Export (`/api/drivers/:id/card.pdf`):** Exact `53.98 mm × 85.60 mm` front and back PDF (plus optional `?bleed=1` 2 mm bleed & crop marks).
- **Android 10+ Companion App (`apps/mobile`):** Expo React Native app sharing `@navateja/validation`, `@navateja/api-contract`, and `@navateja/ui` with QR camera scanning, camera/gallery photo upload, `google-services.json` Firebase config, and CR80 PDF download/share.

## Quick Start
```bash
cp .env.example .env
npm install
BOOTSTRAP_ADMIN_EMAIL="admin@company.com" BOOTSTRAP_ADMIN_PASSWORD="<strong-password>" npm run db:seed
npm run dev
```

For Firebase deployment, local emulator usage, and Service Account setup, see [docs/RUNBOOK.md](./docs/RUNBOOK.md).

## Testing & Verification
```bash
npm run typecheck
npm test
```

See [docs/VERIFICATION.md](./docs/VERIFICATION.md) for the full `ID.MD` and Logo Sheet verification report.
# navatejacrane_idcard_verifier
