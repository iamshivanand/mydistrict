import { z } from "zod";

// ---- Enums (mirror Prisma) ----
export const RoleSchema = z.enum(["CONSUMER", "PROVIDER", "ADMIN", "SUPER_ADMIN"]);
export const UserStatusSchema = z.enum(["ACTIVE", "SUSPENDED", "BLOCKED"]);
export const VerificationStatusSchema = z.enum(["PENDING", "APPROVED", "REJECTED", "SUSPENDED"]);
export const BookingStatusSchema = z.enum([
  "REQUESTED",
  "CONFIRMED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
  "NO_SHOW",
]);
export const PaymentModeSchema = z.enum(["ONLINE", "OFFLINE"]);
export const PaymentStatusSchema = z.enum([
  "PENDING",
  "PAID",
  "FAILED",
  "REFUNDED",
  "CASH_DUE",
  "CASH_COLLECTED",
]);
export const IdTypeSchema = z.enum(["AADHAAR", "PAN", "DL", "VOTER", "OTHER"]);
export const ProviderReviewActionSchema = z.enum(["APPROVE", "REJECT", "SUSPEND"]);

export type Role = z.infer<typeof RoleSchema>;
export type UserStatus = z.infer<typeof UserStatusSchema>;
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;
export type BookingStatus = z.infer<typeof BookingStatusSchema>;
export type PaymentMode = z.infer<typeof PaymentModeSchema>;
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;
export type IdType = z.infer<typeof IdTypeSchema>;
export type ProviderReviewAction = z.infer<typeof ProviderReviewActionSchema>;
