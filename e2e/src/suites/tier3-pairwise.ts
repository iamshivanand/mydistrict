import assert from "node:assert/strict";
import {
  assertSecurityHeaders,
  buildOnboardFormData,
  hmacSha256Hex,
  scanForbiddenKeys,
} from "../fixtures.js";
import type { TestDefinition } from "../test-types.js";

export const tier3PairwiseTests: TestDefinition[] = [
  {
    id: "T3-01",
    tier: 3,
    area: "E5",
    areasInvolved: ["E5", "E7", "E8"],
    title: "OFFLINE x COMPLETED x priceFinal=priceQuoted*1.1 updates CASH_COLLECTED and admin revenue",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const prov = await fixtures.createApprovedProvider({ price: 500 });
      const consumer = await fixtures.getSharedConsumer();

      const dashBefore = await http.api<{ kpis: { revenue: number } }>("/admin/dashboard", {
        method: "GET",
        token: admin.adminToken,
      });
      const revBefore = dashBefore.json!.kpis.revenue;

      const b = await http.api<{ booking: { id: string; priceQuoted: number } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "T3-01 Street, District",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(b.status, 201);
      const id = b.json!.booking.id;
      const expectedFinal = Math.round(b.json!.booking.priceQuoted * 1.1);

      await http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "CONFIRMED" },
      });
      await http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "IN_PROGRESS" },
      });
      const code = (
        await http.api<{ code: string }>(`/bookings/${id}/completion-code`, {
          method: "GET",
          token: consumer.accessToken,
        })
      ).json!.code;

      const comp = await http.api<{
        booking: { status: string; paymentStatus: string; priceFinal: number };
      }>(`/bookings/${id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "COMPLETED", otp: code, priceFinal: expectedFinal },
      });
      assert.equal(comp.status, 200);
      assert.equal(comp.json?.booking.status, "COMPLETED");
      assert.equal(comp.json?.booking.paymentStatus, "CASH_COLLECTED");
      assert.equal(comp.json?.booking.priceFinal, expectedFinal);

      const dashAfter = await http.api<{ kpis: { revenue: number } }>("/admin/dashboard", {
        method: "GET",
        token: admin.adminToken,
      });
      assert.equal(dashAfter.json!.kpis.revenue, revBefore + expectedFinal);
    },
  },
  {
    id: "T3-02",
    tier: 3,
    area: "E5",
    areasInvolved: ["E5", "E6", "E7"],
    title: "ONLINE x PENDING x CANCELLED blocks review and maintains payment consistency",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider({ price: 450 });
      const consumer = await fixtures.getSharedConsumer();

      const b = await http.api<{ booking: { id: string; paymentStatus: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "T3-02 Cancel Online St",
          paymentMode: "ONLINE",
        },
      });
      assert.equal(b.status, 201);
      assert.equal(b.json?.booking.paymentStatus, "PENDING");
      const id = b.json!.booking.id;

      await http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "CONFIRMED" },
      });

      const cancel = await http.api<{ booking: { status: string } }>(`/bookings/${id}/status`, {
        method: "PATCH",
        token: consumer.accessToken,
        json: { status: "CANCELLED", reason: "No longer needed" },
      });
      assert.equal(cancel.status, 200);
      assert.equal(cancel.json?.booking.status, "CANCELLED");

      const rev = await http.api(`/bookings/${id}/review`, {
        method: "POST",
        token: consumer.accessToken,
        json: { rating: 2 },
      });
      assert.equal(rev.status, 400);
    },
  },
  {
    id: "T3-03",
    tier: 3,
    area: "E7",
    areasInvolved: ["E5", "E6", "E7"],
    title: "ONLINE x Webhook(payment.captured) x DuplicateDelivery=true followed by completion & review",
    run: async ({ http, fixtures, config }) => {
      const prov = await fixtures.createApprovedProvider({ price: 700 });
      const consumer = await fixtures.getSharedConsumer();

      const b = await http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "T3-03 Webhook Completion St",
          paymentMode: "ONLINE",
        },
      });
      assert.equal(b.status, 201);
      const id = b.json!.booking.id;

      const orderRes = await http.api<{ orderId: string }>("/payments/razorpay/order", {
        method: "POST",
        token: consumer.accessToken,
        json: { bookingId: id },
      });
      assert.equal(orderRes.status, 200);

      const whBody = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: `pay_t303_${Date.now()}`,
              order_id: orderRes.json!.orderId,
              notes: { bookingId: id },
            },
          },
        },
      });
      const sig = hmacSha256Hex(config.razorpayWebhookSecret, whBody);

      assert.equal(
        (
          await http.api("/payments/razorpay/webhook", {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Razorpay-Signature": sig },
            rawBody: whBody,
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await http.api("/payments/razorpay/webhook", {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Razorpay-Signature": sig },
            rawBody: whBody,
          })
        ).status,
        200,
      );

      await http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "CONFIRMED" },
      });
      await http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "IN_PROGRESS" },
      });
      const code = (
        await http.api<{ code: string }>(`/bookings/${id}/completion-code`, {
          method: "GET",
          token: consumer.accessToken,
        })
      ).json!.code;
      const comp = await http.api<{ booking: { status: string; paymentStatus: string } }>(
        `/bookings/${id}/status`,
        {
          method: "PATCH",
          token: prov.accessToken,
          json: { status: "COMPLETED", otp: code },
        },
      );
      assert.equal(comp.status, 200);
      assert.equal(comp.json?.booking.paymentStatus, "PAID");

      const rev = await http.api(`/bookings/${id}/review`, {
        method: "POST",
        token: consumer.accessToken,
        json: { rating: 5, comment: "Smooth online webhook flow" },
      });
      assert.equal(rev.status, 201);
    },
  },
  {
    id: "T3-04",
    tier: 3,
    area: "E4",
    areasInvolved: ["E2", "E3", "E4"],
    title: "Category(requiresCertificate=true, requiresLocation=true) x showLocation=false x lat=0,lng=0",
    run: async ({ http, fixtures }) => {
      const cat = await fixtures.getRunCatalog();
      const { service } = await fixtures.createCategoryAndService({
        prefix: "t304",
        requiresCertificate: true,
        requiresLocation: true,
      });

      const prov = await fixtures.createApprovedProvider({
        districtId: cat.district.id,
        pincode: cat.pincode.code,
        serviceIds: [service.id],
        lat: 0,
        lng: 0,
        showLocation: false,
        includeCertificate: true,
      });

      const detail = await http.api<{
        provider: { lat: number | null; lng: number | null; showLocation: boolean };
      }>(`/providers/${prov.profileId}`, { method: "GET" });
      assert.equal(detail.status, 200);
      assert.equal(detail.json?.provider.showLocation, false);
      assert.equal(detail.json?.provider.lat, null);
      assert.equal(detail.json?.provider.lng, null);
    },
  },
  {
    id: "T3-05",
    tier: 3,
    area: "E4",
    areasInvolved: ["E3", "E4"],
    title: "Category(flags=false) x idNumber=\"\" x showLocation=true exposes numeric coords and strips KYC PII",
    run: async ({ http, fixtures }) => {
      const cat = await fixtures.getRunCatalog();
      const admin = await fixtures.getAdminSession();
      const user = await fixtures.createUser("T3-05 Provider");

      const onboard = await http.api<{ profile: { id: string } }>("/providers/onboard", {
        method: "POST",
        token: user.accessToken,
        formData: buildOnboardFormData({
          displayName: "T3-05 Clean Provider",
          addressLine: "55 Open Air Rd, City",
          pincode: cat.pincode.code,
          districtId: cat.district.id,
          lat: 26.8467,
          lng: 80.9462,
          showLocation: true,
          idType: "OTHER",
          idNumber: "",
          serviceIds: [cat.service.id],
          consentAccepted: true,
        }),
      });
      assert.equal(onboard.status, 201);
      const profileId = onboard.json!.profile.id;

      await http.api(`/admin/providers/${profileId}/review`, {
        method: "POST",
        token: admin.adminToken,
        json: { action: "APPROVE" },
      });

      const detail = await http.api<{
        provider: { lat: number | null; lng: number | null };
      }>(`/providers/${profileId}`, { method: "GET" });
      assert.equal(detail.status, 200);
      assert.equal(typeof detail.json?.provider.lat, "number");
      assert.equal(typeof detail.json?.provider.lng, "number");
      assert.deepEqual(scanForbiddenKeys(detail.json), []);
    },
  },
  {
    id: "T3-06",
    tier: 3,
    area: "E8",
    areasInvolved: ["E3", "E4", "E8"],
    title: "VerificationStatus=REJECTED -> ReOnboard -> APPROVED transitions visibility cleanly",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const cat = await fixtures.getRunCatalog();
      const user = await fixtures.createUser("T3-06 Reonboard");

      const first = await http.api<{ profile: { id: string } }>("/providers/onboard", {
        method: "POST",
        token: user.accessToken,
        formData: buildOnboardFormData({
          displayName: "T3-06 Co",
          addressLine: "10 Reonboard Ave, City",
          pincode: cat.pincode.code,
          districtId: cat.district.id,
          idType: "PAN",
          serviceIds: [cat.service.id],
          consentAccepted: true,
        }),
      });
      assert.equal(first.status, 201);
      const pid = first.json!.profile.id;

      await http.api(`/admin/providers/${pid}/review`, {
        method: "POST",
        token: admin.adminToken,
        json: { action: "REJECT", reason: "Blurry ID" },
      });
      assert.equal((await http.api(`/providers/${pid}`, { method: "GET" })).status, 404);

      const second = await http.api<{
        profile: { verificationStatus: string; rejectionReason: string | null };
      }>("/providers/onboard", {
        method: "POST",
        token: user.accessToken,
        formData: buildOnboardFormData({
          displayName: "T3-06 Co Updated",
          addressLine: "10 Reonboard Ave, City",
          pincode: cat.pincode.code,
          districtId: cat.district.id,
          idType: "PAN",
          serviceIds: [cat.service.id],
          consentAccepted: true,
        }),
      });
      assert.equal(second.status, 201);
      assert.equal(second.json?.profile.verificationStatus, "PENDING");
      assert.equal(second.json?.profile.rejectionReason, null);

      await http.api(`/admin/providers/${pid}/review`, {
        method: "POST",
        token: admin.adminToken,
        json: { action: "APPROVE" },
      });
      assert.equal((await http.api(`/providers/${pid}`, { method: "GET" })).status, 200);
    },
  },
  {
    id: "T3-07",
    tier: 3,
    area: "E8",
    areasInvolved: ["E1", "E4", "E8"],
    title: "UserRole=ADMIN x OnboardProvider x TokenKind(accessToken vs adminToken)",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const cat = await fixtures.getRunCatalog();

      const onboard = await http.api("/providers/onboard", {
        method: "POST",
        token: admin.accessToken,
        formData: buildOnboardFormData({
          displayName: "Admin Dual Role",
          addressLine: "1 Admin Dual Plaza, City",
          pincode: cat.pincode.code,
          districtId: cat.district.id,
          idType: "PAN",
          serviceIds: [cat.service.id],
          consentAccepted: true,
        }),
      });
      assert.equal(onboard.status, 201);

      const me = await http.api<{ user: { role: string } }>("/auth/me", {
        method: "GET",
        token: admin.accessToken,
      });
      assert.ok(me.json?.user.role === "ADMIN" || me.json?.user.role === "SUPER_ADMIN");

      const accessBlocked = await http.api("/admin/providers/pending", {
        method: "GET",
        token: admin.accessToken,
      });
      assert.equal(accessBlocked.status, 403);

      const adminAllowed = await http.api("/admin/providers/pending", {
        method: "GET",
        token: admin.adminToken,
      });
      assert.equal(adminAllowed.status, 200);
    },
  },
  {
    id: "T3-08",
    tier: 3,
    area: "E1",
    areasInvolved: ["E1", "E8"],
    title: "UserStatus=ACTIVE -> BLOCKED -> ACTIVE x refreshToken revocation & recovery",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const user = await fixtures.createUser("T3-08 Cycle");

      await http.api(`/admin/users/${user.user.id}/block`, {
        method: "POST",
        token: admin.adminToken,
        json: { reason: "Temporary suspension" },
      });

      const blockedRefresh = await http.api("/auth/refresh", {
        method: "POST",
        json: { refreshToken: user.refreshToken },
      });
      assert.ok(blockedRefresh.status === 401 || blockedRefresh.status === 403);

      const blockedMe = await http.api("/auth/me", {
        method: "GET",
        token: user.accessToken,
      });
      assert.equal(blockedMe.status, 403);

      const unblockRes = await http.api<{ user?: { status?: string } }>(
        `/admin/users/${user.user.id}/unblock`,
        {
          method: "POST",
          token: admin.adminToken,
          json: {},
        },
      );
      assert.equal(unblockRes.status, 200, `Unblock failed: ${unblockRes.rawText}`);
      assert.equal(unblockRes.json?.user?.status, "ACTIVE");

      const adminSearch = await http.api<{ users: Array<{ id: string; status: string }> }>(
        `/admin/users?q=${encodeURIComponent(user.phone)}`,
        { method: "GET", token: admin.adminToken },
      );
      assert.equal(adminSearch.status, 200);
      assert.equal(
        adminSearch.json?.users.find((u) => u.id === user.user.id)?.status,
        "ACTIVE",
      );

      const relogin = await fixtures.authenticatePhoneRespectingCooldown(user.phone);
      assert.equal(relogin.user.status, "ACTIVE");
    },
  },
  {
    id: "T3-09",
    tier: 3,
    area: "E5",
    areasInvolved: ["E1", "E5", "E8"],
    title: "SUSPENDED provider profile and BLOCKED provider user both reject new consumer bookings",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const consumer = await fixtures.getSharedConsumer();

      const provSuspended = await fixtures.createApprovedProvider();
      await http.api(`/admin/providers/${provSuspended.profileId}/review`, {
        method: "POST",
        token: admin.adminToken,
        json: { action: "SUSPEND", reason: "Audit hold" },
      });
      const r1 = await http.api("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: provSuspended.userId,
          serviceId: provSuspended.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "T3-09 Suspended Prov St",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(r1.status, 400);

      const provBlocked = await fixtures.createApprovedProvider();
      await http.api(`/admin/users/${provBlocked.userId}/block`, {
        method: "POST",
        token: admin.adminToken,
        json: { reason: "Blocked provider check" },
      });
      const r2 = await http.api("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: provBlocked.userId,
          serviceId: provBlocked.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "T3-09 Blocked Prov St",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(r2.status, 400);
    },
  },
  {
    id: "T3-10",
    tier: 3,
    area: "E4",
    areasInvolved: ["E3", "E4", "E5"],
    title: "ProviderService(active=true -> false) hides from discovery and rejects new bookings",
    run: async ({ http, fixtures }) => {
      const { service } = await fixtures.createCategoryAndService({ prefix: "t310" });
      const prov = await fixtures.createApprovedProvider({ serviceIds: [service.id] });
      const consumer = await fixtures.getSharedConsumer();

      await http.api("/providers/me/pricing", {
        method: "PUT",
        token: prov.accessToken,
        json: { items: [{ serviceId: service.id, price: 450, active: false }] },
      });

      const list = await http.api<{ providers: Array<{ id: string }> }>(
        `/providers?serviceId=${encodeURIComponent(service.id)}`,
        { method: "GET" },
      );
      assert.ok(!list.json?.providers.some((p) => p.id === prov.profileId));

      const detail = await http.api<{ provider: { services: Array<{ serviceId: string }> } }>(
        `/providers/${prov.profileId}`,
        { method: "GET" },
      );
      assert.ok(!detail.json?.provider.services.some((s) => s.serviceId === service.id));

      const book = await http.api("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: service.id,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "T3-10 Inactive Service St",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(book.status, 400);
    },
  },
  {
    id: "T3-11",
    tier: 3,
    area: "E6",
    areasInvolved: ["E3", "E6"],
    title: "MultipleReviews(1, 5) across consumers update avgRating=3.0 and discovery sort ranking",
    run: async ({ http, fixtures }) => {
      const { district, pincode } = await fixtures.createDistrictAndPincode("t311");
      const { service } = await fixtures.createCategoryAndService({ prefix: "t311" });
      const provHigh = await fixtures.createApprovedProvider({
        displayName: "High Rated Prov",
        districtId: district.id,
        pincode: pincode.code,
        serviceIds: [service.id],
      });
      const provMid = await fixtures.createApprovedProvider({
        displayName: "Mid Rated Prov",
        districtId: district.id,
        pincode: pincode.code,
        serviceIds: [service.id],
      });

      const c1 = await fixtures.getSharedConsumer();
      const c2 = await fixtures.getSharedSecondaryConsumer();

      const completeAndReview = async (
        prov: typeof provHigh,
        consumer: typeof c1,
        rating: number,
        comment?: string,
      ) => {
        const b = await http.api<{ booking: { id: string } }>("/bookings", {
          method: "POST",
          token: consumer.accessToken,
          json: {
            providerId: prov.userId,
            serviceId: service.id,
            scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
            addressText: "T3-11 Review St",
            paymentMode: "OFFLINE",
          },
        });
        const id = b.json!.booking.id;
        await http.api(`/bookings/${id}/status`, {
          method: "PATCH",
          token: prov.accessToken,
          json: { status: "CONFIRMED" },
        });
        await http.api(`/bookings/${id}/status`, {
          method: "PATCH",
          token: prov.accessToken,
          json: { status: "IN_PROGRESS" },
        });
        const code = (
          await http.api<{ code: string }>(`/bookings/${id}/completion-code`, {
            method: "GET",
            token: consumer.accessToken,
          })
        ).json!.code;
        await http.api(`/bookings/${id}/status`, {
          method: "PATCH",
          token: prov.accessToken,
          json: { status: "COMPLETED", otp: code },
        });
        await http.api(`/bookings/${id}/review`, {
          method: "POST",
          token: consumer.accessToken,
          json: { rating, ...(comment !== undefined ? { comment } : {}) },
        });
      };

      await completeAndReview(provHigh, c1, 5, "Excellent!");
      await completeAndReview(provMid, c1, 1, "Late");
      await completeAndReview(provMid, c2, 5);

      const midDetail = await http.api<{
        provider: { avgRating: number; totalReviews: number };
      }>(`/providers/${provMid.profileId}`, { method: "GET" });
      assert.equal(midDetail.json?.provider.totalReviews, 2);
      assert.ok(Math.abs((midDetail.json?.provider.avgRating ?? 0) - 3.0) < 0.001);

      const list = await http.api<{ providers: Array<{ id: string; avgRating: number }> }>(
        `/providers?districtId=${encodeURIComponent(district.id)}`,
        { method: "GET" },
      );
      assert.equal(list.status, 200);
      const ids = list.json!.providers.map((p) => p.id);
      const highIdx = ids.indexOf(provHigh.profileId);
      const midIdx = ids.indexOf(provMid.profileId);
      assert.ok(highIdx !== -1 && midIdx !== -1 && highIdx < midIdx);
    },
  },
  {
    id: "T3-12",
    tier: 3,
    area: "E9",
    areasInvolved: ["E2", "E3", "E9"],
    title: "Web(3000) + Admin(3001) SSR with security headers paired with live created catalog service",
    requiresWeb: true,
    requiresAdmin: true,
    run: async ({ http, fixtures, config }) => {
      const { service } = await fixtures.createCategoryAndService({ prefix: "t312", basePrice: 399 });

      const svcList = await http.api<{ services: Array<{ id: string }> }>(
        `/catalog/services?q=${encodeURIComponent(service.name)}`,
        { method: "GET" },
      );
      assert.equal(svcList.status, 200);
      assert.ok(svcList.json?.services.some((s) => s.id === service.id));

      const webRes = await http.web("/providers", { method: "GET" });
      assert.equal(webRes.status, 200);
      assertSecurityHeaders(webRes, config.strictProd, "T3-12 Web /providers");

      const adminRes = await http.admin("/catalog", { method: "GET" });
      assert.equal(adminRes.status, 200);
      assertSecurityHeaders(adminRes, config.strictProd, "T3-12 Admin /catalog");
    },
  },
];
