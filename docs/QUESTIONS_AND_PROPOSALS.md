# MyDistrict — Questions & Proactive Proposals (R3 Co-Pilot Output)

> Updated `2026-11-30`. Synchronized with [`docs/QUESTIONS.md`](./QUESTIONS.md) and [`docs/PROPOSALS.md`](./PROPOSALS.md).
> Per **R3**: Only irreversible architectural/product/cost choices pause work (**P0**). All P1/P2 items proceed with reversible defaults tagged `[ASSUMED]` until the user overrides.

---

## 1. P0 Blockers (Pause Affected Task Only)

- **None (0 P0 blockers).** All external integrations (OTP SMS, S3/MinIO object storage, Admin 2FA, web token transport, price variance, booking slots, design tokens) are abstracted behind reversible interfaces and environment flags.

---

## 2. P1 / P2 Decisions (Proceeding with `[ASSUMED]` Defaults)

### Q-01 (P1): Production OTP SMS Provider (`OTP_MODE=prod`)
- **Question:** Which SMS gateway should back `services/api/src/utils/otp.ts` when `OTP_MODE=prod`?
- **Options:**
  1. **MSG91** (DLT-ready for Indian 10-digit numbers; `.env.example` already defines `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_ID`)
  2. **Twilio Verify**
  3. **Firebase Phone Auth**
- **Recommended Default `[ASSUMED]`:** **MSG91** implemented behind an `OtpProvider` interface (`send(phone, code)`), preserving `OTP_MODE=mock` for local dev & E2E tests.
- **Impact:** Zero vendor lock-in; swapping to Twilio later requires changing only the provider adapter.

### Q-02 (P1): KYC Object Storage Driver (`S-01` / `BUG-005` / `ADR-004`)
- **Question:** Which object storage backend should store KYC ID proofs, selfies, and certificates?
- **Options:**
  1. **AWS S3** (managed production)
  2. **Cloudflare R2** (S3-compatible, zero egress fees)
  3. **Self-hosted MinIO** (S3-compatible, runs in Docker Compose)
- **Recommended Default `[ASSUMED]`:** **S3-compatible SDK (`@aws-sdk/client-s3`)** configured via `STORAGE_DRIVER=s3` + `S3_ENDPOINT`, targeting **MinIO** in local Docker dev and AWS S3/R2 in production.
- **Impact:** Closes `S-01` (`BUG-005`) without vendor lock-in and works 100% locally offline via MinIO.

### Q-03 (P1): Admin 2FA Mechanism (`S-03`)
- **Question:** Which second-factor mechanism should protect `ADMIN` and `SUPER_ADMIN` logins?
- **Options:**
  1. **TOTP (`otplib` + single-use recovery codes)**
  2. **WebAuthn / Passkeys (`@simplewebauthn/server`)**
  3. **Defer 2FA post-launch** (not recommended for KYC/payout admin access)
- **Recommended Default `[ASSUMED]`:** **TOTP (`otplib`)** gated by `ADMIN_TOTP_REQUIRED` (`false` in local dev/seed by default, `true` in production).
- **Impact:** Closes `S-03` in M2 without breaking local seed login flows.

### Q-04 (P1): Web & Admin JWT Transport (`C-S01` / `BUG-044` / `ADR-003`)
- **Question:** How should `apps/web` and `apps/admin` store and transmit session tokens?
- **Options:**
  1. **HttpOnly, SameSite=Lax/Strict cookies** (`credentials: "include"`) + CSRF/CORS `ALLOWED_ORIGINS` + CSP
  2. **In-memory access token + sessionStorage refresh token** + strict CSP
  3. **Keep `localStorage`** with CSP only
- **Recommended Default `[ASSUMED]`:** **Dual-mode API accepting HttpOnly cookies AND Bearer headers**, migrating `apps/web` & `apps/admin` to **HttpOnly cookies + strict CSP** (`ADR-003`) while `apps/mobile` uses `expo-secure-store` + Bearer.
- **Impact:** Eliminates XSS token exfiltration on web/admin without breaking mobile or API/E2E Bearer tests.

### Q-05 (P2): Completion `priceFinal` Variance Policy (`S-08` / `BUG-011`)
- **Question:** How much may a provider adjust `priceFinal` relative to `priceQuoted` when completing a booking?
- **Options:**
  1. **Hard server-side clamp `[0, priceQuoted * 1.2]`** (+ `AuditLog` entry on change)
  2. **Require explicit consumer in-app confirmation** for any increase > 20%
  3. **Fixed `priceQuoted` only** (disallow adjustments)
- **Recommended Default `[ASSUMED]`:** **Hard server-side clamp `[0, Math.round(priceQuoted * 1.2)]`** with an `AuditLog` entry whenever `priceFinal !== priceQuoted`.
- **Impact:** Prevents completion price gouging immediately in M2 without adding extra state-machine steps in MVP.

### Q-06 (P2): Booking Availability Slots (`F-17` / `BUG-032` / `BUG-036`)
- **Question:** Should MVP enforce structured provider weekly availability slots or validated future timestamps?
- **Options:**
  1. **Validated future `scheduledAt` timestamp** (minimum `+30 min` from now, timezone-safe ISO UTC on wire)
  2. **Full provider weekly slot matrix** (new Prisma schedule tables + slot picker UI)
- **Recommended Default `[ASSUMED]`:** **Validated future `scheduledAt` (no past timestamps) for MVP**, deferring weekly slot grids to post-M5.
- **Impact:** Fixes past-date and UTC/local skew bugs (`BUG-032`, `BUG-036`) cleanly within M2/M3 scope.

### Q-07 (P2): Cross-Client Design Tokens (`C-U04` / `BUG-042`)
- **Question:** How should visual tokens be shared across `apps/web`, `apps/admin`, and `apps/mobile`?
- **Options:**
  1. **Universal React Native + Web UI component package (`packages/ui`)**
  2. **Lightweight shared token constants (`colors`, `spacing`, `radii`) + unified CSS variables in `apps/admin/app/globals.css`**
- **Recommended Default `[ASSUMED]`:** **Shared design token constants + `apps/admin` CSS overhaul**, avoiding heavy RN-Web bundler config in Next 14 / Expo 57.
- **Impact:** Resolves `BUG-042` quickly with zero bundler risk.

---

## 3. Proactive Suggestions (Ranked by Impact / Effort)

1. **P-01 (High Impact / Low Effort) — Shared `@mydistrict/shared-types` Form & Query Validation on All Clients**
   - Validate onboarding, booking, pricing, and catalog forms directly with `@mydistrict/shared-types` Zod schemas before calling `@mydistrict/api-client`, eliminating round-trip 400 errors (like empty `idNumber`) and guaranteeing single-source error messages.
2. **P-02 (High Impact / Low-Med Effort) — Provider Job Inbox & Completion OTP Flow in Web & Mobile (`BUG-039`)**
   - Unlocks the supply side of the marketplace (`CONFIRMED -> IN_PROGRESS -> COMPLETED` with OTP + `PUT /providers/me/pricing`) against already-implemented backend endpoints.
3. **P-03 (High Impact / Med Effort) — Hybrid SSR/RSC Catalog & Provider Discovery in `apps/web` (`BUG-046`)**
   - Convert `/`, `/providers`, and `/providers/[id]` initial data fetches to Next.js 14 Server Components with `next/font/google`, `next/link`, and `loading.tsx`/`error.tsx` for faster LCP and SEO.
4. **P-04 (Med-High Impact / Low Effort) — Local MinIO Service in `infra/docker-compose.yml` (`BUG-005` / `ADR-004`)**
   - Gives local developers realistic S3 signed-URL KYC behavior completely offline without AWS credentials.
5. **P-05 (Med Impact / Med Effort) — BullMQ `notifications` Worker & Transactional Outbox (`BUG-016` / `F-16`)**
   - Activates the currently dormant `Notification` table (`schema.prisma:244`) for asynchronous SMS/push delivery with retries and delivery tracking.
