import { prisma } from "./db";
import { notifyUser } from "./notify";
import { emitToUser } from "./realtime";

let timer: ReturnType<typeof setInterval> | null = null;
let scanning = false;

export async function reassignBookingIfPossible(
  bookingId: string,
  reason = "Provider unavailable"
): Promise<{ reassigned: boolean; newProviderId?: string; newProviderName?: string }> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      service: true,
      district: true,
      consumer: { select: { name: true } },
    },
  });

  if (!booking || booking.status !== "REQUESTED") {
    return { reassigned: false };
  }

  const declined = Array.from(new Set([...(booking.declinedProviderIds ?? []), booking.providerId]));
  if (booking.reassignedCount >= 3) {
    await prisma.booking.update({
      where: { id: booking.id },
      data: { acceptDeadlineAt: null, declinedProviderIds: declined },
    });
    return { reassigned: false };
  }

  const candidates = await prisma.providerProfile.findMany({
    where: {
      districtId: booking.districtId,
      verificationStatus: "APPROVED",
      isAvailable: true,
      user: { status: "ACTIVE" },
      userId: { notIn: declined },
      services: { some: { serviceId: booking.serviceId, active: true } },
    },
    include: {
      leaves: true,
      user: { select: { id: true, name: true } },
    },
    orderBy: [{ avgRating: "desc" }, { totalReviews: "desc" }],
    take: 15,
  });

  const reqDate = booking.scheduledAt.toISOString().slice(0, 10);
  const slotStart = new Date(booking.scheduledAt.getTime() - 59 * 60_000);
  const slotEnd = new Date(booking.scheduledAt.getTime() + 59 * 60_000);

  let chosen: (typeof candidates)[number] | null = null;
  for (const cand of candidates) {
    if (cand.leaves.some((l) => l.date === reqDate)) continue;
    const conflict = await prisma.booking.findFirst({
      where: {
        providerId: cand.userId,
        status: { in: ["REQUESTED", "CONFIRMED", "IN_PROGRESS"] },
        scheduledAt: { gte: slotStart, lte: slotEnd },
      },
      select: { id: true },
    });
    if (!conflict) {
      chosen = cand;
      break;
    }
  }

  if (!chosen) {
    await prisma.booking.update({
      where: { id: booking.id },
      data: { acceptDeadlineAt: null, declinedProviderIds: declined },
    });
    await notifyUser(booking.consumerId, {
      title: "Provider Response Pending",
      body: `No backup provider is currently free for ${booking.service.name}. You can keep waiting or cancel/pick another slot.`,
      payload: { bookingId: booking.id },
    });
    return { reassigned: false };
  }

  const slaMinutes = booking.isUrgent ? 5 : 15;
  const nextDeadline = new Date(Date.now() + slaMinutes * 60_000);
  const oldProviderId = booking.providerId;

  await prisma.booking.update({
    where: { id: booking.id },
    data: {
      providerId: chosen.userId,
      declinedProviderIds: declined,
      reassignedCount: { increment: 1 },
      acceptDeadlineAt: nextDeadline,
    },
  });

  const code = booking.id.slice(-6).toUpperCase();
  await notifyUser(chosen.userId, {
    title: booking.isUrgent ? "🚨 Urgent Reassigned Booking" : `🔔 New Booking #${code}`,
    body: `${booking.service.name} (${booking.addressText}) — ₹${booking.priceQuoted}. Open MyDistrict app/dashboard to accept or decline within ${slaMinutes} mins.`,
    payload: { bookingId: booking.id, code },
  });

  await notifyUser(booking.consumerId, {
    title: "Matched with Another Verified Pro",
    body: `Your ${booking.service.name} request was reassigned to ${chosen.displayName} (${reason}).`,
    payload: { bookingId: booking.id },
  });

  emitToUser(oldProviderId, "booking_update", { bookingId: booking.id, status: "REASSIGNED" });
  emitToUser(chosen.userId, "booking_update", { bookingId: booking.id, status: "REQUESTED" });
  emitToUser(booking.consumerId, "booking_update", { bookingId: booking.id, status: "REQUESTED" });

  return { reassigned: true, newProviderId: chosen.userId, newProviderName: chosen.displayName };
}

async function penalizeMissedSla(providerUserId: string) {
  const profile = await prisma.providerProfile.findUnique({ where: { userId: providerUserId } });
  if (!profile) return;
  const nextMissed = profile.consecutiveMissedSla + 1;
  const nextScore = Math.max(20, profile.reliabilityScore - 10);
  const autoPause = nextMissed >= 3;
  await prisma.providerProfile.update({
    where: { id: profile.id },
    data: {
      consecutiveMissedSla: nextMissed,
      reliabilityScore: nextScore,
      ...(autoPause ? { isAvailable: false } : {}),
    },
  });
  if (autoPause) {
    await notifyUser(providerUserId, {
      title: "Bookings Auto-Paused",
      body: "You missed 3 consecutive booking requests. Toggle yourself Available on your dashboard when ready.",
      payload: { reliabilityScore: nextScore },
    });
  }
}

async function scanExpiredBookings() {
  if (scanning) return;
  scanning = true;
  try {
    const expired = await prisma.booking.findMany({
      where: {
        status: "REQUESTED",
        acceptDeadlineAt: { lt: new Date() },
      },
      select: { id: true, providerId: true },
      take: 15,
    });
    for (const b of expired) {
      await penalizeMissedSla(b.providerId);
      await reassignBookingIfPossible(b.id, "Previous pro did not respond in time");
    }
  } catch (err) {
    console.error("[BookingSlaWorker] scan error:", err);
  } finally {
    scanning = false;
  }
}

async function scanPreSlotReminders() {
  try {
    const now = new Date();
    const soon = new Date(now.getTime() + 60 * 60_000);
    const upcoming = await prisma.booking.findMany({
      where: {
        status: "CONFIRMED",
        providerCheckedInAt: null,
        preSlotReminderSentAt: null,
        scheduledAt: { gte: now, lte: soon },
      },
      include: { service: { select: { name: true } } },
      take: 20,
    });
    for (const b of upcoming) {
      await prisma.booking.update({
        where: { id: b.id },
        data: { preSlotReminderSentAt: now },
      });
      const code = b.id.slice(-6).toUpperCase();
      await notifyUser(b.providerId, {
        title: `⏰ Upcoming Job #${code} in <60 mins`,
        body: `${b.service.name} (${b.addressText}). Tap "On My Way" in MyDistrict when leaving.`,
        payload: { bookingId: b.id },
      });
      if (b.assignedTechnicianUserId && b.assignedTechnicianUserId !== b.providerId) {
        await notifyUser(b.assignedTechnicianUserId, {
          title: `⏰ Assigned Job #${code} in <60 mins`,
          body: `${b.service.name} (${b.addressText}). Tap "On My Way" in MyDistrict when leaving.`,
          payload: { bookingId: b.id },
        });
      }
    }
  } catch (err) {
    console.error("[BookingSlaWorker] pre-slot reminder error:", err);
  }
}

export function startBookingSlaWorker() {
  if (timer) return;
  timer = setInterval(() => {
    void scanExpiredBookings();
    void scanPreSlotReminders();
  }, 30_000);
}

export function stopBookingSlaWorker() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
