import assert from "node:assert/strict";
import { assertValidationErrorEnvelope, hmacSha256Hex } from "../fixtures.js";
import type { TestDefinition } from "../test-types.js";

async function createCompletedBooking(
  ctx: Parameters<TestDefinition["run"]>[0],
  prov: Awaited<ReturnType<typeof ctx.fixtures.createApprovedProvider>>,
  consumer: Awaited<ReturnType<typeof ctx.fixtures.createUser>>,
  paymentMode: "OFFLINE" | "ONLINE" = "OFFLINE",
): Promise<string> {
  const b = await ctx.http.api<{ booking: { id: string } }>("/bookings", {
    method: "POST",
    token: consumer.accessToken,
    json: {
      providerId: prov.userId,
      serviceId: prov.serviceId,
      scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
      addressText: "Review Lifecycle St, District",
      paymentMode,
    },
  });
  assert.equal(b.status, 201, `Create booking failed: ${b.rawText}`);
  const id = b.json!.booking.id;

  assert.equal(
    (
      await ctx.http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "CONFIRMED" },
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await ctx.http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "IN_PROGRESS" },
      })
    ).status,
    200,
  );
  const codeRes = await ctx.http.api<{ code: string }>(`/bookings/${id}/completion-code`, {
    method: "GET",
    token: consumer.accessToken,
  });
  assert.equal(codeRes.status, 200);

  const compRes = await ctx.http.api(`/bookings/${id}/status`, {
    method: "PATCH",
    token: prov.accessToken,
    json: { status: "COMPLETED", otp: codeRes.json!.code },
  });
  assert.equal(compRes.status, 200);
  return id;
}

export const e6ReviewsTests: TestDefinition[] = [
  {
    id: "T1-E6-01",
    tier: 1,
    area: "E6",
    title: "POST /bookings/:id/review succeeds on COMPLETED booking with rating and comment",
    run: async (ctx) => {
      const prov = await ctx.fixtures.createApprovedProvider();
      const consumer = await ctx.fixtures.getSharedConsumer();
      const bookingId = await createCompletedBooking(ctx, prov, consumer);

      const res = await ctx.http.api<{ review: { id: string; rating: number; comment: string } }>(
        `/bookings/${bookingId}/review`,
        {
          method: "POST",
          token: consumer.accessToken,
          json: { rating: 5, comment: "Punctual and clean work" },
        },
      );
      assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${res.rawText}`);
      assert.equal(res.json?.review.rating, 5);
      assert.equal(res.json?.review.comment, "Punctual and clean work");
    },
  },
  {
    id: "T1-E6-02",
    tier: 1,
    area: "E6",
    title: "POST /bookings/:id/review succeeds when optional comment is omitted",
    run: async (ctx) => {
      const prov = await ctx.fixtures.createApprovedProvider();
      const consumer = await ctx.fixtures.getSharedConsumer();
      const bookingId = await createCompletedBooking(ctx, prov, consumer);

      const res = await ctx.http.api<{ review: { id: string; rating: number } }>(
        `/bookings/${bookingId}/review`,
        {
          method: "POST",
          token: consumer.accessToken,
          json: { rating: 4 },
        },
      );
      assert.equal(res.status, 201);
      assert.equal(res.json?.review.rating, 4);
    },
  },
  {
    id: "T1-E6-03",
    tier: 1,
    area: "E6",
    title: "Multiple reviews (5, 3, 4) accurately aggregate totalReviews=3 and avgRating=4",
    run: async (ctx) => {
      const prov = await ctx.fixtures.createApprovedProvider();
      const consumer = await ctx.fixtures.getSharedConsumer();

      for (const rating of [5, 3, 4]) {
        const bookingId = await createCompletedBooking(ctx, prov, consumer);
        const revRes = await ctx.http.api(`/bookings/${bookingId}/review`, {
          method: "POST",
          token: consumer.accessToken,
          json: { rating },
        });
        assert.equal(revRes.status, 201);
      }

      const detail = await ctx.http.api<{
        provider: { avgRating: number; totalReviews: number };
      }>(`/providers/${prov.profileId}`, { method: "GET" });
      assert.equal(detail.status, 200);
      assert.equal(detail.json?.provider.totalReviews, 3);
      assert.ok(
        Math.abs((detail.json?.provider.avgRating ?? 0) - 4) < 0.001,
        `Expected avgRating=4, got ${detail.json?.provider.avgRating}`,
      );
    },
  },
  {
    id: "T1-E6-04",
    tier: 1,
    area: "E6",
    title: "Submitted review immediately appears in GET /providers/:id reviews list",
    run: async (ctx) => {
      const prov = await ctx.fixtures.createApprovedProvider();
      const consumer = await ctx.fixtures.getSharedConsumer();
      const bookingId = await createCompletedBooking(ctx, prov, consumer);
      const comment = `E2E visible comment ${ctx.fixtures.uniqueSlug("rev")}`;

      const revRes = await ctx.http.api(`/bookings/${bookingId}/review`, {
        method: "POST",
        token: consumer.accessToken,
        json: { rating: 5, comment },
      });
      assert.equal(revRes.status, 201);

      const detail = await ctx.http.api<{
        reviews: Array<{ rating: number; comment: string | null }>;
      }>(`/providers/${prov.profileId}`, { method: "GET" });
      assert.equal(detail.status, 200);
      assert.ok(
        detail.json?.reviews.some((r) => r.rating === 5 && r.comment === comment),
        "Created review missing from GET /providers/:id reviews array",
      );
    },
  },
  {
    id: "T1-E6-05",
    tier: 1,
    area: "E6",
    title: "Reviews succeed on both OFFLINE and ONLINE completed bookings",
    run: async (ctx) => {
      const prov = await ctx.fixtures.createApprovedProvider();
      const consumer = await ctx.fixtures.getSharedConsumer();

      const offlineId = await createCompletedBooking(ctx, prov, consumer, "OFFLINE");
      const rOff = await ctx.http.api(`/bookings/${offlineId}/review`, {
        method: "POST",
        token: consumer.accessToken,
        json: { rating: 5, comment: "Great offline cash service" },
      });
      assert.equal(rOff.status, 201);

      const onlineBook = await ctx.http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "Review Online Lifecycle St, District",
          paymentMode: "ONLINE",
        },
      });
      assert.equal(onlineBook.status, 201, `Create ONLINE booking failed: ${onlineBook.rawText}`);
      const onlineId = onlineBook.json!.booking.id;

      const orderRes = await ctx.http.api<{ orderId: string }>("/payments/razorpay/order", {
        method: "POST",
        token: consumer.accessToken,
        json: { bookingId: onlineId },
      });
      assert.equal(orderRes.status, 200, `Razorpay order failed: ${orderRes.rawText}`);
      const payId = `pay_e6_${Date.now()}`;
      const sig = hmacSha256Hex(
        ctx.config.razorpayKeySecret,
        `${orderRes.json!.orderId}|${payId}`,
      );
      const verifyRes = await ctx.http.api<{ booking: { paymentStatus: string } }>(
        "/payments/razorpay/verify",
        {
          method: "POST",
          token: consumer.accessToken,
          json: { bookingId: onlineId, razorpay_payment_id: payId, razorpay_signature: sig },
        },
      );
      assert.equal(verifyRes.status, 200, `Razorpay verify failed: ${verifyRes.rawText}`);
      assert.equal(verifyRes.json?.booking.paymentStatus, "PAID");

      assert.equal(
        (
          await ctx.http.api(`/bookings/${onlineId}/status`, {
            method: "PATCH",
            token: prov.accessToken,
            json: { status: "CONFIRMED" },
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await ctx.http.api(`/bookings/${onlineId}/status`, {
            method: "PATCH",
            token: prov.accessToken,
            json: { status: "IN_PROGRESS" },
          })
        ).status,
        200,
      );
      const codeRes = await ctx.http.api<{ code: string }>(`/bookings/${onlineId}/completion-code`, {
        method: "GET",
        token: consumer.accessToken,
      });
      assert.equal(codeRes.status, 200);
      assert.equal(
        (
          await ctx.http.api(`/bookings/${onlineId}/status`, {
            method: "PATCH",
            token: prov.accessToken,
            json: { status: "COMPLETED", otp: codeRes.json!.code },
          })
        ).status,
        200,
      );

      const rOn = await ctx.http.api(`/bookings/${onlineId}/review`, {
        method: "POST",
        token: consumer.accessToken,
        json: { rating: 4, comment: "Great online service" },
      });
      assert.equal(rOn.status, 201);
    },
  },
  {
    id: "T2-E6-01",
    tier: 2,
    area: "E6",
    title: "ReviewSchema rejects rating 0, 6, float 3.5, and comment >1000 chars",
    run: async (ctx) => {
      const prov = await ctx.fixtures.createApprovedProvider();
      const consumer = await ctx.fixtures.getSharedConsumer();
      const bookingId = await createCompletedBooking(ctx, prov, consumer);

      const badPayloads = [
        { rating: 0 },
        { rating: 6 },
        { rating: 3.5 },
        { rating: 5, comment: "c".repeat(1001) },
      ];
      for (const payload of badPayloads) {
        const res = await ctx.http.api(`/bookings/${bookingId}/review`, {
          method: "POST",
          token: consumer.accessToken,
          json: payload,
        });
        assertValidationErrorEnvelope(res, `review invalid payload=${JSON.stringify(payload).slice(0, 80)}`);
      }
    },
  },
  {
    id: "T2-E6-02",
    tier: 2,
    area: "E6",
    title: "ReviewSchema accepts exact boundary values rating=1, rating=5, and 1000-char comment",
    run: async (ctx) => {
      const prov = await ctx.fixtures.createApprovedProvider();
      const consumer = await ctx.fixtures.getSharedConsumer();

      const b1 = await createCompletedBooking(ctx, prov, consumer);
      const r1 = await ctx.http.api(`/bookings/${b1}/review`, {
        method: "POST",
        token: consumer.accessToken,
        json: { rating: 1, comment: "a".repeat(1000) },
      });
      assert.equal(r1.status, 201);

      const b2 = await createCompletedBooking(ctx, prov, consumer);
      const r2 = await ctx.http.api(`/bookings/${b2}/review`, {
        method: "POST",
        token: consumer.accessToken,
        json: { rating: 5 },
      });
      assert.equal(r2.status, 201);
    },
  },
  {
    id: "T2-E6-03",
    tier: 2,
    area: "E6",
    title: "Review before completion (REQUESTED, CONFIRMED, IN_PROGRESS, CANCELLED) returns 400",
    run: async (ctx) => {
      const prov = await ctx.fixtures.createApprovedProvider();
      const consumer = await ctx.fixtures.getSharedConsumer();

      const b = await ctx.http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "Pre-complete Review St",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(b.status, 201);
      const id = b.json!.booking.id;

      // REQUESTED
      assert.equal(
        (
          await ctx.http.api(`/bookings/${id}/review`, {
            method: "POST",
            token: consumer.accessToken,
            json: { rating: 5 },
          })
        ).status,
        400,
      );

      // CONFIRMED
      await ctx.http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "CONFIRMED" },
      });
      assert.equal(
        (
          await ctx.http.api(`/bookings/${id}/review`, {
            method: "POST",
            token: consumer.accessToken,
            json: { rating: 5 },
          })
        ).status,
        400,
      );

      // IN_PROGRESS
      await ctx.http.api(`/bookings/${id}/status`, {
        method: "PATCH",
        token: prov.accessToken,
        json: { status: "IN_PROGRESS" },
      });
      assert.equal(
        (
          await ctx.http.api(`/bookings/${id}/review`, {
            method: "POST",
            token: consumer.accessToken,
            json: { rating: 5 },
          })
        ).status,
        400,
      );

      // CANCELLED (separate booking)
      const b2 = await ctx.http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "Cancel Review St",
          paymentMode: "OFFLINE",
        },
      });
      await ctx.http.api(`/bookings/${b2.json!.booking.id}/status`, {
        method: "PATCH",
        token: consumer.accessToken,
        json: { status: "CANCELLED" },
      });
      assert.equal(
        (
          await ctx.http.api(`/bookings/${b2.json!.booking.id}/review`, {
            method: "POST",
            token: consumer.accessToken,
            json: { rating: 5 },
          })
        ).status,
        400,
      );
    },
  },
  {
    id: "T2-E6-04",
    tier: 2,
    area: "E6",
    title: "Duplicate review on the same completed booking returns 400 or 409",
    run: async (ctx) => {
      const prov = await ctx.fixtures.createApprovedProvider();
      const consumer = await ctx.fixtures.getSharedConsumer();
      const bookingId = await createCompletedBooking(ctx, prov, consumer);

      const first = await ctx.http.api(`/bookings/${bookingId}/review`, {
        method: "POST",
        token: consumer.accessToken,
        json: { rating: 5 },
      });
      assert.equal(first.status, 201);

      const dup = await ctx.http.api(`/bookings/${bookingId}/review`, {
        method: "POST",
        token: consumer.accessToken,
        json: { rating: 1, comment: "Duplicate attempt" },
      });
      assert.ok(dup.status === 400 || dup.status === 409, `Expected 400/409, got ${dup.status}`);
    },
  },
  {
    id: "T2-E6-05",
    tier: 2,
    area: "E6",
    title: "Provider and unrelated third party cannot submit review for a booking (403/404)",
    run: async (ctx) => {
      const prov = await ctx.fixtures.createApprovedProvider();
      const consumer = await ctx.fixtures.getSharedConsumer();
      const outsider = await ctx.fixtures.getSharedSecondaryConsumer();
      const bookingId = await createCompletedBooking(ctx, prov, consumer);

      const provRev = await ctx.http.api(`/bookings/${bookingId}/review`, {
        method: "POST",
        token: prov.accessToken,
        json: { rating: 5 },
      });
      assert.ok(provRev.status === 403 || provRev.status === 404);

      const outsiderRev = await ctx.http.api(`/bookings/${bookingId}/review`, {
        method: "POST",
        token: outsider.accessToken,
        json: { rating: 1 },
      });
      assert.ok(outsiderRev.status === 403 || outsiderRev.status === 404);
    },
  },
];
