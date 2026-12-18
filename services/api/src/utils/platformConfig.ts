import { prisma } from "./db";
import type { PlatformConfig, CarePassPlan } from "@prisma/client";

let cachedConfig: PlatformConfig | null = null;
let cachedAt = 0;
const TTL_MS = 30_000;

export async function getPlatformConfig(): Promise<PlatformConfig> {
  if (cachedConfig && Date.now() - cachedAt < TTL_MS) {
    return cachedConfig;
  }
  const row = await prisma.platformConfig.upsert({
    where: { key: "global" },
    update: {},
    create: { key: "global" },
  });
  cachedConfig = row;
  cachedAt = Date.now();
  return row;
}

export function invalidatePlatformConfigCache() {
  cachedConfig = null;
  cachedAt = 0;
}

export async function ensureDefaultCarePassPlans(): Promise<CarePassPlan[]> {
  const existing = await prisma.carePassPlan.findMany({ orderBy: [{ sortOrder: "asc" }, { price: "asc" }] });
  if (existing.length > 0) return existing;

  await prisma.carePassPlan.createMany({
    data: [
      {
        code: "QUARTERLY_299",
        name: "Family Care Quarterly",
        tagline: "15-min priority SLA, 15-day warranty & 1 free seasonal AC/RO check",
        price: 299,
        durationDays: 90,
        prioritySlaMinutes: 15,
        warrantyDays: 15,
        freeInspections: 1,
        zeroConvenienceFee: true,
        active: true,
        sortOrder: 1,
      },
      {
        code: "ANNUAL_499",
        name: "Family Care Annual",
        tagline: "Full-year protection for parents & home + 2 free seasonal inspections",
        price: 499,
        durationDays: 365,
        prioritySlaMinutes: 15,
        warrantyDays: 15,
        freeInspections: 2,
        zeroConvenienceFee: true,
        active: true,
        sortOrder: 2,
      },
    ],
    skipDuplicates: true,
  });

  return prisma.carePassPlan.findMany({ orderBy: [{ sortOrder: "asc" }, { price: "asc" }] });
}
