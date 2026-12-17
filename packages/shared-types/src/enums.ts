import { z } from "zod";

// ---- Enums (mirror Prisma) ----
export const RoleSchema = z.enum([
  "CONSUMER",
  "PROVIDER",
  "TECHNICIAN",
  "ONBOARDING_MANAGER",
  "EVENT_MANAGER",
  "SUPPORT_AGENT",
  "ADMIN",
  "SUPER_ADMIN",
]);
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
export const SkillTierSchema = z.enum(["BASIC", "WORK_VERIFIED", "CERTIFIED_PRO"]);
export const CredentialTypeSchema = z.enum(["DEGREE", "DIPLOMA", "CERTIFICATE", "LICENSE", "PRIOR_WORK"]);
export const CredentialStatusSchema = z.enum(["PENDING", "APPROVED", "REJECTED"]);

export type Role = z.infer<typeof RoleSchema>;
export type UserStatus = z.infer<typeof UserStatusSchema>;
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;
export type BookingStatus = z.infer<typeof BookingStatusSchema>;
export type PaymentMode = z.infer<typeof PaymentModeSchema>;
export type PaymentStatus = z.infer<typeof PaymentStatusSchema>;
export type IdType = z.infer<typeof IdTypeSchema>;
export type ProviderReviewAction = z.infer<typeof ProviderReviewActionSchema>;
export type SkillTier = z.infer<typeof SkillTierSchema>;
export type CredentialType = z.infer<typeof CredentialTypeSchema>;
export type CredentialStatus = z.infer<typeof CredentialStatusSchema>;
