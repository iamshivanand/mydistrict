import { FastifyInstance } from "fastify";
import { prisma } from "../utils/db";
import { requireAdmin, requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { CreateCouponSchema, ValidateCouponSchema } from "@mydistrict/shared-types";

export function computeCouponDiscount(
  coupon: { discountPct: number; flatOff: number; maxDiscount: number | null },
  orderAmount: number
): number {
  let discount = coupon.flatOff > 0 ? coupon.flatOff : Math.round((orderAmount * coupon.discountPct) / 100);
  if (coupon.maxDiscount != null && coupon.maxDiscount > 0) {
    discount = Math.min(discount, coupon.maxDiscount);
  }
  return Math.max(0, Math.min(orderAmount, discount));
}

export default async function couponRoutes(app: FastifyInstance) {
  // Public/Consumer: validate a coupon against an order amount
  app.post("/validate", { preHandler: [requireAuth, validate(ValidateCouponSchema)] }, async (req, reply) => {
    const { code, orderAmount, districtId, categoryId } = req.body as {
      code: string;
      orderAmount: number;
      districtId?: string;
      categoryId?: string;
    };
    const coupon = await prisma.coupon.findUnique({ where: { code: code.trim().toUpperCase() } });
    if (!coupon || !coupon.active) {
      return reply.code(404).send({ error: "Invalid or inactive coupon code" });
    }
    if (coupon.expiresAt && coupon.expiresAt < new Date()) {
      return reply.code(400).send({ error: "This coupon has expired" });
    }
    if (coupon.usedCount >= coupon.maxUses) {
      return reply.code(400).send({ error: "Coupon usage limit reached" });
    }
    if (orderAmount < coupon.minOrder) {
      return reply.code(400).send({ error: `Minimum order ₹${coupon.minOrder} required for ${coupon.code}` });
    }
    if (coupon.districtId && districtId && coupon.districtId !== districtId) {
      return reply.code(400).send({ error: "Coupon not valid in this district" });
    }
    if (coupon.categoryId && categoryId && coupon.categoryId !== categoryId) {
      return reply.code(400).send({ error: "Coupon not valid for this category" });
    }
    const discountAmount = computeCouponDiscount(coupon, orderAmount);
    return {
      ok: true,
      coupon: {
        id: coupon.id,
        code: coupon.code,
        description: coupon.description,
        discountAmount,
      },
    };
  });

  // Consumer: view wallet balance, referral code, and ledger
  app.get("/wallet", { preHandler: [requireAuth] }, async (req) => {
    const [user, entries] = await Promise.all([
      prisma.user.findUnique({
        where: { id: req.userId! },
        select: { id: true, walletBalance: true, referralCode: true, referredById: true },
      }),
      prisma.walletLedger.findMany({
        where: { userId: req.userId! },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
    ]);
    return {
      walletBalance: user?.walletBalance ?? 0,
      referralCode: user?.referralCode ?? null,
      referredById: user?.referredById ?? null,
      entries,
    };
  });

  // Consumer: claim a friend's referral code (before first completed booking)
  app.post("/apply-referral", { preHandler: [requireAuth] }, async (req, reply) => {
    const code = typeof (req.body as { code?: unknown })?.code === "string"
      ? (req.body as { code: string }).code.trim().toUpperCase()
      : "";
    if (!code) return reply.code(400).send({ error: "Referral code required" });

    const me = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!me) return reply.code(404).send({ error: "User not found" });
    if (me.referredById) return reply.code(400).send({ error: "Referral code already applied" });
    if (me.referralCode === code) return reply.code(400).send({ error: "Cannot apply your own referral code" });

    const referrer = await prisma.user.findFirst({ where: { referralCode: code } });
    if (!referrer) return reply.code(404).send({ error: "Invalid referral code" });

    await prisma.user.update({
      where: { id: me.id },
      data: { referredById: referrer.id },
    });
    return { ok: true, message: "Referral applied! You and your friend will each earn ₹100 credit after your first completed booking." };
  });

  // Admin: list all coupons
  app.get("/", { preHandler: [...requireAdmin] }, async () => {
    const coupons = await prisma.coupon.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
    return { coupons };
  });

  // Admin: create coupon
  app.post("/", { preHandler: [...requireAdmin, validate(CreateCouponSchema)] }, async (req, reply) => {
    const d = req.body as {
      code: string;
      description?: string;
      discountPct: number;
      flatOff: number;
      minOrder: number;
      maxDiscount?: number;
      maxUses: number;
      districtId?: string;
      categoryId?: string;
      expiresAt?: string;
    };
    const existing = await prisma.coupon.findUnique({ where: { code: d.code } });
    if (existing) return reply.code(409).send({ error: `Coupon ${d.code} already exists` });

    const coupon = await prisma.coupon.create({
      data: {
        code: d.code,
        description: d.description ?? null,
        discountPct: d.discountPct,
        flatOff: d.flatOff,
        minOrder: d.minOrder,
        maxDiscount: d.maxDiscount ?? null,
        maxUses: d.maxUses,
        districtId: d.districtId || null,
        categoryId: d.categoryId || null,
        expiresAt: d.expiresAt ? new Date(d.expiresAt) : null,
      },
    });
    return reply.code(201).send({ coupon });
  });

  // Admin: toggle active/inactive
  app.patch("/:id", { preHandler: [...requireAdmin] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const active = Boolean((req.body as { active?: unknown })?.active);
    const coupon = await prisma.coupon.findUnique({ where: { id } });
    if (!coupon) return reply.code(404).send({ error: "Coupon not found" });
    const updated = await prisma.coupon.update({ where: { id }, data: { active } });
    return { coupon: updated };
  });
}
