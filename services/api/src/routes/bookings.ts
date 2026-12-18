import crypto from "crypto";
import { FastifyInstance } from "fastify";
import { prisma } from "../utils/db";
import { CreateBookingSchema, ReviewReplySchema, ReviewSchema, CallSignalSchema, computeCartBundlePricing, computeMaintenanceLogbook } from "@mydistrict/shared-types";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { parseMultipartForm, parseAudioUpload, publicFileUrl } from "../middleware/upload";
import { buildPaginationMeta, parsePageParams } from "../utils/pagination";
import { emitToUser } from "../utils/realtime";
import { notifyUser } from "../utils/notify";
import { reassignBookingIfPossible } from "../utils/bookingSlaWorker";
import { containsContactInfo } from "../utils/chatGuard";
import { computeCouponDiscount } from "./coupons";
import { getPlatformConfig } from "../utils/platformConfig";

const otp6 = () => crypto.randomInt(100000, 1000000).toString();

export function computeLeadFee(
  priceQuoted: number,
  cfg?: { leadFeePct: number; leadFeeMin: number; leadFeeMax: number }
): number {
  const pct = (cfg?.leadFeePct ?? 10) / 100;
  const min = cfg?.leadFeeMin ?? 20;
  const max = cfg?.leadFeeMax ?? 150;
  return Math.min(max, Math.max(min, Math.round(priceQuoted * pct)));
}

export async function cancelAndRefundBooking(
  booking: {
    id: string;
    consumerId: string;
    providerId: string;
    walletUsed: number;
    couponCode: string | null;
    paymentStatus: string;
    leadFeeCharged?: number;
    status?: string;
  },
  actorId: string,
  reason?: string
) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.booking.update({
      where: { id: booking.id },
      data: {
        status: "CANCELLED",
        acceptDeadlineAt: null,
        cancelledBy: actorId,
        cancelReason: reason,
        ...(booking.paymentStatus === "PAID" ? { paymentStatus: "REFUNDED" } : {}),
      },
    });
    if (booking.walletUsed > 0) {
      await tx.user.update({
        where: { id: booking.consumerId },
        data: { walletBalance: { increment: booking.walletUsed } },
      });
      await tx.walletLedger.create({
        data: {
          userId: booking.consumerId,
          amount: booking.walletUsed,
          type: "CREDIT",
          reason: `Refund for cancelled booking #${booking.id.slice(-6)}`,
          bookingId: booking.id,
        },
      });
    }
    if ((booking.leadFeeCharged ?? 0) > 0 && booking.status !== "IN_PROGRESS") {
      const prof = await tx.providerProfile.findUnique({ where: { userId: booking.providerId } });
      if (prof) {
        await tx.providerProfile.update({
          where: { id: prof.id },
          data: { creditBalance: { increment: booking.leadFeeCharged! } },
        });
        await tx.providerCreditLedger.create({
          data: {
            providerProfileId: prof.id,
            amount: booking.leadFeeCharged!,
            type: "REFUND",
            bookingId: booking.id,
            note: `Lead fee refund for cancelled booking #${booking.id.slice(-6).toUpperCase()}`,
          },
        });
      }
    }
    if (booking.couponCode) {
      await tx.coupon.updateMany({
        where: { code: booking.couponCode, usedCount: { gt: 0 } },
        data: { usedCount: { decrement: 1 } },
      });
    }
    if (actorId === booking.consumerId) {
      const sevenDaysAgo = new Date(Date.now() - 7 * 86_400_000);
      const recentCancels = await tx.booking.count({
        where: {
          consumerId: booking.consumerId,
          cancelledBy: booking.consumerId,
          status: "CANCELLED",
          updatedAt: { gte: sevenDaysAgo },
        },
      });
      if (recentCancels >= 3) {
        await tx.user.update({
          where: { id: booking.consumerId },
          data: { cancellationAbuseFlag: true },
        });
      }
    }
    return updated;
  });
}

const TRANSITIONS: Record<string, string[]> = {
  REQUESTED: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "NO_SHOW"],
};

export default async function bookingRoutes(app: FastifyInstance) {
  // Home Maintenance Logbook & Repeat Reminders
  app.get("/maintenance-logbook", { preHandler: [requireAuth] }, async (req) => {
    const [completed, activePass] = await Promise.all([
      prisma.booking.findMany({
        where: { consumerId: req.userId!, status: "COMPLETED" },
        orderBy: { updatedAt: "desc" },
        take: 40,
        include: {
          service: { include: { category: { select: { slug: true } } } },
          provider: { select: { id: true, name: true, providerProfile: { select: { id: true, displayName: true } } } },
        },
      }),
      prisma.userCarePass.findFirst({
        where: { userId: req.userId!, status: "ACTIVE", expiresAt: { gt: new Date() } },
        orderBy: { expiresAt: "desc" },
        select: { freeInspectionsLeft: true },
      }),
    ]);

    const items = computeMaintenanceLogbook(
      completed.map((b) => ({
        id: b.id,
        scheduledAt: b.scheduledAt,
        updatedAt: b.updatedAt,
        serviceName: b.service.name,
        categorySlug: b.service.category?.slug ?? null,
        providerId: b.provider.providerProfile?.id ?? b.providerId,
        providerName: b.provider.providerProfile?.displayName ?? b.provider.name ?? "Verified Pro",
      }))
    );

    return {
      items,
      dueSoonCount: items.filter((i) => i.urgency !== "UPCOMING").length,
      freeInspectionsLeft: activePass?.freeInspectionsLeft ?? 0,
    };
  });

  app.post("/", { preHandler: [requireAuth, validate(CreateBookingSchema)] }, async (req, reply) => {
    const b = req.body as {
      providerId: string;
      serviceId: string;
      scheduledAt: string;
      addressText: string;
      landmark?: string;
      lat?: number;
      lng?: number;
      paymentMode: "ONLINE" | "OFFLINE";
      isUrgent?: boolean;
      recipientName?: string;
      serviceDetails?: Record<string, unknown>;
      couponCode?: string;
      useWallet?: boolean;
      items?: Array<{ serviceId: string; qty?: number }>;
      groupPoolId?: string;
    };
    const config = await getPlatformConfig();
    if (b.providerId === req.userId) {
      return reply.code(400).send({ error: "You cannot book your own service" });
    }
    const pendingCount = await prisma.booking.count({
      where: { consumerId: req.userId!, status: "REQUESTED" },
    });
    if (pendingCount >= 3) {
      return reply.code(429).send({
        error: "You already have 3 pending unconfirmed bookings. Please wait for confirmation or cancel one first.",
        code: "TOO_MANY_PENDING_BOOKINGS",
      });
    }
    const providerUser = await prisma.user.findUnique({
      where: { id: b.providerId },
      include: { providerProfile: { include: { leaves: true } } },
    });
    if (!providerUser?.providerProfile || providerUser.providerProfile.verificationStatus !== "APPROVED") {
      return reply.code(400).send({ error: "Provider not available" });
    }
    if (providerUser.status !== "ACTIVE") return reply.code(400).send({ error: "Provider blocked" });
    if (!providerUser.providerProfile.isAvailable) {
      return reply.code(400).send({ error: "Provider is currently not accepting new bookings" });
    }
    const reqDate = new Date(b.scheduledAt).toISOString().slice(0, 10);
    if (providerUser.providerProfile.leaves.some((l) => l.date === reqDate)) {
      return reply.code(400).send({ error: `Provider is on leave on ${reqDate}` });
    }
    const ps = await prisma.providerService.findUnique({
      where: { providerId_serviceId: { providerId: providerUser.providerProfile.id, serviceId: b.serviceId } },
      include: { service: { include: { category: true } } },
    });
    if (!ps?.active) return reply.code(400).send({ error: "Service not offered by provider" });

    const { resolveServiceProfile, computeEstimatedTotal, resolveServiceBlueprint, computeMatrixSubtotal } = await import("@mydistrict/shared-types");
    const detailsObj = (b.serviceDetails && typeof b.serviceDetails === "object" ? b.serviceDetails : {}) as Record<string, unknown>;
    const scalarDetails: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(detailsObj)) {
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
        scalarDetails[k] = v;
      }
    }
    const profile = resolveServiceProfile(ps.service.category?.slug, ps.service.category?.name);
    let baseServicesTotal = ps.price;
    let bundleDiscount = 0;
    let cartItemsSnapshot: Array<{ serviceId: string; name: string; price: number; qty: number }> | null = null;

    if (Array.isArray(b.items) && b.items.length > 0) {
      const requestedIds = Array.from(new Set(b.items.map((x) => x.serviceId).filter(Boolean)));
      const provSvcs = await prisma.providerService.findMany({
        where: { providerId: providerUser.providerProfile.id, serviceId: { in: requestedIds }, active: true },
        include: { service: true },
      });
      const svcMap = new Map(provSvcs.map((s) => [s.serviceId, s]));
      const cartRows: Array<{ serviceId: string; name: string; price: number; qty: number }> = [];
      for (const item of b.items) {
        const matched = svcMap.get(item.serviceId);
        if (matched) {
          cartRows.push({
            serviceId: matched.serviceId,
            name: matched.service.name,
            price: matched.price,
            qty: Math.max(1, Math.min(10, Math.round(item.qty ?? 1))),
          });
        }
      }
      if (cartRows.length > 0) {
        const allowedComboPct = providerUser.providerProfile.comboDiscountEnabled
          ? Math.min(providerUser.providerProfile.comboDiscountPct, config.maxComboDiscountPct)
          : 0;
        const summary = computeCartBundlePricing(cartRows, allowedComboPct);
        baseServicesTotal = summary.totalAfterBundle;
        bundleDiscount = summary.bundleDiscount;
        cartItemsSnapshot = cartRows;
      }
    }

    let quotedTotal = Object.keys(scalarDetails).length > 0 ? computeEstimatedTotal(baseServicesTotal, profile, scalarDetails) : baseServicesTotal;
    const blueprint = resolveServiceBlueprint(
      ps.service.category?.slug,
      ps.service.category?.name,
      (ps.service.category?.uiConfig as Record<string, unknown> | null) ?? null
    );
    if (detailsObj.scopeMatrix && typeof detailsObj.scopeMatrix === "object") {
      quotedTotal += computeMatrixSubtotal(blueprint, detailsObj.scopeMatrix as Record<string, number>);
    }
    const rawAddOns = Array.isArray(detailsObj.addOns) ? detailsObj.addOns : [];
    const subList = rawAddOns.length > 0
      ? await prisma.providerSubService.findMany({
          where: { providerId: providerUser.providerProfile.id, active: true },
          select: { name: true, price: true },
        })
      : [];
    for (const entry of rawAddOns) {
      const name = typeof entry === "string" ? entry.replace(/\s*\(\+₹\d+\)$/, "").trim() : "";
      const matched = subList.find((sub) => sub.name === name);
      if (matched) quotedTotal += matched.price;
    }

    let discountAmount = 0;
    let appliedCouponCode: string | null = null;
    if (b.couponCode?.trim()) {
      const code = b.couponCode.trim().toUpperCase();
      const coupon = await prisma.coupon.findUnique({ where: { code } });
      if (!coupon || !coupon.active || (coupon.expiresAt && coupon.expiresAt < new Date()) || coupon.usedCount >= coupon.maxUses) {
        return reply.code(400).send({ error: "Coupon is invalid or expired" });
      }
      if (quotedTotal < coupon.minOrder) {
        return reply.code(400).send({ error: `Minimum order ₹${coupon.minOrder} required for ${code}` });
      }
      discountAmount = computeCouponDiscount(coupon, quotedTotal);
      appliedCouponCode = code;
    }

    let groupPoolIdApplied: string | null = null;
    if (b.groupPoolId && config.groupPoolsEnabled && providerUser.providerProfile.acceptsGroupBookings) {
      const pool = await prisma.groupBookingPool.findUnique({ where: { id: b.groupPoolId } });
      if (pool && pool.status === "UNLOCKED" && pool.memberUserIds.includes(req.userId!)) {
        const groupPct = Math.min(
          pool.discountPct,
          providerUser.providerProfile.groupDiscountPct,
          config.maxGroupDiscountPct
        );
        const groupOff = Math.round((quotedTotal * Math.max(0, groupPct)) / 100);
        discountAmount += groupOff;
        groupPoolIdApplied = pool.id;
      }
    }

    const activeCarePass = config.carePassEnabled
      ? await prisma.userCarePass.findFirst({
          where: { userId: req.userId!, status: "ACTIVE", expiresAt: { gt: new Date() } },
          orderBy: { expiresAt: "desc" },
        })
      : null;
    const carePassApplied = Boolean(activeCarePass);
    const carePassSnap = (activeCarePass?.planSnapshot ?? {}) as { prioritySlaMinutes?: number; warrantyDays?: number };

    const consumer = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (consumer?.cancellationAbuseFlag && b.paymentMode === "OFFLINE") {
      return reply.code(400).send({
        error: "Due to repeated recent cancellations, online payment is required for new bookings.",
        code: "PREPAYMENT_REQUIRED",
      });
    }
    const afterCoupon = Math.max(0, quotedTotal - discountAmount);
    const maxWalletUsable = Math.floor(afterCoupon * 0.5);
    let walletUsed = b.useWallet && consumer && consumer.walletBalance > 0
      ? Math.min(consumer.walletBalance, maxWalletUsable)
      : 0;
    const afterWallet = Math.max(0, afterCoupon - walletUsed);
    let tokenAmount = 0;
    if (b.paymentMode === "OFFLINE" && (b.isUrgent || afterWallet >= 1500) && consumer) {
      const remainingWallet = consumer.walletBalance - walletUsed;
      if (remainingWallet >= 49) {
        tokenAmount = 49;
        walletUsed += 49;
      }
    }
    const finalQuoted = Math.max(0, afterCoupon - walletUsed);

    const scheduledDate = new Date(b.scheduledAt);
    const slotStart = new Date(scheduledDate.getTime() - 59 * 60_000);
    const slotEnd = new Date(scheduledDate.getTime() + 59 * 60_000);
    const slaMinutes = b.isUrgent
      ? 5
      : carePassApplied
        ? Math.min(config.defaultSlaMinutes, carePassSnap.prioritySlaMinutes ?? 15)
        : config.defaultSlaMinutes;
    const acceptDeadlineAt = new Date(Date.now() + slaMinutes * 60_000);

    const txResult = await prisma.$transaction(async (tx) => {
      const conflict = await tx.booking.findFirst({
        where: {
          providerId: b.providerId,
          status: { in: ["REQUESTED", "CONFIRMED", "IN_PROGRESS"] },
          scheduledAt: { gte: slotStart, lte: slotEnd },
        },
        select: { id: true },
      });
      if (conflict) {
        return { error: "This time slot was just booked by another customer. Please choose another slot.", code: "SLOT_TAKEN" as const };
      }
      if (appliedCouponCode) {
        await tx.coupon.update({
          where: { code: appliedCouponCode },
          data: { usedCount: { increment: 1 } },
        });
      }
      if (walletUsed > 0) {
        await tx.user.update({
          where: { id: req.userId! },
          data: { walletBalance: { decrement: walletUsed } },
        });
      }
      const created = await tx.booking.create({
        data: {
          consumerId: req.userId!,
          providerId: b.providerId,
          serviceId: b.serviceId,
          districtId: providerUser.providerProfile!.districtId,
          scheduledAt: scheduledDate,
          addressText: b.addressText,
          landmark: b.landmark?.trim() || null,
          lat: b.lat,
          lng: b.lng,
          paymentMode: b.paymentMode,
          paymentStatus: b.paymentMode === "OFFLINE" ? "CASH_DUE" : "PENDING",
          priceQuoted: finalQuoted,
          couponCode: appliedCouponCode,
          discountAmount,
          walletUsed,
          tokenAmount,
          cartItems: (cartItemsSnapshot ?? undefined) as never,
          bundleDiscount,
          groupPoolId: groupPoolIdApplied,
          carePassApplied,
          isUrgent: Boolean(b.isUrgent),
          recipientName: b.recipientName ?? null,
          recipientPhone: null,
          serviceDetails: b.serviceDetails ? (b.serviceDetails as never) : undefined,
          completionOtp: otp6(),
          acceptDeadlineAt,
        },
      });
      if (walletUsed > 0) {
        await tx.walletLedger.create({
          data: {
            userId: req.userId!,
            amount: walletUsed,
            type: "DEBIT",
            reason: `Applied to booking #${created.id.slice(-6)}`,
            bookingId: created.id,
          },
        });
      }
      return { booking: created };
    });

    if ("error" in txResult) {
      return reply.code(409).send({ error: txResult.error, code: txResult.code });
    }
    const booking = txResult.booking;
    const code = booking.id.slice(-6).toUpperCase();

    await notifyUser(b.providerId, {
      title: b.isUrgent ? `🚨 Urgent Booking #${code}` : `🔔 New Booking #${code}`,
      body: `${ps.service.name} at ${b.addressText} · ₹${finalQuoted}. Open MyDistrict app/dashboard to accept or decline within ${slaMinutes} mins.`,
      payload: { bookingId: booking.id, code, isUrgent: Boolean(b.isUrgent) },
    });
    emitToUser(b.providerId, "booking_update", { bookingId: booking.id, status: booking.status });
    return reply.code(201).send({ booking });
  });

  app.get("/mine", { preHandler: [requireAuth] }, async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const role = query.as === "provider" ? "provider" : query.as === "technician" ? "technician" : "consumer";
    const { page, limit, skip } = parsePageParams(query, 15, 100);
    const where =
      role === "provider"
        ? { providerId: req.userId! }
        : role === "technician"
          ? { assignedTechnicianUserId: req.userId! }
          : { consumerId: req.userId! };
    const [bookings, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        include: {
          service: { include: { category: true } },
          consumer: { select: { id: true, name: true } },
          provider: { select: { id: true, name: true } },
          review: true,
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.booking.count({ where }),
    ]);
    return { bookings, pagination: buildPaginationMeta(page, limit, total) };
  });

  app.patch("/:id/status", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { status, otp, priceFinal, priceNote, reason } = (req.body ?? {}) as {
      status: string;
      otp?: string;
      priceFinal?: number;
      priceNote?: string;
      reason?: string;
    };
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: { service: { include: { category: true } } },
    });
    if (!booking) return reply.code(404).send({ error: "Booking not found" });
    const isProvider = booking.providerId === req.userId;
    const isConsumer = booking.consumerId === req.userId;
    const isAssignedTech = Boolean(booking.assignedTechnicianUserId && booking.assignedTechnicianUserId === req.userId);
    if (!isProvider && !isConsumer && !isAssignedTech) return reply.code(403).send({ error: "Not your booking" });

    if (status === "CANCELLED") {
      if (!["REQUESTED", "CONFIRMED"].includes(booking.status)) return reply.code(400).send({ error: "Cannot cancel now" });
      if (isProvider && booking.status === "REQUESTED") {
        const re = await reassignBookingIfPossible(booking.id, reason || "Provider declined");
        if (re.reassigned) {
          const refreshed = await prisma.booking.findUnique({ where: { id: booking.id } });
          return { booking: refreshed, reassigned: true };
        }
      }
      const updated = await cancelAndRefundBooking(booking, req.userId!, reason);
      const notifyTarget = isConsumer ? booking.providerId : booking.consumerId;
      await notifyUser(notifyTarget, {
        title: "Booking Cancelled",
        body: `Booking #${booking.id.slice(-6).toUpperCase()} was cancelled.${booking.walletUsed > 0 ? ` ₹${booking.walletUsed} refunded to wallet.` : ""}`,
        payload: { bookingId: booking.id },
      });
      emitToUser(notifyTarget, "booking_update", { bookingId: booking.id, status: "CANCELLED" });
      return { booking: updated };
    }

    if (!isProvider && !(isAssignedTech && (status === "IN_PROGRESS" || status === "COMPLETED"))) {
      return reply.code(403).send({ error: "Only provider can update progress" });
    }
    const allowed = TRANSITIONS[booking.status] ?? [];
    if (!allowed.includes(status)) return reply.code(400).send({ error: `Cannot move ${booking.status} -> ${status}` });

    if (status === "COMPLETED") {
      if (otp !== booking.completionOtp) return reply.code(400).send({ error: "Wrong completion OTP. Ask consumer." });
      const { resolveServiceBlueprint } = await import("@mydistrict/shared-types");
      const bp = resolveServiceBlueprint(
        booking.service?.category?.slug,
        booking.service?.category?.name,
        (booking.service?.category?.uiConfig as Record<string, unknown> | null) ?? null
      );
      if (bp.modules.requireCompletionProof && booking.completionPhotoUrls.length === 0 && !booking.completionProof) {
        return reply.code(400).send({ error: "Completion proof photo or SOP reading is required for this service." });
      }
      let finalAmount: number | undefined;
      if (priceFinal !== undefined) {
        const parsedFinal = Number(priceFinal);
        const maxAllowed = Math.round(booking.priceQuoted * 1.2);
        if (!Number.isFinite(parsedFinal) || parsedFinal < 0 || parsedFinal > maxAllowed) {
          return reply.code(400).send({ error: `priceFinal must be between 0 and ${maxAllowed}` });
        }
        finalAmount = Math.round(parsedFinal);
      }
      const config = await getPlatformConfig();
      const warrantyDays = booking.carePassApplied ? 15 : config.defaultWarrantyDays;
      const updated = await prisma.$transaction(async (tx) => {
        const u = await tx.booking.update({
          where: { id: booking.id },
          data: {
            status: "COMPLETED",
            warrantyUntil: new Date(Date.now() + warrantyDays * 86_400_000),
            ...(finalAmount !== undefined ? { priceFinal: finalAmount } : {}),
            ...(priceNote ? { priceNote: priceNote.slice(0, 200) } : {}),
            paymentStatus: booking.paymentMode === "OFFLINE" ? "CASH_COLLECTED" : booking.paymentStatus,
          },
        });
        await tx.bookingCallSession.updateMany({
          where: { bookingId: booking.id, status: { in: ["RINGING", "ACTIVE"] } },
          data: { status: "ENDED", endedAt: new Date() },
        });

        const gross = u.priceFinal ?? u.priceQuoted;
        if (booking.paymentMode === "ONLINE" && booking.paymentStatus === "PAID" && gross > 0) {
          const fee = Math.round(gross * (config.platformFeePct / 100));
          const net = Math.max(0, gross - fee);
          await tx.payoutSettlement.create({
            data: {
              recipientId: booking.providerId,
              sourceType: "SERVICE_BOOKING",
              grossAmount: gross,
              platformFee: fee,
              netAmount: net,
              note: `Service booking #${booking.id.slice(-6)}`,
            },
          });
        }

        // Referral reward on consumer's first completed booking
        const completedCount = await tx.booking.count({
          where: { consumerId: booking.consumerId, status: "COMPLETED" },
        });
        const rewardAmt = config.referralRewardAmount;
        if (completedCount === 1 && rewardAmt > 0) {
          const cons = await tx.user.findUnique({ where: { id: booking.consumerId } });
          if (cons?.referredById) {
            await tx.user.update({ where: { id: cons.id }, data: { walletBalance: { increment: rewardAmt } } });
            await tx.user.update({ where: { id: cons.referredById }, data: { walletBalance: { increment: rewardAmt } } });
            await tx.walletLedger.createMany({
              data: [
                { userId: cons.id, amount: rewardAmt, type: "CREDIT", reason: "Referral welcome bonus", bookingId: booking.id },
                { userId: cons.referredById, amount: rewardAmt, type: "CREDIT", reason: `Referral reward for ${cons.name || "Referred friend"}`, bookingId: booking.id },
              ],
            });
          }
        }
        return u;
      });
      await notifyUser(booking.consumerId, {
        title: "Service Completed",
        body: `Your booking is complete. Total: ₹${updated.priceFinal ?? updated.priceQuoted}.`,
        payload: { bookingId: booking.id },
      });
      emitToUser(booking.consumerId, "booking_update", { bookingId: booking.id, status: "COMPLETED" });
      emitToUser(booking.providerId, "booking_update", { bookingId: booking.id, status: "COMPLETED" });
      return { booking: updated };
    }

    if (status === "CONFIRMED") {
      const config = await getPlatformConfig();
      const leadFee = computeLeadFee(booking.priceQuoted, config);
      const confirmTx = await prisma.$transaction(async (tx) => {
        const prof = await tx.providerProfile.findUnique({ where: { userId: booking.providerId } });
        if (!prof) return { error: "Provider profile not found", code: "NOT_FOUND" as const };
        if (prof.creditBalance < leadFee) {
          return {
            error: `Insufficient provider credits (need ₹${leadFee}, balance ₹${prof.creditBalance}). Top up your credit wallet to accept this booking.`,
            code: "INSUFFICIENT_CREDITS" as const,
            requiredCredits: leadFee,
            currentBalance: prof.creditBalance,
          };
        }
        await tx.providerProfile.update({
          where: { id: prof.id },
          data: {
            creditBalance: { decrement: leadFee },
            consecutiveMissedSla: 0,
            reliabilityScore: Math.min(100, prof.reliabilityScore + 2),
          },
        });
        await tx.providerCreditLedger.create({
          data: {
            providerProfileId: prof.id,
            amount: -leadFee,
            type: "LEAD_FEE",
            bookingId: booking.id,
            note: `Lead fee for booking #${booking.id.slice(-6).toUpperCase()}`,
          },
        });
        const u = await tx.booking.update({
          where: { id: booking.id },
          data: {
            status: "CONFIRMED",
            acceptDeadlineAt: null,
            leadFeeCharged: leadFee,
          },
        });
        return { booking: u };
      });
      if ("error" in confirmTx) {
        return reply.code(confirmTx.code === "INSUFFICIENT_CREDITS" ? 402 : 404).send(confirmTx);
      }
      await notifyUser(booking.consumerId, {
        title: "Booking Confirmed",
        body: `Provider confirmed your booking #${booking.id.slice(-6).toUpperCase()}.`,
        payload: { bookingId: booking.id },
      });
      emitToUser(booking.consumerId, "booking_update", { bookingId: booking.id, status: "CONFIRMED" });
      return { booking: confirmTx.booking };
    }

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: status as never,
      },
    });
    await notifyUser(booking.consumerId, {
      title: `Booking In Progress`,
      body: `Provider updated your booking #${booking.id.slice(-6).toUpperCase()} to ${status}.`,
      payload: { bookingId: booking.id },
    });
    emitToUser(booking.consumerId, "booking_update", { bookingId: booking.id, status });
    return { booking: updated };
  });

  app.post("/:id/check-in", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking || (booking.providerId !== req.userId && booking.assignedTechnicianUserId !== req.userId)) {
      return reply.code(404).send({ error: "Booking not found" });
    }
    if (booking.status !== "CONFIRMED") {
      return reply.code(400).send({ error: "Check-in is only available for CONFIRMED bookings" });
    }
    const updated = await prisma.booking.update({
      where: { id },
      data: { providerCheckedInAt: new Date() },
    });
    await notifyUser(booking.consumerId, {
      title: "🚗 Pro is On The Way!",
      body: `Your ${booking.assignedStaffName ? `technician (${booking.assignedStaffName})` : "verified pro"} has checked in and is heading to your address for #${id.slice(-6).toUpperCase()}.`,
      payload: { bookingId: id },
    });
    emitToUser(booking.consumerId, "booking_update", { bookingId: id, status: booking.status });
    return { booking: updated };
  });

  app.post("/:id/reassign", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking || booking.consumerId !== req.userId) {
      return reply.code(404).send({ error: "Booking not found" });
    }
    if (booking.status !== "REQUESTED") {
      return reply.code(400).send({ error: "Only pending REQUESTED bookings can be reassigned" });
    }
    const result = await reassignBookingIfPossible(id, "Customer requested alternate provider");
    return result;
  });

  app.patch("/:id/reschedule", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: { service: { include: { category: true } } },
    });
    if (!booking || booking.consumerId !== req.userId) return reply.code(404).send({ error: "Booking not found" });
    if (!["REQUESTED", "CONFIRMED"].includes(booking.status)) {
      return reply.code(400).send({ error: "Cannot reschedule at this stage" });
    }
    const scheduledAtRaw = (req.body as { scheduledAt?: string } | undefined)?.scheduledAt;
    const nextDate = new Date(scheduledAtRaw ?? "");
    if (!scheduledAtRaw || Number.isNaN(nextDate.getTime())) {
      return reply.code(400).send({ error: "Valid scheduledAt is required" });
    }
    const profile = await prisma.providerProfile.findUnique({
      where: { userId: booking.providerId },
      include: { leaves: true },
    });
    const dateStr = nextDate.toISOString().slice(0, 10);
    if (profile && (!profile.isAvailable || profile.leaves.some((l) => l.date === dateStr))) {
      return reply.code(400).send({ error: `Provider is unavailable on ${dateStr}` });
    }
    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: { scheduledAt: nextDate },
    });
    await prisma.notification.create({
      data: {
        userId: booking.providerId,
        channel: "IN_APP",
        title: "Booking Rescheduled",
        body: `Customer rescheduled booking to ${nextDate.toLocaleString()}.`,
        payload: { bookingId: booking.id },
      },
    });
    return { booking: updated };
  });

  app.patch("/:id/location", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: { service: { include: { category: true } } },
    });
    if (!booking || (booking.providerId !== req.userId && booking.assignedTechnicianUserId !== req.userId)) {
      return reply.code(404).send({ error: "Booking not found" });
    }
    if (!["CONFIRMED", "IN_PROGRESS"].includes(booking.status)) {
      return reply.code(400).send({ error: "Live location can only be updated for active bookings" });
    }
    const body = (req.body ?? {}) as { lat?: number; lng?: number };
    if (
      typeof body.lat !== "number" ||
      typeof body.lng !== "number" ||
      !Number.isFinite(body.lat) ||
      !Number.isFinite(body.lng)
    ) {
      return reply.code(400).send({ error: "Valid numeric lat and lng are required" });
    }
    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: {
        providerLat: body.lat,
        providerLng: body.lng,
        locationUpdatedAt: new Date(),
      },
    });
    emitToUser(booking.consumerId, "location_update", {
      bookingId: booking.id,
      lat: body.lat,
      lng: body.lng,
    });
    return { booking: updated };
  });

  app.get("/:id/completion-code", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: { service: { include: { category: true } } },
    });
    if (!booking || booking.consumerId !== req.userId) return reply.code(404).send({ error: "Not found" });
    return { code: booking.completionOtp };
  });

  app.post("/:id/review", { preHandler: [requireAuth, validate(ReviewSchema)] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({ where: { id }, include: { review: true } });
    if (!booking || booking.consumerId !== req.userId) return reply.code(404).send({ error: "Not found" });
    if (booking.status !== "COMPLETED") return reply.code(400).send({ error: "Can review only after completion" });
    if (booking.review) return reply.code(400).send({ error: "Already reviewed" });
    const { rating, comment } = req.body as { rating: number; comment?: string };
    const review = await prisma.review.create({
      data: { bookingId: booking.id, consumerId: req.userId!, providerId: booking.providerId, rating, comment },
    });
    const agg = await prisma.review.aggregate({ where: { providerId: booking.providerId }, _avg: { rating: true }, _count: true });
    const profile = await prisma.providerProfile.findUnique({ where: { userId: booking.providerId } });
    if (profile) {
      await prisma.providerProfile.update({
        where: { id: profile.id },
        data: { avgRating: agg._avg.rating ?? 0, totalReviews: agg._count },
      });
    }
    return reply.code(201).send({ review });
  });

  app.post("/:id/review/photos", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({ where: { id }, include: { review: true } });
    if (!booking || booking.consumerId !== req.userId || !booking.review) {
      return reply.code(404).send({ error: "Review not found" });
    }
    const { files } = await parseMultipartForm(req, "public");
    const uploaded = (files.photos ?? files.photo ?? []).map((f) => publicFileUrl(f.filename));
    if (uploaded.length === 0) return reply.code(400).send({ error: "Attach at least one photo" });
    const updated = await prisma.review.update({
      where: { id: booking.review.id },
      data: { photoUrls: [...booking.review.photoUrls, ...uploaded].slice(0, 4) },
    });
    return { review: updated };
  });

  app.post("/:id/review/reply", { preHandler: [requireAuth, validate(ReviewReplySchema)] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { reply: replyText } = req.body as { reply: string };
    const booking = await prisma.booking.findUnique({ where: { id }, include: { review: true } });
    if (!booking || booking.providerId !== req.userId || !booking.review) {
      return reply.code(404).send({ error: "Review not found" });
    }
    const updated = await prisma.review.update({
      where: { id: booking.review.id },
      data: { providerReply: replyText, repliedAt: new Date() },
    });
    return { review: updated };
  });

  app.post("/:id/photos", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: { service: { include: { category: true } } },
    });
    if (!booking || (booking.consumerId !== req.userId && booking.providerId !== req.userId)) {
      return reply.code(404).send({ error: "Booking not found" });
    }
    const { files } = await parseMultipartForm(req, "public");
    const uploaded = (files.photos ?? files.photo ?? []).map((f) => publicFileUrl(f.filename));
    if (uploaded.length === 0) return reply.code(400).send({ error: "Please attach at least one photo" });
    const updated = await prisma.booking.update({
      where: { id },
      data: { issuePhotoUrls: [...booking.issuePhotoUrls, ...uploaded].slice(0, 6) },
    });
    return { booking: updated };
  });

  app.post("/:id/completion-proof", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking || (booking.providerId !== req.userId && booking.assignedTechnicianUserId !== req.userId)) {
      return reply.code(404).send({ error: "Booking not found" });
    }
    let uploaded: string[] = [];
    let readingsObj: Record<string, string | number | boolean> | undefined;

    const ct = req.headers["content-type"] ?? "";
    if (ct.includes("multipart/form-data")) {
      const { fields, files } = await parseMultipartForm(req, "public");
      uploaded = (files.photos ?? files.photo ?? []).map((f) => publicFileUrl(f.filename));
      if (typeof fields.readings === "string" && fields.readings.trim()) {
        try {
          readingsObj = JSON.parse(fields.readings) as Record<string, string | number | boolean>;
        } catch {
          return reply.code(400).send({ error: "Invalid readings JSON" });
        }
      }
    } else {
      const body = (req.body ?? {}) as { readings?: Record<string, string | number | boolean> };
      if (body.readings && typeof body.readings === "object") {
        readingsObj = body.readings;
      }
    }

    if (uploaded.length === 0 && (!readingsObj || Object.keys(readingsObj).length === 0)) {
      return reply.code(400).send({ error: "Provide at least one completion photo or SOP reading" });
    }

    const mergedReadings = {
      ...((booking.completionProof && typeof booking.completionProof === "object" ? booking.completionProof : {}) as Record<string, unknown>),
      ...(readingsObj ?? {}),
    };

    const updated = await prisma.booking.update({
      where: { id },
      data: {
        ...(uploaded.length > 0 ? { completionPhotoUrls: [...booking.completionPhotoUrls, ...uploaded].slice(0, 6) } : {}),
        ...(Object.keys(mergedReadings).length > 0 ? { completionProof: mergedReadings as never } : {}),
      },
    });
    emitToUser(booking.consumerId, "booking_update", { bookingId: id, status: booking.status });
    return { booking: updated };
  });

  app.get("/:id/messages", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: { service: { include: { category: true } } },
    });
    if (!booking || (booking.consumerId !== req.userId && booking.providerId !== req.userId && booking.assignedTechnicianUserId !== req.userId)) {
      return reply.code(404).send({ error: "Booking not found" });
    }
    const messages = await prisma.bookingMessage.findMany({
      where: { bookingId: id },
      orderBy: { createdAt: "asc" },
      take: 100,
    });
    return { messages };
  });

  app.post("/:id/messages", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: { service: { include: { category: true } } },
    });
    if (!booking || (booking.consumerId !== req.userId && booking.providerId !== req.userId && booking.assignedTechnicianUserId !== req.userId)) {
      return reply.code(404).send({ error: "Booking not found" });
    }
    const body = typeof (req.body as { body?: unknown })?.body === "string" ? (req.body as { body: string }).body.trim() : "";
    if (!body || body.length > 500) return reply.code(400).send({ error: "Message must be 1-500 characters" });
    const guard = containsContactInfo(body);
    if (guard.blocked) {
      return reply.code(400).send({
        error: `${guard.reason} Please keep all communication inside MyDistrict chat.`,
        code: "CONTACT_SHARING_BLOCKED",
      });
    }
    const isAssignedTech = Boolean(booking.assignedTechnicianUserId && booking.assignedTechnicianUserId === req.userId);
    const senderRole = isAssignedTech ? "TECHNICIAN" : booking.providerId === req.userId ? "PROVIDER" : "CONSUMER";
    const message = await prisma.bookingMessage.create({
      data: { bookingId: id, senderId: req.userId!, senderRole, body },
    });
    const recipient = senderRole === "CONSUMER" ? booking.providerId : booking.consumerId;
    await notifyUser(recipient, {
      title: senderRole === "CONSUMER" ? "Message from Customer" : "Message from Pro",
      body: body.slice(0, 140),
      payload: { bookingId: id },
    });
    emitToUser(recipient, "chat_message", { bookingId: id, message });
    return reply.code(201).send({ message });
  });

  app.post("/:id/quote", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: { service: { include: { category: true } } },
    });
    if (!booking || booking.providerId !== req.userId) return reply.code(404).send({ error: "Booking not found" });
    const { price, note, items } = (req.body ?? {}) as {
      price?: number;
      note?: string;
      items?: Array<{ label?: string; qty?: number; unitPrice?: number }>;
    };
    const cleanItems = Array.isArray(items)
      ? items
          .filter((it) => it && typeof it.label === "string" && it.label.trim())
          .slice(0, 15)
          .map((it) => ({
            label: it.label!.trim().slice(0, 80),
            qty: Math.max(1, Math.round(Number(it.qty ?? 1))),
            unitPrice: Math.max(0, Math.round(Number(it.unitPrice ?? 0))),
          }))
      : null;

    const computedFromItems = cleanItems?.length
      ? cleanItems.reduce((sum, it) => sum + it.qty * it.unitPrice, 0)
      : null;
    const proposed = computedFromItems !== null ? computedFromItems : Number(price);
    if (!Number.isFinite(proposed) || proposed < 0) return reply.code(400).send({ error: "Valid price required" });
    const updated = await prisma.booking.update({
      where: { id },
      data: {
        quoteProposedPrice: Math.round(proposed),
        quoteNote: typeof note === "string" ? note.trim().slice(0, 200) || null : null,
        ...(cleanItems ? { quoteItems: cleanItems } : {}),
        quoteApprovalStatus: "PENDING",
      },
    });
    await notifyUser(booking.consumerId, {
      title: "Estimate Approval Requested",
      body: `Provider proposed ₹${Math.round(proposed)}${note ? ` (${note.slice(0, 60)})` : ""}. Tap to approve or decline.`,
      payload: { bookingId: id },
    });
    return { booking: updated };
  });

  // Verified Digital Invoice / Receipt for a booking
  app.get("/:id/invoice", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: {
        service: true,
        district: true,
        consumer: { select: { name: true } },
        provider: {
          select: {
            name: true,
            providerProfile: { select: { displayName: true, skillCardNumber: true, shopName: true } },
          },
        },
      },
    });
    if (!booking || (booking.consumerId !== req.userId && booking.providerId !== req.userId)) {
      return reply.code(404).send({ error: "Booking not found" });
    }
    return {
      invoice: {
        invoiceNumber: `INV-${booking.id.slice(-8).toUpperCase()}`,
        bookingId: booking.id,
        issuedAt: booking.updatedAt,
        district: booking.district.name,
        serviceName: booking.service.name,
        consumerName: booking.consumer.name || "Customer",
        providerName: booking.provider.providerProfile?.displayName || booking.provider.name || "Verified Pro",
        skillCardNumber: booking.provider.providerProfile?.skillCardNumber ?? null,
        addressText: booking.addressText,
        status: booking.status,
        paymentMode: booking.paymentMode,
        paymentStatus: booking.paymentStatus,
        priceQuoted: booking.priceQuoted,
        priceFinal: booking.priceFinal ?? booking.priceQuoted,
        couponCode: booking.couponCode ?? null,
        discountAmount: booking.discountAmount ?? 0,
        walletUsed: booking.walletUsed ?? 0,
        serviceDetails: booking.serviceDetails ?? null,
        quoteItems: booking.quoteItems ?? null,
        completionPhotoUrls: booking.completionPhotoUrls ?? [],
        completionProof: booking.completionProof ?? null,
        warrantyUntil: booking.warrantyUntil,
      },
    };
  });

  app.post("/:id/quote-respond", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: { service: { include: { category: true } } },
    });
    if (!booking || booking.consumerId !== req.userId) return reply.code(404).send({ error: "Booking not found" });
    const action = (req.body as { action?: string } | undefined)?.action;
    if (action !== "APPROVE" && action !== "REJECT") return reply.code(400).send({ error: "Action must be APPROVE or REJECT" });
    const updated = await prisma.booking.update({
      where: { id },
      data: {
        quoteApprovalStatus: action === "APPROVE" ? "APPROVED" : "REJECTED",
        ...(action === "APPROVE" && booking.quoteProposedPrice != null ? { priceFinal: booking.quoteProposedPrice } : {}),
      },
    });
    await notifyUser(booking.providerId, {
      title: `Estimate ${action === "APPROVE" ? "Approved" : "Declined"}`,
      body: `Customer ${action === "APPROVE" ? "approved" : "declined"} the updated estimate.`,
      payload: { bookingId: id },
    });
    return { booking: updated };
  });

  app.post("/:id/warranty-claim", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: { service: { include: { category: true } } },
    });
    if (!booking || booking.consumerId !== req.userId) return reply.code(404).send({ error: "Booking not found" });
    if (booking.status !== "COMPLETED") return reply.code(400).send({ error: "Warranty applies only to completed bookings" });
    if (booking.warrantyUntil && booking.warrantyUntil < new Date()) {
      return reply.code(400).send({ error: "7-day warranty period has expired" });
    }
    const issue = typeof (req.body as { issue?: unknown })?.issue === "string" ? (req.body as { issue: string }).issue.trim() : "";
    if (issue.length < 4 || issue.length > 300) return reply.code(400).send({ error: "Please describe the issue (4-300 chars)" });
    const updated = await prisma.booking.update({
      where: { id },
      data: { warrantyClaimedAt: new Date(), warrantyIssue: issue },
    });
    await prisma.notification.create({
      data: {
        userId: booking.providerId,
        channel: "IN_APP",
        title: "7-Day Warranty Re-visit Requested",
        body: `Customer reported an issue on booking ${id.slice(0, 8)}: ${issue.slice(0, 100)}`,
        payload: { bookingId: id },
      },
    });
    return { booking: updated };
  });

  app.patch("/:id/assign-staff", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: { service: { include: { category: true } } },
    });
    if (!booking || booking.providerId !== req.userId) return reply.code(404).send({ error: "Booking not found" });
    const body = (req.body ?? {}) as { staffId?: unknown; staffName?: unknown };
    const staffId = typeof body.staffId === "string" ? body.staffId.trim() : "";
    let assignedStaffName = typeof body.staffName === "string" ? body.staffName.trim().slice(0, 80) : "";
    let assignedTechnicianUserId: string | null = null;
    if (staffId) {
      const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
      if (profile) {
        const staffMember = await prisma.providerStaff.findFirst({
          where: { id: staffId, providerId: profile.id, active: true },
        });
        if (staffMember) {
          assignedStaffName = staffMember.name;
          assignedTechnicianUserId = staffMember.userId ?? null;
        }
      }
    }
    const updated = await prisma.booking.update({
      where: { id },
      data: {
        assignedStaffName: assignedStaffName || null,
        assignedTechnicianUserId,
      },
    });
    if (assignedTechnicianUserId) {
      await notifyUser(assignedTechnicianUserId, {
        title: `🔧 New Job Assigned #${id.slice(-6).toUpperCase()}`,
        body: `${booking.service.name} at ${booking.addressText}. Open MyDistrict to view & check in.`,
        payload: { bookingId: id },
      });
    }
    return { booking: updated };
  });

  // Voice Note in Platform Chat (strictly booking participants, respects Super Admin kill-switch)
  app.post("/:id/messages/voice", { preHandler: [requireAuth] }, async (req, reply) => {
    const config = await getPlatformConfig();
    if (!config.voiceNotesEnabled) {
      return reply.code(403).send({ error: "Voice notes are currently paused by platform admin" });
    }
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking) return reply.code(404).send({ error: "Booking not found" });
    const isConsumer = booking.consumerId === req.userId;
    const isProvider = booking.providerId === req.userId;
    const isTech = booking.assignedTechnicianUserId === req.userId;
    if (!isConsumer && !isProvider && !isTech) {
      return reply.code(403).send({ error: "Forbidden" });
    }

    let uploaded: { fields: Record<string, string>; audioFilename: string };
    try {
      uploaded = await parseAudioUpload(req);
    } catch (e) {
      return reply.code(400).send({ error: (e as Error).message || "Invalid voice note" });
    }

    const durationSec = Math.min(
      config.maxVoiceNoteSec,
      Math.max(1, Math.round(Number(uploaded.fields.durationSec ?? 5) || 5))
    );
    const senderRole = isConsumer ? "CONSUMER" : isTech ? "TECHNICIAN" : "PROVIDER";
    const audioUrl = publicFileUrl(uploaded.audioFilename);
    const message = await prisma.bookingMessage.create({
      data: {
        bookingId: id,
        senderId: req.userId!,
        senderRole,
        kind: "VOICE",
        body: `🎙️ Voice note (${durationSec}s)`,
        audioUrl,
        audioDurationSec: durationSec,
      },
    });

    const recipientIds = isConsumer
      ? Array.from(new Set([booking.providerId, ...(booking.assignedTechnicianUserId ? [booking.assignedTechnicianUserId] : [])]))
      : [booking.consumerId];
    for (const rid of recipientIds) {
      emitToUser(rid, "chat_message", { bookingId: id, message });
      await notifyUser(rid, {
        title: "🎙️ New Voice Note",
        body: `${senderRole === "CONSUMER" ? "Customer" : "Provider"} sent a ${durationSec}s voice note.`,
        payload: { bookingId: id, type: "voice_note" },
        channels: ["IN_APP", "PUSH"],
      });
    }
    return reply.code(201).send({ message });
  });

  // In-App Masked Call Signaling (WebRTC via SSE — Zero Phone Number Sharing)
  app.get("/:id/call/active", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking) return reply.code(404).send({ error: "Booking not found" });
    if (
      booking.consumerId !== req.userId &&
      booking.providerId !== req.userId &&
      booking.assignedTechnicianUserId !== req.userId
    ) {
      return reply.code(403).send({ error: "Forbidden" });
    }
    const session = await prisma.bookingCallSession.findFirst({
      where: { bookingId: id, status: { in: ["RINGING", "ACTIVE"] } },
      orderBy: { createdAt: "desc" },
    });
    return { session };
  });

  app.post(
    "/:id/call/signal",
    { preHandler: [requireAuth, validate(CallSignalSchema)] },
    async (req, reply) => {
      const config = await getPlatformConfig();
      if (!config.maskedCallEnabled) {
        return reply.code(403).send({ error: "In-app masked calling is currently paused by platform admin" });
      }
      const { id } = req.params as { id: string };
      const booking = await prisma.booking.findUnique({ where: { id } });
      if (!booking) return reply.code(404).send({ error: "Booking not found" });
      const isConsumer = booking.consumerId === req.userId;
      const isProvider = booking.providerId === req.userId || booking.assignedTechnicianUserId === req.userId;
      if (!isConsumer && !isProvider) {
        return reply.code(403).send({ error: "Forbidden" });
      }
      if (!["CONFIRMED", "IN_PROGRESS"].includes(booking.status)) {
        return reply.code(403).send({
          error: "Masked in-app calling is only available while booking is CONFIRMED or IN_PROGRESS",
        });
      }

      const { action, payload, sessionId } = req.body as {
        action: "offer" | "answer" | "ice" | "hangup" | "reject";
        payload?: unknown;
        sessionId?: string;
      };
      const peerId = isConsumer
        ? booking.assignedTechnicianUserId || booking.providerId
        : booking.consumerId;

      let activeSession = sessionId
        ? await prisma.bookingCallSession.findUnique({ where: { id: sessionId } })
        : await prisma.bookingCallSession.findFirst({
            where: { bookingId: id, status: { in: ["RINGING", "ACTIVE"] } },
            orderBy: { createdAt: "desc" },
          });

      if (action === "offer") {
        await prisma.bookingCallSession.updateMany({
          where: { bookingId: id, status: { in: ["RINGING", "ACTIVE"] } },
          data: { status: "ENDED", endedAt: new Date() },
        });
        activeSession = await prisma.bookingCallSession.create({
          data: {
            bookingId: id,
            callerId: req.userId!,
            calleeId: peerId,
            status: "RINGING",
          },
        });
        await notifyUser(peerId, {
          title: "📞 Incoming Masked Call",
          body: `Your ${isConsumer ? "customer" : "service pro"} is calling inside MyDistrict (numbers hidden).`,
          payload: { bookingId: id, sessionId: activeSession.id, type: "incoming_call" },
          channels: ["IN_APP", "PUSH"],
        });
      } else if (action === "answer" && activeSession) {
        activeSession = await prisma.bookingCallSession.update({
          where: { id: activeSession.id },
          data: { status: "ACTIVE", startedAt: new Date() },
        });
      } else if ((action === "hangup" || action === "reject") && activeSession) {
        const now = new Date();
        const durationSec = activeSession.startedAt
          ? Math.max(0, Math.round((now.getTime() - activeSession.startedAt.getTime()) / 1000))
          : 0;
        activeSession = await prisma.bookingCallSession.update({
          where: { id: activeSession.id },
          data: {
            status: action === "reject" ? "REJECTED" : "ENDED",
            endedAt: now,
            durationSec,
          },
        });
      }

      emitToUser(peerId, "call_signal", {
        bookingId: id,
        sessionId: activeSession?.id,
        fromRole: isConsumer ? "CONSUMER" : "PROVIDER",
        action,
        payload,
      });

      return { ok: true, session: activeSession };
    }
  );
}
