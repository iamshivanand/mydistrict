import { FastifyInstance } from "fastify";
import { prisma } from "../utils/db";
import { requireAuth } from "../middleware/auth";

export interface FlyerItem {
  name: string;
  price: string;
  note?: string;
}

export default async function flyerRoutes(app: FastifyInstance) {
  // Public: list flyers/menus for a provider
  app.get("/", async (req) => {
    const { providerId } = (req.query ?? {}) as { providerId?: string };
    const flyers = await prisma.providerFlyer.findMany({
      where: {
        ...(providerId ? { providerId } : {}),
        provider: { verificationStatus: "APPROVED" },
      },
      include: {
        provider: {
          select: {
            id: true,
            displayName: true,
            skillCardNumber: true,
            district: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return { flyers };
  });

  // Provider: list own flyers
  app.get("/mine", { preHandler: [requireAuth] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(400).send({ error: "Complete provider onboarding first" });
    const flyers = await prisma.providerFlyer.findMany({
      where: { providerId: profile.id },
      orderBy: { createdAt: "desc" },
    });
    return { flyers };
  });

  // Provider: create co-branded pamphlet / menu / brochure
  app.post("/", { preHandler: [requireAuth] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(400).send({ error: "Complete provider onboarding first" });

    const body = (req.body ?? {}) as {
      templateType?: string;
      title?: string;
      subtitle?: string;
      items?: FlyerItem[];
      accentColor?: string;
      whatsappText?: string;
    };
    const title = body.title?.trim();
    if (!title || title.length < 3) return reply.code(400).send({ error: "Flyer title required" });

    const items = Array.isArray(body.items)
      ? body.items
          .filter((i) => i && typeof i.name === "string" && i.name.trim())
          .slice(0, 12)
          .map((i) => ({
            name: String(i.name).trim().slice(0, 80),
            price: String(i.price ?? "").trim().slice(0, 30),
            ...(i.note ? { note: String(i.note).trim().slice(0, 80) } : {}),
          }))
      : [];

    const flyer = await prisma.providerFlyer.create({
      data: {
        providerId: profile.id,
        templateType: ["TIFFIN_MENU", "RATE_CARD", "FESTIVAL_OFFER", "SHOP_PAMPHLET"].includes(
          body.templateType ?? ""
        )
          ? body.templateType!
          : "TIFFIN_MENU",
        title: title.slice(0, 100),
        subtitle: body.subtitle?.trim().slice(0, 160),
        items,
        accentColor: /^#[0-9a-fA-F]{6}$/.test(body.accentColor ?? "") ? body.accentColor! : "#1e3a8a",
        whatsappText: body.whatsappText?.trim().slice(0, 500),
      },
    });
    return reply.code(201).send({ flyer });
  });

  // Track share & return co-branded WhatsApp share text (always embeds MyDistrict attribution)
  app.post("/:id/share", async (req, reply) => {
    const { id } = req.params as { id: string };
    const { origin } = (req.body ?? {}) as { origin?: string };
    const flyer = await prisma.providerFlyer.findUnique({
      where: { id },
      include: {
        provider: {
          select: {
            id: true,
            displayName: true,
            skillCardNumber: true,
            district: { select: { name: true } },
          },
        },
      },
    });
    if (!flyer) return reply.code(404).send({ error: "Flyer not found" });

    const updated = await prisma.providerFlyer.update({
      where: { id },
      data: { shareCount: { increment: 1 } },
    });

    const cardCode = flyer.provider.skillCardNumber || `MD-PRO-${flyer.provider.id.slice(-6).toUpperCase()}`;
    const baseOrigin = origin || process.env.PUBLIC_WEB_URL || "https://mydistrict.in";
    const cardUrl = `${baseOrigin}/card/${cardCode}?utm_source=flyer`;
    const items = Array.isArray(flyer.items) ? (flyer.items as unknown as FlyerItem[]) : [];
    const menuLines = items.map((it) => `• ${it.name}${it.price ? ` — ${it.price}` : ""}`).join("\n");

    const coBrandedText = [
      `*${flyer.title}* — _${flyer.provider.displayName}_ (${flyer.provider.district?.name ?? "Local"})`,
      flyer.subtitle ? flyer.subtitle : null,
      menuLines || null,
      flyer.whatsappText || null,
      "",
      `✅ *Verified on MyDistrict*`,
      `📲 Book / View Skill Card: ${cardUrl}`,
    ]
      .filter((x) => x !== null && x !== "")
      .join("\n");

    return {
      ok: true,
      shareCount: updated.shareCount,
      coBrandedText,
      whatsappUrl: `https://wa.me/?text=${encodeURIComponent(coBrandedText)}`,
    };
  });

  // Provider: delete own flyer
  app.delete("/:id", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(403).send({ error: "Not a provider" });
    const flyer = await prisma.providerFlyer.findUnique({ where: { id } });
    if (!flyer || flyer.providerId !== profile.id) return reply.code(404).send({ error: "Flyer not found" });
    await prisma.providerFlyer.delete({ where: { id } });
    return { ok: true };
  });
}
