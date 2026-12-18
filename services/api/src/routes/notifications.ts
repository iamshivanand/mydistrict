import { FastifyInstance } from "fastify";
import { prisma } from "../utils/db";
import { requireAuth } from "../middleware/auth";
import { buildPaginationMeta, parsePageParams } from "../utils/pagination";
import { notifyUser } from "../utils/notify";

export default async function notificationRoutes(app: FastifyInstance) {
  app.get("/push-status", { preHandler: [requireAuth] }, async (req) => {
    const tokens = await prisma.devicePushToken.findMany({
      where: { userId: req.userId!, active: true },
      select: { id: true, platform: true, updatedAt: true },
    });
    return {
      registeredDevices: tokens.length,
      platforms: tokens.map((t) => t.platform),
      pushReady: tokens.length > 0,
    };
  });

  app.post("/test-push", { preHandler: [requireAuth] }, async (req) => {
    await notifyUser(req.userId!, {
      title: "🔔 MyDistrict Alert Check",
      body: "Real-time notifications & push alerts are active for your account.",
      payload: { type: "test_push" },
      channels: ["IN_APP", "PUSH"],
    });
    return { ok: true };
  });

  app.get("/", { preHandler: [requireAuth] }, async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { page, limit, skip } = parsePageParams(query, 20, 50);
    const where = { userId: req.userId! };
    const [notifications, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.notification.count({ where }),
      prisma.notification.count({
        where: { userId: req.userId!, readAt: null },
      }),
    ]);
    return {
      notifications,
      unreadCount,
      pagination: buildPaginationMeta(page, limit, total),
    };
  });

  app.post("/read-all", { preHandler: [requireAuth] }, async (req) => {
    await prisma.notification.updateMany({
      where: { userId: req.userId!, readAt: null },
      data: { readAt: new Date() },
    });
    return { ok: true };
  });

  app.patch("/:id/read", { preHandler: [requireAuth] }, async (req) => {
    const { id } = req.params as { id: string };
    await prisma.notification.updateMany({
      where: { id, userId: req.userId! },
      data: { readAt: new Date() },
    });
    return { ok: true };
  });
}
