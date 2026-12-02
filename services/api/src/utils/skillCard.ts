import { prisma } from "./db";
import type { SkillTier } from "@mydistrict/shared-types";

const FORMAL_TYPES = new Set(["DEGREE", "DIPLOMA", "CERTIFICATE", "LICENSE"]);

export function generateSkillCardNumber(profileId: string): string {
  return `MD-PRO-${profileId.slice(-6).toUpperCase()}`;
}

export async function recomputeProviderSkillTier(providerId: string): Promise<SkillTier> {
  const profile = await prisma.providerProfile.findUnique({
    where: { id: providerId },
    select: {
      id: true,
      skillCardNumber: true,
      credentials: {
        where: { status: "APPROVED" },
        select: { type: true },
      },
    },
  });
  if (!profile) return "BASIC";

  const hasFormal = profile.credentials.some((c) => FORMAL_TYPES.has(c.type));
  const hasPriorWork = profile.credentials.some((c) => c.type === "PRIOR_WORK");

  const nextTier: SkillTier = hasFormal
    ? "CERTIFIED_PRO"
    : hasPriorWork
      ? "WORK_VERIFIED"
      : "BASIC";

  await prisma.providerProfile.update({
    where: { id: providerId },
    data: {
      skillTier: nextTier,
      ...(profile.skillCardNumber ? {} : { skillCardNumber: generateSkillCardNumber(providerId) }),
    },
  });

  return nextTier;
}
