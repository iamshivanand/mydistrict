# MyDistrict Services Marketplace — Requirements & Gap Tracker

> Living document reconciled on `2026-11-30` against the actual codebase. See `docs/BUG_QUEUE.md` for line-level defect tracking, `docs/DECISIONS.md` for ADRs, and `docs/QUESTIONS_AND_PROPOSALS.md` for `[ASSUMED]` product/infra defaults.

## 1. Functional Requirements

### Implemented / Partial (Core MVP)
| ID | Feature | Location | Status |
|---|---|---|---|
| F-01 | Multi-district support (District, Pincode models) | `services/api/prisma/schema.prisma:83-100` | Done (admin district/pincode UI pending M3) |
| F-02 | Service catalog (Category -> Service) with admin CRUD | `services/api/src/routes/catalog.ts`, `apps/admin/app/catalog/page.tsx` | **Partial (Hardening in M2/M3)** — `PATCH /services/:id` lacks `validate(...)` Zod middleware (`BUG-011`); `apps/admin` lacks service list/edit, district/pincode CRUD, and `icon`/`requiresLocation`/`requiresCertificate` fields (`BUG-037`, `BUG-041`) |
| F-03 | Provider KYC onboarding (OTP + ID front/back + address proof + selfie + certificates + consent) | `services/api/src/routes/providers.ts:51-114`, `apps/web/app/become-provider/page.tsx` | **Partial (Contract/AuthZ fixes in M1/M2/M3)** — `OnboardProviderSchema` preprocessed in M1 (`BUG-021`), but `apps/web` still omits `certificates` & `lat`/`lng` (`BUG-030`) and `providers.ts:112` overwrites `ADMIN`/`SUPER_ADMIN` role to `PROVIDER` (`BUG-012`) |
| F-04 | Admin approval queue (approve/reject/suspend + audit log) | `services/api/src/routes/admin.ts:16-51`, `apps/admin/app/providers/page.tsx` | Partial — Backend queue works; `apps/admin` fails to abort on `prompt()` Cancel (`BUG-027`) and lacks `/providers` status filter & `/audit-logs` page (`BUG-041`) |
| F-05 | Booking lifecycle (REQUESTED -> CONFIRMED -> IN_PROGRESS -> COMPLETED + completion OTP) | `services/api/src/routes/bookings.ts:11-96` | **Partial (Backend API exists; hardening & client provider ops pending)** — Uses `Math.random()`, unlimited `completionOtp` guesses, allows self-booking, lacks `$transaction` (`BUG-003`, `BUG-011`, `BUG-012`, `BUG-013`), and zero client UI exists for provider ops (`BUG-039`) |
| F-06 | Dual payment modes (Razorpay online + offline cash/UPI) | `services/api/src/routes/payments.ts`, `services/api/src/routes/bookings.ts:32` | **Partial (BOLA/webhook critical fixes M2; client Razorpay UI M3)** — `/verify` lacks `consumerId` BOLA check & bypasses HMAC with `order_mock_` (`BUG-002`); `/webhook` is unverified stub (`BUG-006`); `web`/`mobile` lack Razorpay checkout UI (`BUG-029`) |
| F-07 | Ratings & reviews (1–5, once per booking, aggregates) | `services/api/src/routes/bookings.ts:106-124` | Partial — Works in API; lacks `$transaction` (`BUG-013`), allows self-review (`BUG-012`), `apps/web` shows `"Rate Service"` on already-reviewed bookings (`BUG-035`) |
| F-08 | User blocking (consumer/provider) + audit trail | `services/api/src/routes/admin.ts:68-85` | Partial — Works in API; `SUSPENDED` users still pass `/verify-otp` & `/refresh` (`BUG-010`); `apps/admin` lacks search/filter and Cancel guard (`BUG-027`, `BUG-041`) |
| F-09 | Separate admin portal (own JWT, role-gated) | `apps/admin/`, `services/api/src/middleware/auth.ts:45` | **Partial (Admin token boundary fix M2; login fix M3)** — `requireAdmin` never verifies `req.isAdminToken === true` (`BUG-004`); `admin/app/login/page.tsx` stores `"undefined"` on non-admin login (`BUG-026`) |
| F-10 | Provider discovery with filters (district, service, rating, pincode) | `services/api/src/routes/providers.ts:11-48` | **Partial (Critical PII redaction M2; client search UX M3)** — `GET /providers*` leaks KYC PII & `lat`/`lng` (`BUG-001`); `apps/web` fires un-debounced requests without `AbortController` (`BUG-033`); `apps/mobile` lacks category filter & live `q` search (`BUG-040`) |
| F-11 | Provider pricing management | `services/api/src/routes/providers.ts:122-133` | **Backend only (UI missing — M3)** — API `PUT /me/pricing` lacks Zod validation (`BUG-011`); no UI in `apps/web` or `apps/mobile` (`BUG-039`) |
| F-12 | Consumer booking cancellation | `services/api/src/routes/bookings.ts:69-75` | **Backend only (UI missing — M3)** — API cancellation exists; no cancel button/UI in `apps/web` or `apps/mobile` (`BUG-039`) |

### Missing / Deferred
| ID | Feature | Notes |
|---|---|---|
| F-13 | **Provider location on map for consumers** | ProviderDetail shows link only; no embedded map component |
| F-14 | **Enforce `requiresLocation` per category** | Schema exists; onboarding UI doesn't enforce `lat`/`lng` when `requiresLocation=true` (`BUG-030`) |
| F-15 | **Razorpay webhook verification** | `services/api/src/routes/payments.ts:46` is TODO stub (`BUG-006`); need HMAC verification & idempotency |
| F-16 | **Push/SMS notifications** | `Notification` model exists (`schema.prisma:244`, missing `User` FK `BUG-014`); no BullMQ/Redis dispatch worker (`BUG-016`) |
| F-17 | **Provider availability slots** | Validated future `scheduledAt` for MVP (`[ASSUMED]` `Q-06`); weekly slot matrix deferred post-M5 |
| F-18 | **Multi-language (Hindi/English)** | Not in current MVP scope |
| F-19 | **Admin 2FA (TOTP/WebAuthn)** | Consumer auth remains phone-only OTP; admin auth currently OTP-only and requires TOTP 2FA per `S-03` (`Q-03`) |
| F-20 | **Price final validation** | Provider can set any `priceFinal` on completion (`S-08`, `BUG-011`, `Q-05`) |

---

## 2. Security Requirements (from Audit)

### Critical (Must fix before real data)
| ID | Issue | Fix |
|---|---|---|
| S-01 | KYC files served publicly at `/uploads/kyc/*` + Docker `/app/uploads` mount mismatch | Move to S3/MinIO signed GET URLs (15-min expiry); admin-only authenticated access (`BUG-005`, `ADR-004`) |
| S-02 | No refresh token rotation / revocation | Store refresh token hash in DB/Redis; rotate on `/auth/refresh`; revoke on logout/block/suspend (`BUG-010`, `ADR-003`) |
| S-03 | Admin portal lacks 2FA | Add TOTP (`otplib` `[ASSUMED]` `Q-03`) behind `ADMIN_TOTP_REQUIRED` for `ADMIN`/`SUPER_ADMIN` |
| S-04 | Auth rate limiting & OTP brute-force gaps | Global in-memory 300/min IP limiter exists (`index.ts:22`), but per-IP/per-phone auth limits (`/send-otp`, `/verify-otp`), Redis store, `crypto.randomInt`, and `MAX_OTP_ATTEMPTS` enforcement are missing (`BUG-003`) |
| S-05 | Razorpay webhook unverified | Verify `X-Razorpay-Signature` HMAC (`timingSafeEqual`) + idempotency + state updates (`BUG-006`) |
| S-06 | CORS `origin: true` allows any origin with credentials | Restrict via `ALLOWED_ORIGINS` allowlist (`BUG-010`) |
| S-15 | `GET /providers*` leaks KYC PII & masked coordinates (`BUG-001`) | Enforce strict Prisma `select` allowlist matching `PublicProviderDTO`; mask `lat`/`lng` to `null` when `showLocation === false` |
| S-16 | Razorpay `/verify` BOLA & `order_mock_` bypass (`BUG-002`) | Enforce `booking.consumerId === req.userId`; forbid mock bypass and `"mock"` fallback secret in production |
| S-17 | `requireAdmin` ignores `req.isAdminToken` (`BUG-004`) | Require `req.isAdminToken === true` in `requireAdmin` so consumer `accessToken` cannot invoke `/admin/*` |
| S-18 | `.dockerignore` leaks `.env`, `uploads/`, `pgdata/` (`BUG-007`) | Exclude `.env*`, `uploads/`, `pgdata/`, `coverage/`, `*.log` from Docker build context |

### High (Fix before launch)
| ID | Issue | Fix |
|---|---|---|
| S-07 | JWT secrets have dev defaults; fail fast in prod | Throw on boot when secrets missing in `NODE_ENV=production` (`BUG-010`) |
| S-08 | `priceFinal` not validated on completion | Clamp to `[0, priceQuoted * 1.2]` + `AuditLog` (`[ASSUMED]` `Q-05`, `BUG-011`) |
| S-09 | No API versioning deprecation strategy | Documented in `docs/api-versioning.md`; use `/api/v1/` consistently |
| S-10 | Password hashing unused (phone-only consumer auth) | Consumer auth remains phone-only OTP; admin portal requires TOTP 2FA (`S-03`) |
| S-13 | Security headers & CSP missing on Next.js apps (`BUG-044`) | Configure `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` in `apps/{web,admin}/next.config.js` |
| S-19 | Express 4 unhandled async rejections & raw 500 `err.message` leak (`BUG-008`) | Add `express-async-errors`, handle Prisma/Zod errors cleanly, and return sanitized 500 JSON |
| S-20 | SVG/script upload XSS & `originalname` extension trust (`BUG-009`) | Strict MIME + magic-byte allowlist (`jpeg`, `png`, `webp`, `pdf`) and safe generated filenames |
| S-21 | Client `localStorage` JWT exposure (`BUG-044`) | Migrate `web`/`admin` toward HttpOnly cookies + CSP (`ADR-003`, `Q-04`) |

### Medium (Post-launch hardening)
| ID | Issue | Fix |
|---|---|---|
| S-11 | OWASP API Top 10 penetration test | Schedule third-party assessment before full public launch |
| S-12 | Per-user rate limits (not just IP) | Redis-backed limits on booking/create, review, KYC submit (`BUG-016`) |
| S-14 | Secrets rotation (Vault / AWS Secrets Manager) | Automate quarterly JWT/Razorpay secret rotation |

---

## 3. Environment Variables Checklist

| Variable | Used in Code | Required for Prod | Notes |
|---|---|---|---|
| `DATABASE_URL` | ✅ | ✅ | Postgres 16 (**Caveat:** `infra/docker-compose.yml` exposes host port **`5433`**, whereas `.env.example` specifies `5432` — `BUG-018`) |
| `REDIS_URL` | ⚠️ Defined in `.env.example`/Compose, **not wired** (`BUG-016`) | ✅ | For `ioredis` rate-limiting, token revocation & BullMQ |
| `API_PORT` | ⚠️ Default `4000` (`index.ts:16`) | Optional | Express listen port |
| `ALLOWED_ORIGINS` | ❌ Not wired (`BUG-010`) | ✅ | Comma-separated origins for CORS allowlist (`S-06`) |
| `JWT_ACCESS_SECRET` | ✅ | ✅ | 32+ chars; must fail-fast in prod (`S-07`) |
| `JWT_REFRESH_SECRET` | ✅ | ✅ | 32+ chars; must fail-fast in prod (`S-07`) |
| `JWT_ADMIN_SECRET` | ✅ | ✅ | 32+ chars; must fail-fast in prod (`S-07`) |
| `ADMIN_TOTP_REQUIRED` | ❌ Planned (`Q-03`) | ✅ | Enables TOTP 2FA gate on admin login (`S-03`) |
| `OTP_MODE` | ✅ | ✅ | `mock` (dev only) or `prod` |
| `MSG91_AUTH_KEY` | ❌ Not wired | ✅ | Or Twilio/Firebase (`Q-01`) |
| `MSG91_TEMPLATE_ID` | ❌ Not wired | ✅ | |
| `RAZORPAY_KEY_ID` | ✅ (stub works without) | ✅ | |
| `RAZORPAY_KEY_SECRET` | ⚠️ Falls back to `"mock"` (`payments.ts:35`) | ✅ | **Security warning (`BUG-002`):** Must forbid `"mock"` fallback in prod |
| `RAZORPAY_WEBHOOK_SECRET` | ❌ Not used (`BUG-006`) | ✅ | Required for `X-Razorpay-Signature` HMAC check |
| `STORAGE_DRIVER` | ❌ Not wired (`BUG-005`) | ✅ | `local` or `s3` (`ADR-004`, `Q-02`) |
| `S3_ENDPOINT` | ❌ Not wired | If S3 | MinIO/R2/S3 |
| `S3_BUCKET` | ❌ Not wired | If S3 | `mydistrict-kyc` |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | ❌ Not wired | If S3 | |
| `S3_REGION` | ❌ Not wired | If S3 | `ap-south-1` |
| `NEXT_PUBLIC_API_URL` | ✅ | ✅ | `https://api.mydistrict.example/api/v1` |
| `NEXT_PUBLIC_API_FILES_URL` | ❌ Missing (`apps/admin/lib/api.ts:5` hardcodes `localhost:4000`, `BUG-028`) | ✅ | Needed for KYC preview URLs until S3 signed URLs ship |
| `EXPO_PUBLIC_API_URL` | ⚠️ `apps/mobile/src/api.ts:5` (`app.json` ignored `BUG-038`) | ✅ | HTTPS API base URL for mobile builds |

---

## 4. Hardening Roadmap

### Phase 1 — Foundation & Critical API/Infra Fixes (M1–M2)
- [x] M1: Contract-first `@mydistrict/shared-types` & `@mydistrict/api-client` (`F02`, `F03`)
- [ ] S-15 (`BUG-001`): Redact KYC PII & masked coordinates on `GET /providers*`
- [ ] S-16 (`BUG-002`): Razorpay `/verify` BOLA check + forbid prod mock bypass
- [ ] S-04 (`BUG-003`): Per-IP/phone OTP limits, `MAX_OTP_ATTEMPTS`, `crypto.randomInt`
- [ ] S-17 (`BUG-004`): Enforce `req.isAdminToken === true` in `requireAdmin`
- [ ] S-01 (`BUG-005`): KYC files -> S3/MinIO signed URLs + authenticated admin access
- [ ] S-05 (`BUG-006`): Razorpay webhook HMAC verification & idempotency
- [ ] S-18 (`BUG-007`): `.dockerignore` secret exclusion & non-root Dockerfiles
- [ ] S-02 / S-06 / S-07 (`BUG-010`): Refresh rotation/revocation, `SUSPENDED` block, CORS lockdown, prod fail-fast

### Phase 2 — High-Priority Hardening & Client Parity (M2–M3)
- [ ] S-19 / S-20 (`BUG-008`, `BUG-009`): `express-async-errors`, sanitized 500s, safe upload MIME/magic bytes
- [ ] S-03 (`Q-03`): Admin TOTP 2FA (`otplib`)
- [ ] S-08 (`BUG-011`, `Q-05`): `priceFinal` clamp (`±20%`) + `validate()` on all routes
- [ ] S-13 / S-21 (`BUG-044`): CSP & security headers on `apps/{web,admin}` + HttpOnly cookie migration (`ADR-003`)
- [ ] F-14 / F-15 / F-16 (`BUG-016`, `BUG-030`): BullMQ notification worker, Razorpay checkout UI, `requiresLocation` enforcement
- [ ] S-09: API versioning policy (`docs/api-versioning.md` created in M1)

### Phase 3 — Post-Launch
- [ ] S-11: Third-party OWASP API Top 10 penetration test
- [ ] S-12: Per-user Redis token-bucket rate limits
- [ ] S-14: Automated secrets rotation (Vault / AWS Secrets Manager)

---

## 5. Architecture & Open Decisions

- **Recorded ADRs:** See [`docs/DECISIONS.md`](./docs/DECISIONS.md) (`ADR-001` Polyglot Retention, `ADR-002` Shared Contracts & `ApiError`, `ADR-003` Token Refresh & Cookie/SecureStore Strategy, `ADR-004` KYC Object Storage & Redis/BullMQ).
- **Non-Blocking Questions & Proposals:** See [`docs/QUESTIONS_AND_PROPOSALS.md`](./docs/QUESTIONS_AND_PROPOSALS.md) (`Q-01`..`Q-07` with `[ASSUMED]` defaults; `P-01`..`P-05` ranked proposals; 0 P0 blockers).
