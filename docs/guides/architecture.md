# MyDistrict — Scalable & Polyglot Architecture Guide

> Living engineering guide (`R4`). Grounded in `ADR-001`..`ADR-004`. Last updated `2026-11-30`.

---

## 1. Monorepo Dependency Graph

```text
packages/shared-types (Zod schemas, enums, DTOs, ApiErrorResponse, PaginatedResponse)
  └──▶ packages/api-client (Typed fetch client, ApiError, AbortSignal, single-flight 401 refresh)
         └──▶ services/api (Express 4 + Prisma + PostgreSQL 16 + Redis 7)
                ├──▶ apps/web (Next.js 14 consumer & provider portal)
                ├──▶ apps/admin (Next.js 14 moderation & catalog portal)
                └──▶ apps/mobile (Expo 57 / React Native)
```

- **Contract Rule:** Every API change begins in `packages/shared-types`, propagates through `packages/api-client`, is enforced in `services/api` via `validate(...)` and DTO projection, and is consumed by `apps/*`.
- **Compatibility:** Both shared packages compile to CommonJS ES2020 (`dist/index.js` + `dist/index.d.ts` with `exports` map) so Next.js 14 (`bundler`), Express (`Node16`), and Expo/Metro (`node`) resolve them cleanly.

---

## 2. Backend Conventions (`services/api`)

- **Modular Routers:** `src/routes/{auth,catalog,providers,bookings,payments,admin}.ts` mounted under `/api/v1/*`.
- **Transactions & Concurrency:** Multi-write operations (booking status transitions, review creation + `avgRating`/`totalReviews` aggregation, provider onboarding service upserts, refresh token rotation) must run inside `prisma.$transaction(...)` with optimistic `where` state checks (`BUG-013`).
- **Audit Logging:** Every admin mutation (`PROVIDER_*`, `USER_BLOCK`, `USER_UNBLOCK`, catalog updates, `priceFinal` adjustments) writes a structured `AuditLog` row.
- **Async Offload (`ADR-004`):** Use `ioredis` + `bullmq` for `Notification` SMS/push dispatch and expired token cleanup rather than blocking HTTP request handlers (`BUG-016`).

---

## 3. Client Application Boundaries

- **Next.js 14 App Router (`apps/web`, `apps/admin`):**
  - Prefer Server Components (`RSC`) for initial public catalog/provider shell data (`apps/web`), keeping interactive forms/mutations in small `"use client"` leaf components (`BUG-046`).
  - Use `next/link` for internal navigation, `next/font/google` for fonts, and route-level `loading.tsx`, `error.tsx`, `not-found.tsx`.
- **Expo / React Native (`apps/mobile`):**
  - Read API base URL via `expo-constants` (`app.json` `extra.apiUrl`) + `EXPO_PUBLIC_API_URL` (`BUG-038`).
  - Send and parse `scheduledAt` as UTC ISO-8601 on the wire while formatting in the device's local timezone for display (`BUG-032`).
  - Use `react-native-safe-area-context`, `KeyboardAvoidingView`, and Android `BackHandler` (`BUG-034`, `BUG-042`).

---

## 4. Polyglot Architecture Policy (`ADR-001`)

TypeScript/Node.js is the default across all services and workers. Introducing Python, Go, or Rust is permitted **only** when:
1. A written ADR (`docs/DECISIONS.md`) demonstrates clear workload fit (e.g., ML/OCR KYC pipeline or CPU-bound media processing).
2. The service exposes an OpenAPI 3.1 or Protobuf contract with automated codegen into `packages/shared-types` and `packages/api-client`.
