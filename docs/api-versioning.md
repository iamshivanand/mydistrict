# MyDistrict — API Versioning & Deprecation Policy

> Satisfies `SECURITY.md` (`S-09`) and `REQUIREMENTS.md` (`S-09`). Last updated `2026-11-30`.

---

## 1. URL Versioning Strategy

All HTTP REST endpoints in `services/api` are mounted under an explicit major version prefix:

- **Current stable version:** `/api/v1/` (`services/api/src/index.ts:31-36`: `/api/v1/auth`, `/api/v1/catalog`, `/api/v1/providers`, `/api/v1/bookings`, `/api/v1/payments`, `/api/v1/admin`).
- **Healthcheck exception:** `GET /health` remains unversioned at the service root for container and load-balancer probes.
- **Breaking versions:** Any breaking contract change requires mounting a new major prefix (`/api/v2/`) alongside `/api/v1/` until the deprecation window expires.

---

## 2. Additive vs. Breaking Changes

### Non-Breaking (Permitted inside `/api/v1/`)
- Adding a new endpoint under `/api/v1/`.
- Adding optional fields to response DTOs (`@mydistrict/shared-types`).
- Adding optional query parameters or optional request body fields with backwards-compatible defaults.
- Tightening internal security checks that fix unauthorized access (BOLA, KYC PII redaction `PublicProviderDTO`, `requireAdmin` token isolation).

### Breaking (Requires `/api/v2/`)
- Removing or renaming an endpoint or HTTP method.
- Removing or renaming response DTO properties, or changing a field's type.
- Making a previously optional request field required without a default.
- Changing the canonical `ApiErrorResponse` envelope (`{ error, code?, details? }`).

---

## 3. Shared Contract Coordination

- All `/api/v1/` Zod schemas and TypeScript DTOs live in `packages/shared-types` (`@mydistrict/shared-types`).
- `packages/api-client` (`@mydistrict/api-client`) targets `/api/v1/` paths relative to `ApiClientOptions.baseUrl` (e.g., `http://localhost:4000/api/v1`).
- Any `/api/v2/` route introduced in the future must ship versioned schemas/DTOs in `@mydistrict/shared-types` before `services/api` or `apps/*` adopt it.

---

## 4. Deprecation Lifecycle

1. **Minimum Overlap Window:** Deprecated `/api/v1/` endpoints remain supported for **at least 3 months** after `/api/v2/` ships.
2. **Standard Response Headers:** Every response from a deprecated endpoint includes:
   - `Deprecation: true`
   - `Sunset: <RFC 7231 HTTP-date>` (e.g., `Sunset: Wed, 01 Apr 2027 00:00:00 GMT`)
   - `Link: </api/v2/...>; rel="successor-version"`
3. **Developer & Client Notification:**
   - Announce deprecations in `README.md` / release notes and via in-app admin/provider banner.
   - For `apps/mobile` (where older app versions remain on user devices), send `X-App-Version` / `X-Platform` headers and enforce forced-upgrade gating (`426 Upgrade Required` or `X-App-Min-Version`) only after the 3-month overlap window ends.
