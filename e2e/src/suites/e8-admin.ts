import assert from "node:assert/strict";
import {
  assertNoInternalErrorLeak,
  assertValidationErrorEnvelope,
  buildOnboardFormData,
} from "../fixtures.js";
import type { TestDefinition } from "../test-types.js";

export const e8AdminTests: TestDefinition[] = [
  {
    id: "T1-E8-01",
    tier: 1,
    area: "E8",
    title: "GET /admin/providers/pending and /admin/providers?status=APPROVED return status-filtered profiles",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const cat = await fixtures.getRunCatalog();
      const pendingUser = await fixtures.createUser("Pending Admin Queue");

      const onboardRes = await http.api<{ profile: { id: string } }>("/providers/onboard", {
        method: "POST",
        token: pendingUser.accessToken,
        formData: buildOnboardFormData({
          displayName: `Pending Queue ${fixtures.uniqueSlug("pend")}`,
          addressLine: "12 Queue Road, City",
          pincode: cat.pincode.code,
          districtId: cat.district.id,
          idType: "PAN",
          serviceIds: [cat.service.id],
          consentAccepted: true,
        }),
      });
      assert.equal(onboardRes.status, 201);
      const pendingId = onboardRes.json!.profile.id;

      const pendList = await http.api<{ providers: Array<{ id: string; verificationStatus: string }> }>(
        "/admin/providers/pending",
        { method: "GET", token: admin.adminToken },
      );
      assert.equal(pendList.status, 200);
      assert.ok(pendList.json?.providers.some((p) => p.id === pendingId));
      assert.ok(pendList.json!.providers.every((p) => p.verificationStatus === "PENDING"));

      const approvedList = await http.api<{
        providers: Array<{ id: string; verificationStatus: string }>;
      }>("/admin/providers?status=APPROVED", {
        method: "GET",
        token: admin.adminToken,
      });
      assert.equal(approvedList.status, 200);
      assert.ok(approvedList.json?.providers.every((p) => p.verificationStatus === "APPROVED"));
    },
  },
  {
    id: "T1-E8-02",
    tier: 1,
    area: "E8",
    title: "POST /admin/providers/:id/review supports APPROVE, REJECT, SUSPEND and writes AuditLog entries",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const cat = await fixtures.getRunCatalog();
      const user = await fixtures.createUser("Review Actions");

      const onboardRes = await http.api<{ profile: { id: string } }>("/providers/onboard", {
        method: "POST",
        token: user.accessToken,
        formData: buildOnboardFormData({
          displayName: "Review Cycle Co",
          addressLine: "22 Review Ave, City",
          pincode: cat.pincode.code,
          districtId: cat.district.id,
          idType: "PAN",
          serviceIds: [cat.service.id],
          consentAccepted: true,
        }),
      });
      assert.equal(onboardRes.status, 201);
      const pid = onboardRes.json!.profile.id;

      const rej = await http.api<{ profile: { verificationStatus: string } }>(
        `/admin/providers/${pid}/review`,
        {
          method: "POST",
          token: admin.adminToken,
          json: { action: "REJECT", reason: "Address mismatch" },
        },
      );
      assert.equal(rej.status, 200);
      assert.equal(rej.json?.profile.verificationStatus, "REJECTED");

      const app = await http.api<{ profile: { verificationStatus: string } }>(
        `/admin/providers/${pid}/review`,
        {
          method: "POST",
          token: admin.adminToken,
          json: { action: "APPROVE" },
        },
      );
      assert.equal(app.status, 200);
      assert.equal(app.json?.profile.verificationStatus, "APPROVED");

      const sus = await http.api<{ profile: { verificationStatus: string } }>(
        `/admin/providers/${pid}/review`,
        {
          method: "POST",
          token: admin.adminToken,
          json: { action: "SUSPEND", reason: "Compliance hold" },
        },
      );
      assert.equal(sus.status, 200);
      assert.equal(sus.json?.profile.verificationStatus, "SUSPENDED");

      const logsRes = await http.api<{ logs: Array<{ action: string; targetId: string }> }>(
        "/admin/audit-logs",
        { method: "GET", token: admin.adminToken },
      );
      assert.equal(logsRes.status, 200);
      const targetLogs = logsRes.json?.logs.filter((l) => l.targetId === pid) ?? [];
      assert.ok(targetLogs.some((l) => l.action === "PROVIDER_REJECT"));
      assert.ok(targetLogs.some((l) => l.action === "PROVIDER_APPROVE"));
      assert.ok(targetLogs.some((l) => l.action === "PROVIDER_SUSPEND"));
    },
  },
  {
    id: "T1-E8-03",
    tier: 1,
    area: "E8",
    title: "GET /admin/users filters cleanly by q, status, and role",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const target = await fixtures.createUser("FilterableAdminUser");

      const res = await http.api<{
        users: Array<{ id: string; phone: string; status: string; role: string }>;
      }>(`/admin/users?q=${encodeURIComponent(target.phone)}&status=ACTIVE&role=CONSUMER`, {
        method: "GET",
        token: admin.adminToken,
      });
      assert.equal(res.status, 200);
      assert.ok(res.json?.users.some((u) => u.id === target.user.id));
      assert.ok(res.json!.users.every((u) => u.status === "ACTIVE" && u.role === "CONSUMER"));
    },
  },
  {
    id: "T1-E8-04",
    tier: 1,
    area: "E8",
    title: "POST /admin/users/:id/block and /unblock toggle status and log USER_BLOCK / USER_UNBLOCK",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const target = await fixtures.createUser("Block Unblock Target");

      const blockRes = await http.api<{ user: { status: string; blockedReason: string } }>(
        `/admin/users/${target.user.id}/block`,
        {
          method: "POST",
          token: admin.adminToken,
          json: { reason: "Repeated no-show" },
        },
      );
      assert.equal(blockRes.status, 200);
      assert.equal(blockRes.json?.user.status, "BLOCKED");
      assert.equal(blockRes.json?.user.blockedReason, "Repeated no-show");

      const unblockRes = await http.api<{ user: { status: string; blockedReason: string | null } }>(
        `/admin/users/${target.user.id}/unblock`,
        {
          method: "POST",
          token: admin.adminToken,
          json: {},
        },
      );
      assert.equal(unblockRes.status, 200);
      assert.equal(unblockRes.json?.user.status, "ACTIVE");
      assert.equal(unblockRes.json?.user.blockedReason, null);

      const logsRes = await http.api<{ logs: Array<{ action: string; targetId: string }> }>(
        "/admin/audit-logs",
        { method: "GET", token: admin.adminToken },
      );
      assert.equal(logsRes.status, 200);
      const userLogs = logsRes.json?.logs.filter((l) => l.targetId === target.user.id) ?? [];
      assert.ok(userLogs.some((l) => l.action === "USER_BLOCK"));
      assert.ok(userLogs.some((l) => l.action === "USER_UNBLOCK"));
    },
  },
  {
    id: "T1-E8-05",
    tier: 1,
    area: "E8",
    title: "GET /admin/dashboard sums revenue via priceFinal ?? priceQuoted and /admin/bookings filters by status",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const prov = await fixtures.createApprovedProvider({ price: 500 });
      const consumer = await fixtures.getSharedConsumer();

      const beforeDash = await http.api<{
        kpis: { users: number; pendingProviders: number; bookings: number; revenue: number };
      }>("/admin/dashboard", { method: "GET", token: admin.adminToken });
      assert.equal(beforeDash.status, 200);
      const revBefore = beforeDash.json!.kpis.revenue;

      // Complete booking with priceFinal = 550 (within +20% of 500)
      const bRes = await http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "Admin KPI Street",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(bRes.status, 201);
      const bookingId = bRes.json!.booking.id;

      await http.api(`/bookings/${bookingId}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "CONFIRMED" },
      });
      await http.api(`/bookings/${bookingId}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "IN_PROGRESS" },
      });
      const codeRes = await http.api<{ code: string }>(`/bookings/${bookingId}/completion-code`, {
        method: "GET",
        token: consumer.accessToken,
      });
      await http.api(`/bookings/${bookingId}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "COMPLETED", otp: codeRes.json!.code, priceFinal: 550 },
      });

      const afterDash = await http.api<{
        kpis: { users: number; pendingProviders: number; bookings: number; revenue: number };
      }>("/admin/dashboard", { method: "GET", token: admin.adminToken });
      assert.equal(afterDash.status, 200);
      assert.equal(
        afterDash.json?.kpis.revenue,
        revBefore + 550,
        `Dashboard revenue must use priceFinal ?? priceQuoted (expected +550, got +${(afterDash.json?.kpis.revenue ?? 0) - revBefore})`,
      );

      const adminBookings = await http.api<{
        bookings: Array<{ id: string; status: string }>;
      }>("/admin/bookings?status=COMPLETED", {
        method: "GET",
        token: admin.adminToken,
      });
      assert.equal(adminBookings.status, 200);
      assert.ok(adminBookings.json?.bookings.some((b) => b.id === bookingId));
      assert.ok(adminBookings.json!.bookings.every((b) => b.status === "COMPLETED"));
    },
  },
  {
    id: "T2-E8-01",
    tier: 2,
    area: "E8",
    title: "RBAC Token Boundary: ADMIN accessToken (non-adminToken) receives 403 on /admin/* and catalog writes",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const cat = await fixtures.getRunCatalog();

      const dashWithAccess = await http.api("/admin/dashboard", {
        method: "GET",
        token: admin.accessToken,
      });
      assert.equal(
        dashWithAccess.status,
        403,
        `Regular accessToken of ADMIN user must receive 403 on /admin/dashboard, got ${dashWithAccess.status}`,
      );

      const writeWithAccess = await http.api("/catalog/services", {
        method: "POST",
        token: admin.accessToken,
        json: { name: "Bypass Attempt", categoryId: cat.category.id, basePrice: 100 },
      });
      assert.equal(
        writeWithAccess.status,
        403,
        `Regular accessToken of ADMIN user must receive 403 on POST /catalog/services, got ${writeWithAccess.status}`,
      );
    },
  },
  {
    id: "T2-E8-02",
    tier: 2,
    area: "E8",
    title: "Unauthenticated request returns 401 and consumer token returns 403 across /admin/* endpoints",
    run: async ({ http, fixtures }) => {
      const consumer = await fixtures.getSharedConsumer();
      for (const path of ["/admin/dashboard", "/admin/users", "/admin/providers", "/admin/audit-logs"]) {
        const unauth = await http.api(path, { method: "GET" });
        assert.equal(unauth.status, 401, `Expected 401 for unauth ${path}, got ${unauth.status}`);

        const cons = await http.api(path, { method: "GET", token: consumer.accessToken });
        assert.equal(cons.status, 403, `Expected 403 for consumer on ${path}, got ${cons.status}`);
      }
    },
  },
  {
    id: "T2-E8-03",
    tier: 2,
    area: "E8",
    title: "Admin endpoints reject invalid enum query params with 400 (never 500)",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const paths = [
        "/admin/providers?status=BOGUS",
        "/admin/users?role=HACKER",
        "/admin/users?status=DELETED",
        "/admin/bookings?status=XYZ",
      ];
      for (const p of paths) {
        const res = await http.api(p, { method: "GET", token: admin.adminToken });
        assertNoInternalErrorLeak(res, p);
        assertValidationErrorEnvelope(res, `invalid query enum ${p}`);
      }
    },
  },
  {
    id: "T2-E8-04",
    tier: 2,
    area: "E8",
    title: "BlockUserSchema rejects short/empty/long reason (400) and missing user ID (404)",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const target = await fixtures.createUser("Block Bounds");

      for (const reason of ["ab", "", "x".repeat(501)]) {
        const res = await http.api(`/admin/users/${target.user.id}/block`, {
          method: "POST",
          token: admin.adminToken,
          json: { reason },
        });
        assertValidationErrorEnvelope(res, `block reason len=${reason.length}`);
      }

      const missing = await http.api("/admin/users/clxxxxxxxxxxxxxxxxxxxxxxxxx/block", {
        method: "POST",
        token: admin.adminToken,
        json: { reason: "Valid reason string" },
      });
      assertNoInternalErrorLeak(missing, "block missing user");
      assert.equal(missing.status, 404, `Expected 404 on missing user, got ${missing.status}`);
    },
  },
  {
    id: "T2-E8-05",
    tier: 2,
    area: "E8",
    title: "ReviewProviderSchema rejects invalid action/reason length (400) and missing profile ID (404)",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const prov = await fixtures.createApprovedProvider();

      const badAction = await http.api(`/admin/providers/${prov.profileId}/review`, {
        method: "POST",
        token: admin.adminToken,
        json: { action: "DELETE" },
      });
      assertValidationErrorEnvelope(badAction, "review invalid action=DELETE");

      const longReason = await http.api(`/admin/providers/${prov.profileId}/review`, {
        method: "POST",
        token: admin.adminToken,
        json: { action: "REJECT", reason: "r".repeat(501) },
      });
      assertValidationErrorEnvelope(longReason, "review reason >500");

      const missing = await http.api("/admin/providers/clxxxxxxxxxxxxxxxxxxxxxxxxx/review", {
        method: "POST",
        token: admin.adminToken,
        json: { action: "APPROVE" },
      });
      assert.equal(missing.status, 404);
    },
  },
];
