import { FastifyInstance } from "fastify";
import { CreateGroupPoolSchema } from "@mydistrict/shared-types";
import { prisma } from "../utils/db";
import { requireAdmin, requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { getPlatformConfig } from "../utils/platformConfig";
import { notifyUser } from "../utils/notify";

export default async function groupPoolRoutes(app: FastifyInstance) {
  // List open/unlocked Mohalla Group Pools
  app.get("/", async (req) => {
    const config = await getPlatformConfig();
    const q = (req.query ?? {}) as Record<string, string | undefined>;
    const pools = await prisma.groupBookingPool.findMany({
      where: {
        status: { in: ["OPEN", "UNLOCKED"] },
        ...(q.districtId ? { districtId: q.districtId } : {}),
        ...(q.categoryId ? { categoryId: q.categoryId } : {}),
        ...(q.pincode ? { pincode: q.pincode.trim() } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return {
      enabled: config.groupPoolsEnabled,
      pools: pools.map((p) => ({
        ...p,
        joinedCount: p.memberUserIds.length,
        spotsLeft: Math.max(0, p.minHomes - p.memberUserIds.length),
      })),
    };
  });

  // Create a Mohalla Group Pool
  app.post(
    "/",
    { preHandler: [requireAuth, validate(CreateGroupPoolSchema)] },
    async (req, reply) => {
      const config = await getPlatformConfig();
      if (!config.groupPoolsEnabled) {
        return reply.code(403).send({ error: "Mohalla group pools are currently paused" });
      }
      const { districtId, categoryId, pincode, targetDate } = req.body as {
        districtId: string;
        categoryId: string;
        pincode: string;
        targetDate: string;
      };
      const pool = await prisma.groupBookingPool.create({
        data: {
          creatorId: req.userId!,
          districtId,
          categoryId,
          pincode,
          targetDate,
          minHomes: config.groupPoolMinHomes,
          discountPct: config.maxGroupDiscountPct,
          memberUserIds: [req.userId!],
          status: "OPEN",
        },
      });
      return reply.code(201).send({
        pool: {
          ...pool,
          joinedCount: 1,
          spotsLeft: Math.max(0, pool.minHomes - 1),
        },
      });
    }
  );

  // Join a Mohalla Group Pool
  app.post("/:id/join", { preHandler: [requireAuth] }, async (req, reply) => {
    const config = await getPlatformConfig();
    if (!config.groupPoolsEnabled) {
      return reply.code(403).send({ error: "Mohalla group pools are currently paused" });
    }
    const { id } = req.params as { id: string };
    const pool = await prisma.groupBookingPool.findUnique({ where: { id } });
    if (!pool || pool.status === "EXPIRED") {
      return reply.code(404).send({ error: "Group pool not found or expired" });
    }
    if (pool.memberUserIds.includes(req.userId!)) {
      return {
        pool: {
          ...pool,
          joinedCount: pool.memberUserIds.length,
          spotsLeft: Math.max(0, pool.minHomes - pool.memberUserIds.length),
        },
      };
    }

    const nextMembers = [...pool.memberUserIds, req.userId!];
    const unlocked = nextMembers.length >= pool.minHomes;
    const updated = await prisma.groupBookingPool.update({
      where: { id },
      data: {
        memberUserIds: nextMembers,
        status: unlocked ? "UNLOCKED" : "OPEN",
      },
    });

    if (unlocked && pool.status !== "UNLOCKED") {
      await Promise.all(
        nextMembers.map((uid) =>
          notifyUser(uid, {
            title: `🏘️ Mohalla Group ${updated.discountPct}% OFF Unlocked!`,
            body: `${nextMembers.length} homes in ${updated.pincode} joined for ${updated.targetDate}. Your ${updated.discountPct}% group discount is ready!`,
            payload: { type: "group_pool_unlocked", poolId: updated.id },
            channels: ["IN_APP", "PUSH"],
          })
        )
      );
    }

    return {
      pool: {
        ...updated,
        joinedCount: nextMembers.length,
        spotsLeft: Math.max(0, updated.minHomes - nextMembers.length),
      },
    };
  });

  // Admin: close/expire a group pool
  app.delete("/:id", { preHandler: [...requireAdmin] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const existing = await prisma.groupBookingPool.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ error: "Group pool not found" });
    const updated = await prisma.groupBookingPool.update({
      where: { id },
      data: { status: "EXPIRED" },
    });
    return { ok: true, pool: updated };
  });
}
