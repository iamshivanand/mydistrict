# MyDistrict — Architecture Decision Records (ADRs)

> Living ADR index for `e:\Projects\2026\mydistrict`. Maintained by Tech Lead / Architect.

## Summary Index

| ADR | Title | Status | Date |
|---|---|---|---|
| **ADR-001** | Polyglot Policy — Retain TypeScript / Node.js Across Backend & Workers | Accepted | 2026-11-30 |
| **ADR-002** | Contract-First `@mydistrict/shared-types` & Structured `ApiError` Envelope | Accepted | 2026-11-30 |
| **ADR-003** | Auth Token Refresh, Single-Flight Retry & Hardened Storage/Cookie Strategy | Accepted (`[ASSUMED]` default) | 2026-11-30 |
| **ADR-004** | KYC Object Storage (S3/MinIO Signed URLs) & Redis/BullMQ Strategy | Accepted | 2026-11-30 |

---

## ADR-001: Polyglot Policy — Retain TypeScript / Node.js Across Backend & Workers

- **Status:** Accepted
- **Date:** 2026-11-30

### Context
The monorepo Polyglot Policy defaults to TypeScript/Node.js and permits additional languages (e.g., Python for AI/ML/data pipelines, Go/Rust for high-throughput/compute-bound workers) **only** via a written ADR proving clear workload fit and exposing a typed OpenAPI/Protobuf contract generated into `packages/shared-types` and `packages/api-client`.

We evaluated all current and planned workloads in `services/api` and `infra/docker-compose.yml`:
- REST API routing & validation (`auth`, `catalog`, `providers`, `bookings`, `payments`, `admin`)
- Relational persistence (`Prisma` + PostgreSQL 16)
- Razorpay order creation & HMAC webhook verification
- KYC document presigned URL generation (`@aws-sdk/client-s3`)
- Rate limiting & asynchronous SMS/push notification workers (`ioredis` + `bullmq`)

### Decision
Retain **TypeScript / Node.js** across `services/api` and background workers (`bullmq`). Do not introduce Python, Go, or Rust services in M1–M5 unless a future CPU-bound or ML workload (e.g., automated KYC OCR/face-matching pipeline) justifies a separate service.

### Alternatives Considered
1. **Python FastAPI/Celery sidecar for notifications & KYC processing:** Rejected — current notification/webhook workloads are pure I/O; adding a Python runtime introduces cross-language schema codegen, a second dependency tree, and heavier Docker images with zero latency benefit.
2. **Go worker for webhooks/rate limiting:** Rejected — Node.js + `ioredis`/`bullmq` handles marketplace concurrency easily while sharing Zod schemas directly with `packages/shared-types`.

### Consequences
- Single language (`TypeScript`) across contracts, API, workers, web, admin, and mobile.
- Direct compile-time sharing of `@mydistrict/shared-types` without Protobuf/OpenAPI build steps.
- Any future non-TS service MUST first author `ADR-005+` and add codegen into `@mydistrict/shared-types` & `@mydistrict/api-client`.

### Verification
- `services/api`, `packages/shared-types`, `packages/api-client`, `apps/*` all build and typecheck via `npm run typecheck`.

---

## ADR-002: Contract-First `@mydistrict/shared-types` & Structured `ApiError` Envelope

- **Status:** Accepted
- **Date:** 2026-11-30

### Context
Previously, `packages/shared-types/src/index.ts` exported only 11 request schemas and 2 TS types (`Role`, `BookingStatus`), lacked query/params/response DTOs, and rejected blank `FormData` fields (`idNumber: ""`). Meanwhile, `packages/api-client/src/index.ts` declared `@mydistrict/shared-types` as a dependency without importing it, threw plain `Error(msg)` discarding HTTP `status`/`code`/`details`, crashed on empty `200` bodies, and lacked timeouts/abort signals or 401 refresh handling.

### Decision
1. Make `@mydistrict/shared-types` the single source of truth for:
   - All 7 Prisma-aligned enums (`Role`, `UserStatus`, `VerificationStatus`, `BookingStatus`, `PaymentMode`, `PaymentStatus`, `IdType`) + `ProviderReviewAction`.
   - All request, query, and param Zod schemas (`SendOtpSchema`, `VerifyOtpSchema`, `RefreshTokenSchema`, `UpdateServiceSchema`, `ServiceQuerySchema`, `ProviderQuerySchema`, `OnboardProviderSchema` with `FormData`-safe preprocessing, `UpdatePricingSchema`, `BookingsQuerySchema`, `UpdateBookingStatusSchema`, `RazorpayOrderSchema`, `RazorpayVerifySchema`, `Admin*QuerySchema`, `IdParamSchema`).
   - Canonical `ApiErrorResponseSchema` (`{ error, code?, details?: { fieldErrors?, formErrors? } }`), `PaginatedResponse<T>`, and strictly redacted `PublicProviderDTOSchema` (excluding all KYC PII).
2. Upgrade `@mydistrict/api-client` to consume `@mydistrict/shared-types`, export `ApiError extends Error` (`status`, `code`, `details`), support `AbortSignal`/`timeoutMs`/`credentials`, handle `204`/empty `200`/non-JSON responses safely, and expose typed endpoint namespaces (`auth`, `catalog`, `providers`, `bookings`, `payments`, `admin`) alongside backwards-compatible `get`/`post`/`put`/`patch`/`del`/`postForm`.

### Alternatives Considered
1. **Generate OpenAPI JSON from Express and codegen clients:** Deferred — Express 4 has no built-in OpenAPI reflection; sharing Zod + TS types directly in workspace packages achieves zero-drift contracts immediately.
2. **Breaking rename/removal of legacy exports:** Rejected — preserving all 20 legacy exports keeps `services/api` and `apps/*` compiling during phased M2/M3 rollouts.

### Consequences
- Compile-time contract verification across all 6 workspaces (`npm run typecheck`).
- Backwards-compatible CommonJS ES2020 output ensures Next.js 14, Expo/Metro, and Express `Node16` resolve both packages cleanly.

### Verification
- `npm run test` (`packages/shared-types` 9/9 tests, `packages/api-client` 8/8 tests) + `npm run typecheck` across all 6 workspaces.

---

## ADR-003: Auth Token Refresh, Single-Flight Retry & Hardened Storage/Cookie Strategy

- **Status:** Accepted (`[ASSUMED]` default until user overrides `Q-04`)
- **Date:** 2026-11-30

### Context
Consumers receive a short-lived `accessToken` (15m) and a 30d `refreshToken`; admins receive a separate `adminToken` (8h). Currently:
- `services/api/src/routes/auth.ts:42-53` issues stateless non-rotating refresh tokens and only checks `BLOCKED` (not `SUSPENDED`).
- `services/api/src/middleware/auth.ts:45` ignores `req.isAdminToken` inside `requireAdmin`.
- `apps/web` and `apps/admin` store tokens in `localStorage` (`BUG-044`), lack CSP headers, and never refresh expired access tokens (`BUG-031`).

### Decision
1. **API Client Single-Flight Refresh (M1):** `@mydistrict/api-client` accepts `onUnauthorized` / `refreshTokens` and `credentials`, deduplicating concurrent `401` responses into a single in-flight refresh promise and retrying each failed request at most once (skipping `refreshPath` `/auth/refresh`).
2. **Backend Rotation & Isolation (M2):** Store hashed refresh tokens (`RefreshToken` table / Redis family cache), rotate on `/auth/refresh`, revoke on logout/block/suspend, block `SUSPENDED` users on login & refresh, and enforce `req.isAdminToken === true` (+ TOTP 2FA per `Q-03`) in `requireAdmin`.
3. **Client Storage `[ASSUMED]` (M3):**
   - **Web & Admin (`apps/web`, `apps/admin`):** Support dual-mode auth on the API (HttpOnly, SameSite=Lax/Strict cookies + Bearer header), migrating web/admin sessions to **HttpOnly cookies** (`credentials: "include"`) paired with strict `ALLOWED_ORIGINS` CORS and Next.js CSP headers.
   - **Mobile (`apps/mobile`):** Store both `accessToken` and `refreshToken` in **`expo-secure-store`** and wire `refreshTokens` in `apps/mobile/src/api.ts`.

### Alternatives Considered
1. **Keep `localStorage` JWTs with CSP only:** Rejected as primary web storage — XSS anywhere in the origin still compromises tokens.
2. **Cookie-only API (drop Bearer header):** Rejected — React Native (`expo-secure-store`) and opaque-box API/E2E clients require Bearer authorization headers.

### Consequences
- Eliminates XSS token exfiltration on web/admin while keeping mobile and E2E Bearer flows working seamlessly.
- Reversible via `ApiClientOptions` (`credentials` vs `getToken`) without contract breaks.

### Verification
- M1 unit tests verify single-flight 401 retry, max 1 retry, and `credentials` forwarding (`packages/api-client/test/client.test.ts`).
- M2/M3 integration & E2E tests will verify rotation reuse rejection, `isAdminToken` isolation, and cookie/SecureStore persistence.

---

## ADR-004: KYC Object Storage (S3/MinIO Signed URLs) & Redis/BullMQ Strategy

- **Status:** Accepted
- **Date:** 2026-11-30

### Context
- `services/api/src/index.ts:27-29` mounts `express.static` on `/uploads`, publicly exposing provider ID cards, selfies, and address proofs (`BUG-005`), while `upload.ts:11-20` allows `image/svg+xml` XSS (`BUG-009`).
- `infra/docker-compose.yml` provisions `redis:7-alpine`, and `.env.example` defines `REDIS_URL`, yet `services/api` never connects to Redis (`BUG-016`) — using an in-memory rate limiter and leaving the `Notification` table without a dispatch worker.

### Decision
1. **KYC Storage (`STORAGE_DRIVER=s3|local`):**
   - Use `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` behind a storage adapter supporting **MinIO** (local Docker dev) and **AWS S3 / Cloudflare R2** (production) via `S3_ENDPOINT`.
   - Remove public `/uploads` static serving in production; issue 15-minute presigned GET URLs via authenticated `GET /api/v1/admin/kyc/:fileId/signed-url` (or authenticated stream fallback in `local` mode).
   - Restrict uploads to `image/jpeg`, `image/png`, `image/webp`, `application/pdf` verified by magic bytes.
2. **Redis & BullMQ (`ioredis`):**
   - Wire `REDIS_URL` via `ioredis` singleton with graceful shutdown and `/health` readiness check.
   - Use Redis for distributed `express-rate-limit` counters (IP + phone + userId), refresh-token revocation cache, and `bullmq` queues for async SMS/push `Notification` dispatch and expired token cleanup.

### Alternatives Considered
1. **Express static + signed query token middleware only:** Acceptable only as temporary `local` dev fallback; fails horizontal scaling across containers.
2. **In-process `setInterval` jobs without Redis:** Fails across multiple API replicas and loses queued notifications on restart.

### Consequences
- Closes `BUG-005`, `BUG-009`, and `BUG-016` cleanly using already-provisioned Compose infrastructure (`redis:7-alpine`) plus optional `minio` Compose service (`P-04`).

### Verification
- M2 Supertest tests verify unauthenticated `/uploads/kyc/*` access returns `403`/`404`, SVG uploads return `400`, and `/health` checks DB + Redis connectivity.
