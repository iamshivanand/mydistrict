# MyDistrict Monorepo — Autonomous Team Workflow State

- **Project:** MyDistrict Local Services Marketplace (`mydistrict`)
- **Working Directory:** `e:\Projects\2026\mydistrict`
- **Integrity Mode:** `development`
- **Last Updated:** `2026-11-30T15:22:00Z`
- **Current Phase:** Milestone M1 (Foundation: Shared Contracts, Tooling & Living Docs) — M1 verification complete; ready for M2 handoff (E2E Track running in parallel).

---

## 1. Team Topology & Strict File Ownership Matrix

To prevent concurrent overwrite conflicts, every workspace and living document has a single owner:

| Role | Primary Responsibilities | Exclusive File Ownership |
|---|---|---|
| **Tech Lead / Architect (Orchestrator & Contracts)** | Sequence dependencies, enforce Polyglot ADRs (`ADR-001`), maintain root tooling, contracts, and architecture docs | `WORKFLOW_STATE.md`, `README.md`, `docs/DECISIONS.md`, `docs/api-versioning.md`, `docs/guides/*`, root `package.json`, `.gitignore`, `packages/shared-types/*`, `packages/api-client/*` |
| **Product & Context Scout** | Maintain product requirements, non-blocking P0/P1/P2 decision log, and ranked proactive proposals | `REQUIREMENTS.md`, `docs/QUESTIONS_AND_PROPOSALS.md`, `docs/QUESTIONS.md`, `docs/PROPOSALS.md` |
| **Backend, Data & Platform Engineer** | API security & logic (`services/api`), Prisma schema/migrations/seed, Redis/BullMQ, Docker, CI/CD | `services/api/*`, `services/api/prisma/*`, `infra/*`, `.dockerignore`, `.github/*`, `.env.example` |
| **Client Engineer** | Web, Admin, and Mobile apps, design tokens, SSR/RSC boundaries, accessibility, store readiness | `apps/web/*`, `apps/admin/*`, `apps/mobile/*` |
| **QA, Security & Bug Hunter** | Security checklist, deduplicated bug queue, test-first verification, cross-cutting QA | `SECURITY.md`, `docs/BUG_QUEUE.md` |
| **E2E Testing Track (Isolated)** | Opaque-box Tiers 1–4 E2E suite derived from `REQUIREMENTS.md` | `e2e/*` |

---

## 2. Strict Dependency Sequence

All contract and implementation work follows topological dependency order:

```text
packages/shared-types (@mydistrict/shared-types)
  └──▶ packages/api-client (@mydistrict/api-client)
         └──▶ services/api (Express 4 + Prisma + Postgres + Redis)
                └──▶ apps/web, apps/admin, apps/mobile
                       └──▶ e2e/ (opaque-box Tiers 1–4; Tier 5 adversarial in M5)
```

---

## 3. Milestone Roadmap & Current Status

| # | Milestone | Feature Scope | Dependencies | Status |
|---|---|---|---|---|
| **M1** | Foundation: Shared Contracts, Tooling & Living Docs | `F01` Root Tooling, `F02` `@mydistrict/shared-types`, `F03` `@mydistrict/api-client`, `F04` Living Docs & Bug Queue | `none` | `IN_PROGRESS` (M1 implementation & verification) |
| **E2E** | Opaque-Box E2E Track | `F18` Tiers 1–4 isolated E2E suite (`e2e/`) | `none` (parallel track) | `IN_PROGRESS` |
| **M2** | Backend, Data, Security & Platform Hardening | `F05`–`F12` (`BUG-001`..`BUG-019`, `BUG-022` API lint, `BUG-024` API tests) | `M1` | `PLANNED` |
| **M3** | Client Applications Parity, Fixes & Tests | `F13`–`F16` (`BUG-026`..`BUG-046`, `BUG-022` mobile TS/React align, `BUG-024` client tests) | `M1`, `M2` | `PLANNED` |
| **M4** | QA Audit Closure & Monorepo Verification | `F17` Full monorepo checks, live Docker/API/UI smoke checks, doc closure | `M1`, `M2`, `M3` | `PLANNED` |
| **M5** | Final Milestone (E2E Pass & Tier 5 Adversarial) | `F19` Pass 100% Tiers 1–4 + Tier 5 white-box adversarial coverage | `M4`, `E2E` | `PLANNED` |

---

## 4. Verification & Stop-Condition Protocol (R2)

1. **Test-First Discipline:** Every bug fix in `docs/BUG_QUEUE.md` requires a failing automated test or reproducible check **before** modifying implementation code (Red -> Green -> Verify).
2. **Stop Condition:** If any fix fails verification **3 consecutive times**, revert the attempt cleanly, document the blocker here under **Active Blockers**, and escalate as a **P0 item** in `docs/QUESTIONS_AND_PROPOSALS.md`.
3. **Offline Verification Baseline (M1):** Because `eslint`, `vitest`, and `jest` are not installed in the offline environment, M1 enforces:
   - `npm run typecheck` across all 6 workspaces (`packages/shared-types`, `packages/api-client`, `services/api`, `apps/web`, `apps/admin`, `apps/mobile`).
   - `npm run lint` (`tsc --noEmit --noUnusedLocals --noUnusedParameters` in `packages/*` + JSON & merge-conflict static check across all workspaces).
   - `npm test` (`tsx --test` backed by Node 24 `node:test`).
   - `npm run build:packages` & `npm run build -w services/api`.

---

## 5. Active Blockers & Environment Constraints

### P0 Code Blockers
- **None** (0 blocking architectural/product questions — see `docs/QUESTIONS_AND_PROPOSALS.md`).

### Environment Constraints (`ENV-01`)
- **Docker Daemon & Registry Offline (`ENV-01`):** Current execution sandbox lacks Docker daemon pipe access (`npipe:////./pipe/docker_engine` permission denied), lacks internet DNS (`registry.npmjs.org` offline), and has local service ports (`3000`, `3001`, `4000`, `5432`, `5433`, `6379`, `8081`) closed.
  - Consequence: Live Docker/DB/Redis/Next.js smoke checks and `npm install` / `npm audit` cannot execute inside this offline sandbox and are scheduled for M2/M4/unsandboxed verification.
- **Next.js Sandbox `EPERM` on `.next`:** `npm run build` built `packages/shared-types`, `packages/api-client`, and `services/api` with `exit 0`, whereas `apps/web` and `apps/admin` both failed in the sandbox with `Error: EPERM: operation not permitted, mkdir` (`apps/web/.next/server/app/providers` and `apps/admin/.next/static/chunks/app`). Both pass `tsc --noEmit` (`npm run typecheck`) and should be re-verified with `npm run build` outside sandbox restrictions in M3/M4.
- **Git Index Lock in Sandbox:** `git rm --cached apps/web/tsconfig.tsbuildinfo apps/admin/tsconfig.tsbuildinfo` fails in sandbox with `fatal: Unable to create '.../.git/index.lock': Permission denied`. `*.tsbuildinfo` has been added to `.gitignore`; untracking from the git index must be executed outside sandbox restrictions.
