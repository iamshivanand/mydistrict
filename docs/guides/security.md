# MyDistrict — Security Engineering Guide

> Living engineering guide (`R4`). Maps OWASP API Top 10 & client risks directly to MyDistrict patterns. Last updated `2026-11-30`.

---

## 1. Backend Security Patterns (`services/api`)

1. **Error Handling (Express 4):**
   - Import `express-async-errors` at entrypoint (`services/api/src/index.ts`) so rejected async route handlers never crash or hang the process (`BUG-008`).
   - Map `ZodError` -> `400` (`ApiErrorResponse`), Prisma `P2002` -> `409`, `P2025` -> `404`, `P2023` -> `400`.
   - Never expose raw `err.message` or stack traces in `500` responses.
2. **Input Validation:**
   - Every body, query, and `:id` route param must pass `validate(schema, target)` using schemas from `@mydistrict/shared-types` (`BUG-011`).
3. **AuthN & AuthZ Isolation:**
   - **OTP:** Generate codes with `crypto.randomInt(100000, 1000000)`, enforce `MAX_OTP_ATTEMPTS` in `utils/otp.ts` and completion OTPs, and apply per-IP + per-phone Redis rate limits (`BUG-003`).
   - **User Status:** Block both `BLOCKED` and `SUSPENDED` accounts during `/auth/verify-otp` and `/auth/refresh` (`BUG-010`).
   - **Admin Token Boundary:** `requireAdmin` must check **both** `role in ["ADMIN", "SUPER_ADMIN"]` **and** `req.isAdminToken === true` (`BUG-004`). Enforce TOTP 2FA (`ADMIN_TOTP_REQUIRED`) per `ADR-003`/`Q-03`.
   - **Ownership (BOLA):** Verify `booking.consumerId === req.userId` on `/payments/razorpay/verify`, `/bookings/:id/completion-code`, and `/bookings/:id/review`; forbid self-booking and self-review (`BUG-002`, `BUG-012`).
4. **Public Data Redaction:**
   - Never return full Prisma `ProviderProfile` rows on `GET /api/v1/providers*`; use an explicit `select` allowlist matching `PublicProviderDTOSchema` and mask `lat`/`lng` to `null` when `showLocation === false` (`BUG-001`).
5. **KYC Uploads & Storage (`ADR-004`):**
   - Never allow `image/svg+xml` or trust `file.originalname` extensions (`BUG-009`); verify magic bytes against `image/jpeg`, `image/png`, `image/webp`, `application/pdf`.
   - Store KYC files privately in S3/MinIO (`STORAGE_DRIVER=s3`) and serve via 15-minute presigned URLs to authenticated admins only (`BUG-005`).
6. **Payments & Webhooks:**
   - Never fall back to `"mock"` secrets or `order_mock_` bypasses in production (`BUG-002`).
   - Verify `X-Razorpay-Signature` with `crypto.timingSafeEqual` over raw request bytes and enforce idempotency (`BUG-006`).
7. **Secrets & Containers:**
   - Fail-fast on boot in `NODE_ENV=production` if JWT or Razorpay secrets are missing (`S-07`).
   - Exclude `.env*`, `uploads/`, `pgdata/`, `coverage/`, `*.log` in `.dockerignore` (`BUG-007`) and run containers as non-root (`BUG-019`).

---

## 2. Client Security Patterns (`apps/web`, `apps/admin`, `apps/mobile`)

- **Web & Admin:** Migrate toward HttpOnly `SameSite` cookies (`credentials: "include"`, `ADR-003`) paired with strict `ALLOWED_ORIGINS` CORS and Next.js `headers()` (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) (`BUG-044`).
- **External Links:** Every `target="_blank"` link must include `rel="noopener noreferrer"` (`BUG-045`).
- **Dev Hints:** Never display hardcoded dev OTP (`123456`) or admin phone (`9999999999`) outside explicit dev/mock flags (`BUG-045`).
- **Mobile:** Store `accessToken` and `refreshToken` exclusively in `expo-secure-store` and require HTTPS API URLs in production EAS builds (`BUG-031`, `BUG-045`).
