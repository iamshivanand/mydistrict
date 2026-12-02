# MyDistrict — Security Hardening Checklist

> Living document reconciled on `2026-11-30`. References: `REQUIREMENTS.md` §2–§4, `docs/BUG_QUEUE.md`, `docs/DECISIONS.md`.

---

## 🔴 Phase 1 — Critical (Before Real Data)

### S-01: KYC File Privacy (`BUG-005`)
**Risk**: ID proofs, selfies, address proofs served unauthenticated at `/uploads/kyc/*`, and `infra/docker-compose.yml:35` mounts `/app/uploads` while `infra/api.Dockerfile:11` sets `WORKDIR /app/services/api`.
**Fix**:
- [ ] Set `STORAGE_DRIVER=s3` (or `minio` for local Docker dev per `ADR-004`)
- [ ] Configure `S3_*` env vars
- [ ] Replace `services/api/src/middleware/upload.ts:23` `publicFileUrl()` -> generate signed GET URL (15-min expiry) or authenticated admin download route
- [ ] Admin portal: `GET /api/v1/admin/kyc/:fileId/signed-url` endpoint (replace `apps/admin/app/providers/page.tsx:29-31` unauthenticated links)
- [ ] Remove `app.use("/uploads", express.static(uploadDir))` (`services/api/src/index.ts:27-29`) in prod and align Docker volume mount
- [ ] Add bucket policy: deny public read; allow signed URLs only

**Validation**: `curl /uploads/kyc/<any-file>` -> 403/404 in prod

---

### S-02: Refresh Token Rotation & Revocation (`BUG-010`, `ADR-003`)
**Risk**: Long-lived refresh tokens (30d) never rotated; no revocation on logout/block/suspend; `SUSPENDED` users still pass `/verify-otp` & `/refresh`.
**Fix**:
- [ ] Add `RefreshToken` model (or Redis + DB token family store):
  ```prisma
  model RefreshToken {
    id        String   @id @default(cuid())
    userId    String
    tokenHash String
    expiresAt DateTime
    revokedAt DateTime?
    createdAt DateTime @default(now())
    @@index([userId])
  }
  ```
- [ ] On login: hash refresh token, store, return plaintext to client (or HttpOnly cookie for web/admin)
- [ ] On `/auth/refresh`: verify hash, revoke old, issue new pair (rotate); block `SUSPENDED` and `BLOCKED`
- [ ] On `/auth/logout` + block/suspend: revoke all user's refresh tokens
- [ ] Add cleanup job: delete expired/revoked tokens daily

**Validation**: Reuse old refresh token -> 401; suspend/block user -> refresh fails immediately

---

### S-03: Admin 2FA (`Q-03`)
**Risk**: Super-admin protected by single-factor OTP only.
**Fix**:
- [ ] `[ASSUMED]` TOTP (`otplib`) gated by `ADMIN_TOTP_REQUIRED` (`true` in prod)
- [ ] Add `totpSecret` / recovery codes to `User` model
- [ ] Admin login flow: OTP -> if admin role -> challenge 2FA -> issue `adminToken`
- [ ] Enforce 2FA for `ADMIN`/`SUPER_ADMIN` in `requireAdmin` middleware
- [ ] Recovery codes for TOTP

**Validation**: Admin login without 2FA when `ADMIN_TOTP_REQUIRED=true` -> 403

---

### S-04: Auth Endpoint Rate Limiting & OTP Brute-Force Protection (`BUG-003`)
**Risk**: Global in-memory `rateLimit({ windowMs: 60_000, max: 300 })` (`services/api/src/index.ts:22`) does not protect against OTP brute force; `verifyOtp` (`services/api/src/utils/otp.ts:20-32`) increments `attempts` without enforcing `MAX_OTP_ATTEMPTS`; `otp.ts:7` & `bookings.ts:8` use `Math.random()`.
**Fix**:
- [ ] Enforce `MAX_OTP_ATTEMPTS` (e.g., 5) in `verifyOtp` and `completionOtp`
- [ ] Replace `Math.random()` with `crypto.randomInt(100000, 1000000)`
- [ ] Per-IP limit: 3 req/min, 10 req/hr on `/auth/send-otp`
- [ ] Per-phone limit: 1 req/min, 3 req/hr on `/auth/send-otp`
- [ ] Per-IP limit: 5 req/min on `/auth/verify-otp`
- [ ] Use Redis-backed `express-rate-limit` store + `Retry-After` header

**Validation**: >5 wrong OTPs invalidated; burst requests -> 429 with `Retry-After`

---

### S-05: Razorpay Webhook Verification (`BUG-006`)
**Risk**: `services/api/src/routes/payments.ts:46-49` is an unverified stub returning `{ ok: true }`.
**Fix**:
- [ ] Require `RAZORPAY_WEBHOOK_SECRET` in env
- [ ] Verify `X-Razorpay-Signature` over raw request body using `crypto.timingSafeEqual`
- [ ] Handle `payment.captured`, `payment.failed`, `refund.processed`
- [ ] Idempotency: ignore duplicate `razorpay_payment_id` events

**Validation**: POST invalid signature -> 400; valid -> 200 + booking updated

---

### S-06: CORS Lockdown (`BUG-010`)
**Risk**: `services/api/src/index.ts:19` uses `cors({ origin: true, credentials: true })`, reflecting any `Origin`.
**Fix**:
- [ ] Define `ALLOWED_ORIGINS` env (comma-separated): `https://mydistrict.example,https://admin.mydistrict.example`
- [ ] Reject unlisted origins (allow non-browser requests with no `Origin` header only as needed for native mobile)

**Validation**: Request from `https://evil.com` -> CORS blocked

---

### S-07: Fail-Fast on Missing Prod Secrets (`BUG-010`)
**Risk**: `services/api/src/utils/jwt.ts:3-5` & `services/api/src/routes/payments.ts:35` use hardcoded dev fallback secrets (`"mock"`).
**Fix**:
- [ ] In `jwt.ts` and `index.ts`, throw on boot if `NODE_ENV === "production"` and any of `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ADMIN_SECRET`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` is missing.

**Validation**: Start API in prod without secrets -> crash on boot

---

### S-15: Public Provider KYC PII Redaction (`BUG-001`)
**Risk**: `services/api/src/routes/providers.ts:11-48` (`GET /providers` and `GET /providers/:id`) returns raw `ProviderProfile` rows leaking `idNumber`, `idFrontUrl`, `idBackUrl`, `addressProofUrl`, `selfieUrl`, `certificateUrls`, `bankUpiId`, `addressLine`, `rejectionReason`, `reviewedById`, plus `lat`/`lng` when `showLocation === false`.
**Fix**:
- [ ] Apply explicit Prisma `select` allowlist matching `@mydistrict/shared-types` `PublicProviderDTOSchema`
- [ ] Mask `lat`/`lng` to `null` whenever `showLocation === false` on both list and detail endpoints

**Validation**: `GET /api/v1/providers` and `GET /api/v1/providers/:id` contain zero KYC keys

---

### S-16: Razorpay `/verify` BOLA & Mock Bypass (`BUG-002`)
**Risk**: `services/api/src/routes/payments.ts:31-44` omits `booking.consumerId !== req.userId` check and skips signature check for `order_mock_` or `"mock"` fallback secret.
**Fix**:
- [ ] Enforce `booking.consumerId === req.userId` (403/404 otherwise)
- [ ] Forbid `order_mock_` bypass and `"mock"` fallback in production; use `crypto.timingSafeEqual`

**Validation**: Different user calling `/payments/razorpay/verify` -> 403/404; invalid signature -> 400

---

### S-17: `requireAdmin` Token Isolation (`BUG-004`)
**Risk**: `services/api/src/middleware/auth.ts:22-23,45` sets `req.isAdminToken = true` only for `adminToken`, but `requireAdmin` checks `role` only — allowing a consumer `accessToken` of an admin user to call `/api/v1/admin/*`.
**Fix**:
- [ ] Require `req.isAdminToken === true` in `requireAdmin`

**Validation**: Calling `/api/v1/admin/dashboard` with consumer `accessToken` -> 403

---

### S-18: Docker Context Secret Hygiene (`BUG-007`)
**Risk**: `.dockerignore:1-9` omits `.env`, `.env.local`, `uploads/`, `pgdata/`, `coverage/`, `*.log` while `infra/*.Dockerfile` runs `COPY . .`.
**Fix**:
- [ ] Exclude `.env*`, `uploads/`, `pgdata/`, `coverage/`, `*.log`, `.git/` in `.dockerignore` and use multi-stage non-root Dockerfiles (`BUG-019`)

---

## 🟠 Phase 2 — High (Before Launch)

### S-08: Price Final Validation (`BUG-011`, `Q-05`)
**Risk**: Provider can inflate `priceFinal` on booking completion (`services/api/src/routes/bookings.ts:82-90`).
**Fix**:
- [ ] Clamp/validate `priceFinal` within `[0, priceQuoted * 1.2]` (`[ASSUMED]` `Q-05`) and write `AuditLog` on change

### S-09: API Versioning Policy
- [x] Documented in `docs/api-versioning.md` (`/api/v1/` URL versioning, 3-month overlap, `Sunset` & `Link` headers)

### S-13 & S-21: Next.js CSP, Security Headers & Token Transport (`BUG-044`, `ADR-003`)
**Risk**: `apps/web` and `apps/admin` store JWTs in `localStorage` without CSP or security headers (`next.config.js`), and `apps/web/app/globals.css:1` loads external Google Fonts.
**Fix**:
- [ ] Migrate `globals.css` Google Fonts `@import` to `next/font/google` (`BUG-046`)
- [ ] Configure `headers()` in `apps/{web,admin}/next.config.js`: `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`
- [ ] Migrate `web`/`admin` auth transport toward HttpOnly SameSite cookies (`ADR-003`, `Q-04`)

### S-19: Express 4 Async Error Handling & Sanitized 500s (`BUG-008`)
**Risk**: Express `4.19.2` does not catch async route rejections, and `services/api/src/index.ts:40` returns `res.status(500).json({ error: err.message ?? "Internal error" })`, leaking internal/Prisma details.
**Fix**:
- [ ] Install/import `express-async-errors`, map Zod/Prisma (`P2002`, `P2025`, `P2023`) to 400/404/409, and return generic `"Internal server error"` on 500s

### S-20: Upload MIME & Magic-Byte Allowlist (`BUG-009`)
**Risk**: `services/api/src/middleware/upload.ts:11-20` allows `image/svg+xml` (XSS) and `application/javascript` and trusts `file.originalname` extension.
**Fix**:
- [ ] Restrict to explicit allowlist (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`), verify magic bytes, and derive safe extension from verified MIME type

---

## 🟡 Phase 3 — Medium (Post-Launch)

### S-11: Penetration Test
- [ ] Engage third-party for OWASP API Top 10 assessment; remediate critical/high within 30 days

### S-12: Per-User Rate Limits
- [ ] Redis token bucket per `userId` on booking create, review, KYC submit (`BUG-016`)

### S-14: Secrets Rotation
- [ ] Migrate secrets to Vault or AWS Secrets Manager; rotate JWT & Razorpay keys quarterly

---

## 📋 Security Audit Log

| Date | Auditor | Scope | Findings | Status |
|---|---|---|---|---|
| 2026-10-14 | Internal (AI) | Initial codebase review | 10 gaps (4 critical) | Superseded by 2026-11-30 audit |
| 2026-11-30 | Autonomous Multi-Agent Audit (Step 0 / M1) | Full monorepo (`packages/*`, `services/api`, `apps/*`, `infra/*`, `.dockerignore`) | 46 deduplicated bugs (`BUG-001`..`BUG-046` + `ENV-01`), including 7 Critical security/infra defects and 16 living-doc drift items | Tracked in `docs/BUG_QUEUE.md`; M1 contracts/docs fixed, M2/M3 remediation scheduled |

---

## 🛡️ Secure Coding Standards (Status Verified 2026-11-30)

| Rule | Target Control | Current Codebase Status |
|---|---|---|
| All inputs validated via Zod schemas | `services/api/src/middleware/validate.ts` + `@mydistrict/shared-types` | **Target Standard (Partially Enforced — `BUG-011`)**; 6+ routes omit `validate()`, M1 schemas ready for M2 wiring |
| No raw SQL / Prisma `$queryRawUnsafe` | Code review | Enforced (Prisma query builder only) |
| Secrets never in code / logs / images | `.gitignore`, `.dockerignore`, `dotenv` | **Needs Fix (`BUG-007`, `BUG-010`)**: `.dockerignore` leaks `.env`; `jwt.ts` has dev defaults |
| Error messages don't leak internals | `services/api/src/index.ts` sanitized error middleware | **FAILING (`BUG-008`)**: `index.ts:40` leaks `err.message` and lacks `express-async-errors` |
| Dependencies scanned | `npm audit` in CI | **NOT CONFIGURED (`BUG-017`)**: `.github/` workflows do not exist yet |
| Lockfile committed | `package-lock.json` in git | Enforced |

---

## 🚨 Incident Response (Draft)

1. **Detect**: Alert on 429 spikes, 5xx spikes, webhook failures, auth anomalies
2. **Contain**: Revoke refresh tokens, block IPs, disable webhook endpoint
3. **Investigate**: Audit logs (`/api/v1/admin/audit-logs`), DB forensics
4. **Notify**: Affected users (email/SMS), Razorpay if payment-related
5. **Recover**: Patch, rotate secrets, redeploy
6. **Postmortem**: Blameless, documented in `docs/postmortems/`

---

## ✅ Definition of Done (Security)

A feature is "secure" when:
- [ ] Input validation via shared Zod schema (`@mydistrict/shared-types`)
- [ ] AuthZ checked (role + ownership + `isAdminToken` for admin routes)
- [ ] Audit log entry written for admin/sensitive mutations
- [ ] No secrets or KYC PII in public responses (`PublicProviderDTO`)
- [ ] Rate limited appropriately
- [ ] Tested with malicious payloads (SQLi, XSS, BOLA, path traversal)
- [ ] Documented in this checklist
