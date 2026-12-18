import { FastifyInstance, FastifyRequest } from "fastify";
import path from "path";
import { prisma } from "../utils/db";
import { requireAnyStaff, requireRole } from "../middleware/auth";
import {
  AssistedOnboardProviderSchema,
  BlockUserSchema,
  CreateStaffUserSchema,
  ReviewCredentialSchema,
  ReviewProviderSchema,
  SeoOverrideSchema,
  UpdateUserRoleSchema,
} from "@mydistrict/shared-types";
import { validate } from "../middleware/validate";
import { generateSkillCardNumber, recomputeProviderSkillTier } from "../utils/skillCard";
import { buildPaginationMeta, parsePageParams } from "../utils/pagination";
import { signFileAccess } from "../utils/fileSigning";
import { getStorageMode } from "../utils/storageAdapter";
import { getRealtimeMode } from "../utils/realtime";
import { reassignBookingIfPossible } from "../utils/bookingSlaWorker";
import { notifyUser } from "../utils/notify";

const requireFullAdmin = requireRole("ADMIN", "SUPER_ADMIN");
const requireOnboardingRole = requireRole("ONBOARDING_MANAGER", "ADMIN", "SUPER_ADMIN");
const requireEventRole = requireRole("EVENT_MANAGER", "ADMIN", "SUPER_ADMIN");
const requireSupportRole = requireRole("SUPPORT_AGENT", "ADMIN", "SUPER_ADMIN");

function scopeDistrictWhere(req: FastifyRequest, districtSlug?: string) {
  const assigned = req.assignedDistrictIds ?? [];
  if (assigned.length > 0 && req.userRole !== "SUPER_ADMIN") {
    return {
      districtId: { in: assigned },
      ...(districtSlug ? { district: { slug: districtSlug } } : {}),
    };
  }
  return districtSlug ? { district: { slug: districtSlug } } : {};
}

function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
}

async function audit(actorId: string, action: string, targetType: string, targetId: string, metadata?: object) {
  await prisma.auditLog.create({ data: { actorId, action, targetType, targetId, metadata: metadata as never } });
}

export default async function adminRoutes(app: FastifyInstance) {
  app.addHook("preHandler", async (req, reply) => {
    for (const fn of requireAnyStaff) {
      await fn(req, reply);
      if (reply.sent) return;
    }
  });

  app.get("/files/sign", async (req, reply) => {
    const rawPath = String((req.query as { path?: string })?.path ?? "").trim();
    if (!rawPath) return reply.code(400).send({ error: "path query parameter required" });
    const filename = path.basename(rawPath.split("?")[0]);
    const { exp, sig } = signFileAccess(filename, 900);
    return { url: `/api/v1/files/kyc/${encodeURIComponent(filename)}?exp=${exp}&sig=${sig}`, exp };
  });

  app.get("/onboarding-dashboard", { preHandler: [requireOnboardingRole] }, async () => {
    const [
      pendingProviders,
      approvedProviders,
      rejectedProviders,
      pendingCredentials,
      totalCategories,
      totalServices,
      customServicesCount,
      pendingSuggestions,
    ] = await Promise.all([
      prisma.providerProfile.count({ where: { verificationStatus: "PENDING" } }),
      prisma.providerProfile.count({ where: { verificationStatus: "APPROVED" } }),
      prisma.providerProfile.count({ where: { verificationStatus: { in: ["REJECTED", "SUSPENDED"] } } }),
      prisma.providerCredential.count({ where: { status: "PENDING" } }),
      prisma.serviceCategory.count({ where: { active: true } }),
      prisma.service.count({ where: { active: true } }),
      prisma.service.count({ where: { isCustom: true, active: true } }),
      prisma.catalogSuggestion.count({ where: { status: "PENDING" } }),
    ]);
    return {
      kpis: {
        pendingProviders,
        approvedProviders,
        rejectedProviders,
        pendingCredentials,
        totalCategories,
        totalServices,
        customServicesCount,
        pendingSuggestions,
      },
    };
  });

  app.get("/event-dashboard", { preHandler: [requireEventRole] }, async () => {
    const [pendingEvents, approvedEvents, cancelledEvents, ticketAgg] = await Promise.all([
      prisma.cityEvent.count({ where: { status: "PENDING" } }),
      prisma.cityEvent.count({ where: { status: "APPROVED" } }),
      prisma.cityEvent.count({ where: { status: "CANCELLED" } }),
      prisma.eventBooking.aggregate({ _count: true, _sum: { totalAmount: true, platformFee: true } }),
    ]);
    return {
      kpis: {
        pendingEvents,
        approvedEvents,
        cancelledEvents,
        ticketsSold: ticketAgg._count,
        ticketRevenue: ticketAgg._sum.totalAmount ?? 0,
        platformFee: ticketAgg._sum.platformFee ?? 0,
      },
    };
  });

  app.get("/support-dashboard", { preHandler: [requireSupportRole] }, async () => {
    const [openDisputes, inReviewDisputes, resolvedDisputes, pendingNotices, activeBookings] = await Promise.all([
      prisma.supportDispute.count({ where: { status: "OPEN" } }),
      prisma.supportDispute.count({ where: { status: "IN_REVIEW" } }),
      prisma.supportDispute.count({ where: { status: "RESOLVED" } }),
      prisma.districtNotice.count({ where: { status: "PENDING" } }),
      prisma.booking.count({ where: { status: { in: ["REQUESTED", "CONFIRMED", "IN_PROGRESS"] } } }),
    ]);
    return {
      kpis: {
        openDisputes,
        inReviewDisputes,
        resolvedDisputes,
        pendingNotices,
        activeBookings,
      },
    };
  });

  app.get("/providers/pending", { preHandler: [requireOnboardingRole] }, async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { district, pincode } = query;
    const { page, limit, skip } = parsePageParams(query, 25, 100);
    const where = {
      verificationStatus: "PENDING" as const,
      ...scopeDistrictWhere(req, district),
      ...(pincode ? { pincodeCode: pincode.trim() } : {}),
    };
    const [providers, total] = await Promise.all([
      prisma.providerProfile.findMany({
        where,
        include: {
          user: true,
          district: true,
          services: { include: { service: true } },
          credentials: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "asc" },
        skip,
        take: limit,
      }),
      prisma.providerProfile.count({ where }),
    ]);
    return { providers, pagination: buildPaginationMeta(page, limit, total) };
  });

  app.get("/providers", { preHandler: [requireOnboardingRole] }, async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { status, district, pincode } = query;
    const { page, limit, skip } = parsePageParams(query, 25, 100);
    const statuses = status
      ? status
          .split(",")
          .map((s) => s.trim().toUpperCase())
          .filter((s) => ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"].includes(s))
      : [];
    const where = {
      ...(statuses.length === 1
        ? { verificationStatus: statuses[0] as never }
        : statuses.length > 1
          ? { verificationStatus: { in: statuses as never[] } }
          : {}),
      ...scopeDistrictWhere(req, district),
      ...(pincode ? { pincodeCode: pincode.trim() } : {}),
    };
    const [providers, total] = await Promise.all([
      prisma.providerProfile.findMany({
        where,
        include: {
          user: true,
          district: true,
          services: { include: { service: true } },
          credentials: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.providerProfile.count({ where }),
    ]);
    return { providers, pagination: buildPaginationMeta(page, limit, total) };
  });

  app.post("/providers/:id/review", { preHandler: [requireOnboardingRole, validate(ReviewProviderSchema)] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { action, reason } = req.body as { action: "APPROVE" | "REJECT" | "SUSPEND"; reason?: string };
    const profile = await prisma.providerProfile.findUnique({ where: { id } });
    if (!profile) return reply.code(404).send({ error: "Not found" });
    const map = { APPROVE: "APPROVED", REJECT: "REJECTED", SUSPEND: "SUSPENDED" } as const;
    const updated = await prisma.providerProfile.update({
      where: { id: profile.id },
      data: {
        verificationStatus: map[action],
        rejectionReason: reason ?? null,
        reviewedById: req.userId!,
        reviewedAt: new Date(),
        ...(action === "APPROVE" && !profile.skillCardNumber
          ? { skillCardNumber: generateSkillCardNumber(profile.id) }
          : {}),
      },
    });
    await audit(req.userId!, `PROVIDER_${action}`, "ProviderProfile", profile.id, { reason });
    await prisma.notification.create({
      data: { userId: profile.userId, channel: "IN_APP", title: `KYC ${map[action]}`, body: reason ?? `Your profile was ${map[action]}`, payload: {} },
    });
    return { profile: updated };
  });

  app.get("/credentials", { preHandler: [requireOnboardingRole] }, async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { status } = query;
    const { page, limit, skip } = parsePageParams(query, 25, 100);
    const where = status && ["PENDING", "APPROVED", "REJECTED"].includes(status) ? { status: status as never } : {};
    const [credentials, total] = await Promise.all([
      prisma.providerCredential.findMany({
        where,
        include: {
          provider: {
            select: {
              id: true,
              displayName: true,
              skillCardNumber: true,
              skillTier: true,
              district: true,
              user: { select: { phone: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.providerCredential.count({ where }),
    ]);
    return { credentials, pagination: buildPaginationMeta(page, limit, total) };
  });

  app.post("/credentials/:id/review", { preHandler: [requireOnboardingRole, validate(ReviewCredentialSchema)] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { status, reviewNote } = req.body as { status: "APPROVED" | "REJECTED"; reviewNote?: string };
    const cred = await prisma.providerCredential.findUnique({
      where: { id },
      include: { provider: { select: { id: true, userId: true } } },
    });
    if (!cred) return reply.code(404).send({ error: "Credential not found" });

    const updated = await prisma.providerCredential.update({
      where: { id: cred.id },
      data: {
        status,
        reviewNote: reviewNote ?? null,
        reviewedById: req.userId!,
        reviewedAt: new Date(),
      },
    });

    const skillTier = await recomputeProviderSkillTier(cred.providerId);
    await audit(req.userId!, `CREDENTIAL_${status}`, "ProviderCredential", cred.id, {
      providerId: cred.providerId,
      type: cred.type,
      reviewNote,
    });
    await prisma.notification.create({
      data: {
        userId: cred.provider.userId,
        channel: "IN_APP",
        title: `Skill Credential ${status}`,
        body:
          status === "APPROVED"
            ? `Your "${cred.title}" was verified. Skill Card tier: ${skillTier.replace("_", " ")}.`
            : `Your "${cred.title}" was rejected${reviewNote ? `: ${reviewNote}` : "."}`,
        payload: { credentialId: cred.id, skillTier },
      },
    });
    return { credential: updated, skillTier };
  });

  app.get("/users", { preHandler: [requireFullAdmin] }, async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { q, status, role } = query;
    const { page, limit, skip } = parsePageParams(query, 50, 200);
    const where = {
      ...(status ? { status: status as never } : {}),
      ...(role ? { role: role as never } : {}),
      ...(q ? { OR: [{ phone: { contains: q } }, { name: { contains: q, mode: "insensitive" as const } }] } : {}),
    };
    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.user.count({ where }),
    ]);
    return { users, total, pagination: buildPaginationMeta(page, limit, total) };
  });

  app.post("/users/:id/block", { preHandler: [requireFullAdmin, validate(BlockUserSchema)] }, async (req) => {
    const { id } = req.params as { id: string };
    const { reason } = req.body as { reason: string };
    const updated = await prisma.user.update({
      where: { id },
      data: { status: "BLOCKED", blockedAt: new Date(), blockedReason: reason },
    });
    await prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    await audit(req.userId!, "USER_BLOCK", "User", updated.id, { reason });
    return { user: updated };
  });

  app.post("/users/:id/unblock", { preHandler: [requireFullAdmin] }, async (req) => {
    const { id } = req.params as { id: string };
    const updated = await prisma.user.update({
      where: { id },
      data: { status: "ACTIVE", blockedAt: null, blockedReason: null },
    });
    await audit(req.userId!, "USER_UNBLOCK", "User", updated.id, {});
    return { user: updated };
  });

  app.patch("/users/:id/role", { preHandler: [requireFullAdmin, validate(UpdateUserRoleSchema)] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { role, assignedDistrictIds } = req.body as {
      role: "CONSUMER" | "PROVIDER" | "ONBOARDING_MANAGER" | "EVENT_MANAGER" | "SUPPORT_AGENT" | "ADMIN" | "SUPER_ADMIN";
      assignedDistrictIds?: string[];
    };
    if (id === req.userId) {
      return reply.code(400).send({ error: "You cannot change your own role" });
    }
    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) return reply.code(404).send({ error: "User not found" });
    if (
      (role === "ADMIN" || role === "SUPER_ADMIN" || target.role === "ADMIN" || target.role === "SUPER_ADMIN") &&
      req.userRole !== "SUPER_ADMIN"
    ) {
      return reply.code(403).send({ error: "Only SUPER_ADMIN can assign or modify ADMIN / SUPER_ADMIN roles" });
    }
    const updated = await prisma.user.update({
      where: { id },
      data: {
        role,
        ...(assignedDistrictIds !== undefined ? { assignedDistrictIds } : {}),
      },
    });
    await audit(req.userId!, "USER_ROLE_UPDATE", "User", updated.id, { from: target.role, to: role, assignedDistrictIds });
    return { user: updated };
  });

  app.post("/staff", { preHandler: [requireFullAdmin, validate(CreateStaffUserSchema)] }, async (req, reply) => {
    const { phone, name, role, assignedDistrictIds } = req.body as {
      phone: string;
      name: string;
      role: "ONBOARDING_MANAGER" | "EVENT_MANAGER" | "SUPPORT_AGENT" | "ADMIN";
      assignedDistrictIds?: string[];
    };
    if (role === "ADMIN" && req.userRole !== "SUPER_ADMIN") {
      return reply.code(403).send({ error: "Only SUPER_ADMIN can grant ADMIN role" });
    }
    const user = await prisma.user.upsert({
      where: { phone },
      update: {
        name,
        role,
        phoneVerified: true,
        status: "ACTIVE",
        ...(assignedDistrictIds ? { assignedDistrictIds } : {}),
      },
      create: {
        phone,
        name,
        role,
        phoneVerified: true,
        status: "ACTIVE",
        assignedDistrictIds: assignedDistrictIds ?? [],
      },
    });
    await audit(req.userId!, "STAFF_ROLE_GRANT", "User", user.id, { phone, role, assignedDistrictIds });
    return reply.code(201).send({ user });
  });

  app.get("/dashboard", { preHandler: [requireFullAdmin] }, async () => {
    const [
      users,
      pending,
      bookings,
      paidBookings,
      activeBookings,
      pendingEvents,
      pendingNotices,
      openDisputes,
      ticketStats,
      pendingPayoutAgg,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.providerProfile.count({ where: { verificationStatus: "PENDING" } }),
      prisma.booking.count(),
      prisma.booking.findMany({
        where: { paymentStatus: { in: ["PAID", "CASH_COLLECTED"] } },
        select: { priceFinal: true, priceQuoted: true },
      }),
      prisma.booking.count({ where: { status: { in: ["REQUESTED", "CONFIRMED", "IN_PROGRESS"] } } }),
      prisma.cityEvent.count({ where: { status: "PENDING" } }),
      prisma.districtNotice.count({ where: { status: "PENDING" } }),
      prisma.supportDispute.count({ where: { status: { in: ["OPEN", "IN_REVIEW"] } } }),
      prisma.eventBooking.aggregate({ _count: true, _sum: { totalAmount: true } }),
      prisma.payoutSettlement.aggregate({ where: { status: "PENDING" }, _sum: { netAmount: true }, _count: true }),
    ]);
    const revenue = paidBookings.reduce((sum, b) => sum + (b.priceFinal ?? b.priceQuoted), 0);
    return {
      kpis: {
        users,
        pendingProviders: pending,
        bookings,
        revenue,
        activeBookings,
        pendingEvents,
        pendingNotices,
        openDisputes,
        ticketsSold: ticketStats._count,
        ticketRevenue: ticketStats._sum.totalAmount ?? 0,
        pendingPayoutCount: pendingPayoutAgg._count,
        pendingPayoutAmount: pendingPayoutAgg._sum.netAmount ?? 0,
      },
    };
  });

  app.get("/bookings", { preHandler: [requireSupportRole] }, async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { status, district } = query;
    const { page, limit, skip } = parsePageParams(query, 25, 100);
    const where = {
      ...(status ? { status: status as never } : {}),
      ...scopeDistrictWhere(req, district),
    };
    const [bookings, total] = await Promise.all([
      prisma.booking.findMany({
        where,
        include: { service: true, consumer: { select: { phone: true, name: true } }, provider: { select: { phone: true, name: true } } },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.booking.count({ where }),
    ]);
    return { bookings, pagination: buildPaginationMeta(page, limit, total) };
  });

  app.get("/audit-logs", { preHandler: [requireFullAdmin] }, async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { page, limit, skip } = parsePageParams(query, 30, 100);
    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, skip, take: limit }),
      prisma.auditLog.count(),
    ]);
    return { logs, pagination: buildPaginationMeta(page, limit, total) };
  });

  app.get("/notices", { preHandler: [requireSupportRole] }, async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { status, district } = query;
    const { page, limit, skip } = parsePageParams(query, 25, 100);
    const where = {
      ...(status && ["PENDING", "APPROVED", "REJECTED"].includes(status) ? { status } : {}),
      ...scopeDistrictWhere(req, district),
    };
    const [notices, total] = await Promise.all([
      prisma.districtNotice.findMany({
        where,
        include: {
          district: { select: { id: true, name: true } },
          author: { select: { id: true, name: true, phone: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.districtNotice.count({ where }),
    ]);
    return { notices, pagination: buildPaginationMeta(page, limit, total) };
  });

  app.post("/notices/:id/review", { preHandler: [requireSupportRole] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const status = (req.body as { status?: string } | undefined)?.status;
    if (status !== "APPROVED" && status !== "REJECTED") {
      return reply.code(400).send({ error: "Status must be APPROVED or REJECTED" });
    }
    const notice = await prisma.districtNotice.update({
      where: { id },
      data: { status },
    });
    await audit(req.userId!, `NOTICE_${status}`, "DistrictNotice", id, {});
    return { notice };
  });

  // Event Approval Queue
  app.get("/events", { preHandler: [requireEventRole] }, async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { status, district } = query;
    const { page, limit, skip } = parsePageParams(query, 25, 100);
    const where = {
      ...(status && ["PENDING", "APPROVED", "REJECTED", "CANCELLED"].includes(status)
        ? { status: status as never }
        : {}),
      ...scopeDistrictWhere(req, district),
    };
    const [events, total] = await Promise.all([
      prisma.cityEvent.findMany({
        where,
        include: {
          district: { select: { id: true, name: true } },
          organizer: { select: { id: true, name: true, phone: true } },
          tiers: true,
          _count: { select: { bookings: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.cityEvent.count({ where }),
    ]);
    return { events, pagination: buildPaginationMeta(page, limit, total) };
  });

  app.post("/events/:id/review", { preHandler: [requireEventRole] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as { status?: string; reason?: string; commissionPct?: number };
    if (body.status !== "APPROVED" && body.status !== "REJECTED") {
      return reply.code(400).send({ error: "Status must be APPROVED or REJECTED" });
    }
    const updated = await prisma.cityEvent.update({
      where: { id },
      data: {
        status: body.status,
        rejectionReason: body.status === "REJECTED" ? (body.reason ?? "Rejected by admin") : null,
        ...(typeof body.commissionPct === "number"
          ? { commissionPct: Math.min(30, Math.max(0, Math.round(body.commissionPct))) }
          : {}),
      },
    });
    await audit(req.userId!, `EVENT_${body.status}`, "CityEvent", id, { reason: body.reason });
    return { event: updated };
  });

  // Payouts & Commission Ledger
  app.get("/payouts", { preHandler: [requireFullAdmin] }, async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { status } = query;
    const { page, limit, skip } = parsePageParams(query, 25, 100);
    const where = status && ["PENDING", "PROCESSING", "PAID"].includes(status)
      ? { status: status as never }
      : {};
    const [payouts, total] = await Promise.all([
      prisma.payoutSettlement.findMany({
        where,
        include: {
          recipient: { select: { id: true, name: true, phone: true, role: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.payoutSettlement.count({ where }),
    ]);
    return { payouts, pagination: buildPaginationMeta(page, limit, total) };
  });

  app.post("/payouts/:id/settle", { preHandler: [requireFullAdmin] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as { status?: "PROCESSING" | "PAID"; upiOrBankRef?: string; note?: string };
    const status = body.status === "PROCESSING" ? "PROCESSING" : "PAID";
    const payout = await prisma.payoutSettlement.update({
      where: { id },
      data: {
        status,
        upiOrBankRef: body.upiOrBankRef?.trim() || null,
        note: body.note?.trim() || undefined,
        ...(status === "PAID" ? { settledAt: new Date() } : {}),
      },
    });
    await audit(req.userId!, `PAYOUT_${status}`, "PayoutSettlement", id, { upiOrBankRef: body.upiOrBankRef });
    return { payout };
  });

  // Support & Dispute Desk
  app.get("/disputes", { preHandler: [requireSupportRole] }, async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { status } = query;
    const { page, limit, skip } = parsePageParams(query, 25, 100);
    const where = status && ["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"].includes(status)
      ? { status: status as never }
      : {};
    const [disputes, total] = await Promise.all([
      prisma.supportDispute.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, phone: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.supportDispute.count({ where }),
    ]);
    return { disputes, pagination: buildPaginationMeta(page, limit, total) };
  });

  app.post("/disputes/:id/resolve", { preHandler: [requireSupportRole] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as { status?: "IN_REVIEW" | "RESOLVED" | "DISMISSED"; resolutionNote?: string };
    if (!body.status || !["IN_REVIEW", "RESOLVED", "DISMISSED"].includes(body.status)) {
      return reply.code(400).send({ error: "Invalid dispute status" });
    }
    const dispute = await prisma.supportDispute.update({
      where: { id },
      data: {
        status: body.status,
        resolutionNote: body.resolutionNote?.trim() || null,
      },
    });
    await audit(req.userId!, `DISPUTE_${body.status}`, "SupportDispute", id, {});
    return { dispute };
  });

  // Bulk Assisted Provider Import (CSV-parsed rows)
  app.post("/providers/bulk-import", { preHandler: [requireOnboardingRole] }, async (req, reply) => {
    const body = (req.body ?? {}) as {
      districtId?: string;
      rows?: Array<{
        phone?: string;
        name?: string;
        displayName?: string;
        providerType?: "INDIVIDUAL" | "SHOP";
        shopName?: string;
        addressLine?: string;
        pincodeCode?: string;
        serviceIds?: string[];
        autoApprove?: boolean;
      }>;
    };

    if (!body.districtId || !Array.isArray(body.rows) || body.rows.length === 0) {
      return reply.code(400).send({ error: "districtId and non-empty rows array are required" });
    }

    let created = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const row of body.rows.slice(0, 100)) {
      const phone = normalizeIndianPhone(row.phone ?? "");
      const displayName = (row.displayName ?? row.name ?? "").trim();
      if (!/^[6-9]\d{9}$/.test(phone) || !displayName) {
        if (phone && !/^[6-9]\d{9}$/.test(phone)) {
          errors.push(`${row.phone}: Invalid 10-digit Indian mobile number`);
        }
        skipped++;
        continue;
      }
      try {
        const existingUser = await prisma.user.findUnique({ where: { phone } });
        const user = existingUser ?? (await prisma.user.create({
          data: { phone, name: row.name?.trim() || displayName, role: "PROVIDER", phoneVerified: true },
        }));
        const existingProfile = await prisma.providerProfile.findUnique({ where: { userId: user.id } });
        if (existingProfile) {
          skipped++;
          continue;
        }
        const approved = row.autoApprove !== false;
        const createdProfile = await prisma.providerProfile.create({
          data: {
            userId: user.id,
            displayName,
            providerType: row.providerType === "SHOP" ? "SHOP" : "INDIVIDUAL",
            shopName: row.providerType === "SHOP" ? (row.shopName?.trim() || displayName) : null,
            districtId: body.districtId,
            addressLine: (row.addressLine ?? "Bareilly").trim(),
            pincodeCode: (row.pincodeCode ?? "243001").trim(),
            verificationStatus: approved ? "APPROVED" : "PENDING",
            skillTier: approved ? "WORK_VERIFIED" : "BASIC",
            reviewedById: req.userId!,
            reviewedAt: new Date(),
            ...(Array.isArray(row.serviceIds) && row.serviceIds.length > 0
              ? {
                  services: {
                    create: row.serviceIds.map((sid) => ({ serviceId: sid, price: 299 })),
                  },
                }
              : {}),
          },
        });
        if (approved) {
          await prisma.providerProfile.update({
            where: { id: createdProfile.id },
            data: { skillCardNumber: generateSkillCardNumber(createdProfile.id) },
          });
        }
        created++;
      } catch (e) {
        errors.push(`${phone}: ${(e as Error).message}`);
      }
    }

    await audit(req.userId!, "BULK_IMPORT_PROVIDERS", "ProviderProfile", body.districtId, { created, skipped });
    return { created, skipped, errors };
  });

  // Assisted Single-Provider Onboarding (used by Onboarding Managers & Admins)
  app.post("/providers/assisted-onboard", { preHandler: [requireOnboardingRole, validate(AssistedOnboardProviderSchema)] }, async (req, reply) => {
    const d = req.body as {
      phone: string;
      ownerName: string;
      displayName: string;
      providerType: "INDIVIDUAL" | "SHOP";
      shopName?: string;
      bio?: string;
      addressLine: string;
      pincode: string;
      districtId: string;
      serviceIds: string[];
      autoApprove: boolean;
    };
    const district = await prisma.district.findUnique({ where: { id: d.districtId } });
    if (!district) return reply.code(400).send({ error: "Invalid district" });

    const services = await prisma.service.findMany({ where: { id: { in: d.serviceIds }, active: true } });
    if (services.length !== d.serviceIds.length) {
      return reply.code(400).send({ error: "One or more selected services are invalid" });
    }

    const existingUser = await prisma.user.findUnique({ where: { phone: d.phone } });
    const user = existingUser
      ? await prisma.user.update({
          where: { id: existingUser.id },
          data: {
            name: existingUser.name ?? d.ownerName,
            phoneVerified: true,
            ...(existingUser.role === "CONSUMER" ? { role: "PROVIDER" } : {}),
          },
        })
      : await prisma.user.create({
          data: { phone: d.phone, name: d.ownerName, role: "PROVIDER", phoneVerified: true },
        });

    const existingProfile = await prisma.providerProfile.findUnique({ where: { userId: user.id } });
    const pin = await prisma.pincode.findUnique({ where: { code: d.pincode } });
    const status = d.autoApprove ? ("APPROVED" as const) : ("PENDING" as const);

    const profileData = {
      providerType: d.providerType,
      shopName: d.providerType === "SHOP" ? (d.shopName || d.displayName) : null,
      displayName: d.displayName,
      bio: d.bio ?? null,
      addressLine: d.addressLine,
      pincodeId: pin?.id ?? null,
      pincodeCode: d.pincode,
      districtId: d.districtId,
      verificationStatus: status,
      skillTier: d.autoApprove ? ("WORK_VERIFIED" as const) : ("BASIC" as const),
      reviewedById: req.userId!,
      reviewedAt: new Date(),
    };

    const profile = existingProfile
      ? await prisma.providerProfile.update({ where: { id: existingProfile.id }, data: profileData })
      : await prisma.providerProfile.create({ data: { ...profileData, userId: user.id } });

    if (d.autoApprove && !profile.skillCardNumber) {
      await prisma.providerProfile.update({
        where: { id: profile.id },
        data: { skillCardNumber: generateSkillCardNumber(profile.id) },
      });
    }

    for (const s of services) {
      await prisma.providerService.upsert({
        where: { providerId_serviceId: { providerId: profile.id, serviceId: s.id } },
        update: { active: true },
        create: { providerId: profile.id, serviceId: s.id, price: s.basePrice },
      });
    }

    await audit(req.userId!, "ASSISTED_ONBOARD_PROVIDER", "ProviderProfile", profile.id, {
      phone: d.phone,
      autoApprove: d.autoApprove,
    });
    return reply.code(201).send({ profile });
  });

  app.get("/system-readiness", { preHandler: [requireFullAdmin] }, async () => {
    const [flaggedConsumersCount, autoPausedProvidersCount] = await Promise.all([
      prisma.user.count({ where: { cancellationAbuseFlag: true } }),
      prisma.providerProfile.count({ where: { consecutiveMissedSla: { gte: 3 }, isAvailable: false } }),
    ]);
    return {
      readiness: {
        database: "POSTGRES_OK",
        smsOtp: process.env.MSG91_AUTH_KEY ? "MSG91_LIVE" : "DEV_MOCK_OTP",
        payments: process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET ? "RAZORPAY_LIVE" : "SANDBOX_MODE",
        push: process.env.EXPO_ACCESS_TOKEN ? "EXPO_PUSH_TOKEN_SET" : "EXPO_PUBLIC_PUSH",
        storage: getStorageMode(),
        realtime: getRealtimeMode(),
        contactPrivacy: {
          mode: "PLATFORM_CHAT_ONLY",
          whatsappDirectReply: false,
          chatContactFilter: true,
        },
        flaggedConsumersCount,
        autoPausedProvidersCount,
      },
    };
  });

  app.post("/users/:id/clear-abuse-flag", { preHandler: [requireFullAdmin] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const u = await prisma.user.findUnique({ where: { id } });
    if (!u) return reply.code(404).send({ error: "User not found" });
    await prisma.user.update({ where: { id }, data: { cancellationAbuseFlag: false } });
    await audit(req.userId!, "CLEAR_ABUSE_FLAG", "User", id);
    return { ok: true };
  });

  // Demand-Gap Radar (accessible to ONBOARDING_MANAGER, ADMIN, SUPER_ADMIN)
  app.get("/demand-radar", { preHandler: [requireOnboardingRole] }, async (req) => {
    const q = (req.query ?? {}) as { district?: string };
    const districtWhere = scopeDistrictWhere(req, q.district);
    const districtRow = q.district
      ? await prisma.district.findUnique({ where: { slug: q.district }, select: { id: true } })
      : null;
    const since = new Date(Date.now() - 30 * 86_400_000);

    const [logs, categories, approvedProviders, recentBookings] = await Promise.all([
      prisma.searchDemandLog.findMany({
        where: {
          createdAt: { gte: since },
          ...(districtRow ? { districtId: districtRow.id } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 500,
      }),
      prisma.serviceCategory.findMany({ where: { active: true }, select: { id: true, name: true, slug: true, icon: true } }),
      prisma.providerProfile.findMany({
        where: {
          verificationStatus: "APPROVED",
          ...districtWhere,
        },
        select: {
          id: true,
          pincodeCode: true,
          services: { where: { active: true }, select: { service: { select: { categoryId: true } } } },
        },
      }),
      prisma.booking.findMany({
        where: {
          createdAt: { gte: since },
          ...districtWhere,
        },
        select: { status: true, reassignedCount: true, service: { select: { categoryId: true } } },
      }),
    ]);

    const zeroMap = new Map<string, { query: string; pincode: string; count: number; lastSeen: Date }>();
    const catSearches = new Map<string, number>();
    for (const l of logs) {
      if (l.categoryId) catSearches.set(l.categoryId, (catSearches.get(l.categoryId) ?? 0) + 1);
      if (l.resultCount === 0 && l.query) {
        const key = `${l.query.toLowerCase()}::${l.pincode ?? "ALL"}`;
        const cur = zeroMap.get(key);
        if (cur) {
          cur.count += 1;
          if (l.createdAt > cur.lastSeen) cur.lastSeen = l.createdAt;
        } else {
          zeroMap.set(key, { query: l.query, pincode: l.pincode ?? "All", count: 1, lastSeen: l.createdAt });
        }
      }
    }

    const catProviders = new Map<string, number>();
    for (const p of approvedProviders) {
      const seenCat = new Set<string>();
      for (const s of p.services) {
        if (s.service.categoryId && !seenCat.has(s.service.categoryId)) {
          seenCat.add(s.service.categoryId);
          catProviders.set(s.service.categoryId, (catProviders.get(s.service.categoryId) ?? 0) + 1);
        }
      }
    }

    const catBookings = new Map<string, { total: number; cancelled: number }>();
    for (const b of recentBookings) {
      const cid = b.service.categoryId;
      const cur = catBookings.get(cid) ?? { total: 0, cancelled: 0 };
      cur.total += 1;
      if (b.status === "CANCELLED" || b.status === "NO_SHOW") cur.cancelled += 1;
      catBookings.set(cid, cur);
    }

    const supplyDemandMatrix = categories
      .map((c) => {
        const searchDemand = catSearches.get(c.id) ?? 0;
        const bk = catBookings.get(c.id) ?? { total: 0, cancelled: 0 };
        const providerCount = catProviders.get(c.id) ?? 0;
        const demandScore = searchDemand + bk.total * 2;
        const gapRatio = providerCount === 0 ? demandScore : Number((demandScore / providerCount).toFixed(1));
        return {
          categoryId: c.id,
          name: c.name,
          slug: c.slug,
          icon: c.icon,
          searchDemand,
          bookingDemand: bk.total,
          cancelledCount: bk.cancelled,
          providerCount,
          gapRatio,
        };
      })
      .sort((a, b) => b.gapRatio - a.gapRatio || b.searchDemand - a.searchDemand)
      .slice(0, 15);

    const zeroResultHotspots = Array.from(zeroMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 20);

    return {
      summary: {
        totalSearches30d: logs.length,
        zeroResultCount30d: logs.filter((l) => l.resultCount === 0).length,
        underservedCategories: supplyDemandMatrix.filter((x) => x.providerCount <= 1 && (x.searchDemand + x.bookingDemand) > 0).length,
      },
      zeroResultHotspots,
      supplyDemandMatrix,
    };
  });

  app.get("/seo-overrides", { preHandler: [requireFullAdmin] }, async () => {
    const overrides = await prisma.seoPageOverride.findMany({ orderBy: { updatedAt: "desc" } });
    return { overrides };
  });

  app.put(
    "/seo-overrides",
    { preHandler: [requireFullAdmin, validate(SeoOverrideSchema)] },
    async (req) => {
      const body = req.body as {
        districtSlug: string;
        categorySlug: string;
        metaTitle?: string;
        metaDescription?: string;
        faqJson?: unknown;
      };
      const districtSlug = body.districtSlug.toLowerCase();
      const categorySlug = body.categorySlug.toLowerCase();
      const saved = await prisma.seoPageOverride.upsert({
        where: { districtSlug_categorySlug: { districtSlug, categorySlug } },
        update: {
          metaTitle: body.metaTitle ?? null,
          metaDescription: body.metaDescription ?? null,
          faqJson: (body.faqJson ?? undefined) as never,
          updatedById: req.userId!,
        },
        create: {
          districtSlug,
          categorySlug,
          metaTitle: body.metaTitle ?? null,
          metaDescription: body.metaDescription ?? null,
          faqJson: (body.faqJson ?? undefined) as never,
          updatedById: req.userId!,
        },
      });
      await audit(req.userId!, "UPSERT_SEO_OVERRIDE", "SeoPageOverride", saved.id, { districtSlug, categorySlug });
      return { override: saved };
    }
  );

  // Live Dispatch & Escalation Desk (SUPPORT_AGENT, ADMIN, SUPER_ADMIN)
  app.get("/dispatch-desk", { preHandler: [requireSupportRole] }, async (req) => {
    const q = (req.query ?? {}) as { district?: string };
    const districtWhere = scopeDistrictWhere(req, q.district);
    const fiveMinsAgo = new Date(Date.now() - 5 * 60_000);

    const [stuckRequested, activeInProgress, openDisputes] = await Promise.all([
      prisma.booking.findMany({
        where: {
          status: "REQUESTED",
          createdAt: { lte: fiveMinsAgo },
          ...districtWhere,
        },
        orderBy: [{ isUrgent: "desc" }, { acceptDeadlineAt: "asc" }],
        take: 30,
        include: {
          service: { select: { name: true } },
          consumer: { select: { name: true, phone: true } },
          provider: { select: { name: true, providerProfile: { select: { displayName: true } } } },
        },
      }),
      prisma.booking.findMany({
        where: {
          status: { in: ["CONFIRMED", "IN_PROGRESS"] },
          ...districtWhere,
        },
        orderBy: { scheduledAt: "asc" },
        take: 30,
        include: {
          service: { select: { name: true } },
          consumer: { select: { name: true } },
          provider: { select: { name: true, providerProfile: { select: { displayName: true } } } },
        },
      }),
      prisma.supportDispute.findMany({
        where: { status: { in: ["OPEN", "IN_REVIEW"] } },
        orderBy: { createdAt: "desc" },
        take: 25,
        include: { user: { select: { name: true, phone: true } } },
      }),
    ]);

    return {
      summary: {
        stuckCount: stuckRequested.length,
        activeCount: activeInProgress.length,
        openDisputesCount: openDisputes.length,
      },
      stuckRequested,
      activeInProgress,
      openDisputes,
    };
  });

  app.post("/bookings/:id/force-reassign", { preHandler: [requireSupportRole] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking) return reply.code(404).send({ error: "Booking not found" });
    if (booking.status !== "REQUESTED") {
      return reply.code(400).send({ error: "Only REQUESTED bookings can be reassigned" });
    }
    const reassigned = await reassignBookingIfPossible(id);
    await audit(req.userId!, "ADMIN_FORCE_REASSIGN", "Booking", id, { reassigned });
    return { ok: true, reassigned };
  });

  app.post("/bookings/:id/wallet-refund", { preHandler: [requireSupportRole] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = (req.body ?? {}) as { amount?: number; reason?: string };
    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking) return reply.code(404).send({ error: "Booking not found" });
    const amount = Math.max(1, Math.min(booking.priceQuoted || 500, Math.round(Number(body.amount ?? booking.priceQuoted) || 0)));
    const reason = (body.reason?.trim() || `Support wallet refund for booking #${id.slice(-6)}`).slice(0, 140);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: booking.consumerId },
        data: { walletBalance: { increment: amount } },
      }),
      prisma.walletLedger.create({
        data: {
          userId: booking.consumerId,
          amount,
          type: "CREDIT",
          reason,
          bookingId: id,
        },
      }),
    ]);

    await notifyUser(booking.consumerId, {
      title: `💰 ₹${amount} Wallet Refund Credited`,
      body: reason,
      payload: { bookingId: id, type: "wallet_refund" },
      channels: ["IN_APP", "PUSH"],
    });
    await audit(req.userId!, "ADMIN_WALLET_REFUND", "Booking", id, { amount, reason });
    return { ok: true, amount };
  });
}
