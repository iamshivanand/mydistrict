# MyDistrict — Performance & Optimization Guide

> Living engineering guide (`R4`). Last updated `2026-11-30`.

---

## 1. Database & Prisma Query Optimization (`services/api`)

1. **Composite & Lookup Indexes (`BUG-014`):**
   - `Booking`: index `[consumerId, createdAt]`, `[providerId, createdAt]`, `[status]`, `[paymentStatus]`, `[razorpayOrderId]`.
   - `ProviderProfile`: index `[verificationStatus, districtId, avgRating]`, `[pincodeCode]`.
   - `ProviderService`: index `[serviceId, active]`.
   - `Review`: index `[providerId, createdAt]`.
   - `Service`: index `[categoryId, active]`.
   - `Pincode`: index `[districtId]`.
   - `Notification`: add `User` FK relation and index `[userId, sent, createdAt]`.
2. **Eliminate Sequential N+1 Loops (`BUG-013`):**
   - Batch `providerService.upsert` / `updateMany` inside `prisma.$transaction([...])` rather than `await` inside `for` loops (`services/api/src/routes/providers.ts:105-111,126-131`).
3. **Strict Projection & Pagination:**
   - Always use explicit Prisma `select` on public provider queries (`BUG-001`) to cut payload size and prevent PII leaks.
   - Adopt `PaginationQuerySchema` / `PaginatedResponse<T>` from `@mydistrict/shared-types` on list endpoints instead of unpaginated `take: 100` caps.

---

## 2. Caching, Rate Limiting & Background Queues (`ADR-004`)

- **Redis (`ioredis`):** Cache read-heavy, low-churn catalog reads (`/catalog/districts`, `/catalog/categories`) with explicit TTL/invalidation on admin writes.
- **BullMQ:** Offload SMS/OTP/push `Notification` delivery and Razorpay webhook post-processing off the request/response path (`BUG-016`, `P-05`).

---

## 3. Web & Admin Performance (`apps/web`, `apps/admin`)

- **Debounced Search + Cancellation (`BUG-033`):** Debounce provider search inputs (~300ms) and pass `RequestOptions.signal` (`AbortController`) to `@mydistrict/api-client` so stale in-flight requests abort cleanly.
- **Render-Blocking Assets & RSC (`BUG-046`):** Replace `@import url("https://fonts.googleapis.com/...")` in `apps/web/app/globals.css:1` with `next/font/google`, replace `<a href>` with `next/link` for client-side prefetching, and move public catalog/provider initial reads to Server Components.
- **Bundle Hygiene:** Keep `@mydistrict/shared-types` and `@mydistrict/api-client` tree-shakeable and free of server-only Node modules.

---

## 4. Mobile Performance (`apps/mobile`)

- Use `FlatList` with `keyExtractor` and memoized item rows for provider and booking lists.
- Avoid blocking UI renders on `SecureStore` reads; hydrate auth state once at app boot and support offline-aware UI banners (`NetInfo`, `BUG-040`).
