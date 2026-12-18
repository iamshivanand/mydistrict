import { FastifyInstance } from "fastify";
import { CarePassPlanSchema, UpdatePlatformConfigSchema } from "@mydistrict/shared-types";
import { prisma } from "../utils/db";
import { requireAdmin, requireSuperAdmin } from "../middleware/auth";
import { validate } from "../middleware/validate";
import {
  ensureDefaultCarePassPlans,
  getPlatformConfig,
  invalidatePlatformConfigCache,
} from "../utils/platformConfig";

export default async function platformConfigRoutes(app: FastifyInstance) {
  // Public subset for Web & Mobile (never hardcode business constants on clients)
  app.get("/public", async () => {
    const [config, plans] = await Promise.all([
      getPlatformConfig(),
      ensureDefaultCarePassPlans(),
    ]);
    return {
      config: {
        referralRewardAmount: config.referralRewardAmount,
        defaultSlaMinutes: config.defaultSlaMinutes,
        defaultWarrantyDays: config.defaultWarrantyDays,
        defaultComboDiscountPct: config.defaultComboDiscountPct,
        maxComboDiscountPct: config.maxComboDiscountPct,
        groupPoolMinHomes: config.groupPoolMinHomes,
        maxGroupDiscountPct: config.maxGroupDiscountPct,
        maskedCallEnabled: config.maskedCallEnabled,
        voiceNotesEnabled: config.voiceNotesEnabled,
        carePassEnabled: config.carePassEnabled,
        groupPoolsEnabled: config.groupPoolsEnabled,
        maxVoiceNoteSec: config.maxVoiceNoteSec,
        maxCallMinutes: config.maxCallMinutes,
      },
      carePassPlans: plans.filter((p) => p.active),
    };
  });

  // Admin read-only view (Super Admin has full edit via PATCH /admin)
  app.get("/admin", { preHandler: [...requireAdmin] }, async (req) => {
    const [config, plans, activeSubscribers] = await Promise.all([
      getPlatformConfig(),
      ensureDefaultCarePassPlans(),
      prisma.userCarePass.count({ where: { status: "ACTIVE", expiresAt: { gt: new Date() } } }),
    ]);
    return {
      config,
      carePassPlans: plans,
      activeSubscribers,
      canEdit: req.userRole === "SUPER_ADMIN",
    };
  });

  // SUPER_ADMIN ONLY: update platform economics, caps, and feature kill-switches
  app.patch(
    "/admin",
    { preHandler: [...requireSuperAdmin, validate(UpdatePlatformConfigSchema)] },
    async (req) => {
      const before = await getPlatformConfig();
      const body = req.body as Record<string, unknown>;
      const updated = await prisma.platformConfig.update({
        where: { key: "global" },
        data: {
          ...body,
          updatedById: req.userId!,
        },
      });
      invalidatePlatformConfigCache();
      await prisma.auditLog.create({
        data: {
          actorId: req.userId!,
          action: "PLATFORM_CONFIG_UPDATED",
          targetType: "PlatformConfig",
          targetId: updated.id,
          metadata: { before, after: updated } as never,
        },
      });
      return { ok: true, config: updated };
    }
  );

  // SUPER_ADMIN ONLY: create Care Pass plan
  app.post(
    "/admin/care-pass-plans",
    { preHandler: [...requireSuperAdmin, validate(CarePassPlanSchema)] },
    async (req, reply) => {
      const body = req.body as {
        code: string;
        name: string;
        tagline?: string;
        price: number;
        durationDays: number;
        prioritySlaMinutes: number;
        warrantyDays: number;
        freeInspections: number;
        zeroConvenienceFee: boolean;
        active: boolean;
        sortOrder: number;
      };
      const existing = await prisma.carePassPlan.findUnique({ where: { code: body.code } });
      if (existing) {
        return reply.code(409).send({ error: `Plan code ${body.code} already exists` });
      }
      const plan = await prisma.carePassPlan.create({ data: body });
      await prisma.auditLog.create({
        data: {
          actorId: req.userId!,
          action: "CARE_PASS_PLAN_CREATED",
          targetType: "CarePassPlan",
          targetId: plan.id,
          metadata: body as never,
        },
      });
      return reply.code(201).send({ plan });
    }
  );

  // SUPER_ADMIN ONLY: update Care Pass plan
  app.patch(
    "/admin/care-pass-plans/:id",
    { preHandler: [...requireSuperAdmin, validate(CarePassPlanSchema.partial())] },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const existing = await prisma.carePassPlan.findUnique({ where: { id } });
      if (!existing) return reply.code(404).send({ error: "Plan not found" });

      const plan = await prisma.carePassPlan.update({
        where: { id },
        data: req.body as never,
      });
      await prisma.auditLog.create({
        data: {
          actorId: req.userId!,
          action: "CARE_PASS_PLAN_UPDATED",
          targetType: "CarePassPlan",
          targetId: plan.id,
          metadata: req.body as never,
        },
      });
      return { plan };
    }
  );

  // SUPER_ADMIN ONLY: archive/deactivate Care Pass plan
  app.delete(
    "/admin/care-pass-plans/:id",
    { preHandler: [...requireSuperAdmin] },
    async (req, reply) => {
      const { id } = req.params as { id: string };
      const existing = await prisma.carePassPlan.findUnique({ where: { id } });
      if (!existing) return reply.code(404).send({ error: "Plan not found" });

      const plan = await prisma.carePassPlan.update({
        where: { id },
        data: { active: false },
      });
      await prisma.auditLog.create({
        data: {
          actorId: req.userId!,
          action: "CARE_PASS_PLAN_DEACTIVATED",
          targetType: "CarePassPlan",
          targetId: plan.id,
        },
      });
      return { ok: true, plan };
    }
  );
}
