# MyDistrict — Local Services Marketplace Monorepo

MyDistrict is a full-stack local services marketplace connecting consumers with KYC-verified local service providers across districts and pincodes, with dual payment modes (Razorpay online + offline cash/UPI) and a dedicated moderation & catalog admin portal.

---

## 1. Workspace Architecture

Managed with **npm workspaces** (`package.json`):

| Workspace | Package Name | Stack | Purpose |
|---|---|---|---|
| `packages/shared-types` | `@mydistrict/shared-types` | TypeScript + Zod (`^3.23.8`) | Single source of truth for enums, request/query/param schemas, DTOs, `PaginatedResponse`, and `ApiErrorResponse` |
| `packages/api-client` | `@mydistrict/api-client` | TypeScript + Fetch | Typed API client consuming `@mydistrict/shared-types`, structured `ApiError`, timeouts/`AbortSignal`, single-flight 401 refresh |
| `services/api` | `api` | Node.js + Express 4 + Prisma + PostgreSQL 16 + Redis 7 | REST API (`/api/v1/*`), OTP auth, KYC onboarding, booking state machine, Razorpay payments, admin & audit logs |
| `apps/web` | `web` | Next.js 14 (App Router) + React 18 | Consumer marketplace & provider onboarding web portal |
| `apps/admin` | `admin` | Next.js 14 (App Router) + React 18 | Admin KYC review queue, catalog management, user moderation & KPIs |
| `apps/mobile` | `mobile` | Expo 57 / React Native | Consumer & provider mobile app |

Dependency build order: `packages/shared-types` -> `packages/api-client` -> `services/api` -> `apps/{web,admin,mobile}`.

---

## 2. Ports & Services Map

| Service | Host Port | Container Port | Notes |
|---|---|---|---|
| `apps/web` | `3000` | `3000` | Consumer/provider Next.js portal |
| `apps/admin` | `3001` | `3001` | Admin Next.js portal |
| `services/api` | `4000` | `4000` | REST API (`/api/v1/*`) + healthcheck (`GET /health`) |
| `postgres:16-alpine` | **`5433`** | `5432` | **Important caveat (`BUG-018`):** `infra/docker-compose.yml` exposes Postgres on host port **`5433`**, while `.env.example` defaults `DATABASE_URL` to **`5432`**. When running `dev:api` or `db:migrate` on your host against Docker Compose Postgres, update `DATABASE_URL` in `.env` to `localhost:5433` until M2 reconciles the default. |
| `redis:7-alpine` | `6379` | `6379` | Redis cache / rate-limit / queue broker (wiring in M2) |
| `apps/mobile` | `8081` | — | Expo Metro bundler (`EXPO_PUBLIC_API_URL` defaults to `http://10.0.2.2:4000/api/v1` for Android emulator) |

---

## 3. Prerequisites & Quick Start

- **Node.js** `20+` (verified on Node `v24.15.0` / npm `11.13.0`)
- **Docker Desktop** (for local PostgreSQL 16 & Redis 7)

### Local Setup

1. **Copy environment template:**
   ```bash
   cp .env.example .env
   ```
   Update `DATABASE_URL` in `.env` to use port `5433` if using `infra/docker-compose.yml` Postgres from the host:
   ```env
   DATABASE_URL="postgresql://mydistrict:mydistrict@localhost:5433/mydistrict"
   ```
2. **Install dependencies & build shared packages:**
   ```bash
   npm install
   npm run build:packages
   ```
3. **Start database & Redis (or full stack):**
   ```bash
   docker compose -f infra/docker-compose.yml up -d postgres redis
   # Or run the entire Docker stack:
   npm run docker:up
   ```
4. **Apply Prisma schema & seed dev data:**
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
5. **Run dev servers:**
   ```bash
   npm run dev:api
   npm run dev:web
   npm run dev:admin
   npm run start -w apps/mobile
   ```

---

## 4. Quality & Build Scripts

| Command | Description |
|---|---|
| `npm run build:packages` | Builds `@mydistrict/shared-types` then `@mydistrict/api-client` |
| `npm run build` | Builds `packages/shared-types`, `packages/api-client`, `services/api`, `apps/web`, and `apps/admin` in topological order |
| `npm run typecheck` | Builds `packages/*` and runs `tsc --noEmit` across all 6 workspaces (`shared-types`, `api-client`, `services/api`, `apps/web`, `apps/admin`, `apps/mobile`) |
| `npm run lint` | Runs strict unused-symbol `tsc` lint on `packages/*` plus cross-workspace JSON & merge-conflict static checks (ESLint integration planned once online dependencies are added) |
| `npm test` | Builds `packages/*` and runs workspace test suites (currently Node 24 / `tsx --test` offline unit & contract suites in `packages/*`; `services/api` and `apps/*` Vitest suites added in M2/M3) |
| `npm run docker:up` / `npm run docker:down` | Start / stop `infra/docker-compose.yml` stack |

---

## 5. Seeded Dev Accounts (`OTP_MODE=mock` Only)

> **Warning:** Never enable `OTP_MODE=mock` in production.

| Role | Phone | Dev OTP | Notes |
|---|---|---|---|
| `SUPER_ADMIN` | `9999999999` | `123456` | Accesses `apps/admin` (`adminToken`) |
| `PROVIDER` (Demo) | `8888888888` | `123456` | Pre-seeded demo provider profile |
| `CONSUMER` | Any valid 10-digit Indian mobile (`^[6-9]\d{9}$`) | `123456` | Auto-created on first `/auth/verify-otp` |

---

## 6. Living Documentation Index

- [`WORKFLOW_STATE.md`](./WORKFLOW_STATE.md) — Autonomous team topology, ownership matrix, milestone roadmap & blockers
- [`REQUIREMENTS.md`](./REQUIREMENTS.md) — Reconciled functional & security requirements and environment variables
- [`SECURITY.md`](./SECURITY.md) — Phased security hardening checklist, audit log & secure coding standards
- [`docs/BUG_QUEUE.md`](./docs/BUG_QUEUE.md) — Deduplicated monorepo defect & security backlog (`BUG-001`..`BUG-046`)
- [`docs/DECISIONS.md`](./docs/DECISIONS.md) — Architecture Decision Records (`ADR-001`..`ADR-004`)
- [`docs/QUESTIONS_AND_PROPOSALS.md`](./docs/QUESTIONS_AND_PROPOSALS.md) — Non-blocking decisions (`[ASSUMED]` defaults) & ranked proactive proposals (mirrored in [`docs/QUESTIONS.md`](./docs/QUESTIONS.md) and [`docs/PROPOSALS.md`](./docs/PROPOSALS.md))
- [`docs/api-versioning.md`](./docs/api-versioning.md) — `/api/v1/` contract & deprecation policy
- Engineering Guides: [`testing.md`](./docs/guides/testing.md) · [`security.md`](./docs/guides/security.md) · [`architecture.md`](./docs/guides/architecture.md) · [`optimization.md`](./docs/guides/optimization.md)
