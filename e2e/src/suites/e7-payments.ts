import assert from "node:assert/strict";
import { hmacSha256Hex } from "../fixtures.js";
import type { TestDefinition } from "../test-types.js";

async function createOnlineBooking(
  ctx: Parameters<TestDefinition["run"]>[0],
  price = 550,
): Promise<{
  bookingId: string;
  priceQuoted: number;
  consumerToken: string;
  providerUserId: string;
}> {
  const prov = await ctx.fixtures.createApprovedProvider({ price });
  const consumer = await ctx.fixtures.getSharedConsumer();
  const res = await ctx.http.api<{ booking: { id: string; priceQuoted: number } }>("/bookings", {
    method: "POST",
    token: consumer.accessToken,
    json: {
      providerId: prov.userId,
      serviceId: prov.serviceId,
      scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
      addressText: "10 Payment Street, City",
      paymentMode: "ONLINE",
    },
  });
  assert.equal(res.status, 201, `Create ONLINE booking failed: ${res.rawText}`);
  return {
    bookingId: res.json!.booking.id,
    priceQuoted: res.json!.booking.priceQuoted,
    consumerToken: consumer.accessToken,
    providerUserId: prov.userId,
  };
}

export const e7PaymentsTests: TestDefinition[] = [
  {
    id: "T1-E7-01",
    tier: 1,
    area: "E7",
    title: "POST /payments/razorpay/order returns orderId, amount in paise, and currency INR",
    run: async (ctx) => {
      const { bookingId, priceQuoted, consumerToken } = await createOnlineBooking(ctx, 550);
      const res = await ctx.http.api<{ orderId: string; amount: number; currency: string }>(
        "/payments/razorpay/order",
        {
          method: "POST",
          token: consumerToken,
          json: { bookingId },
        },
      );
      assert.equal(res.status, 200, `Expected 200, got ${res.status}: ${res.rawText}`);
      assert.ok(res.json?.orderId, "Expected orderId");
      assert.equal(res.json?.amount, priceQuoted * 100);
      assert.equal(res.json?.currency, "INR");
    },
  },
  {
    id: "T1-E7-02",
    tier: 1,
    area: "E7",
    title: "POST /payments/razorpay/verify marks booking PAID in dev/mock order flow",
    run: async (ctx) => {
      const { bookingId, consumerToken } = await createOnlineBooking(ctx, 400);
      const orderRes = await ctx.http.api<{ orderId: string; mock?: boolean }>(
        "/payments/razorpay/order",
        {
          method: "POST",
          token: consumerToken,
          json: { bookingId },
        },
      );
      assert.equal(orderRes.status, 200);
      const payId = `pay_mock_${Date.now()}`;
      const sig = hmacSha256Hex(ctx.config.razorpayKeySecret, `${orderRes.json!.orderId}|${payId}`);

      const verifyRes = await ctx.http.api<{ booking: { paymentStatus: string } }>(
        "/payments/razorpay/verify",
        {
          method: "POST",
          token: consumerToken,
          json: {
            bookingId,
            razorpay_payment_id: payId,
            razorpay_signature: sig,
          },
        },
      );
      assert.equal(verifyRes.status, 200, `Expected 200, got ${verifyRes.status}: ${verifyRes.rawText}`);
      assert.equal(verifyRes.json?.booking.paymentStatus, "PAID");
    },
  },
  {
    id: "T1-E7-03",
    tier: 1,
    area: "E7",
    title: "POST /payments/razorpay/verify validates HMAC-SHA256 signature and updates paymentStatus=PAID",
    run: async (ctx) => {
      const { bookingId, consumerToken } = await createOnlineBooking(ctx, 725);
      const orderRes = await ctx.http.api<{ orderId: string }>("/payments/razorpay/order", {
        method: "POST",
        token: consumerToken,
        json: { bookingId },
      });
      assert.equal(orderRes.status, 200);

      const paymentId = `pay_hmac_${Date.now()}`;
      const signature = hmacSha256Hex(
        ctx.config.razorpayKeySecret,
        `${orderRes.json!.orderId}|${paymentId}`,
      );
      const verifyRes = await ctx.http.api<{ booking: { paymentStatus: string } }>(
        "/payments/razorpay/verify",
        {
          method: "POST",
          token: consumerToken,
          json: {
            bookingId,
            razorpay_payment_id: paymentId,
            razorpay_signature: signature,
          },
        },
      );
      assert.equal(verifyRes.status, 200);
      assert.equal(verifyRes.json?.booking.paymentStatus, "PAID");
    },
  },
  {
    id: "T1-E7-04",
    tier: 1,
    area: "E7",
    title: "POST /payments/razorpay/webhook payment.captured with valid X-Razorpay-Signature marks booking PAID",
    run: async (ctx) => {
      const { bookingId, consumerToken } = await createOnlineBooking(ctx, 600);
      const orderRes = await ctx.http.api<{ orderId: string }>("/payments/razorpay/order", {
        method: "POST",
        token: consumerToken,
        json: { bookingId },
      });
      assert.equal(orderRes.status, 200);

      const payload = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: `pay_wh_cap_${Date.now()}`,
              order_id: orderRes.json!.orderId,
              notes: { bookingId },
            },
          },
        },
      });
      const sig = hmacSha256Hex(ctx.config.razorpayWebhookSecret, payload);

      const whRes = await ctx.http.api("/payments/razorpay/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Razorpay-Signature": sig,
        },
        rawBody: payload,
      });
      assert.equal(whRes.status, 200, `Webhook failed (${whRes.status}): ${whRes.rawText}`);

      const mine = await ctx.http.api<{ bookings: Array<{ id: string; paymentStatus: string }> }>(
        "/bookings/mine?as=consumer",
        { method: "GET", token: consumerToken },
      );
      const updated = mine.json?.bookings.find((b) => b.id === bookingId);
      assert.equal(
        updated?.paymentStatus,
        "PAID",
        `Webhook payment.captured must update booking paymentStatus to PAID, got ${updated?.paymentStatus}`,
      );
    },
  },
  {
    id: "T1-E7-05",
    tier: 1,
    area: "E7",
    title: "POST /payments/razorpay/webhook handles payment.failed and refund.processed events",
    run: async (ctx) => {
      const { bookingId, consumerToken } = await createOnlineBooking(ctx, 610);
      const orderRes = await ctx.http.api<{ orderId: string }>("/payments/razorpay/order", {
        method: "POST",
        token: consumerToken,
        json: { bookingId },
      });
      assert.equal(orderRes.status, 200);

      const payId = `pay_wh_fail_${Date.now()}`;
      const failBody = JSON.stringify({
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              id: payId,
              order_id: orderRes.json!.orderId,
              notes: { bookingId },
            },
          },
        },
      });
      const failRes = await ctx.http.api("/payments/razorpay/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Razorpay-Signature": hmacSha256Hex(ctx.config.razorpayWebhookSecret, failBody),
        },
        rawBody: failBody,
      });
      assert.equal(failRes.status, 200, `Webhook payment.failed failed: ${failRes.rawText}`);

      const mineAfterFail = await ctx.http.api<{
        bookings: Array<{ id: string; paymentStatus: string }>;
      }>("/bookings/mine?as=consumer", { method: "GET", token: consumerToken });
      assert.equal(
        mineAfterFail.json?.bookings.find((b) => b.id === bookingId)?.paymentStatus,
        "FAILED",
        "payment.failed webhook must update booking paymentStatus to FAILED",
      );

      // Now test refund.processed on a paid booking
      const paidBooking = await createOnlineBooking(ctx, 620);
      const paidOrder = await ctx.http.api<{ orderId: string }>("/payments/razorpay/order", {
        method: "POST",
        token: paidBooking.consumerToken,
        json: { bookingId: paidBooking.bookingId },
      });
      const capPayId = `pay_wh_ref_${Date.now()}`;
      const capBody = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: capPayId,
              order_id: paidOrder.json!.orderId,
              notes: { bookingId: paidBooking.bookingId },
            },
          },
        },
      });
      await ctx.http.api("/payments/razorpay/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Razorpay-Signature": hmacSha256Hex(ctx.config.razorpayWebhookSecret, capBody),
        },
        rawBody: capBody,
      });

      const refundBody = JSON.stringify({
        event: "refund.processed",
        payload: {
          payment: {
            entity: {
              id: capPayId,
              order_id: paidOrder.json!.orderId,
              notes: { bookingId: paidBooking.bookingId },
            },
          },
          refund: {
            entity: {
              id: `rfnd_${Date.now()}`,
              payment_id: capPayId,
              notes: { bookingId: paidBooking.bookingId },
            },
          },
        },
      });
      const refRes = await ctx.http.api("/payments/razorpay/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Razorpay-Signature": hmacSha256Hex(ctx.config.razorpayWebhookSecret, refundBody),
        },
        rawBody: refundBody,
      });
      assert.equal(refRes.status, 200);

      const mineAfterRefund = await ctx.http.api<{
        bookings: Array<{ id: string; paymentStatus: string }>;
      }>("/bookings/mine?as=consumer", { method: "GET", token: paidBooking.consumerToken });
      assert.equal(
        mineAfterRefund.json?.bookings.find((b) => b.id === paidBooking.bookingId)?.paymentStatus,
        "REFUNDED",
        "refund.processed webhook must update booking paymentStatus to REFUNDED",
      );
    },
  },
  {
    id: "T2-E7-01",
    tier: 2,
    area: "E7",
    title: "POST /payments/razorpay/order rejects OFFLINE booking (400) and another user's booking (403/404)",
    run: async (ctx) => {
      const prov = await ctx.fixtures.createApprovedProvider({ price: 300 });
      const consumer = await ctx.fixtures.getSharedConsumer();
      const attacker = await ctx.fixtures.getSharedSecondaryConsumer();

      const offBook = await ctx.http.api<{ booking: { id: string } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "Offline Order Reject St",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(offBook.status, 201);

      const offOrder = await ctx.http.api("/payments/razorpay/order", {
        method: "POST",
        token: consumer.accessToken,
        json: { bookingId: offBook.json!.booking.id },
      });
      assert.equal(offOrder.status, 400);

      const { bookingId } = await createOnlineBooking(ctx, 400);
      const bolaOrder = await ctx.http.api("/payments/razorpay/order", {
        method: "POST",
        token: attacker.accessToken,
        json: { bookingId },
      });
      assert.ok(bolaOrder.status === 403 || bolaOrder.status === 404);
    },
  },
  {
    id: "T2-E7-02",
    tier: 2,
    area: "E7",
    title: "BOLA Guard: Attacker cannot verify another consumer's booking via /payments/razorpay/verify",
    run: async (ctx) => {
      const { bookingId, consumerToken } = await createOnlineBooking(ctx, 500);
      const attacker = await ctx.fixtures.getSharedSecondaryConsumer();

      const orderRes = await ctx.http.api<{ orderId: string }>("/payments/razorpay/order", {
        method: "POST",
        token: consumerToken,
        json: { bookingId },
      });
      assert.equal(orderRes.status, 200);

      const payId = `pay_bola_${Date.now()}`;
      const sig = hmacSha256Hex(ctx.config.razorpayKeySecret, `${orderRes.json!.orderId}|${payId}`);

      const bolaVerify = await ctx.http.api("/payments/razorpay/verify", {
        method: "POST",
        token: attacker.accessToken,
        json: {
          bookingId,
          razorpay_payment_id: payId,
          razorpay_signature: sig,
        },
      });
      assert.ok(
        bolaVerify.status === 403 || bolaVerify.status === 404,
        `Expected 403/404 on cross-user /razorpay/verify (BOLA), got ${bolaVerify.status}: ${bolaVerify.rawText}`,
      );

      const mine = await ctx.http.api<{ bookings: Array<{ id: string; paymentStatus: string }> }>(
        "/bookings/mine?as=consumer",
        { method: "GET", token: consumerToken },
      );
      assert.equal(
        mine.json?.bookings.find((b) => b.id === bookingId)?.paymentStatus,
        "PENDING",
        "Victim booking paymentStatus must remain PENDING after rejected BOLA verify",
      );
    },
  },
  {
    id: "T2-E7-03",
    tier: 2,
    area: "E7",
    title: "POST /payments/razorpay/verify rejects tampered signature with 400 and sets paymentStatus=FAILED",
    run: async (ctx) => {
      const { bookingId, consumerToken } = await createOnlineBooking(ctx, 500);
      const orderRes = await ctx.http.api<{ orderId: string }>("/payments/razorpay/order", {
        method: "POST",
        token: consumerToken,
        json: { bookingId },
      });
      assert.equal(orderRes.status, 200);

      const verifyRes = await ctx.http.api("/payments/razorpay/verify", {
        method: "POST",
        token: consumerToken,
        json: {
          bookingId,
          razorpay_payment_id: "pay_tampered_123",
          razorpay_signature: "f".repeat(64),
        },
      });
      assert.equal(
        verifyRes.status,
        400,
        `Tampered razorpay_signature must be rejected with 400, got ${verifyRes.status}: ${verifyRes.rawText}`,
      );

      const mine = await ctx.http.api<{ bookings: Array<{ id: string; paymentStatus: string }> }>(
        "/bookings/mine?as=consumer",
        { method: "GET", token: consumerToken },
      );
      assert.equal(
        mine.json?.bookings.find((b) => b.id === bookingId)?.paymentStatus,
        "FAILED",
      );
    },
  },
  {
    id: "T2-E7-04",
    tier: 2,
    area: "E7",
    title: "POST /payments/razorpay/webhook rejects missing or tampered X-Razorpay-Signature with 400 (S-05)",
    run: async (ctx) => {
      const { bookingId, consumerToken } = await createOnlineBooking(ctx, 500);
      const orderRes = await ctx.http.api<{ orderId: string }>("/payments/razorpay/order", {
        method: "POST",
        token: consumerToken,
        json: { bookingId },
      });
      assert.equal(orderRes.status, 200);

      const body = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: `pay_bad_sig_${Date.now()}`,
              order_id: orderRes.json!.orderId,
              notes: { bookingId },
            },
          },
        },
      });

      const missingSig = await ctx.http.api("/payments/razorpay/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        rawBody: body,
      });
      assert.equal(
        missingSig.status,
        400,
        `Missing X-Razorpay-Signature must return 400 (S-05), got ${missingSig.status}`,
      );

      const badSig = await ctx.http.api("/payments/razorpay/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Razorpay-Signature": "0".repeat(64),
        },
        rawBody: body,
      });
      assert.equal(
        badSig.status,
        400,
        `Tampered X-Razorpay-Signature must return 400 (S-05), got ${badSig.status}`,
      );

      const mine = await ctx.http.api<{ bookings: Array<{ id: string; paymentStatus: string }> }>(
        "/bookings/mine?as=consumer",
        { method: "GET", token: consumerToken },
      );
      assert.equal(
        mine.json?.bookings.find((b) => b.id === bookingId)?.paymentStatus,
        "PENDING",
      );
    },
  },
  {
    id: "T2-E7-05",
    tier: 2,
    area: "E7",
    title: "POST /payments/razorpay/webhook handles duplicate payment.captured delivery idempotently",
    run: async (ctx) => {
      const { bookingId, consumerToken } = await createOnlineBooking(ctx, 500);
      const orderRes = await ctx.http.api<{ orderId: string }>("/payments/razorpay/order", {
        method: "POST",
        token: consumerToken,
        json: { bookingId },
      });
      assert.equal(orderRes.status, 200);

      const payId = `pay_wh_dup_${Date.now()}`;
      const body = JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: payId,
              order_id: orderRes.json!.orderId,
              notes: { bookingId },
            },
          },
        },
      });
      const sig = hmacSha256Hex(ctx.config.razorpayWebhookSecret, body);

      const first = await ctx.http.api("/payments/razorpay/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Razorpay-Signature": sig },
        rawBody: body,
      });
      assert.equal(first.status, 200);

      const second = await ctx.http.api("/payments/razorpay/webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Razorpay-Signature": sig },
        rawBody: body,
      });
      assert.equal(second.status, 200, `Duplicate webhook must remain idempotent (200), got ${second.status}`);

      const mine = await ctx.http.api<{ bookings: Array<{ id: string; paymentStatus: string }> }>(
        "/bookings/mine?as=consumer",
        { method: "GET", token: consumerToken },
      );
      assert.equal(
        mine.json?.bookings.find((b) => b.id === bookingId)?.paymentStatus,
        "PAID",
      );
    },
  },
];
