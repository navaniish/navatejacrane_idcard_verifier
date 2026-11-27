# API Documentation — NAVATEJA CRANES EV Driver ID

All protected endpoints enforce authentication (`navateja_session` HttpOnly cookie for Web, or `Authorization: Bearer <accessToken>` for Android) and server-side RBAC (`ADMIN` role only). Every admin response sends `Cache-Control: no-store, private` and `X-Request-Id`.

## Error Body Format
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable error",
    "requestId": "uuid"
  }
}
```

## Endpoints
| Method | Route | Roles | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Service & database health check |
| `POST` | `/api/auth/login` | Public (rate limited) | Web cookie session or Android access+refresh token login |
| `POST` | `/api/auth/refresh` | Android Refresh Token | Rotate Android access & refresh tokens |
| `POST` | `/api/auth/logout` | Authenticated | Revoke session and clear cookie |
| `GET` | `/api/auth/me` | Authenticated | Return active authenticated user |
| `GET` | `/api/dashboard` | `ADMIN` | Totals, recent audit log entries, recent verification events |
| `GET` | `/api/drivers` | `ADMIN` | Search/filter/paginate drivers |
| `POST` | `/api/drivers` | `ADMIN` | Create driver, encrypt sensitive fields, issue QR token |
| `GET` | `/api/drivers/:id` | `ADMIN` | Full decrypted driver detail for admin portal |
| `PATCH` | `/api/drivers/:id` | `ADMIN` | Update driver details or reactivate |
| `POST` | `/api/drivers/:id/deactivate` | `ADMIN` | Deactivate driver with audit reason |
| `POST` | `/api/drivers/:id/revoke` | `ADMIN` | Revoke driver card with audit reason |
| `POST` | `/api/drivers/:id/qr/rotate` | `ADMIN` | Invalidate old token and issue new opaque QR token |
| `POST` | `/api/drivers/:id/photo-upload-url` | `ADMIN` | Issue upload policy metadata and target endpoint |
| `POST` | `/api/drivers/:id/photo` | `ADMIN` | Validate JPEG/PNG/WebP magic bytes, strip EXIF, store privately |
| `GET` | `/api/drivers/:id/photo` | `ADMIN` | Authenticated streaming of private driver photograph |
| `GET` | `/api/drivers/:id/card.pdf` | `ADMIN` | Render CR80 portrait (`53.98mm × 85.60mm`) Front/Back PDF (`?bleed=1&download=1`) |
| `GET` | `/api/audit-logs` | `ADMIN` | Filterable append-only audit log query |
| `GET`/`POST` | `/api/admin-users` | `ADMIN` | List and create admin accounts |
| `PATCH` | `/api/admin-users/:id` | `ADMIN` | Update profile, active state, or password |
| `GET`/`PATCH` | `/api/settings` | `ADMIN` | Company display, driver numbering, privacy & retention policy |
| `GET` | `/api/verify/:token` | Public (30 req/min/IP) | Public verification JSON (minimal approved fields only) |
| `GET` | `/v/:token` | Public (30 req/min/IP) | Mobile-friendly public verification page |
