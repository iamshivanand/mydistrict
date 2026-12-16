import { FastifyInstance } from "fastify";
import { prisma } from "../utils/db";
import { requireAuth } from "../middleware/auth";

export default async function subscriptionRoutes(app: FastifyInstance) {
  // Public: list active subscription plans (by providerId or all in district)
  app.get("/plans", async (req) => {
    const { providerId, districtId } = (req.query ?? {}) as { providerId?: string; districtId?: string };
    const plans = await prisma.subscriptionPlan.findMany({
      where: {
        active: true,
        ...(providerId ? { providerId } : {}),
        provider: {
          verificationStatus: "APPROVED",
          ...(districtId ? { districtId } : {}),
        },
      },
      include: {
        provider: {
          select: {
            id: true,
            userId: true,
            displayName: true,
            skillCardNumber: true,
            districtId: true,
          },
        },
        service: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return { plans };
  });

  // Provider: create a recurring subscription plan (e.g. Monthly Tiffin, Weekly Wash)
  app.post("/plans", { preHandler: [requireAuth] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(400).send({ error: "Complete provider onboarding first" });

    const body = (req.body ?? {}) as {
      title?: string;
      description?: string;
      cadence?: "DAILY" | "WEEKDAYS" | "WEEKLY" | "MONTHLY";
      price?: number;
      mealType?: string;
      serviceId?: string;
    };
    const title = body.title?.trim();
    const price = Number(body.price);
    if (!title || title.length < 3) return reply.code(400).send({ error: "Plan title required (min 3 chars)" });
    if (!Number.isFinite(price) || price <= 0) return reply.code(400).send({ error: "Valid positive price required" });

    const cadence = ["DAILY", "WEEKDAYS", "WEEKLY", "MONTHLY"].includes(body.cadence ?? "")
      ? (body.cadence as "DAILY" | "WEEKDAYS" | "WEEKLY" | "MONTHLY")
      : "MONTHLY";

    const plan = await prisma.subscriptionPlan.create({
      data: {
        providerId: profile.id,
        serviceId: body.serviceId || undefined,
        title: title.slice(0, 100),
        description: body.description?.trim().slice(0, 300),
        cadence,
        price: Math.round(price),
        mealType: body.mealType?.trim().slice(0, 40),
      },
    });
    return reply.code(201).send({ plan });
  });

  // Provider: deactivate own plan
  app.delete("/plans/:id", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(403).send({ error: "Not a provider" });
    const plan = await prisma.subscriptionPlan.findUnique({ where: { id } });
    if (!plan || plan.providerId !== profile.id) return reply.code(404).send({ error: "Plan not found" });
    await prisma.subscriptionPlan.update({ where: { id }, data: { active: false } });
    return { ok: true };
  });

  // Consumer: subscribe to a plan
  app.post("/", { preHandler: [requireAuth] }, async (req, reply) => {
    const body = (req.body ?? {}) as {
      planId?: string;
      addressText?: string;
      startDate?: string;
      whatsappOptIn?: boolean;
      notes?: string;
    };
    if (!body.planId || !body.addressText?.trim()) {
      return reply.code(400).send({ error: "planId and addressText are required" });
    }
    const plan = await prisma.subscriptionPlan.findUnique({
      where: { id: body.planId },
      include: { provider: true },
    });
    if (!plan || !plan.active || plan.provider.verificationStatus !== "APPROVED") {
      return reply.code(404).send({ error: "Subscription plan not available" });
    }
    if (plan.provider.userId === req.userId) {
      return reply.code(400).send({ error: "Cannot subscribe to your own plan" });
    }

    const subscription = await prisma.serviceSubscription.create({
      data: {
        planId: plan.id,
        consumerId: req.userId!,
        providerId: plan.provider.userId,
        districtId: plan.provider.districtId,
        addressText: body.addressText.trim().slice(0, 300),
        startDate: body.startDate ? new Date(body.startDate) : new Date(),
        whatsappOptIn: body.whatsappOptIn ?? true,
        notes: body.notes?.trim().slice(0, 200),
      },
      include: { plan: true },
    });

    await prisma.notification.create({
      data: {
        userId: plan.provider.userId,
        channel: "IN_APP",
        title: "New Subscription",
        body: `New subscriber for ${plan.title} (₹${plan.price}/${plan.cadence}).`,
        payload: { subscriptionId: subscription.id },
      },
    });

    return reply.code(201).send({ subscription });
  });

  // Consumer or Provider: list my subscriptions
  app.get("/mine", { preHandler: [requireAuth] }, async (req) => {
    const { as } = (req.query ?? {}) as { as?: string };
    const where = as === "provider" ? { providerId: req.userId! } : { consumerId: req.userId! };
    const subscriptions = await prisma.serviceSubscription.findMany({
      where,
      include: {
        plan: true,
        consumer: { select: { id: true, name: true, phone: true } },
        provider: {
          select: {
            id: true,
            name: true,
            providerProfile: { select: { id: true, displayName: true, skillCardNumber: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return { subscriptions };
  });

  // Pause, resume, or cancel subscription
  app.patch("/:id/status", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { status, pausedUntil } = (req.body ?? {}) as { status?: string; pausedUntil?: string };
    if (!status || !["ACTIVE", "PAUSED", "CANCELLED"].includes(status)) {
      return reply.code(400).send({ error: "Invalid subscription status" });
    }
    const sub = await prisma.serviceSubscription.findUnique({ where: { id } });
    if (!sub) return reply.code(404).send({ error: "Subscription not found" });
    if (sub.consumerId !== req.userId && sub.providerId !== req.userId) {
      return reply.code(403).send({ error: "Forbidden" });
    }
    const updated = await prisma.serviceSubscription.update({
      where: { id },
      data: {
        status: status as "ACTIVE" | "PAUSED" | "CANCELLED",
        pausedUntil: status === "PAUSED" && pausedUntil ? new Date(pausedUntil) : null,
      },
    });
    return { subscription: updated };
  });
}
