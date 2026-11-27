# Deployment Notes

1. Provision PostgreSQL 16+, private S3-compatible object storage, Redis (for multi-instance rate limiting), and a platform secret manager.
2. Point `verify.<approved-domain>` to an HTTPS reverse proxy with valid TLS certificates and trusted `X-Forwarded-For` / `X-Forwarded-Host` headers.
3. Inject `DATABASE_URL`, `SESSION_SECRET`, `TOKEN_PEPPER`, `FIELD_ENCRYPTION_KEY`, and S3 credentials via the secret manager. Never commit `.env` or production keys.
4. Run database migrations using `prisma/migrations/0001_init/migration.sql` (`npm run db:migrate`).
5. Bootstrap the first `SUPER_ADMIN` securely via environment-supplied setup credentials and clear bootstrap secrets immediately after creation.
6. Verify `GET /api/health` returns `{ ok: true }`, verify HSTS and security headers, and confirm private photo buckets have public listing disabled.
7. For Android APK release builds, set `EXPO_PUBLIC_API_BASE_URL=https://verify.<approved-domain>`, configure an organisation-held Android signing keystore (`eas.json` / Gradle signing config), and distribute via managed enterprise MDM or approved store track.
