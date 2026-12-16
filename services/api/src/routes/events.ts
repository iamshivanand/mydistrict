import { FastifyInstance } from "fastify";
import crypto from "crypto";
import { prisma } from "../utils/db";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { CreateEventPromoSchema } from "@mydistrict/shared-types";
import { parseMultipartForm, publicFileUrl } from "../middleware/upload";
import { buildPaginationMeta, parsePageParams } from "../utils/pagination";

function generatePassCode(): string {
  return `MD-EVT-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

async function releaseExpiredHolds(eventId?: string) {
  const expired = await prisma.eventBooking.findMany({
    where: {
      status: "HOLD",
      holdExpiresAt: { lt: new Date() },
      ...(eventId ? { eventId } : {}),
    },
    select: { id: true, tierId: true, quantity: true },
  });
  if (expired.length === 0) return;

  await prisma.$transaction(async (tx) => {
    for (const row of expired) {
      const res = await tx.eventBooking.updateMany({
        where: { id: row.id, status: "HOLD" },
        data: { status: "EXPIRED" },
      });
      if (res.count > 0) {
        await tx.eventTicketTier.update({
          where: { id: row.tierId },
          data: { soldSeats: { decrement: row.quantity } },
        });
      }
    }
  });
}

export default async function eventRoutes(app: FastifyInstance) {
  // Public paginated list of approved events
  app.get("/", async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { districtId, category, q } = query;
    const { page, limit, skip } = parsePageParams(query, 12, 50);
    const trimmedQ = typeof q === "string" ? q.trim() : "";

    const where = {
      status: "APPROVED" as const,
      ...(districtId ? { districtId } : {}),
      ...(category ? { category } : {}),
      ...(trimmedQ
        ? {
            OR: [
              { title: { contains: trimmedQ, mode: "insensitive" as const } },
              { venueName: { contains: trimmedQ, mode: "insensitive" as const } },
              { description: { contains: trimmedQ, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [events, total] = await Promise.all([
      prisma.cityEvent.findMany({
        where,
        include: {
          district: { select: { id: true, name: true, state: true } },
          organizer: { select: { id: true, name: true } },
          tiers: { orderBy: { price: "asc" } },
        },
        orderBy: { startsAt: "asc" },
        skip,
        take: limit,
      }),
      prisma.cityEvent.count({ where }),
    ]);

    return { events, pagination: buildPaginationMeta(page, limit, total) };
  });

  // Organizer's submitted events
  app.get("/mine/organized", { preHandler: [requireAuth] }, async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { page, limit, skip } = parsePageParams(query, 20, 50);
    const where = { organizerId: req.userId! };
    const [events, total] = await Promise.all([
      prisma.cityEvent.findMany({
        where,
        include: {
          district: { select: { id: true, name: true } },
          tiers: true,
          _count: { select: { bookings: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.cityEvent.count({ where }),
    ]);
    return { events, pagination: buildPaginationMeta(page, limit, total) };
  });

  // Customer's booked event passes
  app.get("/mine/tickets", { preHandler: [requireAuth] }, async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { page, limit, skip } = parsePageParams(query, 20, 50);
    const where = { userId: req.userId! };
    const [tickets, total] = await Promise.all([
      prisma.eventBooking.findMany({
        where,
        include: {
          event: {
            include: { district: { select: { id: true, name: true } } },
          },
          tier: true,
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.eventBooking.count({ where }),
    ]);
    return { tickets, pagination: buildPaginationMeta(page, limit, total) };
  });

  // Single event detail
  app.get("/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    await releaseExpiredHolds(id);
    const event = await prisma.cityEvent.findUnique({
      where: { id },
      include: {
        district: { select: { id: true, name: true, state: true } },
        organizer: { select: { id: true, name: true } },
        tiers: { orderBy: { price: "asc" } },
      },
    });
    if (!event) return reply.code(404).send({ error: "Event not found" });
    return { event };
  });

  // Organizer creates a new event (PENDING admin approval unless admin)
  app.post("/", { preHandler: [requireAuth] }, async (req, reply) => {
    const body = (req.body ?? {}) as {
      districtId?: string;
      title?: string;
      category?: string;
      description?: string;
      venueName?: string;
      addressText?: string;
      lat?: number;
      lng?: number;
      posterUrl?: string;
      startsAt?: string;
      endsAt?: string;
      tiers?: Array<{ name?: string; price?: number; totalSeats?: number }>;
    };

    const title = typeof body.title === "string" ? body.title.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const venueName = typeof body.venueName === "string" ? body.venueName.trim() : "";
    const addressText = typeof body.addressText === "string" ? body.addressText.trim() : "";
    const startsAt = body.startsAt ? new Date(body.startsAt) : null;

    if (!body.districtId || title.length < 4 || description.length < 10 || !venueName || !addressText || !startsAt || Number.isNaN(startsAt.getTime())) {
      return reply.code(400).send({ error: "Please provide district, title, description, venue, address, and valid start date/time." });
    }

    const rawTiers = Array.isArray(body.tiers) && body.tiers.length > 0
      ? body.tiers
      : [{ name: "General Entry", price: 0, totalSeats: 200 }];

    const validTiers = rawTiers.map((t) => ({
      name: (t.name ?? "General Entry").trim() || "General Entry",
      price: Math.max(0, Math.round(Number(t.price ?? 0))),
      totalSeats: Math.max(1, Math.round(Number(t.totalSeats ?? 100))),
    }));

    const isAdmin = req.userRole === "ADMIN" || req.userRole === "SUPER_ADMIN";
    const event = await prisma.cityEvent.create({
      data: {
        organizerId: req.userId!,
        districtId: body.districtId,
        title,
        category: (body.category ?? "MELA").trim().toUpperCase(),
        description,
        venueName,
        addressText,
        lat: typeof body.lat === "number" ? body.lat : null,
        lng: typeof body.lng === "number" ? body.lng : null,
        posterUrl: typeof body.posterUrl === "string" && body.posterUrl.trim() ? body.posterUrl.trim() : null,
        startsAt,
        endsAt: body.endsAt && !Number.isNaN(new Date(body.endsAt).getTime()) ? new Date(body.endsAt) : null,
        status: isAdmin ? "APPROVED" : "PENDING",
        tiers: { create: validTiers },
      },
      include: { tiers: true, district: true },
    });

    return reply.code(201).send({ event });
  });

  // Book event ticket(s) & issue QR passCode
  app.post("/:id/book", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as { tierId?: string; quantity?: number; paymentMode?: "ONLINE" | "OFFLINE"; promoCode?: string };
    const quantity = Math.min(10, Math.max(1, Math.round(Number(body.quantity ?? 1))));
    const paymentMode = body.paymentMode === "OFFLINE" ? "OFFLINE" : "ONLINE";

    if (!body.tierId) {
      return reply.code(400).send({ error: "Please select a ticket tier." });
    }

    await releaseExpiredHolds(id);

    const result = await prisma.$transaction(async (tx) => {
      const event = await tx.cityEvent.findUnique({
        where: { id },
        include: { tiers: true },
      });
      if (!event || event.status !== "APPROVED") {
        return { error: "Event is not available for booking.", status: 404 as const };
      }
      const tier = event.tiers.find((t) => t.id === body.tierId);
      if (!tier) {
        return { error: "Ticket tier not found.", status: 404 as const };
      }
      if (tier.soldSeats + quantity > tier.totalSeats) {
        return { error: `Only ${Math.max(0, tier.totalSeats - tier.soldSeats)} seats remaining for ${tier.name}.`, status: 400 as const };
      }

      const rawTotal = tier.price * quantity;
      let discountAmount = 0;
      let appliedPromo: string | null = null;
      if (body.promoCode?.trim() && rawTotal > 0) {
        const code = body.promoCode.trim().toUpperCase();
        const promo = await tx.eventPromoCode.findUnique({
          where: { eventId_code: { eventId: event.id, code } },
        });
        if (!promo || !promo.active || (promo.expiresAt && promo.expiresAt < new Date()) || promo.usedCount >= promo.maxUses) {
          return { error: "Invalid or expired promo code.", status: 400 as const };
        }
        discountAmount = promo.flatOff > 0 ? promo.flatOff : Math.round((rawTotal * promo.discountPct) / 100);
        discountAmount = Math.max(0, Math.min(rawTotal, discountAmount));
        appliedPromo = code;
        await tx.eventPromoCode.update({
          where: { id: promo.id },
          data: { usedCount: { increment: 1 } },
        });
      }

      const totalAmount = Math.max(0, rawTotal - discountAmount);
      const platformFee = totalAmount > 0 ? Math.round((totalAmount * event.commissionPct) / 100) : 0;
      const organizerNet = Math.max(0, totalAmount - platformFee);

      await tx.eventTicketTier.update({
        where: { id: tier.id },
        data: { soldSeats: { increment: quantity } },
      });

      const isOnlinePaid = totalAmount > 0 && paymentMode === "ONLINE";
      const booking = await tx.eventBooking.create({
        data: {
          eventId: event.id,
          tierId: tier.id,
          userId: req.userId!,
          quantity,
          totalAmount,
          platformFee,
          organizerNet,
          promoCode: appliedPromo,
          discountAmount,
          paymentMode,
          paymentStatus: totalAmount === 0 ? "PAID" : isOnlinePaid ? "PENDING" : "CASH_DUE",
          status: isOnlinePaid ? "HOLD" : "CONFIRMED",
          holdExpiresAt: isOnlinePaid ? new Date(Date.now() + 10 * 60_000) : null,
          passCode: generatePassCode(),
        },
        include: {
          event: { select: { id: true, title: true, venueName: true, startsAt: true } },
          tier: { select: { id: true, name: true, price: true } },
        },
      });

      if (totalAmount === 0) {
        await tx.notification.create({
          data: {
            userId: req.userId!,
            channel: "IN_APP",
            title: "Event Pass Confirmed",
            body: `${quantity}x ${tier.name} for ${event.title}. Pass Code: ${booking.passCode}`,
            payload: { eventId: event.id, passCode: booking.passCode },
          },
        });
      }

      return { booking };
    });

    if ("error" in result) {
      return reply.code(result.status ?? 400).send({ error: result.error });
    }
    return reply.code(201).send(result);
  });

  // Gate check-in via QR passCode
  app.post("/tickets/:passCode/checkin", { preHandler: [requireAuth] }, async (req, reply) => {
    const { passCode } = req.params as { passCode: string };
    const ticket = await prisma.eventBooking.findUnique({
      where: { passCode },
      include: { event: true, tier: true, user: { select: { id: true, name: true, phone: true } } },
    });
    if (!ticket) return reply.code(404).send({ error: "Invalid pass code." });
    const isAdmin = req.userRole === "ADMIN" || req.userRole === "SUPER_ADMIN";
    if (!isAdmin && ticket.event.organizerId !== req.userId) {
      return reply.code(403).send({ error: "Only the event organizer or admin can check in passes." });
    }
    if (ticket.checkedInAt) {
      return reply.code(400).send({ error: `Already checked in at ${ticket.checkedInAt.toLocaleString()}` });
    }
    const updated = await prisma.eventBooking.update({
      where: { id: ticket.id },
      data: { checkedInAt: new Date() },
    });
    return { ticket: updated };
  });

  // Organizer: create a temporary, limited-scope Gate Checker pass for guards/staff
  app.post("/:id/gate-passes", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const event = await prisma.cityEvent.findUnique({ where: { id } });
    if (!event) return reply.code(404).send({ error: "Event not found" });
    const isAdmin = req.userRole === "ADMIN" || req.userRole === "SUPER_ADMIN";
    if (!isAdmin && event.organizerId !== req.userId) {
      return reply.code(403).send({ error: "Only the event organizer can issue gate passes." });
    }

    const body = (req.body ?? {}) as { label?: string; expiresInHours?: number; pin?: string };
    const label = body.label?.trim() || "Main Gate Guard";
    const hours = Math.min(168, Math.max(1, Number(body.expiresInHours ?? 12)));
    const expiresAt = new Date(Date.now() + hours * 3600_000);
    const pin = body.pin?.trim();
    const pinHash = pin ? crypto.createHash("sha256").update(pin).digest("hex") : null;

    const gatePass = await prisma.eventGatePass.create({
      data: {
        eventId: event.id,
        token: crypto.randomBytes(18).toString("hex"),
        label: label.slice(0, 60),
        pinHash,
        expiresAt,
      },
      select: {
        id: true,
        eventId: true,
        token: true,
        label: true,
        expiresAt: true,
        scansCount: true,
        createdAt: true,
      },
    });
    return reply.code(201).send({ gatePass, requiresPin: Boolean(pinHash) });
  });

  // Organizer: list temporary gate passes for an event
  app.get("/:id/gate-passes", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const event = await prisma.cityEvent.findUnique({ where: { id } });
    if (!event) return reply.code(404).send({ error: "Event not found" });
    const isAdmin = req.userRole === "ADMIN" || req.userRole === "SUPER_ADMIN";
    if (!isAdmin && event.organizerId !== req.userId) {
      return reply.code(403).send({ error: "Forbidden" });
    }
    const gatePasses = await prisma.eventGatePass.findMany({
      where: { eventId: id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        token: true,
        label: true,
        expiresAt: true,
        revokedAt: true,
        scansCount: true,
        createdAt: true,
      },
    });
    return { gatePasses };
  });

  // Organizer: immediately revoke a gate pass
  app.post("/gate-passes/:passId/revoke", { preHandler: [requireAuth] }, async (req, reply) => {
    const { passId } = req.params as { passId: string };
    const pass = await prisma.eventGatePass.findUnique({
      where: { id: passId },
      include: { event: { select: { organizerId: true } } },
    });
    if (!pass) return reply.code(404).send({ error: "Gate pass not found" });
    const isAdmin = req.userRole === "ADMIN" || req.userRole === "SUPER_ADMIN";
    if (!isAdmin && pass.event.organizerId !== req.userId) {
      return reply.code(403).send({ error: "Forbidden" });
    }
    await prisma.eventGatePass.update({
      where: { id: passId },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  });

  // Guard / Gate Checker: limited-scope event info (zero organizer account access)
  app.get("/gate/:token", async (req, reply) => {
    const { token } = req.params as { token: string };
    const pass = await prisma.eventGatePass.findUnique({
      where: { token },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            venueName: true,
            startsAt: true,
          },
        },
      },
    });
    if (!pass) return reply.code(404).send({ error: "Invalid gate pass link." });
    if (pass.revokedAt) return reply.code(403).send({ error: "Gate pass has been revoked by organizer." });
    if (pass.expiresAt < new Date()) return reply.code(403).send({ error: "Gate pass has expired." });

    const [aggTotal, aggChecked] = await Promise.all([
      prisma.eventBooking.aggregate({
        where: { eventId: pass.eventId, status: "CONFIRMED", paymentStatus: { in: ["PAID", "CASH_DUE"] } },
        _sum: { quantity: true },
      }),
      prisma.eventBooking.aggregate({
        where: { eventId: pass.eventId, status: "CONFIRMED" },
        _sum: { checkedInCount: true },
      }),
    ]);
    const totalTickets = aggTotal._sum.quantity ?? 0;
    const checkedInCount = aggChecked._sum.checkedInCount ?? 0;

    return {
      gate: {
        label: pass.label,
        expiresAt: pass.expiresAt,
        scansCount: pass.scansCount,
        requiresPin: Boolean(pass.pinHash),
      },
      event: pass.event,
      stats: { totalTickets, checkedInCount },
    };
  });

  // Guard / Gate Checker: verify & confirm entry by QR passCode (supports partial group check-in)
  app.post("/gate/:token/checkin", async (req, reply) => {
    const { token } = req.params as { token: string };
    const { passCode, pin, admitCount } = (req.body ?? {}) as {
      passCode?: string;
      pin?: string;
      admitCount?: number;
    };
    if (!passCode?.trim()) return reply.code(400).send({ error: "passCode is required" });

    const gatePass = await prisma.eventGatePass.findUnique({ where: { token } });
    if (!gatePass) return reply.code(404).send({ error: "Invalid gate pass." });
    if (gatePass.revokedAt) return reply.code(403).send({ error: "Gate pass revoked." });
    if (gatePass.expiresAt < new Date()) return reply.code(403).send({ error: "Gate pass expired." });

    if (gatePass.pinHash) {
      const providedHash = pin ? crypto.createHash("sha256").update(pin.trim()).digest("hex") : "";
      if (providedHash !== gatePass.pinHash) {
        return reply.code(403).send({ error: "Invalid Gate PIN." });
      }
    }

    const code = passCode.trim().toUpperCase();
    const ticket = await prisma.eventBooking.findUnique({
      where: { passCode: code },
      include: {
        tier: { select: { name: true, price: true } },
        user: { select: { name: true, phone: true } },
      },
    });
    if (!ticket || ticket.eventId !== gatePass.eventId) {
      return reply.code(404).send({ error: "Ticket not found for this event." });
    }
    if (ticket.status === "CANCELLED" || ticket.status === "EXPIRED") {
      return reply.code(400).send({ error: `Ticket is ${ticket.status.toLowerCase()}.` });
    }
    if (ticket.paymentMode === "ONLINE" && ticket.paymentStatus !== "PAID") {
      return reply.code(400).send({ error: "Payment pending — ticket is not PAID yet." });
    }
    const remaining = ticket.quantity - ticket.checkedInCount;
    if (remaining <= 0) {
      return reply.code(409).send({
        error: `All ${ticket.quantity} passes already checked in (last scan ${ticket.checkedInAt?.toLocaleString() ?? ""})`,
        ticket: {
          passCode: ticket.passCode,
          quantity: ticket.quantity,
          checkedInCount: ticket.checkedInCount,
          remaining: 0,
          tierName: ticket.tier.name,
          holderName: ticket.user.name || ticket.user.phone,
          checkedInAt: ticket.checkedInAt,
        },
      });
    }

    const toAdmit = Math.min(remaining, Math.max(1, Math.round(Number(admitCount ?? 1))));

    const [updated] = await prisma.$transaction([
      prisma.eventBooking.update({
        where: { id: ticket.id },
        data: {
          checkedInCount: { increment: toAdmit },
          checkedInAt: new Date(),
        },
      }),
      prisma.eventGatePass.update({
        where: { id: gatePass.id },
        data: { scansCount: { increment: 1 } },
      }),
    ]);

    return {
      ok: true,
      admittedNow: toAdmit,
      ticket: {
        passCode: updated.passCode,
        quantity: updated.quantity,
        checkedInCount: updated.checkedInCount,
        remaining: updated.quantity - updated.checkedInCount,
        tierName: ticket.tier.name,
        holderName: ticket.user.name || ticket.user.phone,
        paymentStatus: updated.paymentStatus,
        checkedInAt: updated.checkedInAt,
      },
    };
  });

  // Attendee: cancel ticket (>= 24h before startsAt, or anytime while HOLD)
  app.post("/tickets/:id/cancel", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { reason } = (req.body ?? {}) as { reason?: string };
    const ticket = await prisma.eventBooking.findUnique({
      where: { id },
      include: { event: true },
    });
    if (!ticket || ticket.userId !== req.userId) return reply.code(404).send({ error: "Ticket not found." });
    if (ticket.status === "CANCELLED" || ticket.status === "EXPIRED") {
      return reply.code(400).send({ error: `Ticket is already ${ticket.status.toLowerCase()}.` });
    }
    if (ticket.checkedInCount > 0) {
      return reply.code(400).send({ error: "Cannot cancel after check-in." });
    }
    if (ticket.status !== "HOLD") {
      const hoursUntilStart = (ticket.event.startsAt.getTime() - Date.now()) / 3600_000;
      if (hoursUntilStart < 24) {
        return reply.code(400).send({ error: "Cancellations are allowed up to 24 hours before the event starts." });
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const t = await tx.eventBooking.update({
        where: { id: ticket.id },
        data: {
          status: "CANCELLED",
          cancelledAt: new Date(),
          cancelReason: reason?.trim().slice(0, 200),
          ...(ticket.paymentStatus === "PAID" ? { paymentStatus: "REFUNDED" } : {}),
        },
      });
      await tx.eventTicketTier.update({
        where: { id: ticket.tierId },
        data: { soldSeats: { decrement: ticket.quantity } },
      });
      return t;
    });
    return { ok: true, ticket: updated };
  });

  // Organizer: cancel entire event
  app.post("/:id/cancel", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { reason } = (req.body ?? {}) as { reason?: string };
    const event = await prisma.cityEvent.findUnique({ where: { id } });
    if (!event) return reply.code(404).send({ error: "Event not found." });
    const isAdmin = req.userRole === "ADMIN" || req.userRole === "SUPER_ADMIN";
    if (!isAdmin && event.organizerId !== req.userId) {
      return reply.code(403).send({ error: "Only the organizer or admin can cancel this event." });
    }
    const updated = await prisma.cityEvent.update({
      where: { id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelReason: reason?.trim().slice(0, 200) || "Cancelled by organizer",
      },
    });
    return { ok: true, event: updated };
  });

  // Organizer: upload event poster image
  app.post("/:id/poster", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const event = await prisma.cityEvent.findUnique({ where: { id } });
    if (!event) return reply.code(404).send({ error: "Event not found." });
    const isAdmin = req.userRole === "ADMIN" || req.userRole === "SUPER_ADMIN" || req.userRole === "EVENT_MANAGER";
    if (!isAdmin && event.organizerId !== req.userId) {
      return reply.code(403).send({ error: "Forbidden" });
    }
    const { files } = await parseMultipartForm(req, "public");
    const file = files.poster?.[0] ?? files.image?.[0];
    if (!file) return reply.code(400).send({ error: "Poster image file is required" });
    const updated = await prisma.cityEvent.update({
      where: { id },
      data: { posterUrl: publicFileUrl(file.filename) },
    });
    return { posterUrl: updated.posterUrl, event: updated };
  });

  // Organizer: create & list promo codes
  app.get("/:id/promos", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const event = await prisma.cityEvent.findUnique({ where: { id } });
    if (!event) return reply.code(404).send({ error: "Event not found." });
    if (event.organizerId !== req.userId && req.userRole !== "ADMIN" && req.userRole !== "SUPER_ADMIN") {
      return reply.code(403).send({ error: "Forbidden" });
    }
    const promos = await prisma.eventPromoCode.findMany({
      where: { eventId: id },
      orderBy: { createdAt: "desc" },
    });
    return { promos };
  });

  app.post("/:id/promos", { preHandler: [requireAuth, validate(CreateEventPromoSchema)] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const event = await prisma.cityEvent.findUnique({ where: { id } });
    if (!event) return reply.code(404).send({ error: "Event not found." });
    if (event.organizerId !== req.userId && req.userRole !== "ADMIN" && req.userRole !== "SUPER_ADMIN") {
      return reply.code(403).send({ error: "Forbidden" });
    }
    const d = req.body as { code: string; discountPct: number; flatOff: number; maxUses: number; expiresAt?: string };
    const promo = await prisma.eventPromoCode.upsert({
      where: { eventId_code: { eventId: id, code: d.code } },
      update: { discountPct: d.discountPct, flatOff: d.flatOff, maxUses: d.maxUses, active: true },
      create: {
        eventId: id,
        code: d.code,
        discountPct: d.discountPct,
        flatOff: d.flatOff,
        maxUses: d.maxUses,
        expiresAt: d.expiresAt ? new Date(d.expiresAt) : null,
      },
    });
    return reply.code(201).send({ promo });
  });

  // Public/Attendee: validate promo code before checkout
  app.post("/:id/promos/validate", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { code, rawAmount } = (req.body ?? {}) as { code?: string; rawAmount?: number };
    const clean = (code ?? "").trim().toUpperCase();
    if (!clean) return reply.code(400).send({ error: "Promo code required" });
    const promo = await prisma.eventPromoCode.findUnique({ where: { eventId_code: { eventId: id, code: clean } } });
    if (!promo || !promo.active || (promo.expiresAt && promo.expiresAt < new Date()) || promo.usedCount >= promo.maxUses) {
      return reply.code(404).send({ error: "Invalid or expired promo code" });
    }
    const base = Math.max(0, Number(rawAmount ?? 0));
    const discountAmount = Math.min(
      base,
      promo.flatOff > 0 ? promo.flatOff : Math.round((base * promo.discountPct) / 100)
    );
    return { ok: true, code: promo.code, discountAmount };
  });

  // Organizer: live analytics summary
  app.get("/:id/analytics", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const event = await prisma.cityEvent.findUnique({ where: { id }, include: { tiers: true } });
    if (!event) return reply.code(404).send({ error: "Event not found." });
    if (event.organizerId !== req.userId && req.userRole !== "ADMIN" && req.userRole !== "SUPER_ADMIN") {
      return reply.code(403).send({ error: "Forbidden" });
    }
    const bookings = await prisma.eventBooking.findMany({
      where: { eventId: id, status: "CONFIRMED" },
      select: { quantity: true, totalAmount: true, platformFee: true, organizerNet: true, checkedInCount: true },
    });
    const totalSeats = event.tiers.reduce((s, t) => s + t.totalSeats, 0);
    const soldSeats = event.tiers.reduce((s, t) => s + t.soldSeats, 0);
    const checkedInCount = bookings.reduce((s, b) => s + b.checkedInCount, 0);
    const grossRevenue = bookings.reduce((s, b) => s + b.totalAmount, 0);
    const platformFee = bookings.reduce((s, b) => s + b.platformFee, 0);
    const organizerNet = bookings.reduce((s, b) => s + b.organizerNet, 0);
    return {
      analytics: {
        totalSeats,
        soldSeats,
        checkedInCount,
        grossRevenue,
        platformFee,
        organizerNet,
        tiers: event.tiers,
      },
    };
  });
}
