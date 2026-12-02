import { Router } from "express";
import { prisma } from "../utils/db";
import { requireAuth, AuthRequest } from "../middleware/auth";

const r = Router();

r.get("/", requireAuth, async (req: AuthRequest, res) => {
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { userId: req.userId! },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.notification.count({
      where: { userId: req.userId!, readAt: null },
    }),
  ]);
  res.json({ notifications, unreadCount });
});

r.post("/read-all", requireAuth, async (req: AuthRequest, res) => {
  await prisma.notification.updateMany({
    where: { userId: req.userId!, readAt: null },
    data: { readAt: new Date() },
  });
  res.json({ ok: true });
});

r.patch("/:id/read", requireAuth, async (req: AuthRequest, res) => {
  await prisma.notification.updateMany({
    where: { id: req.params.id, userId: req.userId! },
    data: { readAt: new Date() },
  });
  res.json({ ok: true });
});

export default r;
