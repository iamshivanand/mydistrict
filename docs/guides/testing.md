# MyDistrict — Testing & Quality Guide

> Living engineering guide (`R4`). Last updated `2026-11-30`.

---

## 1. Test-First Bug Fixing Discipline (R2)

Every defect logged in `docs/BUG_QUEUE.md` follows strict **Red -> Green -> Verify**:
1. **Reproduce (Red):** Write an automated test (or reproducible verification command) demonstrating the failure before editing implementation code.
2. **Fix (Green):** Apply the minimal fix within file-ownership boundaries.
3. **Verify:** Run `npm run typecheck`, `npm run lint`, `npm test`, and relevant package/service builds.
4. **Stop Condition:** 3 consecutive failed verification attempts -> revert cleanly, log blocker in `WORKFLOW_STATE.md`, escalate as P0.

---

## 2. Testing Pyramid Across Workspaces

| Layer | Workspaces | Current Offline Runner (M1) | Target Online Runner (M2/M3) | Focus |
|---|---|---|---|---|
| **Contract & Client Unit** | `packages/shared-types`, `packages/api-client` | `tsx --test` (`node:test` + `node:assert/strict`) | `vitest` (or `tsx --test`) | Zod edge cases (`FormData` coercion, `0` coords, `PublicProviderDTOSchema` PII stripping), `ApiError`, timeouts/`AbortSignal`, single-flight 401 refresh |
| **API Integration** | `services/api` (M2) | — | `vitest` + `supertest` (mocked/test Prisma & Redis) | BOLA (`/payments/razorpay/verify`), `requireAdmin` `isAdminToken`, OTP attempt cap, booking state transitions, Razorpay webhook HMAC |
| **Web & Admin Component** | `apps/web`, `apps/admin` (M3) | — | `vitest` + React Testing Library | Auth login/refresh, `become-provider` empty `idNumber`/certs/geo, debounced search + `AbortController`, admin `prompt()` Cancel guard, a11y roles |
| **Mobile Unit/Screen** | `apps/mobile` (M3) | — | `vitest` / Jest + RNTL | `SecureStore` token + refresh, UTC/local booking date conversion, `BackHandler` |
| **Opaque-Box E2E** | `e2e/` (Tiers 1–5) | Isolated E2E suite | Playwright / API E2E harness | End-to-end marketplace journeys + Tier 5 adversarial security & concurrency checks |

---

## 3. Running Tests & Quality Gates

```bash
# Typecheck all 6 workspaces (builds packages/* first)
npm run typecheck

# Lint (strict unused-symbol tsc in packages/* + JSON/conflict-marker check)
npm run lint

# Unit & contract tests across workspaces
npm test

# Build packages & API
npm run build:packages
npm run build -w services/api
```

### Important TypeScript & Build Notes
- Keep test files in `test/` (outside `src/`) so `tsconfig.json` (`"include": ["src"]`) never emits test artifacts into `dist/`.
- In `packages/api-client/test/client.test.ts`, inject a mock `fetch` via `createApiClient({ baseUrl, fetch: mockFetch })` so tests run 100% deterministically without opening network sockets.
