import { z } from "zod";
import {
  BookingStatusSchema,
  IdTypeSchema,
  PaymentModeSchema,
  PaymentStatusSchema,
  RoleSchema,
  UserStatusSchema,
  VerificationStatusSchema,
} from "./enums";

const IsoDateLikeSchema = z.union([z.string(), z.date()]);

// ---- User & Auth DTOs ----
export const UserDTOSchema = z.object({
  id: z.string(),
  phone: z.string(),
  phoneVerified: z.boolean(),
  name: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  role: RoleSchema,
  status: UserStatusSchema,
  blockedAt: IsoDateLikeSchema.nullable().optional(),
  blockedReason: z.string().nullable().optional(),
  createdAt: IsoDateLikeSchema.optional(),
  updatedAt: IsoDateLikeSchema.optional(),
});
export type UserDTO = z.infer<typeof UserDTOSchema>;

export const SendOtpResponseSchema = z.object({
  ok: z.boolean(),
  mockHint: z.string().optional(),
});
export type SendOtpResponse = z.infer<typeof SendOtpResponseSchema>;

export const AuthTokensResponseSchema = z.object({
  user: UserDTOSchema,
  accessToken: z.string(),
  refreshToken: z.string(),
  adminToken: z.string().optional(),
});
export type AuthTokensResponse = z.infer<typeof AuthTokensResponseSchema>;

export const RefreshTokenResponseSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string().optional(),
});
export type RefreshTokenResponse = z.infer<typeof RefreshTokenResponseSchema>;

// ---- Catalog DTOs ----
export const PincodeDTOSchema = z.object({
  id: z.string(),
  code: z.string(),
  districtId: z.string(),
});
export type PincodeDTO = z.infer<typeof PincodeDTOSchema>;

export const DistrictDTOSchema = z.object({
  id: z.string(),
  name: z.string(),
  state: z.string(),
  slug: z.string(),
  active: z.boolean().optional(),
  pincodes: z.array(PincodeDTOSchema).optional(),
});
export type DistrictDTO = z.infer<typeof DistrictDTOSchema>;

export const CategoryDTOSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  icon: z.string().nullable().optional(),
  requiresLocation: z.boolean(),
  requiresCertificate: z.boolean(),
  active: z.boolean().optional(),
});
export type CategoryDTO = z.infer<typeof CategoryDTOSchema>;

export const ServiceDTOSchema = z.object({
  id: z.string(),
  name: z.string(),
  categoryId: z.string(),
  category: CategoryDTOSchema.optional(),
  description: z.string().nullable().optional(),
  basePrice: z.number().int(),
  unit: z.string(),
  active: z.boolean().optional(),
  isCustom: z.boolean().optional(),
  createdById: z.string().nullable().optional(),
});
export type ServiceDTO = z.infer<typeof ServiceDTOSchema>;

export const CategoryWithServicesDTOSchema = CategoryDTOSchema.extend({
  services: z.array(ServiceDTOSchema).optional(),
});
export type CategoryWithServicesDTO = z.infer<typeof CategoryWithServicesDTOSchema>;

export interface DistrictsResponse {
  districts: DistrictDTO[];
}
export interface CategoriesResponse {
  categories: CategoryWithServicesDTO[];
}
export interface ServicesResponse {
  services: ServiceDTO[];
}

// ---- Provider DTOs ----
export const ProviderServiceDTOSchema = z.object({
  id: z.string().optional(),
  providerId: z.string().optional(),
  serviceId: z.string(),
  price: z.number().int(),
  durationMin: z.number().int().optional(),
  serviceAreaRadiusKm: z.number().int().optional(),
  active: z.boolean().optional(),
  service: ServiceDTOSchema.optional(),
});
export type ProviderServiceDTO = z.infer<typeof ProviderServiceDTOSchema>;

/**
 * Strictly redacted public provider representation returned by
 * GET /api/v1/providers and GET /api/v1/providers/:id.
 * Excludes all KYC / sensitive PII fields (idNumber, idFrontUrl, idBackUrl,
 * addressProofUrl, selfieUrl, certificateUrls, bankUpiId, addressLine,
 * rejectionReason, reviewedById).
 */
export const PublicProviderDTOSchema = z.object({
  id: z.string(),
  userId: z.string(),
  displayName: z.string(),
  bio: z.string().nullable().optional(),
  pincodeCode: z.string().nullable().optional(),
  districtId: z.string(),
  district: DistrictDTOSchema.optional(),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
  showLocation: z.boolean(),
  verificationStatus: VerificationStatusSchema,
  avgRating: z.number(),
  totalReviews: z.number().int(),
  services: z.array(ProviderServiceDTOSchema).default([]),
  user: z
    .object({
      id: z.string(),
      name: z.string().nullable().optional(),
    })
    .optional(),
  createdAt: IsoDateLikeSchema.optional(),
});
export type PublicProviderDTO = z.infer<typeof PublicProviderDTOSchema>;

export const ProviderProfilePrivateDTOSchema = PublicProviderDTOSchema.extend({
  addressLine: z.string(),
  pincodeId: z.string().nullable().optional(),
  idType: IdTypeSchema,
  idNumber: z.string().nullable().optional(),
  idFrontUrl: z.string().nullable().optional(),
  idBackUrl: z.string().nullable().optional(),
  addressProofUrl: z.string().nullable().optional(),
  selfieUrl: z.string().nullable().optional(),
  certificateUrls: z.array(z.string()).default([]),
  bankUpiId: z.string().nullable().optional(),
  consentVersion: z.string().optional(),
  rejectionReason: z.string().nullable().optional(),
  reviewedById: z.string().nullable().optional(),
  reviewedAt: IsoDateLikeSchema.nullable().optional(),
  updatedAt: IsoDateLikeSchema.optional(),
});
export type ProviderProfilePrivateDTO = z.infer<typeof ProviderProfilePrivateDTOSchema>;

export const ProviderProfileAdminDTOSchema = ProviderProfilePrivateDTOSchema.extend({
  user: UserDTOSchema.optional(),
});
export type ProviderProfileAdminDTO = z.infer<typeof ProviderProfileAdminDTOSchema>;

export const UserProfileDTOSchema = UserDTOSchema.extend({
  providerProfile: ProviderProfilePrivateDTOSchema.nullable().optional(),
});
export type UserProfileDTO = z.infer<typeof UserProfileDTOSchema>;

export interface MeResponse {
  user: UserProfileDTO | null;
}

export const ReviewDTOSchema = z.object({
  id: z.string(),
  bookingId: z.string(),
  consumerId: z.string(),
  providerId: z.string(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().nullable().optional(),
  createdAt: IsoDateLikeSchema,
});
export type ReviewDTO = z.infer<typeof ReviewDTOSchema>;

export const ProviderDetailPublicDTOSchema = z.object({
  provider: PublicProviderDTOSchema,
  reviews: z.array(ReviewDTOSchema),
});
export type ProviderDetailPublicDTO = z.infer<typeof ProviderDetailPublicDTOSchema>;

export interface ProvidersResponse {
  providers: PublicProviderDTO[];
}
export interface ProviderOnboardResponse {
  profile: ProviderProfilePrivateDTO;
  message: string;
}
export interface ProviderStatusResponse {
  profile: ProviderProfilePrivateDTO | null;
}

// ---- Booking DTOs ----
export const BookingDTOSchema = z.object({
  id: z.string(),
  consumerId: z.string(),
  providerId: z.string(),
  serviceId: z.string(),
  districtId: z.string(),
  scheduledAt: IsoDateLikeSchema,
  addressText: z.string(),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
  status: BookingStatusSchema,
  paymentMode: PaymentModeSchema,
  paymentStatus: PaymentStatusSchema,
  razorpayOrderId: z.string().nullable().optional(),
  priceQuoted: z.number().int(),
  priceFinal: z.number().int().nullable().optional(),
  cancelledBy: z.string().nullable().optional(),
  cancelReason: z.string().nullable().optional(),
  serviceDetails: z.record(z.string(), z.unknown()).nullable().optional(),
  createdAt: IsoDateLikeSchema,
  updatedAt: IsoDateLikeSchema.optional(),
  service: ServiceDTOSchema.optional(),
  consumer: z
    .object({
      id: z.string().optional(),
      name: z.string().nullable().optional(),
      phone: z.string().optional(),
    })
    .optional(),
  provider: z
    .object({
      id: z.string().optional(),
      name: z.string().nullable().optional(),
      phone: z.string().optional(),
    })
    .optional(),
  review: ReviewDTOSchema.nullable().optional(),
});
export type BookingDTO = z.infer<typeof BookingDTOSchema>;

export interface BookingResponse {
  booking: BookingDTO;
}
export interface BookingsResponse {
  bookings: BookingDTO[];
}
export interface CompletionCodeResponse {
  code: string;
}
export interface ReviewResponse {
  review: ReviewDTO;
}

// ---- Payment DTOs ----
export const RazorpayOrderResponseSchema = z.object({
  orderId: z.string(),
  amount: z.number().int(),
  currency: z.string(),
  mock: z.boolean().optional(),
});
export type RazorpayOrderResponse = z.infer<typeof RazorpayOrderResponseSchema>;

export interface PaymentVerifyResponse {
  booking: BookingDTO;
}

// ---- Admin DTOs ----
export const AdminDashboardKPIsSchema = z.object({
  users: z.number().int(),
  pendingProviders: z.number().int(),
  bookings: z.number().int(),
  revenue: z.number(),
});
export type AdminDashboardKPIs = z.infer<typeof AdminDashboardKPIsSchema>;

export const AdminDashboardDTOSchema = z.object({
  kpis: AdminDashboardKPIsSchema,
});
export type AdminDashboardDTO = z.infer<typeof AdminDashboardDTOSchema>;

export const AuditLogDTOSchema = z.object({
  id: z.string(),
  actorId: z.string(),
  action: z.string(),
  targetType: z.string(),
  targetId: z.string(),
  metadata: z.unknown().nullable().optional(),
  createdAt: IsoDateLikeSchema,
});
export type AuditLogDTO = z.infer<typeof AuditLogDTOSchema>;

export interface AdminProvidersResponse {
  providers: ProviderProfileAdminDTO[];
}
export interface AdminProviderReviewResponse {
  profile: ProviderProfileAdminDTO;
}
export interface AdminUsersResponse {
  users: UserDTO[];
}
export interface AdminUserResponse {
  user: UserDTO;
}
export interface AdminBookingsResponse {
  bookings: BookingDTO[];
}
export interface AdminAuditLogsResponse {
  logs: AuditLogDTO[];
}
export interface OkResponse {
  ok: boolean;
}
