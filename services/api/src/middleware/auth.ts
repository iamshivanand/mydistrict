import { FastifyRequest, FastifyReply } from "fastify";
import { verifyAccess, verifyAdmin } from "../utils/jwt";
import { prisma } from "../utils/db";

declare module "fastify" {
  interface FastifyRequest {
    userId?: string;
    userRole?: string;
    isAdminToken?: boolean;
    assignedDistrictIds?: string[];
  }
}

export type AuthRequest = FastifyRequest;

function bearer(req: FastifyRequest): string | null {
  const h = req.headers.authorization;
  if (!h?.startsWith("Bearer ")) return null;
  return h.slice(7);
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  const token = bearer(req);
  if (!token) return reply.code(401).send({ error: "Missing token" });
  try {
    let payload;
    try {
      payload = verifyAccess(token);
    } catch {
      payload = verifyAdmin(token);
      req.isAdminToken = true;
    }
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) return reply.code(401).send({ error: "User not found" });
    if (user.status === "BLOCKED") return reply.code(403).send({ error: "ACCOUNT_BLOCKED" });
    if (user.status === "SUSPENDED") return reply.code(403).send({ error: "ACCOUNT_SUSPENDED" });
    req.userId = user.id;
    req.userRole = user.role;
    req.assignedDistrictIds = user.assignedDistrictIds ?? [];
  } catch {
    return reply.code(401).send({ error: "Invalid token" });
  }
}

export function requireRole(...roles: string[]) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    if (!req.userRole || !roles.includes(req.userRole)) {
      return reply.code(403).send({ error: "Forbidden" });
    }
  };
}

export async function requireAdminToken(req: FastifyRequest, reply: FastifyReply) {
  if (!req.isAdminToken) {
    return reply.code(403).send({ error: "Admin token required" });
  }
}

export const STAFF_ADMIN_ROLES = [
  "ONBOARDING_MANAGER",
  "EVENT_MANAGER",
  "SUPPORT_AGENT",
  "ADMIN",
  "SUPER_ADMIN",
] as const;

export const requireAdmin = [requireAuth, requireAdminToken, requireRole("ADMIN", "SUPER_ADMIN")];
export const requireSuperAdmin = [requireAuth, requireAdminToken, requireRole("SUPER_ADMIN")];
export const requireOnboardingAccess = [
  requireAuth,
  requireAdminToken,
  requireRole("ONBOARDING_MANAGER", "ADMIN", "SUPER_ADMIN"),
];
export const requireEventAccess = [
  requireAuth,
  requireAdminToken,
  requireRole("EVENT_MANAGER", "ADMIN", "SUPER_ADMIN"),
];
export const requireSupportAccess = [
  requireAuth,
  requireAdminToken,
  requireRole("SUPPORT_AGENT", "ADMIN", "SUPER_ADMIN"),
];
export const requireAnyStaff = [
  requireAuth,
  requireAdminToken,
  requireRole(...STAFF_ADMIN_ROLES),
];

export const ONBOARDING_PERMISSIONS = [
  "providers:read",
  "providers:review",
  "providers:import",
  "catalog:manage",
  "suggestions:review",
] as const;

export const EVENT_PERMISSIONS = [
  "events:read",
  "events:review",
  "dashboard:events",
] as const;

export const SUPPORT_PERMISSIONS = [
  "disputes:manage",
  "notices:review",
  "bookings:read",
  "dashboard:support",
] as const;

export const FULL_ADMIN_PERMISSIONS = [
  ...ONBOARDING_PERMISSIONS,
  ...EVENT_PERMISSIONS,
  ...SUPPORT_PERMISSIONS,
  "users:manage",
  "roles:assign",
  "payouts:manage",
  "coupons:manage",
  "audit:read",
  "dashboard:full",
] as const;

export const SUPER_ADMIN_ONLY_PERMISSIONS = [
  "platform:config",
  "carepass:manage",
] as const;

export function getRolePermissions(role: string): string[] {
  if (role === "SUPER_ADMIN") {
    return [...FULL_ADMIN_PERMISSIONS, ...SUPER_ADMIN_ONLY_PERMISSIONS];
  }
  if (role === "ADMIN") {
    return [...FULL_ADMIN_PERMISSIONS];
  }
  if (role === "ONBOARDING_MANAGER") {
    return [...ONBOARDING_PERMISSIONS];
  }
  if (role === "EVENT_MANAGER") {
    return [...EVENT_PERMISSIONS];
  }
  if (role === "SUPPORT_AGENT") {
    return [...SUPPORT_PERMISSIONS];
  }
  return [];
}
