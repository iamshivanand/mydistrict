import { z } from "zod";
import {
  BookingStatusSchema,
  CredentialTypeSchema,
  IdTypeSchema,
  PaymentModeSchema,
  ProviderReviewActionSchema,
  RoleSchema,
  SkillTierSchema,
  UserStatusSchema,
  VerificationStatusSchema,
} from "./enums";
import {
  coerceBoolean,
  emptyToUndefinedNumber,
  emptyToUndefinedString,
  optionalCuid,
  optionalTrimmedString,
} from "./common";

// ---- Auth ----
export const SendOtpSchema = z.object({
  phone: z.string().regex(/^[6-9]\d{9}$/, "Enter valid 10-digit Indian mobile number"),
  mode: z.enum(["signin", "signup"]).optional(),
});
export type SendOtpInput = z.infer<typeof SendOtpSchema>;

export const VerifyOtpSchema = z.object({
  phone: SendOtpSchema.shape.phone,
  otp: z.string().length(6),
  name: z.string().min(2).max(80).optional(),
  mode: z.enum(["signin", "signup"]).optional(),
  totpCode: z.string().length(6).optional(),
});
export type VerifyOtpInput = z.infer<typeof VerifyOtpSchema>;

export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(1, "Refresh token is required"),
});
export type RefreshTokenInput = z.infer<typeof RefreshTokenSchema>;

// ---- Catalog ----
export const CreateCategorySchema = z.object({
  name: z.string().min(2).max(80),
  slug: z.string().min(2).max(80),
  icon: z.string().max(80).optional(),
  requiresLocation: z.boolean().default(false),
  requiresCertificate: z.boolean().default(false),
  uiConfig: z.record(z.string(), z.unknown()).nullable().optional(),
});
export type CreateCategoryInput = z.infer<typeof CreateCategorySchema>;

export const UpdateCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    slug: z.string().trim().min(2).max(80).optional(),
    icon: z.string().max(80).nullable().optional(),
    requiresLocation: z.boolean().optional(),
    requiresCertificate: z.boolean().optional(),
    active: z.boolean().optional(),
    uiConfig: z.record(z.string(), z.unknown()).nullable().optional(),
  })
  .refine((d) => Object.values(d).some((v) => v !== undefined), {
    message: "At least one field is required",
  });
export type UpdateCategoryInput = z.infer<typeof UpdateCategorySchema>;

export const CreateServiceSchema = z.object({
  name: z.string().min(2).max(100),
  categoryId: z.string().cuid(),
  description: z.string().max(2000).optional(),
  basePrice: z.number().int().min(0),
  unit: z.string().max(30).default("visit"),
});
export type CreateServiceInput = z.infer<typeof CreateServiceSchema>;

export const CreateCustomServiceSchema = z
  .object({
    categoryId: optionalCuid,
    newCategoryName: optionalTrimmedString(80),
    newCategoryIcon: optionalTrimmedString(16),
    name: z.string().trim().min(2).max(100),
    description: optionalTrimmedString(500),
    basePrice: z.coerce.number().int().min(0).max(1_000_000),
    unit: z.string().trim().min(1).max(30).default("visit"),
    durationMin: z.coerce.number().int().min(10).max(1440).optional(),
  })
  .refine((d) => Boolean(d.categoryId || d.newCategoryName), {
    message: "Select a category or enter a new category name",
  });
export type CreateCustomServiceInput = z.infer<typeof CreateCustomServiceSchema>;

export const ReviewCatalogSuggestionSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  basePrice: z.coerce.number().int().min(0).max(1_000_000).optional(),
  unit: optionalTrimmedString(30),
});
export type ReviewCatalogSuggestionInput = z.infer<typeof ReviewCatalogSuggestionSchema>;

export const UpdateServiceSchema = z
  .object({
    name: z.string().min(2).max(100).optional(),
    categoryId: z.string().cuid().optional(),
    description: z.string().max(2000).nullable().optional(),
    basePrice: z.number().int().min(0).max(1_000_000).optional(),
    unit: z.string().min(1).max(30).optional(),
    active: z.boolean().optional(),
  })
  .refine((d) => Object.values(d).some((v) => v !== undefined), {
    message: "At least one field is required",
  });
export type UpdateServiceInput = z.infer<typeof UpdateServiceSchema>;

export const ServiceQuerySchema = z.object({
  categoryId: optionalCuid,
  q: optionalTrimmedString(100),
});
export type ServiceQueryInput = z.infer<typeof ServiceQuerySchema>;

export const CreateDistrictSchema = z.object({
  name: z.string().min(2),
  state: z.string().min(2),
  slug: z.string().min(2),
});
export type CreateDistrictInput = z.infer<typeof CreateDistrictSchema>;

export const CreatePincodeSchema = z.object({
  code: z.string().regex(/^\d{6}$/),
  districtId: z.string().cuid(),
});
export type CreatePincodeInput = z.infer<typeof CreatePincodeSchema>;

// ---- Provider onboarding & management ----
export const OnboardProviderSchema = z.object({
  providerType: z.enum(["INDIVIDUAL", "SHOP"]).default("INDIVIDUAL"),
  shopName: optionalTrimmedString(100),
  displayName: z.string().min(2).max(100),
  bio: optionalTrimmedString(1000),
  addressLine: z.string().min(5).max(300),
  pincode: z.string().regex(/^\d{6}$/),
  districtId: z.string().cuid(),
  lat: z.preprocess(emptyToUndefinedNumber, z.number().min(-90).max(90).optional()),
  lng: z.preprocess(emptyToUndefinedNumber, z.number().min(-180).max(180).optional()),
  showLocation: z.preprocess(
    (v) => (typeof v === "string" && v.trim() === "" ? undefined : coerceBoolean(v)),
    z.boolean().default(false)
  ),
  idType: IdTypeSchema,
  idNumber: z.preprocess(emptyToUndefinedString, z.string().min(4).max(30).optional()),
  bankUpiId: optionalTrimmedString(100),
  serviceIds: z.preprocess(
    (v) => (typeof v === "string" ? (v.trim() === "" ? [] : [v]) : v),
    z
      .array(z.string().cuid())
      .min(1, "Pick at least one service")
      .transform((arr) => Array.from(new Set(arr)))
  ),
  consentAccepted: z.preprocess(
    coerceBoolean,
    z.literal(true, { error: "Consent required" })
  ),
});
export type OnboardProviderInput = z.infer<typeof OnboardProviderSchema>;

export const ProviderQuerySchema = z.object({
  categoryId: optionalCuid,
  serviceId: optionalCuid,
  districtId: optionalCuid,
  pincode: z.preprocess(emptyToUndefinedString, z.string().regex(/^\d{6}$/).optional()),
  minRating: z.preprocess(emptyToUndefinedNumber, z.number().min(0).max(5).optional()),
  skillTier: z.preprocess(emptyToUndefinedString, SkillTierSchema.optional()),
  q: optionalTrimmedString(100),
});
export type ProviderQueryInput = z.infer<typeof ProviderQuerySchema>;

export const UpdatePricingItemSchema = z.object({
  serviceId: z.string().min(1),
  price: z.number().int().min(0).max(1_000_000),
  active: z.boolean().optional(),
});
export type UpdatePricingItemInput = z.infer<typeof UpdatePricingItemSchema>;

export const UpdatePricingSchema = z.object({
  items: z.array(UpdatePricingItemSchema).min(1).max(50),
});
export type UpdatePricingInput = z.infer<typeof UpdatePricingSchema>;

export const AddProviderServiceSchema = z.object({
  serviceId: z.string().min(1),
  price: z.coerce.number().int().min(0).max(1_000_000),
  durationMin: z.coerce.number().int().min(10).max(1440).optional(),
  active: z.boolean().optional(),
});
export type AddProviderServiceInput = z.infer<typeof AddProviderServiceSchema>;

export const AssistedOnboardProviderSchema = z.object({
  phone: SendOtpSchema.shape.phone,
  ownerName: z.string().trim().min(2).max(80),
  displayName: z.string().trim().min(2).max(100),
  providerType: z.enum(["INDIVIDUAL", "SHOP"]).default("INDIVIDUAL"),
  shopName: optionalTrimmedString(100),
  bio: optionalTrimmedString(1000),
  addressLine: z.string().trim().min(3).max(300),
  pincode: z.string().regex(/^\d{6}$/, "Enter valid 6-digit pincode"),
  districtId: z.string().min(1),
  serviceIds: z.array(z.string().min(1)).min(1, "Pick at least one service"),
  autoApprove: z.boolean().default(true),
});
export type AssistedOnboardProviderInput = z.infer<typeof AssistedOnboardProviderSchema>;

// ---- Booking ----
export const CreateBookingSchema = z.object({
  providerId: z.string().min(1),
  serviceId: z.string().min(1),
  scheduledAt: z.string().datetime(),
  addressText: z.string().min(5).max(300),
  landmark: optionalTrimmedString(160),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  paymentMode: PaymentModeSchema,
  isUrgent: z.boolean().optional(),
  recipientName: optionalTrimmedString(80),
  serviceDetails: z.record(z.string(), z.unknown()).optional(),
  couponCode: optionalTrimmedString(30),
  useWallet: z.boolean().optional(),
});
export type CreateBookingInput = z.infer<typeof CreateBookingSchema>;

export const BookingsQuerySchema = z.object({
  as: z.enum(["consumer", "provider", "technician"]).default("consumer"),
  status: z.preprocess(emptyToUndefinedString, BookingStatusSchema.optional()),
});
export type BookingsQueryInput = z.infer<typeof BookingsQuerySchema>;

export const UpdateBookingStatusSchema = z
  .object({
    status: BookingStatusSchema,
    otp: z.preprocess(emptyToUndefinedString, z.string().length(6).optional()),
    priceFinal: z.number().int().min(0).max(1_000_000).optional(),
    reason: optionalTrimmedString(500),
  })
  .superRefine((d, ctx) => {
    if (d.status === "COMPLETED" && !d.otp) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["otp"],
        message: "Completion OTP is required",
      });
    }
  });
export type UpdateBookingStatusInput = z.infer<typeof UpdateBookingStatusSchema>;

export const ReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(1000).optional(),
});
export type ReviewInput = z.infer<typeof ReviewSchema>;

// ---- Payments ----
export const RazorpayOrderSchema = z.object({
  bookingId: z.string().cuid(),
});
export type RazorpayOrderInput = z.infer<typeof RazorpayOrderSchema>;

export const RazorpayVerifySchema = z.object({
  bookingId: z.string().cuid(),
  razorpay_order_id: z.string().min(1).optional(),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});
export type RazorpayVerifyInput = z.infer<typeof RazorpayVerifySchema>;

// ---- Admin ----
export const ReviewProviderSchema = z.object({
  action: ProviderReviewActionSchema,
  reason: z.string().max(500).optional(),
});
export type ReviewProviderInput = z.infer<typeof ReviewProviderSchema>;

export const BlockUserSchema = z.object({
  reason: z.string().min(3).max(500),
});
export type BlockUserInput = z.infer<typeof BlockUserSchema>;

export const UpdateUserRoleSchema = z.object({
  role: RoleSchema,
  assignedDistrictIds: z.array(z.string().cuid()).optional(),
});
export type UpdateUserRoleInput = z.infer<typeof UpdateUserRoleSchema>;

export const CreateStaffUserSchema = z.object({
  phone: SendOtpSchema.shape.phone,
  name: z.string().trim().min(2).max(80),
  role: z.enum(["ONBOARDING_MANAGER", "EVENT_MANAGER", "SUPPORT_AGENT", "ADMIN"]),
  assignedDistrictIds: z.array(z.string().cuid()).optional(),
});
export type CreateStaffUserInput = z.infer<typeof CreateStaffUserSchema>;

export const CreateCouponSchema = z.object({
  code: z.string().trim().min(3).max(30).transform((s) => s.toUpperCase()),
  description: optionalTrimmedString(200),
  discountPct: z.coerce.number().int().min(0).max(90).default(0),
  flatOff: z.coerce.number().int().min(0).max(50_000).default(0),
  minOrder: z.coerce.number().int().min(0).max(500_000).default(0),
  maxDiscount: z.coerce.number().int().min(0).max(100_000).optional(),
  maxUses: z.coerce.number().int().min(1).max(100_000).default(500),
  districtId: optionalCuid,
  categoryId: optionalCuid,
  expiresAt: z.string().datetime().optional(),
});
export type CreateCouponInput = z.infer<typeof CreateCouponSchema>;

export const ValidateCouponSchema = z.object({
  code: z.string().trim().min(2).max(30),
  orderAmount: z.coerce.number().int().min(0),
  districtId: optionalCuid,
  categoryId: optionalCuid,
});
export type ValidateCouponInput = z.infer<typeof ValidateCouponSchema>;

export const CreateEventPromoSchema = z.object({
  code: z.string().trim().min(3).max(30).transform((s) => s.toUpperCase()),
  discountPct: z.coerce.number().int().min(0).max(90).default(0),
  flatOff: z.coerce.number().int().min(0).max(50_000).default(0),
  maxUses: z.coerce.number().int().min(1).max(50_000).default(100),
  expiresAt: z.string().datetime().optional(),
});
export type CreateEventPromoInput = z.infer<typeof CreateEventPromoSchema>;

export const ReviewReplySchema = z.object({
  reply: z.string().trim().min(2).max(500),
});
export type ReviewReplyInput = z.infer<typeof ReviewReplySchema>;

export const AdminProvidersQuerySchema = z.object({
  status: z.preprocess(emptyToUndefinedString, VerificationStatusSchema.optional()),
});
export type AdminProvidersQueryInput = z.infer<typeof AdminProvidersQuerySchema>;

export const AdminUsersQuerySchema = z.object({
  q: optionalTrimmedString(100),
  status: z.preprocess(emptyToUndefinedString, UserStatusSchema.optional()),
  role: z.preprocess(emptyToUndefinedString, RoleSchema.optional()),
});
export type AdminUsersQueryInput = z.infer<typeof AdminUsersQuerySchema>;

export const AdminBookingsQuerySchema = z.object({
  status: z.preprocess(emptyToUndefinedString, BookingStatusSchema.optional()),
});
export type AdminBookingsQueryInput = z.infer<typeof AdminBookingsQuerySchema>;

export const AdminAuditLogsQuerySchema = z.object({
  targetType: optionalTrimmedString(80),
  targetId: optionalTrimmedString(80),
  limit: z.preprocess(emptyToUndefinedNumber, z.number().int().min(1).max(200).optional()),
});
export type AdminAuditLogsQueryInput = z.infer<typeof AdminAuditLogsQuerySchema>;

// ---- Skill Card & Credentials ----
export const UpdateSkillCardSchema = z.object({
  skillHeadline: optionalTrimmedString(140),
  experienceYears: z.preprocess(emptyToUndefinedNumber, z.number().int().min(0).max(60).optional()),
});
export type UpdateSkillCardInput = z.infer<typeof UpdateSkillCardSchema>;

export const CreateCredentialSchema = z.object({
  type: CredentialTypeSchema,
  title: z.string().trim().min(2).max(120),
  issuer: optionalTrimmedString(120),
  year: z.preprocess(emptyToUndefinedNumber, z.number().int().min(1950).max(2035).optional()),
  description: optionalTrimmedString(500),
});
export type CreateCredentialInput = z.infer<typeof CreateCredentialSchema>;

export const ReviewCredentialSchema = z.object({
  status: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: optionalTrimmedString(400),
});
export type ReviewCredentialInput = z.infer<typeof ReviewCredentialSchema>;
