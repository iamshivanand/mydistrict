import { createApiClient } from "@mydistrict/api-client";

const defaultBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export function getAdminDistrict(): string {
  if (typeof window === "undefined") return "bareilly";
  return localStorage.getItem("md_admin_district") || "bareilly";
}

export function setAdminDistrict(slug: string): void {
  if (typeof window !== "undefined") {
    localStorage.setItem("md_admin_district", slug);
  }
}

export function getAdminPincode(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem("md_admin_pincode") || "";
}

export function setAdminPincode(pin: string): void {
  if (typeof window !== "undefined") {
    if (pin.trim()) localStorage.setItem("md_admin_pincode", pin.trim());
    else localStorage.removeItem("md_admin_pincode");
  }
}

function resolveBaseUrl(): string {
  const slug = getAdminDistrict();
  if (defaultBaseUrl.includes("/d/")) {
    return defaultBaseUrl.replace(/\/d\/[^/]+\//, `/d/${slug}/`);
  }
  return defaultBaseUrl;
}

export const adminApi = () =>
  createApiClient({
    baseUrl: resolveBaseUrl(),
    getToken: () => (typeof window !== "undefined" ? localStorage.getItem("md_admin_token") : null),
  });

export const API_FILES =
  process.env.NEXT_PUBLIC_API_FILES_URL ?? defaultBaseUrl.replace(/\/api\/v1\/?$/, "");

export interface AdminUserInfo {
  id: string;
  phone: string;
  name?: string | null;
  role: "CONSUMER" | "PROVIDER" | "ONBOARDING_MANAGER" | "EVENT_MANAGER" | "SUPPORT_AGENT" | "ADMIN" | "SUPER_ADMIN" | string;
  permissions?: string[];
  assignedDistrictIds?: string[];
  totpEnabled?: boolean;
}

const ADMIN_USER_KEY = "md_admin_user";

export const ONBOARDING_ALLOWED_PATHS = ["/", "/providers", "/bulk-import", "/catalog", "/demand-radar", "/login"];
export const EVENT_ALLOWED_PATHS = ["/", "/events", "/login"];
export const SUPPORT_ALLOWED_PATHS = ["/", "/dispatch-desk", "/disputes", "/community", "/bookings", "/login"];

export function getAdminUser(): AdminUserInfo | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ADMIN_USER_KEY);
    return raw ? (JSON.parse(raw) as AdminUserInfo) : null;
  } catch {
    return null;
  }
}

export function setAdminUser(user: AdminUserInfo | null): void {
  if (typeof window === "undefined") return;
  if (user) localStorage.setItem(ADMIN_USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(ADMIN_USER_KEY);
}

export function clearAdminSession(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem("md_admin_token");
  localStorage.removeItem(ADMIN_USER_KEY);
}

export function isOnboardingManager(user: AdminUserInfo | null): boolean {
  return user?.role === "ONBOARDING_MANAGER";
}

export function isPathAllowedForUser(path: string, user: AdminUserInfo | null): boolean {
  if (!user) return true;
  if (user.role === "ADMIN" || user.role === "SUPER_ADMIN") return true;
  const match = (allowed: string[]) => allowed.some((p) => (p === "/" ? path === "/" : path.startsWith(p)));
  if (user.role === "ONBOARDING_MANAGER") return match(ONBOARDING_ALLOWED_PATHS);
  if (user.role === "EVENT_MANAGER") return match(EVENT_ALLOWED_PATHS);
  if (user.role === "SUPPORT_AGENT") return match(SUPPORT_ALLOWED_PATHS);
  return false;
}
