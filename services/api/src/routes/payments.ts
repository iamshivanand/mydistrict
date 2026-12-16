import { FastifyInstance } from "fastify";
import crypto from "crypto";
import { prisma } from "../utils/db";
import { requireAuth } from "../middleware/auth";

export default async function paymentRoutes(app: FastifyInstance) {
  app.post("/razorpay/order", { preHandler: [requireAuth] }, async (req, reply) => {
    const { bookingId } = (req.body ?? {}) as { bookingId: string };
    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking || booking.consumerId !== req.userId) return reply.code(404).send({ error: "Booking not found" });
    if (booking.paymentMode !== "ONLINE") return reply.code(400).send({ error: "Booking is OFFLINE" });

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      const fakeId = `order_mock_${booking.id.slice(0, 8)}`;
      await prisma.booking.update({ where: { id: booking.id }, data: { razorpayOrderId: fakeId } });
      return { orderId: fakeId, amount: booking.priceQuoted * 100, currency: "INR", mock: true };
    }
    const Razorpay = (await import("razorpay")).default;
    const rz = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const order = await rz.orders.create({ amount: booking.priceQuoted * 100, currency: "INR", receipt: booking.id });
    await prisma.booking.update({ where: { id: booking.id }, data: { razorpayOrderId: order.id } });
    return { orderId: order.id, keyId, amount: order.amount, currency: order.currency };
  });

  app.post("/razorpay/verify", { preHandler: [requireAuth] }, async (req, reply) => {
    const { bookingId, razorpay_payment_id, razorpay_signature } = (req.body ?? {}) as Record<string, string>;
    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) return reply.code(404).send({ error: "Booking not found" });
    if (booking.consumerId !== req.userId) return reply.code(403).send({ error: "Forbidden" });

    const isProd = process.env.NODE_ENV === "production";
    const secret = process.env.RAZORPAY_KEY_SECRET?.trim() || (isProd ? "" : "mock");
    if (!secret) return reply.code(500).send({ error: "Payment verification not configured" });

    const isMock = !isProd && (booking.razorpayOrderId ?? "").startsWith("order_mock_");
    if (!isMock) {
      if (!razorpay_payment_id || !razorpay_signature || !booking.razorpayOrderId) {
        return reply.code(400).send({ error: "Missing payment verification fields" });
      }
      const expected = crypto.createHmac("sha256", secret).update(`${booking.razorpayOrderId}|${razorpay_payment_id}`).digest("hex");
      const sigBuf = Buffer.from(razorpay_signature, "utf8");
      const expBuf = Buffer.from(expected, "utf8");
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        await prisma.booking.update({ where: { id: booking.id }, data: { paymentStatus: "FAILED" } });
        return reply.code(400).send({ error: "Signature mismatch" });
      }
    }
    const updated = await prisma.booking.update({ where: { id: booking.id }, data: { paymentStatus: "PAID" } });
    return { booking: updated };
  });

  app.post("/razorpay/webhook", async (req, reply) => {
    const isProd = process.env.NODE_ENV === "production";
    const secret =
      process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ||
      process.env.RAZORPAY_KEY_SECRET?.trim() ||
      (isProd ? "" : "e2e_webhook_secret");
    if (!secret) return reply.code(500).send({ error: "Webhook secret not configured" });

    const sig = req.headers["x-razorpay-signature"];
    if (typeof sig !== "string" || !sig) {
      return reply.code(400).send({ error: "Missing webhook signature" });
    }
    const expected = crypto.createHmac("sha256", secret).update(JSON.stringify(req.body)).digest("hex");
    const sigBuf = Buffer.from(sig, "utf8");
    const expBuf = Buffer.from(expected, "utf8");
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return reply.code(400).send({ error: "Invalid webhook signature" });
    }

    const body = (req.body ?? {}) as {
      event?: string;
      payload?: { payment?: { entity?: { order_id?: string } }; refund?: { entity?: { order_id?: string } } };
    };
    const event = body.event;
    const orderId = body.payload?.payment?.entity?.order_id ?? body.payload?.refund?.entity?.order_id;

    if (orderId) {
      if (event === "payment.captured") {
        await prisma.booking.updateMany({ where: { razorpayOrderId: orderId }, data: { paymentStatus: "PAID" } });
      } else if (event === "payment.failed") {
        await prisma.booking.updateMany({ where: { razorpayOrderId: orderId }, data: { paymentStatus: "FAILED" } });
      } else if (event === "refund.processed") {
        await prisma.booking.updateMany({ where: { razorpayOrderId: orderId }, data: { paymentStatus: "REFUNDED" } });
      }
    }

    return { ok: true };
  });

  app.post("/razorpay/event-order", { preHandler: [requireAuth] }, async (req, reply) => {
    const { eventBookingId } = (req.body ?? {}) as { eventBookingId?: string };
    if (!eventBookingId) return reply.code(400).send({ error: "eventBookingId is required" });
    const ticket = await prisma.eventBooking.findUnique({ where: { id: eventBookingId } });
    if (!ticket || ticket.userId !== req.userId) return reply.code(404).send({ error: "Ticket not found" });
    if (ticket.paymentMode !== "ONLINE") return reply.code(400).send({ error: "Ticket is OFFLINE" });
    if (ticket.paymentStatus === "PAID") return reply.code(400).send({ error: "Ticket already paid" });

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      const fakeId = `order_mock_evt_${ticket.id.slice(0, 8)}`;
      await prisma.eventBooking.update({ where: { id: ticket.id }, data: { razorpayOrderId: fakeId } });
      return { orderId: fakeId, amount: ticket.totalAmount * 100, currency: "INR", mock: true };
    }
    const Razorpay = (await import("razorpay")).default;
    const rz = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const order = await rz.orders.create({ amount: ticket.totalAmount * 100, currency: "INR", receipt: ticket.id });
    await prisma.eventBooking.update({ where: { id: ticket.id }, data: { razorpayOrderId: order.id } });
    return { orderId: order.id, keyId, amount: order.amount, currency: order.currency };
  });

  app.post("/razorpay/event-verify", { preHandler: [requireAuth] }, async (req, reply) => {
    const { eventBookingId, razorpay_payment_id, razorpay_signature } = (req.body ?? {}) as Record<string, string>;
    if (!eventBookingId) return reply.code(400).send({ error: "eventBookingId is required" });
    const ticket = await prisma.eventBooking.findUnique({
      where: { id: eventBookingId },
      include: { event: true, tier: true },
    });
    if (!ticket) return reply.code(404).send({ error: "Ticket not found" });
    if (ticket.userId !== req.userId) return reply.code(403).send({ error: "Forbidden" });
    if (ticket.status === "EXPIRED" || (ticket.status === "HOLD" && ticket.holdExpiresAt && ticket.holdExpiresAt < new Date())) {
      return reply.code(410).send({ error: "Your 10-minute seat hold expired. Please book again." });
    }

    const isProd = process.env.NODE_ENV === "production";
    const secret = process.env.RAZORPAY_KEY_SECRET?.trim() || (isProd ? "" : "mock");
    if (!secret) return reply.code(500).send({ error: "Payment verification not configured" });

    const isMock = !isProd && (ticket.razorpayOrderId ?? "").startsWith("order_mock_");
    if (!isMock) {
      if (!razorpay_payment_id || !razorpay_signature || !ticket.razorpayOrderId) {
        return reply.code(400).send({ error: "Missing payment verification fields" });
      }
      const expected = crypto.createHmac("sha256", secret).update(`${ticket.razorpayOrderId}|${razorpay_payment_id}`).digest("hex");
      const sigBuf = Buffer.from(razorpay_signature, "utf8");
      const expBuf = Buffer.from(expected, "utf8");
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        await prisma.eventBooking.update({ where: { id: ticket.id }, data: { paymentStatus: "FAILED" } });
        return reply.code(400).send({ error: "Signature mismatch" });
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const t = await tx.eventBooking.update({
        where: { id: ticket.id },
        data: { paymentStatus: "PAID", status: "CONFIRMED", holdExpiresAt: null },
        include: {
          event: { select: { id: true, title: true, venueName: true, startsAt: true, organizerId: true } },
          tier: { select: { id: true, name: true, price: true } },
        },
      });
      if (ticket.paymentStatus !== "PAID" && ticket.totalAmount > 0) {
        await tx.payoutSettlement.create({
          data: {
            recipientId: ticket.event.organizerId,
            sourceType: "EVENT_TICKET",
            grossAmount: ticket.totalAmount,
            platformFee: ticket.platformFee,
            netAmount: ticket.organizerNet,
            note: `Ticket pass ${ticket.passCode} for ${ticket.event.title}`,
          },
        });
        await tx.notification.create({
          data: {
            userId: req.userId!,
            channel: "IN_APP",
            title: "Event Pass Confirmed",
            body: `${ticket.quantity}x ${ticket.tier.name} for ${ticket.event.title}. Pass Code: ${ticket.passCode}`,
            payload: { eventId: ticket.eventId, passCode: ticket.passCode },
          },
        });
      }
      return t;
    });

    return { ticket: updated };
  });
}
