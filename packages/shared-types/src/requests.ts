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
});
export type SendOtpInput = z.infer<typeof SendOtpSchema>;

export const VerifyOtpSchema = z.object({
  phone: SendOtpSchema.shape.phone,
  otp: z.string().length(6),
  name: z.string().min(2).max(80).optional(),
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
});
export type CreateCategoryInput = z.infer<typeof CreateCategorySchema>;

export const CreateServiceSchema = z.object({
  name: z.string().min(2).max(100),
  categoryId: z.string().cuid(),
  description: z.string().max(2000).optional(),
  basePrice: z.number().int().min(0),
  unit: z.string().max(30).default("visit"),
});
export type CreateServiceInput = z.infer<typeof CreateServiceSchema>;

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
    z.literal(true, { errorMap: () => ({ message: "Consent required" }) })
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
  serviceId: z.string().cuid(),
  price: z.number().int().min(0).max(1_000_000),
  active: z.boolean().optional(),
});
export type UpdatePricingItemInput = z.infer<typeof UpdatePricingItemSchema>;

export const UpdatePricingSchema = z.object({
  items: z.array(UpdatePricingItemSchema).min(1).max(50),
});
export type UpdatePricingInput = z.infer<typeof UpdatePricingSchema>;

// ---- Booking ----
export const CreateBookingSchema = z.object({
  providerId: z.string().cuid(),
  serviceId: z.string().cuid(),
  scheduledAt: z.string().datetime(),
  addressText: z.string().min(5).max(300),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  paymentMode: PaymentModeSchema,
});
export type CreateBookingInput = z.infer<typeof CreateBookingSchema>;

export const BookingsQuerySchema = z.object({
  as: z.enum(["consumer", "provider"]).default("consumer"),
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
