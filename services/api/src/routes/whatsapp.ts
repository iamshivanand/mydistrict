import { FastifyInstance } from "fastify";
import { prisma } from "../utils/db";
import { requireAuth } from "../middleware/auth";
import { notifyUser } from "../utils/notify";
import { emitToUser } from "../utils/realtime";
import { reassignBookingIfPossible } from "../utils/bookingSlaWorker";
import { cancelAndRefundBooking } from "./bookings";

function normalizeWaPhone(raw?: string): string {
  const digits = (raw ?? "").replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return digits;
}

export default async function whatsappRoutes(app: FastifyInstance) {
  // Meta WhatsApp Cloud API Webhook verification
  app.get("/webhook", async (req, reply) => {
    const q = (req.query ?? {}) as Record<string, string | undefined>;
    const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN ?? "mydistrict-wa-verify";
    if (q["hub.mode"] === "subscribe" && q["hub.verify_token"] === verifyToken) {
      return reply.code(200).send(q["hub.challenge"] ?? "");
    }
    return reply.code(403).send({ error: "Verification failed" });
  });

  // Inbound WhatsApp message handler (Bot for citizens & providers)
  app.post("/webhook", async (req) => {
    const body = (req.body ?? {}) as {
      entry?: {
        changes?: {
          value?: {
            messages?: { from?: string; text?: { body?: string } }[];
          };
        }[];
      }[];
      text?: string;
      from?: string;
    };

    const incomingText =
      body.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.text?.body ?? body.text ?? "";
    const senderRaw =
      body.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.from ?? body.from ?? "";
    const senderPhone = normalizeWaPhone(senderRaw);
    const normalized = incomingText.trim().toUpperCase();

    const actionMatch = normalized.match(/^(ACCEPT|DECLINE)\s+([A-Z0-9]{6})$/);
    if (actionMatch && senderPhone.length === 10) {
      const action = actionMatch[1] as "ACCEPT" | "DECLINE";
      const code = actionMatch[2].toLowerCase();
      const providerUser = await prisma.user.findUnique({ where: { phone: senderPhone } });
      if (!providerUser) {
        return { ok: false, botReply: "Phone number is not registered as a MyDistrict provider." };
      }
      const candidates = await prisma.booking.findMany({
        where: { providerId: providerUser.id, status: "REQUESTED" },
        orderBy: { createdAt: "desc" },
        take: 25,
      });
      const booking = candidates.find((b) => b.id.toLowerCase().endsWith(code));
      if (!booking) {
        return { ok: false, botReply: `No pending booking #${code.toUpperCase()} found for your account.` };
      }
      if (action === "ACCEPT") {
        await prisma.booking.update({
          where: { id: booking.id },
          data: { status: "CONFIRMED", acceptDeadlineAt: null },
        });
        await notifyUser(booking.consumerId, {
          title: "Booking Confirmed",
          body: `Your booking #${code.toUpperCase()} was confirmed by the provider.`,
          payload: { bookingId: booking.id },
        });
        emitToUser(booking.consumerId, "booking_update", { bookingId: booking.id, status: "CONFIRMED" });
        return {
          ok: true,
          action: "ACCEPTED",
          bookingId: booking.id,
          botReply: `✅ Booking #${code.toUpperCase()} confirmed! Customer has been notified.`,
        };
      }
      const re = await reassignBookingIfPossible(booking.id, "Declined via WhatsApp");
      if (!re.reassigned) {
        await cancelAndRefundBooking(booking, providerUser.id, "Declined via WhatsApp");
        await notifyUser(booking.consumerId, {
          title: "Booking Cancelled",
          body: `Provider could not accept booking #${code.toUpperCase()}. Any wallet credit used was refunded.`,
          payload: { bookingId: booking.id },
        });
        emitToUser(booking.consumerId, "booking_update", { bookingId: booking.id, status: "CANCELLED" });
      }
      return {
        ok: true,
        action: "DECLINED",
        reassigned: re.reassigned,
        bookingId: booking.id,
        botReply: re.reassigned
          ? `Booking #${code.toUpperCase()} declined and reassigned to ${re.newProviderName}.`
          : `Booking #${code.toUpperCase()} declined and cancelled.`,
      };
    }

    if (normalized.startsWith("TIFFIN") || normalized.startsWith("MENU")) {
      const flyers = await prisma.providerFlyer.findMany({
        where: { templateType: "TIFFIN_MENU", provider: { verificationStatus: "APPROVED" } },
        include: { provider: { select: { displayName: true, skillCardNumber: true } } },
        orderBy: { createdAt: "desc" },
        take: 3,
      });
      const replyLines = flyers.length
        ? flyers.map(
            (f) =>
              `🍱 *${f.title}* by ${f.provider.displayName} — Book on MyDistrict: /card/${f.provider.skillCardNumber ?? f.providerId}`
          )
        : ["No active tiffin menus yet. Visit MyDistrict to explore local providers!"];
      return { ok: true, botReply: replyLines.join("\n") };
    }

    return {
      ok: true,
      botReply:
        "Welcome to *MyDistrict*! Reply *TIFFIN* or *MENU* for verified daily meal plans, or visit MyDistrict to view Skill Cards & book local pros.",
    };
  });

  // Provider: broadcast a co-branded flyer/menu to opted-in subscribers
  app.post("/broadcast-menu", { preHandler: [requireAuth] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({
      where: { userId: req.userId! },
      include: { district: { select: { name: true } } },
    });
    if (!profile) return reply.code(400).send({ error: "Complete provider onboarding first" });

    const { flyerId, origin } = (req.body ?? {}) as { flyerId?: string; origin?: string };
    const flyer = flyerId
      ? await prisma.providerFlyer.findUnique({ where: { id: flyerId } })
      : await prisma.providerFlyer.findFirst({ where: { providerId: profile.id }, orderBy: { createdAt: "desc" } });
    if (!flyer || flyer.providerId !== profile.id) {
      return reply.code(404).send({ error: "Flyer not found" });
    }

    const subscribers = await prisma.serviceSubscription.findMany({
      where: { providerId: req.userId!, status: "ACTIVE", whatsappOptIn: true },
      select: { consumerId: true },
    });

    const cardCode = profile.skillCardNumber || `MD-PRO-${profile.id.slice(-6).toUpperCase()}`;
    const baseOrigin = origin || process.env.PUBLIC_WEB_URL || "https://mydistrict.in";
    const cardUrl = `${baseOrigin}/card/${cardCode}?utm_source=wa_broadcast`;

    const messageText = `🍱 *${flyer.title}* — ${profile.displayName} (${profile.district?.name ?? "Bareilly"})\n${flyer.subtitle ?? ""}\n\n✅ Verified on MyDistrict\n📲 Order / Manage Subscription: ${cardUrl}`;

    if (subscribers.length > 0) {
      await prisma.notification.createMany({
        data: subscribers.map((s) => ({
          userId: s.consumerId,
          channel: "WHATSAPP",
          title: `${flyer.title} — ${profile.displayName}`,
          body: messageText,
          payload: { flyerId: flyer.id, cardCode },
        })),
      });
    }

    await prisma.providerFlyer.update({
      where: { id: flyer.id },
      data: { shareCount: { increment: 1 } },
    });

    return {
      ok: true,
      queuedSubscribers: subscribers.length,
      whatsappUrl: `https://wa.me/?text=${encodeURIComponent(messageText)}`,
      messageText,
    };
  });
}
