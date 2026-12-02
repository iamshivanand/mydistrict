import assert from "node:assert/strict";
import {
  assertSecurityHeaders,
  buildOnboardFormData,
  hmacSha256Hex,
  scanForbiddenKeys,
} from "../fixtures.js";
import type { TestDefinition } from "../test-types.js";

export const tier4ScenarioTests: TestDefinition[] = [
  {
    id: "T4-01",
    tier: 4,
    area: "E5",
    areasInvolved: ["E1", "E2", "E3", "E4", "E5", "E6", "E8"],
    title: "T4-01: Full Offline Marketplace Lifecycle (Catalog -> Onboard -> Approve -> Discover -> Book -> OTP Complete -> Review -> Admin KPIs)",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const dashStart = (
        await http.api<{ kpis: { revenue: number } }>("/admin/dashboard", {
          method: "GET",
          token: admin.adminToken,
        })
      ).json!.kpis.revenue;

      const { district, pincode } = await fixtures.createDistrictAndPincode("t401");
      const { service } = await fixtures.createCategoryAndService({ prefix: "t401", basePrice: 500 });

      // User A onboards and sets pricing to 650
      const userA = await fixtures.createUser("T4-01 Provider A");
      const onboard = await http.api<{ profile: { id: string } }>("/providers/onboard", {
        method: "POST",
        token: userA.accessToken,
        formData: buildOnboardFormData({
          displayName: `T4-01 Electrician ${fixtures.uniqueSlug("elec")}`,
          addressLine: "10 Powerhouse Lane, District",
          pincode: pincode.code,
          districtId: district.id,
          lat: 28.5355,
          lng: 77.391,
          showLocation: true,
          idType: "AADHAAR",
          idNumber: "987654321098",
          serviceIds: [service.id],
          consentAccepted: true,
        }),
      });
      assert.equal(onboard.status, 201);
      const profileId = onboard.json!.profile.id;

      await http.api("/providers/me/pricing", {
        method: "PUT",
        token: userA.accessToken,
        json: { items: [{ serviceId: service.id, price: 650, active: true }] },
      });

      // Pre-approval: excluded from discovery & 404 on detail
      const preList = await http.api<{ providers: Array<{ id: string }> }>(
        `/providers?districtId=${encodeURIComponent(district.id)}`,
        { method: "GET" },
      );
      assert.ok(!preList.json?.providers.some((p) => p.id === profileId));
      assert.equal((await http.api(`/providers/${profileId}`, { method: "GET" })).status, 404);

      // Admin approves A + verify audit log
      const approve = await http.api(`/admin/providers/${profileId}/review`, {
        method: "POST",
        token: admin.adminToken,
        json: { action: "APPROVE" },
      });
      assert.equal(approve.status, 200);

      const logs = await http.api<{ logs: Array<{ action: string; targetId: string }> }>(
        "/admin/audit-logs",
        { method: "GET", token: admin.adminToken },
      );
      assert.ok(
        logs.json?.logs.some((l) => l.targetId === profileId && l.action === "PROVIDER_APPROVE"),
      );

      // Consumer B discovers A with zero PII leaked & numeric coords
      const consumerB = await fixtures.getSharedConsumer();
      const disc = await http.api<{
        providers: Array<{ id: string; lat: number | null; lng: number | null }>;
      }>(`/providers?districtId=${encodeURIComponent(district.id)}&serviceId=${encodeURIComponent(service.id)}`, {
        method: "GET",
      });
      assert.equal(disc.status, 200);
      const found = disc.json?.providers.find((p) => p.id === profileId);
      assert.ok(found);
      assert.equal(typeof found.lat, "number");
      assert.equal(typeof found.lng, "number");
      assert.deepEqual(scanForbiddenKeys(disc.json), []);

      // B books OFFLINE (priceQuoted: 650)
      const book = await http.api<{
        booking: { id: string; priceQuoted: number; paymentStatus: string };
      }>("/bookings", {
        method: "POST",
        token: consumerB.accessToken,
        json: {
          providerId: userA.user.id,
          serviceId: service.id,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "25 Consumer Villa, District",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(book.status, 201);
      assert.equal(book.json?.booking.priceQuoted, 650);
      assert.equal(book.json?.booking.paymentStatus, "CASH_DUE");
      const bookingId = book.json!.booking.id;

      const otp = (
        await http.api<{ code: string }>(`/bookings/${bookingId}/completion-code`, {
          method: "GET",
          token: consumerB.accessToken,
        })
      ).json!.code;

      await http.api(`/bookings/${bookingId}/status`, {
        method: "PATCH",
        token: userA.accessToken,
        json: { status: "CONFIRMED" },
      });
      await http.api(`/bookings/${bookingId}/status`, {
        method: "PATCH",
        token: userA.accessToken,
        json: { status: "IN_PROGRESS" },
      });
      const complete = await http.api<{
        booking: { status: string; paymentStatus: string; priceFinal: number };
      }>(`/bookings/${bookingId}/status`, {
        method: "PATCH",
        token: userA.accessToken,
        json: { status: "COMPLETED", otp, priceFinal: 700 },
      });
      assert.equal(complete.status, 200);
      assert.equal(complete.json?.booking.status, "COMPLETED");
      assert.equal(complete.json?.booking.paymentStatus, "CASH_COLLECTED");
      assert.equal(complete.json?.booking.priceFinal, 700);

      // B submits 5-star review
      const rev = await http.api(`/bookings/${bookingId}/review`, {
        method: "POST",
        token: consumerB.accessToken,
        json: { rating: 5, comment: "Top-notch service" },
      });
      assert.equal(rev.status, 201);

      const provDetail = await http.api<{
        provider: { avgRating: number; totalReviews: number };
      }>(`/providers/${profileId}`, { method: "GET" });
      assert.equal(provDetail.json?.provider.avgRating, 5);
      assert.equal(provDetail.json?.provider.totalReviews, 1);

      const dashEnd = (
        await http.api<{ kpis: { revenue: number } }>("/admin/dashboard", {
          method: "GET",
          token: admin.adminToken,
        })
      ).json!.kpis.revenue;
      assert.equal(dashEnd, dashStart + 700);
    },
  },
  {
    id: "T4-02",
    tier: 4,
    area: "E7",
    areasInvolved: ["E1", "E5", "E6", "E7"],
    title: "T4-02: Online Razorpay Order, BOLA Reject, Webhook Signature + Idempotency & Completion",
    run: async ({ http, fixtures, config }) => {
      const prov = await fixtures.createApprovedProvider({ price: 800 });
      const consumerC = await fixtures.getSharedConsumer();
      const attackerD = await fixtures.getSharedSecondaryConsumer();

      const book = await http.api<{ booking: { id: string; paymentStatus: string } }>("/bookings", {
        method: "POST",
        token: consumerC.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "42 Online Blvd, District",
          paymentMode: "ONLINE",
        },
      });
      assert.equal(book.status, 201);
      assert.equal(book.json?.booking.paymentStatus, "PENDING");
      const bookingId = book.json!.booking.id;

      // Attacker D BOLA attempt
      const bola = await http.api("/payments/razorpay/verify", {
        method: "POST",
        token: attackerD.accessToken,
        json: {
          bookingId,
          razorpay_payment_id: "pay_bola_attack",
          razorpay_signature: "0".repeat(64),
        },
      });
      assert.ok(bola.status === 403 || bola.status === 404);

      const orderRes = await http.api<{ orderId: string }>("/payments/razorpay/order", {
        method: "POST",
        token: consumerC.accessToken,
        json: { bookingId },
      });
      assert.equal(orderRes.status, 200);

      const whBody = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: `pay_t402_${Date.now()}`,
              order_id: orderRes.json!.orderId,
              notes: { bookingId },
            },
          },
        },
      });

      // Invalid webhook signature -> 400
      const badWh = await http.api("/payments/razorpay/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Razorpay-Signature": "deadbeef",
        },
        rawBody: whBody,
      });
      assert.equal(badWh.status, 400);

      // Valid webhook signature -> 200 + PAID + duplicate idempotent
      const validSig = hmacSha256Hex(config.razorpayWebhookSecret, whBody);
      assert.equal(
        (
          await http.api("/payments/razorpay/webhook", {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Razorpay-Signature": validSig },
            rawBody: whBody,
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await http.api("/payments/razorpay/webhook", {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Razorpay-Signature": validSig },
            rawBody: whBody,
          })
        ).status,
        200,
      );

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
      const otp = (
        await http.api<{ code: string }>(`/bookings/${bookingId}/completion-code`, {
          method: "GET",
          token: consumerC.accessToken,
        })
      ).json!.code;
      const comp = await http.api<{ booking: { status: string; paymentStatus: string } }>(
        `/bookings/${bookingId}/status`,
        {
          method: "PATCH",
          token: prov.accessToken,
          json: { status: "COMPLETED", otp },
        },
      );
      assert.equal(comp.status, 200);
      assert.equal(comp.json?.booking.paymentStatus, "PAID");

      const rev = await http.api(`/bookings/${bookingId}/review`, {
        method: "POST",
        token: consumerC.accessToken,
        json: { rating: 5, comment: "Verified online payment" },
      });
      assert.equal(rev.status, 201);
    },
  },
  {
    id: "T4-03",
    tier: 4,
    area: "E8",
    areasInvolved: ["E1", "E3", "E4", "E5", "E8"],
    title: "T4-03: Provider Rejection, Re-Onboarding, User Block/Unblock & Audit Log Trail",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const cat = await fixtures.getRunCatalog();
      const consumer = await fixtures.getSharedConsumer();
      const provUser = await fixtures.createUser("T4-03 Prov");

      const onboard1 = await http.api<{ profile: { id: string } }>("/providers/onboard", {
        method: "POST",
        token: provUser.accessToken,
        formData: buildOnboardFormData({
          displayName: "T4-03 Provider",
          addressLine: "77 Recovery Road, District",
          pincode: cat.pincode.code,
          districtId: cat.district.id,
          idType: "PAN",
          serviceIds: [cat.service.id],
          consentAccepted: true,
        }),
      });
      assert.equal(onboard1.status, 201);
      const pid = onboard1.json!.profile.id;

      await http.api(`/admin/providers/${pid}/review`, {
        method: "POST",
        token: admin.adminToken,
        json: { action: "REJECT", reason: "Blurry selfie" },
      });

      const statusRej = await http.api<{
        profile: { verificationStatus: string; rejectionReason: string | null };
      }>("/providers/me/status", { method: "GET", token: provUser.accessToken });
      assert.equal(statusRej.json?.profile.verificationStatus, "REJECTED");
      assert.equal(statusRej.json?.profile.rejectionReason, "Blurry selfie");

      const onboard2 = await http.api<{
        profile: { verificationStatus: string; rejectionReason: string | null };
      }>("/providers/onboard", {
        method: "POST",
        token: provUser.accessToken,
        formData: buildOnboardFormData({
          displayName: "T4-03 Provider",
          addressLine: "77 Recovery Road, District",
          pincode: cat.pincode.code,
          districtId: cat.district.id,
          idType: "PAN",
          serviceIds: [cat.service.id],
          consentAccepted: true,
        }),
      });
      assert.equal(onboard2.status, 201);
      assert.equal(onboard2.json?.profile.verificationStatus, "PENDING");
      assert.equal(onboard2.json?.profile.rejectionReason, null);

      await http.api(`/admin/providers/${pid}/review`, {
        method: "POST",
        token: admin.adminToken,
        json: { action: "APPROVE" },
      });

      // Block user -> refresh & /me & new bookings fail
      await http.api(`/admin/users/${provUser.user.id}/block`, {
        method: "POST",
        token: admin.adminToken,
        json: { reason: "T4-03 block test" },
      });
      const rBlocked = await http.api("/auth/refresh", {
        method: "POST",
        json: { refreshToken: provUser.refreshToken },
      });
      assert.ok(rBlocked.status === 401 || rBlocked.status === 403);
      assert.equal(
        (await http.api("/auth/me", { method: "GET", token: provUser.accessToken })).status,
        403,
      );
      const bookBlocked = await http.api("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: provUser.user.id,
          serviceId: cat.service.id,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "T4-03 Blocked Target St",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(bookBlocked.status, 400);

      // Unblock -> verify status ACTIVE + fresh login (respecting cooldown) & audit logs complete
      const unblockRes = await http.api<{ user?: { status?: string } }>(
        `/admin/users/${provUser.user.id}/unblock`,
        {
          method: "POST",
          token: admin.adminToken,
          json: {},
        },
      );
      assert.equal(unblockRes.status, 200, `Unblock failed: ${unblockRes.rawText}`);
      assert.equal(unblockRes.json?.user?.status, "ACTIVE");

      const adminSearch = await http.api<{ users: Array<{ id: string; status: string }> }>(
        `/admin/users?q=${encodeURIComponent(provUser.phone)}`,
        { method: "GET", token: admin.adminToken },
      );
      assert.equal(adminSearch.status, 200);
      assert.equal(
        adminSearch.json?.users.find((u) => u.id === provUser.user.id)?.status,
        "ACTIVE",
      );

      const freshLogin = await fixtures.authenticatePhoneRespectingCooldown(provUser.phone);
      assert.equal(freshLogin.user.status, "ACTIVE");

      const logs = (
        await http.api<{ logs: Array<{ action: string; targetId: string }> }>("/admin/audit-logs", {
          method: "GET",
          token: admin.adminToken,
        })
      ).json!.logs;
      assert.ok(logs.some((l) => l.targetId === pid && l.action === "PROVIDER_REJECT"));
      assert.ok(logs.some((l) => l.targetId === pid && l.action === "PROVIDER_APPROVE"));
      assert.ok(logs.some((l) => l.targetId === provUser.user.id && l.action === "USER_BLOCK"));
      assert.ok(logs.some((l) => l.targetId === provUser.user.id && l.action === "USER_UNBLOCK"));
    },
  },
  {
    id: "T4-04",
    tier: 4,
    area: "E5",
    areasInvolved: ["E1", "E5", "E6"],
    title: "T4-04: Consumer Cancellation Lifecycle & Self-Booking Guard",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider();
      const consumer = await fixtures.getSharedConsumer();

      // 1. Cancel REQUESTED booking -> review blocked
      const b1 = await http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "T4-04 Cancel 1",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(b1.status, 201);
      const id1 = b1.json!.booking.id;
      assert.equal(
        (
          await http.api(`/bookings/${id1}/status`, {
            method: "PATCH",
            token: consumer.accessToken,
            json: { status: "CANCELLED", reason: "Changed mind" },
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await http.api(`/bookings/${id1}/review`, {
            method: "POST",
            token: consumer.accessToken,
            json: { rating: 1 },
          })
        ).status,
        400,
      );

      // 2. Booking moves to IN_PROGRESS -> consumer cannot cancel
      const b2 = await http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 7200_000).toISOString(),
          addressText: "T4-04 InProgress 2",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(b2.status, 201);
      const id2 = b2.json!.booking.id;
      await http.api(`/bookings/${id2}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "CONFIRMED" },
      });
      await http.api(`/bookings/${id2}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "IN_PROGRESS" },
      });
      const lateCancel = await http.api(`/bookings/${id2}/status`, {
        method: "PATCH",
        token: consumer.accessToken,
        json: { status: "CANCELLED" },
      });
      assert.equal(lateCancel.status, 400);

      // 3. Provider self-booking rejected
      const selfBook = await http.api("/bookings", {
        method: "POST",
        token: prov.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "T4-04 Self Book",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(selfBook.status, 400);
    },
  },
  {
    id: "T4-05",
    tier: 4,
    area: "E1",
    areasInvolved: ["E1", "E2", "E8"],
    title: "T4-05: Auth Hardening, OTP Attempt Cap, Refresh Rotation, Logout & Admin RBAC Token Boundary",
    run: async ({ http, fixtures, config }) => {
      // Wrong OTP cap on dedicated phone
      const lockedPhone = fixtures.uniquePhone("6");
      const sendLocked = await fixtures.sendOtp(lockedPhone);
      assert.equal(
        sendLocked.status,
        200,
        `Expected 200 on send-otp for lockedPhone, got ${sendLocked.status}: ${sendLocked.rawText}`,
      );
      for (let i = 0; i < 5; i++) {
        const r = await fixtures.verifyOtp(lockedPhone, "000000");
        assert.ok(
          r.status === 400 || r.status === 429,
          `Expected 400 or 429 on wrong OTP #${i + 1}, got ${r.status}: ${r.rawText}`,
        );
      }
      const finalTry = await fixtures.verifyOtp(lockedPhone, config.mockOtp);
      assert.ok(
        finalTry.status === 400 || finalTry.status === 429,
        `Valid OTP must be rejected after 5 wrong attempts, got ${finalTry.status}: ${finalTry.rawText}`,
      );

      // Refresh rotation + replay reject + logout revocation
      const freshUser = await fixtures.createUser("T4-05 Token User");
      const r1 = await http.api<{ accessToken: string; refreshToken: string }>("/auth/refresh", {
        method: "POST",
        json: { refreshToken: freshUser.refreshToken },
      });
      assert.equal(r1.status, 200);
      assert.ok(r1.json?.refreshToken);

      const replay = await http.api("/auth/refresh", {
        method: "POST",
        json: { refreshToken: freshUser.refreshToken },
      });
      assert.equal(replay.status, 401);

      const logout = await http.api("/auth/logout", {
        method: "POST",
        token: r1.json.accessToken,
        json: { refreshToken: r1.json.refreshToken },
      });
      assert.ok(logout.status === 200 || logout.status === 204);

      const afterLogout = await http.api("/auth/refresh", {
        method: "POST",
        json: { refreshToken: r1.json.refreshToken },
      });
      assert.equal(afterLogout.status, 401);

      // Admin RBAC token boundary
      const admin = await fixtures.getAdminSession();
      assert.equal(
        (await http.api("/admin/users", { method: "GET", token: admin.accessToken })).status,
        403,
      );
      assert.equal(
        (await http.api("/admin/users", { method: "GET", token: admin.adminToken })).status,
        200,
      );
    },
  },
  {
    id: "T4-06",
    tier: 4,
    area: "E9",
    areasInvolved: ["E2", "E3", "E9"],
    title: "T4-06: Multi-Surface Live Health, Web/Admin SSR Routes, Security Headers & CORS Quarantine",
    requiresWeb: true,
    requiresAdmin: true,
    run: async ({ http, config }) => {
      const health = await http.origin<{ ok: boolean }>("/health", { method: "GET" });
      assert.equal(health.status, 200);
      assert.equal(health.json?.ok, true);

      for (const path of ["/", "/login", "/providers", "/become-provider", "/bookings"]) {
        const res = await http.web(path, { method: "GET" });
        assert.equal(res.status, 200, `Web ${path} failed`);
        assertSecurityHeaders(res, config.strictProd, `T4-06 Web ${path}`);
      }

      for (const path of ["/", "/login", "/providers", "/users", "/catalog"]) {
        const res = await http.admin(path, { method: "GET" });
        assert.equal(res.status, 200, `Admin ${path} failed`);
        assertSecurityHeaders(res, config.strictProd, `T4-06 Admin ${path}`);
      }

      const evilCors = await http.api("/catalog/districts", {
        method: "OPTIONS",
        headers: { Origin: "https://evil.com", "Access-Control-Request-Method": "GET" },
      });
      assert.notEqual(evilCors.headers["access-control-allow-origin"], "https://evil.com");
    },
  },
];
