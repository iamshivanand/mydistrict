import assert from "node:assert/strict";
import type { TestDefinition } from "../test-types.js";

export const e5BookingsTests: TestDefinition[] = [
  {
    id: "T1-E5-01",
    tier: 1,
    area: "E5",
    title: "POST /bookings creates OFFLINE booking with REQUESTED status, CASH_DUE, and provider priceQuoted",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider({ price: 620 });
      const consumer = await fixtures.getSharedConsumer();

      const res = await http.api<{
        booking: {
          id: string;
          status: string;
          paymentMode: string;
          paymentStatus: string;
          priceQuoted: number;
          consumerId: string;
          providerId: string;
        };
      }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "100 Main Street, Sector 4",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${res.rawText}`);
      assert.equal(res.json?.booking.status, "REQUESTED");
      assert.equal(res.json?.booking.paymentMode, "OFFLINE");
      assert.equal(res.json?.booking.paymentStatus, "CASH_DUE");
      assert.equal(res.json?.booking.priceQuoted, 620);
      assert.equal(res.json?.booking.consumerId, consumer.user.id);
      assert.equal(res.json?.booking.providerId, prov.userId);
    },
  },
  {
    id: "T1-E5-02",
    tier: 1,
    area: "E5",
    title: "GET /bookings/mine returns caller-scoped bookings for as=consumer and as=provider",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider({ price: 450 });
      const consumer = await fixtures.getSharedConsumer();

      const bookRes = await http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "200 Park Avenue, District",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(bookRes.status, 201);
      const bookingId = bookRes.json!.booking.id;

      const cMine = await http.api<{ bookings: Array<{ id: string; consumerId: string }> }>(
        "/bookings/mine?as=consumer",
        { method: "GET", token: consumer.accessToken },
      );
      assert.equal(cMine.status, 200);
      assert.ok(cMine.json?.bookings.some((b) => b.id === bookingId));
      assert.ok(cMine.json!.bookings.every((b) => b.consumerId === consumer.user.id));

      const pMine = await http.api<{ bookings: Array<{ id: string; providerId: string }> }>(
        "/bookings/mine?as=provider",
        { method: "GET", token: prov.accessToken },
      );
      assert.equal(pMine.status, 200);
      assert.ok(pMine.json?.bookings.some((b) => b.id === bookingId));
      assert.ok(pMine.json!.bookings.every((b) => b.providerId === prov.userId));
    },
  },
  {
    id: "T1-E5-03",
    tier: 1,
    area: "E5",
    title: "GET /bookings/:id/completion-code returns 6-digit OTP to booking consumer",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider();
      const consumer = await fixtures.getSharedConsumer();

      const bookRes = await http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "300 Ring Road, District",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(bookRes.status, 201);

      const codeRes = await http.api<{ code: string }>(
        `/bookings/${bookRes.json!.booking.id}/completion-code`,
        { method: "GET", token: consumer.accessToken },
      );
      assert.equal(codeRes.status, 200);
      assert.match(codeRes.json?.code ?? "", /^\d{6}$/);
    },
  },
  {
    id: "T1-E5-04",
    tier: 1,
    area: "E5",
    title: "Happy-path state machine transitions REQUESTED -> CONFIRMED -> IN_PROGRESS -> COMPLETED (CASH_COLLECTED)",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider({ price: 500 });
      const consumer = await fixtures.getSharedConsumer();

      const bookRes = await http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "400 State Machine St, District",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(bookRes.status, 201);
      const bookingId = bookRes.json!.booking.id;

      const s1 = await http.api<{ booking: { status: string } }>(`/bookings/${bookingId}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "CONFIRMED" },
      });
      assert.equal(s1.status, 200);
      assert.equal(s1.json?.booking.status, "CONFIRMED");

      const s2 = await http.api<{ booking: { status: string } }>(`/bookings/${bookingId}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "IN_PROGRESS" },
      });
      assert.equal(s2.status, 200);
      assert.equal(s2.json?.booking.status, "IN_PROGRESS");

      const codeRes = await http.api<{ code: string }>(`/bookings/${bookingId}/completion-code`, {
        method: "GET",
        token: consumer.accessToken,
      });
      assert.equal(codeRes.status, 200);

      const s3 = await http.api<{ booking: { status: string; paymentStatus: string } }>(
        `/bookings/${bookingId}/status`,
        {
          method: "PATCH",
          token: prov.accessToken,
          json: { status: "COMPLETED", otp: codeRes.json!.code },
        },
      );
      assert.equal(s3.status, 200);
      assert.equal(s3.json?.booking.status, "COMPLETED");
      assert.equal(s3.json?.booking.paymentStatus, "CASH_COLLECTED");
    },
  },
  {
    id: "T1-E5-05",
    tier: 1,
    area: "E5",
    title: "Consumer can cancel both REQUESTED and CONFIRMED bookings with reason",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider();
      const consumer = await fixtures.getSharedConsumer();

      const b1 = await http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "501 Cancel Ave, District",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(b1.status, 201);
      const c1 = await http.api<{ booking: { status: string; cancelledBy: string } }>(
        `/bookings/${b1.json!.booking.id}/status`,
        {
          method: "PATCH",
          token: consumer.accessToken,
          json: { status: "CANCELLED", reason: "Schedule changed" },
        },
      );
      assert.equal(c1.status, 200);
      assert.equal(c1.json?.booking.status, "CANCELLED");
      assert.equal(c1.json?.booking.cancelledBy, consumer.user.id);

      const b2 = await http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 7200_000).toISOString(),
          addressText: "502 Cancel Ave, District",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(b2.status, 201);
      await http.api(`/bookings/${b2.json!.booking.id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "CONFIRMED" },
      });

      const c2 = await http.api<{ booking: { status: string; cancelledBy: string } }>(
        `/bookings/${b2.json!.booking.id}/status`,
        {
          method: "PATCH",
          token: consumer.accessToken,
          json: { status: "CANCELLED", reason: "Rescheduled" },
        },
      );
      assert.equal(c2.status, 200);
      assert.equal(c2.json?.booking.status, "CANCELLED");
      assert.equal(c2.json?.booking.cancelledBy, consumer.user.id);
    },
  },
  {
    id: "T2-E5-01",
    tier: 2,
    area: "E5",
    title: "POST /bookings rejects self-booking and unapproved/blocked providers with 400",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider();
      const consumer = await fixtures.getSharedConsumer();

      // Self-booking must be rejected (400)
      const selfRes = await http.api("/bookings", {
        method: "POST",
        token: prov.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "Self Booking Address",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(
        selfRes.status,
        400,
        `Self-booking must be rejected with 400, got ${selfRes.status}: ${selfRes.rawText}`,
      );

      // Suspended provider rejected (400)
      const admin = await fixtures.getAdminSession();
      const prov2 = await fixtures.createApprovedProvider();
      await http.api(`/admin/providers/${prov2.profileId}/review`, {
        method: "POST",
        token: admin.adminToken,
        json: { action: "SUSPEND", reason: "E2E suspended check" },
      });
      const suspBook = await http.api("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov2.userId,
          serviceId: prov2.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "Suspended Target Address",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(suspBook.status, 400, `Expected 400 for suspended provider, got ${suspBook.status}`);
    },
  },
  {
    id: "T2-E5-02",
    tier: 2,
    area: "E5",
    title: "Illegal booking state transitions return 400",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider();
      const consumer = await fixtures.getSharedConsumer();

      const b = await http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "Illegal Transition Address",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(b.status, 201);
      const id = b.json!.booking.id;

      // REQUESTED -> IN_PROGRESS (invalid)
      const r1 = await http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "IN_PROGRESS" },
      });
      assert.equal(r1.status, 400);

      // REQUESTED -> COMPLETED (invalid)
      const r2 = await http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "COMPLETED", otp: "123456" },
      });
      assert.equal(r2.status, 400);

      // Cancel then try CANCELLED -> CONFIRMED (invalid)
      const cancel = await http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: consumer.accessToken,
        json: { status: "CANCELLED", reason: "Aborted" },
      });
      assert.equal(cancel.status, 200);

      const r3 = await http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "CONFIRMED" },
      });
      assert.equal(r3.status, 400);
    },
  },
  {
    id: "T2-E5-03",
    tier: 2,
    area: "E5",
    title: "Booking role boundaries block consumer progress updates and third-party status/OTP reads",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider();
      const consumer = await fixtures.getSharedConsumer();
      const outsider = await fixtures.getSharedSecondaryConsumer();

      const b = await http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "RBAC Boundary St",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(b.status, 201);
      const id = b.json!.booking.id;

      // Consumer cannot confirm
      const cConfirm = await http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: consumer.accessToken,
        json: { status: "CONFIRMED" },
      });
      assert.equal(cConfirm.status, 403);

      // Outsider cannot cancel
      const oCancel = await http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: outsider.accessToken,
        json: { status: "CANCELLED" },
      });
      assert.equal(oCancel.status, 403);

      // Provider & outsider cannot read completion-code
      const pCode = await http.api(`/bookings/${id}/completion-code`, {
        method: "GET",
        token: prov.accessToken,
      });
      assert.ok(pCode.status === 403 || pCode.status === 404);

      const oCode = await http.api(`/bookings/${id}/completion-code`, {
        method: "GET",
        token: outsider.accessToken,
      });
      assert.ok(oCode.status === 403 || oCode.status === 404);
    },
  },
  {
    id: "T2-E5-04",
    tier: 2,
    area: "E5",
    title: "Completion OTP rejects wrong codes (400) and locks out after excessive wrong attempts (429)",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider();
      const consumer = await fixtures.getSharedConsumer();

      const b = await http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "OTP Brute Address",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(b.status, 201);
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

      const realCodeRes = await http.api<{ code: string }>(`/bookings/${id}/completion-code`, {
        method: "GET",
        token: consumer.accessToken,
      });
      assert.equal(realCodeRes.status, 200);
      const wrongOtp = realCodeRes.json!.code === "000000" ? "111111" : "000000";

      let lockedOut = false;
      for (let i = 0; i < 6; i++) {
        const res = await http.api(`/bookings/${id}/status`, {
          method: "PATCH",
          token: prov.accessToken,
          json: { status: "COMPLETED", otp: wrongOtp },
        });
        if (res.status === 429) {
          lockedOut = true;
          break;
        }
        assert.equal(res.status, 400, `Expected 400 on wrong completion OTP, got ${res.status}`);
      }

      if (!lockedOut) {
        const afterCap = await http.api(`/bookings/${id}/status`, {
          method: "PATCH",
          token: prov.accessToken,
          json: { status: "COMPLETED", otp: realCodeRes.json!.code },
        });
        assert.ok(
          afterCap.status === 400 || afterCap.status === 429,
          `Completion OTP cap must lock out completion even with valid OTP after 6 wrong guesses, got ${afterCap.status}`,
        );
      }
    },
  },
  {
    id: "T2-E5-05",
    tier: 2,
    area: "E5",
    title: "priceFinal tampering (>1.2x priceQuoted or negative) is rejected with 400 (S-08/F-20)",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider({ price: 299 });
      const consumer = await fixtures.getSharedConsumer();

      const b = await http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "Price Tamper St",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(b.status, 201);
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

      const codeRes = await http.api<{ code: string }>(`/bookings/${id}/completion-code`, {
        method: "GET",
        token: consumer.accessToken,
      });
      assert.equal(codeRes.status, 200);

      const negRes = await http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "COMPLETED", otp: codeRes.json!.code, priceFinal: -10 },
      });
      assert.equal(negRes.status, 400, `Negative priceFinal must return 400, got ${negRes.status}`);

      const inflatedRes = await http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "COMPLETED", otp: codeRes.json!.code, priceFinal: 9999 },
      });
      assert.equal(
        inflatedRes.status,
        400,
        `Inflated priceFinal=9999 (> 299*1.2) must return 400 (S-08), got ${inflatedRes.status}: ${inflatedRes.rawText}`,
      );
    },
  },
];
