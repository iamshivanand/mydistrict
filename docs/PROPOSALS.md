# MyDistrict — Proactive Proposals

> Ranked by **Impact vs. Effort**. Synchronized with [`docs/QUESTIONS_AND_PROPOSALS.md`](./QUESTIONS_AND_PROPOSALS.md). Updated `2026-11-30`.

| Rank | ID | Proposal | Impact | Effort | Target Milestone | Summary |
|---|---|---|---|---|---|---|
| 1 | **P-01** | Shared `@mydistrict/shared-types` Form & Query Validation on All Clients | High | Low | M3 | Pre-validate onboarding, booking, pricing, and catalog inputs on `web`, `admin`, and `mobile` with shared Zod schemas to prevent round-trip 400s (`BUG-030`, `BUG-037`). |
| 2 | **P-02** | Provider Job Inbox & Completion OTP Flow (`BUG-039`) | High | Low-Med | M3 | Build provider booking management (`CONFIRMED -> IN_PROGRESS -> COMPLETED` with OTP) and service pricing editor on `web` and `mobile` against existing API endpoints. |
| 3 | **P-03** | Hybrid SSR/RSC Catalog & Provider Discovery (`BUG-046`) | High | Med | M3 | Convert `/`, `/providers`, and `/providers/[id]` shells in `apps/web` to Server Components with `next/font/google`, `next/link`, `loading.tsx`, and `error.tsx`. |
| 4 | **P-04** | Local MinIO Service in `infra/docker-compose.yml` (`BUG-005`) | Med-High | Low | M2 | Add `minio` container for offline S3-compatible presigned KYC URLs matching `ADR-004`. |
| 5 | **P-05** | BullMQ `notifications` Worker & Transactional Outbox (`BUG-016`) | Med | Med | M2 | Turn the `Notification` table (`schema.prisma:244`) into an async SMS/push dispatch pipeline backed by Redis + BullMQ. |
