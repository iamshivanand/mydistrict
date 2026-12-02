# MyDistrict — Open Decisions & Questions

> Synchronized with [`docs/QUESTIONS_AND_PROPOSALS.md`](./QUESTIONS_AND_PROPOSALS.md). Updated `2026-11-30`.

## P0 Blockers
- **None (0 P0 blockers).** All decisions below carry reversible `[ASSUMED]` defaults so M1–M3 proceed without blocking.

## P1 / P2 Decisions

| ID | Priority | Topic | Options | `[ASSUMED]` Default | Impact |
|---|---|---|---|---|---|
| **Q-01** | P1 | Prod OTP SMS Provider (`OTP_MODE=prod`) | MSG91 / Twilio Verify / Firebase Phone Auth | **MSG91** behind `OtpProvider` interface (`OTP_MODE=mock` in dev) | Zero vendor lock-in; `.env.example` already configures `MSG91_*` |
| **Q-02** | P1 | KYC Object Storage (`S-01`) | AWS S3 / Cloudflare R2 / Self-hosted MinIO | **S3-compatible SDK (`@aws-sdk/client-s3`)** targeting MinIO in Compose & S3/R2 in prod | Closes `BUG-005` cleanly without cloud lock-in |
| **Q-03** | P1 | Admin 2FA (`S-03`) | TOTP (`otplib`) / WebAuthn / Defer | **TOTP (`otplib`)** behind `ADMIN_TOTP_REQUIRED` (`false` dev, `true` prod) | Protects admin/KYC actions without breaking local seed login |
| **Q-04** | P1 | Web/Admin Token Transport (`C-S01`) | HttpOnly SameSite cookies / Memory+sessionStorage+CSP / `localStorage`+CSP | **Dual-mode API (Cookies + Bearer)**; migrate `web`/`admin` to **HttpOnly cookies + CSP** (`ADR-003`) | Prevents XSS token theft while preserving mobile & E2E Bearer flow |
| **Q-05** | P2 | `priceFinal` Variance Policy (`S-08`) | Clamp `±20%` / Consumer confirmation >20% / Fixed quote only | **Server-side clamp `[0, priceQuoted * 1.2]`** + `AuditLog` | Blocks completion price gouging in M2 |
| **Q-06** | P2 | Booking Availability Slots (`F-17`) | Validated future `scheduledAt` / Structured weekly slot grid | **Validated future `scheduledAt` (`>= now + 30m`)**; slot matrix post-M5 | Fixes timezone/past-date bugs (`BUG-032`, `BUG-036`) cleanly |
| **Q-07** | P2 | Cross-Client Design Tokens (`C-U04`) | Universal `packages/ui` / Shared token constants + `admin` CSS overhaul | **Shared token constants + `apps/admin` CSS overhaul** | Avoids RN-Web bundler friction across Next 14 & Expo 57 |
