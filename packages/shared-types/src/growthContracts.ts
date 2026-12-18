import { z } from "zod";

export const CartItemSchema = z.object({
  serviceId: z.string().min(1),
  qty: z.coerce.number().int().min(1).max(10).default(1),
});

export type CartItemInput = z.infer<typeof CartItemSchema>;

export interface CartPricingSummary {
  subtotal: number;
  totalQty: number;
  comboEligible: boolean;
  comboDiscountPct: number;
  bundleDiscount: number;
  totalAfterBundle: number;
}

export function computeCartBundlePricing(
  items: Array<{ price: number; qty: number }>,
  comboDiscountPct: number
): CartPricingSummary {
  const safePct = Math.max(0, Math.min(50, Math.round(comboDiscountPct || 0)));
  let subtotal = 0;
  let totalQty = 0;
  for (const it of items) {
    const qty = Math.max(1, Math.min(10, Math.round(it.qty || 1)));
    const price = Math.max(0, Math.round(it.price || 0));
    subtotal += price * qty;
    totalQty += qty;
  }
  const comboEligible = totalQty >= 2 && safePct > 0;
  const bundleDiscount = comboEligible ? Math.round((subtotal * safePct) / 100) : 0;
  return {
    subtotal,
    totalQty,
    comboEligible,
    comboDiscountPct: comboEligible ? safePct : 0,
    bundleDiscount,
    totalAfterBundle: Math.max(0, subtotal - bundleDiscount),
  };
}

export const UpdatePlatformConfigSchema = z
  .object({
    platformFeePct: z.coerce.number().int().min(0).max(30).optional(),
    leadFeePct: z.coerce.number().int().min(0).max(30).optional(),
    leadFeeMin: z.coerce.number().int().min(0).max(500).optional(),
    leadFeeMax: z.coerce.number().int().min(0).max(2000).optional(),
    referralRewardAmount: z.coerce.number().int().min(0).max(2000).optional(),
    defaultSlaMinutes: z.coerce.number().int().min(5).max(240).optional(),
    defaultWarrantyDays: z.coerce.number().int().min(0).max(90).optional(),
    defaultComboDiscountPct: z.coerce.number().int().min(0).max(50).optional(),
    maxComboDiscountPct: z.coerce.number().int().min(0).max(50).optional(),
    groupPoolMinHomes: z.coerce.number().int().min(2).max(20).optional(),
    maxGroupDiscountPct: z.coerce.number().int().min(0).max(50).optional(),
    maskedCallEnabled: z.boolean().optional(),
    voiceNotesEnabled: z.boolean().optional(),
    carePassEnabled: z.boolean().optional(),
    groupPoolsEnabled: z.boolean().optional(),
    maxVoiceNoteSec: z.coerce.number().int().min(5).max(120).optional(),
    maxCallMinutes: z.coerce.number().int().min(1).max(60).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: "At least one setting is required" });

export const CarePassPlanSchema = z.object({
  code: z.string().trim().min(3).max(40).regex(/^[A-Z0-9_]+$/),
  name: z.string().trim().min(2).max(80),
  tagline: z.string().trim().max(160).optional(),
  price: z.coerce.number().int().min(0).max(50000),
  durationDays: z.coerce.number().int().min(7).max(1095),
  prioritySlaMinutes: z.coerce.number().int().min(5).max(120).default(15),
  warrantyDays: z.coerce.number().int().min(1).max(90).default(15),
  freeInspections: z.coerce.number().int().min(0).max(24).default(1),
  zeroConvenienceFee: z.boolean().default(true),
  active: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(100).default(0),
});

export const ProviderGrowthSettingsSchema = z.object({
  comboDiscountEnabled: z.boolean().optional(),
  comboDiscountPct: z.coerce.number().int().min(0).max(50).optional(),
  acceptsGroupBookings: z.boolean().optional(),
  groupDiscountPct: z.coerce.number().int().min(0).max(50).optional(),
});

export const CallSignalSchema = z.object({
  action: z.enum(["offer", "answer", "ice", "hangup", "reject"]),
  payload: z.unknown().optional(),
  sessionId: z.string().optional(),
});

export const CreateGroupPoolSchema = z.object({
  districtId: z.string().min(1),
  categoryId: z.string().min(1),
  pincode: z.string().trim().regex(/^\d{6}$/, "Valid 6-digit pincode required"),
  targetDate: z.string().trim().min(8).max(20),
});

export const CarePassMemberSchema = z.object({
  members: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(80),
        relation: z.string().trim().min(1).max(40),
        addressText: z.string().trim().min(4).max(240),
        landmark: z.string().trim().max(120).optional(),
        pincode: z.string().trim().regex(/^\d{6}$/).optional(),
      })
    )
    .max(10),
});

export const SeoOverrideSchema = z.object({
  districtSlug: z.string().trim().min(2).max(80),
  categorySlug: z.string().trim().min(2).max(80),
  metaTitle: z.string().trim().max(160).optional(),
  metaDescription: z.string().trim().max(320).optional(),
  faqJson: z
    .array(
      z.object({
        q: z.string().trim().min(3).max(200),
        a: z.string().trim().min(3).max(600),
      })
    )
    .max(10)
    .optional(),
});
