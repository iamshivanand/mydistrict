export const MAINTENANCE_CADENCE_DAYS: Record<string, { days: number; action: string }> = {
  "ac-service-repair": { days: 180, action: "Seasonal AC jet service & filter check" },
  "ro-water-purifier": { days: 120, action: "RO filter & TDS membrane check" },
  "pest-control": { days: 180, action: "Anti-cockroach & termite barrier renewal" },
  "home-deep-cleaning": { days: 90, action: "Quarterly deep sanitization" },
  "inverter-battery-solar": { days: 180, action: "Battery distilled water & solar cleaning" },
  "car-wash-detailing": { days: 30, action: "Monthly interior & exterior detailing" },
  "gardening-lawn-care": { days: 30, action: "Monthly pruning & lawn upkeep" },
  "water-tanker-jars": { days: 30, action: "Monthly water tank hygiene check" },
  "plumbing-water": { days: 180, action: "Overhead tank & tap seal inspection" },
  "appliance-repair": { days: 180, action: "Preventive appliance descaling & check" },
};

export interface CompletedBookingLogInput {
  id: string;
  scheduledAt: string | Date;
  updatedAt?: string | Date;
  serviceName: string;
  categorySlug?: string | null;
  providerId: string;
  providerName: string;
}

export interface MaintenanceReminderItem {
  bookingId: string;
  serviceName: string;
  categorySlug: string;
  providerId: string;
  providerName: string;
  lastServicedAt: string;
  nextDueAt: string;
  daysUntilDue: number;
  urgency: "OVERDUE" | "DUE_SOON" | "UPCOMING";
  recommendedAction: string;
}

export function computeMaintenanceLogbook(
  completedBookings: CompletedBookingLogInput[],
  now: Date = new Date()
): MaintenanceReminderItem[] {
  const latestByCat = new Map<string, { row: CompletedBookingLogInput; servicedAt: Date }>();

  for (const b of completedBookings) {
    const slug = (b.categorySlug ?? "").trim().toLowerCase();
    if (!slug || !MAINTENANCE_CADENCE_DAYS[slug]) continue;
    const servicedAt = new Date(b.updatedAt ?? b.scheduledAt);
    if (Number.isNaN(servicedAt.getTime())) continue;
    const existing = latestByCat.get(slug);
    if (!existing || servicedAt > existing.servicedAt) {
      latestByCat.set(slug, { row: b, servicedAt });
    }
  }

  const items: MaintenanceReminderItem[] = [];
  for (const [slug, entry] of latestByCat.entries()) {
    const rule = MAINTENANCE_CADENCE_DAYS[slug];
    const nextDue = new Date(entry.servicedAt.getTime() + rule.days * 86_400_000);
    const daysUntilDue = Math.ceil((nextDue.getTime() - now.getTime()) / 86_400_000);
    const urgency: MaintenanceReminderItem["urgency"] =
      daysUntilDue <= 0 ? "OVERDUE" : daysUntilDue <= 14 ? "DUE_SOON" : "UPCOMING";

    items.push({
      bookingId: entry.row.id,
      serviceName: entry.row.serviceName,
      categorySlug: slug,
      providerId: entry.row.providerId,
      providerName: entry.row.providerName,
      lastServicedAt: entry.servicedAt.toISOString(),
      nextDueAt: nextDue.toISOString(),
      daysUntilDue,
      urgency,
      recommendedAction: rule.action,
    });
  }

  return items.sort((a, b) => a.daysUntilDue - b.daysUntilDue);
}
