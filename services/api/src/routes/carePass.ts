import { FastifyInstance } from "fastify";
import { CarePassMemberSchema } from "@mydistrict/shared-types";
import { prisma } from "../utils/db";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { ensureDefaultCarePassPlans, getPlatformConfig } from "../utils/platformConfig";
import { notifyUser } from "../utils/notify";

export default async function carePassRoutes(app: FastifyInstance) {
  // Public: list active Care Pass plans from DB
  app.get("/plans", async () => {
    const [config, plans] = await Promise.all([
      getPlatformConfig(),
      ensureDefaultCarePassPlans(),
    ]);
    return {
      enabled: config.carePassEnabled,
      plans: plans.filter((p) => p.active),
    };
  });

  // Consumer: view my active Care Pass + saved hometown family members
  app.get("/me", { preHandler: [requireAuth] }, async (req) => {
    const config = await getPlatformConfig();
    const activePass = await prisma.userCarePass.findFirst({
      where: {
        userId: req.userId!,
        status: "ACTIVE",
        expiresAt: { gt: new Date() },
      },
      include: { plan: true },
      orderBy: { expiresAt: "desc" },
    });
    return {
      enabled: config.carePassEnabled,
      activePass,
    };
  });

  // Consumer: subscribe to a Super-Admin-configured Care Pass plan
  app.post("/subscribe", { preHandler: [requireAuth] }, async (req, reply) => {
    const config = await getPlatformConfig();
    if (!config.carePassEnabled) {
      return reply.code(403).send({ error: "Family Care Pass is currently paused by platform admin" });
    }
    const body = (req.body ?? {}) as { planId?: string; planCode?: string };
    const plan = body.planId
      ? await prisma.carePassPlan.findUnique({ where: { id: body.planId } })
      : body.planCode
        ? await prisma.carePassPlan.findUnique({ where: { code: body.planCode } })
        : null;

    if (!plan || !plan.active) {
      return reply.code(404).send({ error: "Selected Care Pass plan is not available" });
    }

    const startsAt = new Date();
    const expiresAt = new Date(startsAt.getTime() + plan.durationDays * 86_400_000);

    // Expire any older active pass cleanly
    await prisma.userCarePass.updateMany({
      where: { userId: req.userId!, status: "ACTIVE" },
      data: { status: "EXPIRED" },
    });

    const pass = await prisma.userCarePass.create({
      data: {
        userId: req.userId!,
        planId: plan.id,
        planSnapshot: {
          code: plan.code,
          name: plan.name,
          prioritySlaMinutes: plan.prioritySlaMinutes,
          warrantyDays: plan.warrantyDays,
          freeInspections: plan.freeInspections,
          zeroConvenienceFee: plan.zeroConvenienceFee,
        },
        status: "ACTIVE",
        pricePaid: plan.price,
        startsAt,
        expiresAt,
        freeInspectionsLeft: plan.freeInspections,
      },
      include: { plan: true },
    });

    await notifyUser(req.userId!, {
      title: `👑 ${plan.name} Activated!`,
      body: `You now have ${plan.prioritySlaMinutes}-min priority SLA & ${plan.warrantyDays}-day warranty until ${expiresAt.toLocaleDateString()}.`,
      payload: { type: "care_pass_activated", passId: pass.id },
      channels: ["IN_APP", "PUSH"],
    });

    return reply.code(201).send({ pass });
  });

  // Consumer: save/update hometown family members on active Care Pass
  app.patch(
    "/members",
    { preHandler: [requireAuth, validate(CarePassMemberSchema)] },
    async (req, reply) => {
      const { members } = req.body as { members: unknown[] };
      const activePass = await prisma.userCarePass.findFirst({
        where: { userId: req.userId!, status: "ACTIVE", expiresAt: { gt: new Date() } },
        orderBy: { expiresAt: "desc" },
      });
      if (!activePass) {
        return reply.code(404).send({ error: "Activate a Family Care Pass first to save family profiles" });
      }
      const updated = await prisma.userCarePass.update({
        where: { id: activePass.id },
        data: { coveredMembers: members as never },
      });
      return { ok: true, pass: updated };
    }
  );
}
