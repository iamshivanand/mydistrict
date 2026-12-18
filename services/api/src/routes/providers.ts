import { FastifyInstance } from "fastify";
import { prisma } from "../utils/db";
import {
  AddProviderServiceSchema,
  CreateCredentialSchema,
  OnboardProviderSchema,
  ProviderGrowthSettingsSchema,
  UpdatePricingSchema,
  UpdateSkillCardSchema,
} from "@mydistrict/shared-types";
import { requireAuth } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { parseMultipartForm, publicFileUrl, kycFileUrl } from "../middleware/upload";
import { generateSkillCardNumber, recomputeProviderSkillTier } from "../utils/skillCard";
import { buildPaginationMeta, parsePageParams } from "../utils/pagination";
import { expandSearchTerms } from "../utils/hinglish";
import { verifyAccess } from "../utils/jwt";
import { getPlatformConfig } from "../utils/platformConfig";

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const PUBLIC_PROVIDER_SELECT = {
  id: true,
  userId: true,
  providerType: true,
  shopName: true,
  displayName: true,
  bio: true,
  districtId: true,
  pincodeCode: true,
  lat: true,
  lng: true,
  showLocation: true,
  avgRating: true,
  totalReviews: true,
  reliabilityScore: true,
  isAvailable: true,
  isEmergencyReady: true,
  workStartHour: true,
  workEndHour: true,
  coveredPincodes: true,
  featuredUntil: true,
  comboDiscountEnabled: true,
  comboDiscountPct: true,
  acceptsGroupBookings: true,
  groupDiscountPct: true,
  skillCardNumber: true,
  experienceYears: true,
  skillHeadline: true,
  skillTier: true,
  cardViews: true,
  cardShares: true,
  verificationStatus: true,
  createdAt: true,
  updatedAt: true,
  district: true,
  services: { where: { active: true }, include: { service: { include: { category: true } } } },
  subServices: { where: { active: true }, orderBy: { createdAt: "asc" }, select: { id: true, name: true, price: true, unit: true, description: true } },
  staff: { where: { active: true }, select: { id: true, userId: true, name: true, roleTitle: true, onLeave: true } },
  credentials: {
    where: { status: "APPROVED" },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      type: true,
      title: true,
      issuer: true,
      year: true,
      description: true,
      documentUrl: true,
      reviewedAt: true,
    },
  },
  user: { select: { id: true, name: true } },
} as const;

function sanitizePublicProvider<T extends { showLocation: boolean; lat: number | null; lng: number | null }>(p: T): T {
  return p.showLocation ? p : { ...p, lat: null, lng: null };
}

async function enrichProviderCards<
  T extends { userId: string; isAvailable: boolean; isEmergencyReady: boolean; showLocation: boolean; lat: number | null; lng: number | null }
>(list: T[]) {
  const userIds = list.map((p) => p.userId);
  const counts = userIds.length
    ? await prisma.booking.groupBy({
        by: ["providerId"],
        where: { providerId: { in: userIds }, status: "COMPLETED" },
        _count: { _all: true },
      })
    : [];
  const countMap = new Map(counts.map((c) => [c.providerId, c._count._all]));
  return list.map((p) => ({
    ...sanitizePublicProvider(p),
    completedJobsCount: countMap.get(p.userId) ?? 0,
    nextAvailableLabel: !p.isAvailable
      ? "Bookings Paused"
      : p.isEmergencyReady
        ? "⚡ 24×7 Express"
        : "⚡ Free Today",
  }));
}

export default async function providerRoutes(app: FastifyInstance) {
  app.get("/", async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { categoryId, serviceId, districtId, pincode, minRating, q, skillTier, urgent, sort, lat, lng, favoritesOnly } = query;
    const { page, limit, skip } = parsePageParams(query, 12, 50);

    let favoriteIds: string[] | undefined;
    if (favoritesOnly === "true") {
      const auth = req.headers.authorization;
      const tok = auth?.startsWith("Bearer ") ? auth.slice(7) : null;
      if (tok) {
        try {
          const payload = verifyAccess(tok);
          const favs = await prisma.favoriteProvider.findMany({
            where: { userId: payload.sub },
            select: { providerId: true },
          });
          favoriteIds = favs.map((f) => f.providerId);
        } catch {
          favoriteIds = [];
        }
      } else {
        favoriteIds = [];
      }
    }

    const searchTerms = expandSearchTerms(q);
    const where = {
      verificationStatus: "APPROVED" as const,
      ...(favoriteIds !== undefined ? { id: { in: favoriteIds } } : {}),
      ...(urgent === "true" ? { isEmergencyReady: true, isAvailable: true } : {}),
      ...(districtId ? { districtId } : {}),
      ...(pincode ? { OR: [{ pincodeCode: pincode }, { coveredPincodes: { has: pincode } }] } : {}),
      ...(minRating ? { avgRating: { gte: Number(minRating) } } : {}),
      ...(skillTier && ["BASIC", "WORK_VERIFIED", "CERTIFIED_PRO"].includes(skillTier)
        ? { skillTier: skillTier as never }
        : {}),
      ...(searchTerms.length > 0
        ? {
            OR: searchTerms.flatMap((term) => [
              { displayName: { contains: term, mode: "insensitive" as const } },
              { shopName: { contains: term, mode: "insensitive" as const } },
              { bio: { contains: term, mode: "insensitive" as const } },
              { skillHeadline: { contains: term, mode: "insensitive" as const } },
              { pincodeCode: { contains: term } },
              {
                services: {
                  some: {
                    active: true,
                    OR: [
                      { service: { name: { contains: term, mode: "insensitive" as const } } },
                      { service: { category: { name: { contains: term, mode: "insensitive" as const } } } },
                    ],
                  },
                },
              },
              { subServices: { some: { active: true, name: { contains: term, mode: "insensitive" as const } } } },
            ]),
          }
        : {}),
      ...(serviceId
        ? { services: { some: { serviceId, active: true } } }
        : categoryId
          ? { services: { some: { active: true, service: { categoryId } } } }
          : {}),
    };

    const orderBy =
      sort === "reviews"
        ? [{ totalReviews: "desc" as const }, { avgRating: "desc" as const }]
        : [{ avgRating: "desc" as const }, { totalReviews: "desc" as const }];

    const needsMemorySort = sort === "price_asc" || sort === "price_desc" || sort === "distance";

    if (needsMemorySort) {
      const allMatched = await prisma.providerProfile.findMany({
        where,
        select: PUBLIC_PROVIDER_SELECT,
        take: 120,
      });
      const userLat = lat ? Number(lat) : null;
      const userLng = lng ? Number(lng) : null;
      const minSvcPrice = (p: (typeof allMatched)[number]) =>
        p.services.length > 0 ? Math.min(...p.services.map((s) => s.price)) : 999_999;

      allMatched.sort((a, b) => {
        if (sort === "price_asc") return minSvcPrice(a) - minSvcPrice(b);
        if (sort === "price_desc") return minSvcPrice(b) - minSvcPrice(a);
        if (sort === "distance" && userLat != null && userLng != null && Number.isFinite(userLat) && Number.isFinite(userLng)) {
          const da = a.showLocation && a.lat != null && a.lng != null ? haversineKm(userLat, userLng, a.lat, a.lng) : 9999;
          const db = b.showLocation && b.lat != null && b.lng != null ? haversineKm(userLat, userLng, b.lat, b.lng) : 9999;
          return da - db;
        }
        return b.avgRating - a.avgRating;
      });

      const sliced = allMatched.slice(skip, skip + limit);
      if (q?.trim() || categoryId || pincode?.trim()) {
        void prisma.searchDemandLog.create({
          data: {
            districtId: districtId || null,
            pincode: pincode?.trim() || null,
            categoryId: categoryId || null,
            query: q?.trim().slice(0, 100) || null,
            resultCount: allMatched.length,
            source: req.headers["x-client-source"] === "mobile" ? "MOBILE" : "WEB",
          },
        }).catch(() => {});
      }
      return {
        providers: await enrichProviderCards(sliced),
        pagination: buildPaginationMeta(page, limit, allMatched.length),
      };
    }

    const [providers, total] = await Promise.all([
      prisma.providerProfile.findMany({
        where,
        select: PUBLIC_PROVIDER_SELECT,
        skip,
        take: limit,
        orderBy,
      }),
      prisma.providerProfile.count({ where }),
    ]);
    if (q?.trim() || categoryId || pincode?.trim()) {
      void prisma.searchDemandLog.create({
        data: {
          districtId: districtId || null,
          pincode: pincode?.trim() || null,
          categoryId: categoryId || null,
          query: q?.trim().slice(0, 100) || null,
          resultCount: total,
          source: req.headers["x-client-source"] === "mobile" ? "MOBILE" : "WEB",
        },
      }).catch(() => {});
    }
    return {
      providers: await enrichProviderCards(providers),
      pagination: buildPaginationMeta(page, limit, total),
    };
  });

  // Favorites endpoints
  app.get("/favorites", { preHandler: [requireAuth] }, async (req) => {
    const favs = await prisma.favoriteProvider.findMany({
      where: { userId: req.userId! },
      select: { providerId: true },
    });
    return { favoriteIds: favs.map((f) => f.providerId) };
  });

  app.post("/:id/favorite", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const exists = await prisma.providerProfile.findUnique({ where: { id }, select: { id: true } });
    if (!exists) return reply.code(404).send({ error: "Provider not found" });
    await prisma.favoriteProvider.upsert({
      where: { userId_providerId: { userId: req.userId!, providerId: id } },
      update: {},
      create: { userId: req.userId!, providerId: id },
    });
    return { ok: true, favorited: true };
  });

  app.delete("/:id/favorite", { preHandler: [requireAuth] }, async (req) => {
    const { id } = req.params as { id: string };
    await prisma.favoriteProvider.deleteMany({
      where: { userId: req.userId!, providerId: id },
    });
    return { ok: true, favorited: false };
  });

  app.get("/card/:cardNumber", async (req, reply) => {
    const { cardNumber } = req.params as { cardNumber: string };
    const p = await prisma.providerProfile.findFirst({
      where: {
        verificationStatus: "APPROVED",
        OR: [{ skillCardNumber: cardNumber.toUpperCase() }, { id: cardNumber }],
      },
      select: PUBLIC_PROVIDER_SELECT,
    });
    if (!p) return reply.code(404).send({ error: "Skill Card not found" });
    const reviews = await prisma.review.findMany({
      where: { providerId: p.userId },
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    return { provider: sanitizePublicProvider(p), reviews };
  });

  app.post("/card/:cardNumber/track", async (req, reply) => {
    const { cardNumber } = req.params as { cardNumber: string };
    const { event } = (req.body ?? {}) as { event?: string };
    if (event !== "view" && event !== "share") {
      return reply.code(400).send({ error: "event must be 'view' or 'share'" });
    }
    const p = await prisma.providerProfile.findFirst({
      where: {
        verificationStatus: "APPROVED",
        OR: [{ skillCardNumber: cardNumber.toUpperCase() }, { id: cardNumber }],
      },
      select: { id: true },
    });
    if (!p) return reply.code(404).send({ error: "Skill Card not found" });
    const updated = await prisma.providerProfile.update({
      where: { id: p.id },
      data: event === "view" ? { cardViews: { increment: 1 } } : { cardShares: { increment: 1 } },
      select: { cardViews: true, cardShares: true },
    });
    return { ok: true, ...updated };
  });

  // Provider: manage custom sub-services / add-on rate card items
  app.put("/me/sub-services", { preHandler: [requireAuth] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(400).send({ error: "Complete provider onboarding first" });
    const { items } = (req.body ?? {}) as {
      items?: Array<{ name?: string; price?: number; unit?: string; description?: string }>;
    };
    if (!Array.isArray(items)) return reply.code(400).send({ error: "items array required" });

    const clean = items
      .filter((i) => i && typeof i.name === "string" && i.name.trim())
      .slice(0, 20)
      .map((i) => ({
        providerId: profile.id,
        name: i.name!.trim().slice(0, 80),
        price: Math.max(0, Math.round(Number(i.price ?? 0))),
        unit: (i.unit ?? "item").trim().slice(0, 20) || "item",
        description: i.description?.trim().slice(0, 160),
      }));

    await prisma.$transaction([
      prisma.providerSubService.deleteMany({ where: { providerId: profile.id } }),
      ...(clean.length ? [prisma.providerSubService.createMany({ data: clean })] : []),
    ]);
    const subServices = await prisma.providerSubService.findMany({
      where: { providerId: profile.id, active: true },
      orderBy: { createdAt: "asc" },
    });
    return { subServices };
  });

  app.get("/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const p = await prisma.providerProfile.findUnique({
      where: { id },
      select: PUBLIC_PROVIDER_SELECT,
    });
    if (!p || p.verificationStatus !== "APPROVED") return reply.code(404).send({ error: "Provider not found" });
    const serviceIds = p.services.map((s) => s.serviceId);
    const [reviews, totalReviews, areaAvailableProsCount] = await Promise.all([
      prisma.review.findMany({
        where: { providerId: p.userId },
        include: { consumer: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.review.count({ where: { providerId: p.userId } }),
      prisma.providerProfile.count({
        where: {
          districtId: p.districtId,
          verificationStatus: "APPROVED",
          isAvailable: true,
          user: { status: "ACTIVE" },
          ...(serviceIds.length > 0 ? { services: { some: { serviceId: { in: serviceIds }, active: true } } } : {}),
        },
      }),
    ]);
    return {
      provider: sanitizePublicProvider(p),
      areaAvailableProsCount,
      reviews,
      reviewsPagination: buildPaginationMeta(1, 10, totalReviews),
    };
  });

  app.get("/:id/reviews", async (req, reply) => {
    const { id } = req.params as { id: string };
    const { page, limit, skip } = parsePageParams(req.query as Record<string, string | undefined>, 10, 50);
    const p = await prisma.providerProfile.findUnique({
      where: { id },
      select: { userId: true, verificationStatus: true },
    });
    if (!p || p.verificationStatus !== "APPROVED") return reply.code(404).send({ error: "Provider not found" });
    const [reviews, total] = await Promise.all([
      prisma.review.findMany({
        where: { providerId: p.userId },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.review.count({ where: { providerId: p.userId } }),
    ]);
    return { reviews, pagination: buildPaginationMeta(page, limit, total) };
  });

  app.post("/onboard", { preHandler: [requireAuth] }, async (req, reply) => {
    const { fields, files } = await parseMultipartForm(req, "public");
    const parsed = OnboardProviderSchema.safeParse({
      ...fields,
      lat: fields.lat ? Number(fields.lat) : undefined,
      lng: fields.lng ? Number(fields.lng) : undefined,
      showLocation: fields.showLocation === "true" || (fields.showLocation as unknown) === true,
      serviceIds: Array.isArray(fields.serviceIds)
        ? fields.serviceIds
        : fields.serviceIds
          ? [fields.serviceIds]
          : [],
      consentAccepted: fields.consentAccepted === "true" || (fields.consentAccepted as unknown) === true,
    });
    if (!parsed.success) return reply.code(400).send({ error: "Validation failed", details: parsed.error.flatten() });
    const d = parsed.data;
    const firstKyc = (k?: { filename: string }[]) => (k?.[0] ? kycFileUrl(k[0].filename) : undefined);

    const district = await prisma.district.findUnique({ where: { id: d.districtId } });
    if (!district) return reply.code(400).send({ error: "Invalid district" });
    const pin = await prisma.pincode.findUnique({ where: { code: d.pincode } });

    const existing = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    const services = await prisma.service.findMany({ where: { id: { in: d.serviceIds }, active: true }, include: { category: true } });
    if (services.length !== d.serviceIds.length) return reply.code(400).send({ error: "One or more services invalid" });
    for (const s of services) {
      if (s.category.requiresCertificate && !(files.certificates?.length)) {
        return reply.code(400).send({ error: `Certificate required for ${s.name}` });
      }
    }

    const data = {
      providerType: d.providerType,
      shopName: d.shopName,
      displayName: d.displayName,
      bio: d.bio,
      addressLine: d.addressLine,
      pincodeId: pin?.id,
      pincodeCode: d.pincode,
      districtId: d.districtId,
      lat: d.lat,
      lng: d.lng,
      showLocation: d.showLocation,
      idType: d.idType,
      idNumber: d.idNumber,
      bankUpiId: d.bankUpiId,
      ...(firstKyc(files.idFront) ? { idFrontUrl: firstKyc(files.idFront) } : {}),
      ...(firstKyc(files.idBack) ? { idBackUrl: firstKyc(files.idBack) } : {}),
      ...(firstKyc(files.addressProof) ? { addressProofUrl: firstKyc(files.addressProof) } : {}),
      ...(firstKyc(files.selfie) ? { selfieUrl: firstKyc(files.selfie) } : {}),
      ...(files.certificates?.length ? { certificateUrls: files.certificates.map((f) => kycFileUrl(f.filename)) } : {}),
      verificationStatus: "PENDING" as const,
      rejectionReason: null,
    };

    const profile = existing
      ? await prisma.providerProfile.update({ where: { userId: req.userId! }, data })
      : await prisma.providerProfile.create({ data: { ...data, userId: req.userId! } });

    for (const s of services) {
      await prisma.providerService.upsert({
        where: { providerId_serviceId: { providerId: profile.id, serviceId: s.id } },
        update: { active: true },
        create: { providerId: profile.id, serviceId: s.id, price: s.basePrice },
      });
    }
    await prisma.user.updateMany({
      where: { id: req.userId!, role: "CONSUMER" },
      data: { role: "PROVIDER" },
    });
    return reply.code(201).send({ profile, message: "Submitted for admin review" });
  });

  app.get("/me/status", { preHandler: [requireAuth] }, async (req) => {
    const p = await prisma.providerProfile.findUnique({
      where: { userId: req.userId! },
      include: {
        district: true,
        services: { include: { service: { include: { category: true } } } },
        subServices: { where: { active: true }, orderBy: { createdAt: "asc" } },
        leaves: { orderBy: { date: "asc" } },
        credentials: { orderBy: { createdAt: "desc" } },
        staff: { orderBy: { createdAt: "desc" } },
      },
    });
    return { profile: p };
  });

  app.put("/me/skill-card", { preHandler: [requireAuth, validate(UpdateSkillCardSchema)] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });
    const { skillHeadline, experienceYears } = req.body as {
      skillHeadline?: string;
      experienceYears?: number;
    };
    const updated = await prisma.providerProfile.update({
      where: { id: profile.id },
      data: {
        ...(skillHeadline !== undefined ? { skillHeadline } : {}),
        ...(experienceYears !== undefined ? { experienceYears } : {}),
        ...(profile.skillCardNumber ? {} : { skillCardNumber: generateSkillCardNumber(profile.id) }),
      },
    });
    return { profile: updated };
  });

  app.post("/me/credentials", { preHandler: [requireAuth] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });

    const { fields, files } = await parseMultipartForm(req, "public");
    const parsed = CreateCredentialSchema.safeParse(fields);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.issues[0]?.message ?? "Invalid credential" });
    }
    const { type, title, issuer, year, description } = parsed.data;
    const docFile = files.document?.[0];
    const documentUrl = docFile ? publicFileUrl(docFile.filename) : null;

    const credential = await prisma.providerCredential.create({
      data: {
        providerId: profile.id,
        type,
        title,
        issuer: issuer ?? null,
        year: year ?? null,
        description: description ?? null,
        documentUrl,
      },
    });
    if (!profile.skillCardNumber) {
      await prisma.providerProfile.update({
        where: { id: profile.id },
        data: { skillCardNumber: generateSkillCardNumber(profile.id) },
      });
    }
    return reply.code(201).send({ credential });
  });

  app.delete("/me/credentials/:id", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });
    await prisma.providerCredential.deleteMany({
      where: { id, providerId: profile.id },
    });
    const skillTier = await recomputeProviderSkillTier(profile.id);
    return { ok: true, skillTier };
  });

  app.put("/me/availability", { preHandler: [requireAuth] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });
    const body = (req.body ?? {}) as {
      isAvailable?: boolean;
      isEmergencyReady?: boolean;
      workStartHour?: number;
      workEndHour?: number;
    };
    const isAvailable = body.isAvailable !== undefined ? Boolean(body.isAvailable) : profile.isAvailable;
    const isEmergencyReady =
      body.isEmergencyReady !== undefined ? Boolean(body.isEmergencyReady) : profile.isEmergencyReady;
    const workStartHour =
      typeof body.workStartHour === "number"
        ? Math.max(0, Math.min(22, Math.floor(body.workStartHour)))
        : profile.workStartHour;
    const workEndHour =
      typeof body.workEndHour === "number"
        ? Math.max(workStartHour + 1, Math.min(23, Math.floor(body.workEndHour)))
        : profile.workEndHour;
    const updated = await prisma.providerProfile.update({
      where: { id: profile.id },
      data: {
        isAvailable,
        isEmergencyReady,
        workStartHour,
        workEndHour,
        ...(isAvailable ? { consecutiveMissedSla: 0 } : {}),
      },
    });
    return { profile: updated };
  });

  app.get("/me/credits", { preHandler: [requireAuth] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });
    const ledger = await prisma.providerCreditLedger.findMany({
      where: { providerProfileId: profile.id },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    return {
      creditBalance: profile.creditBalance,
      reliabilityScore: profile.reliabilityScore,
      consecutiveMissedSla: profile.consecutiveMissedSla,
      ledger,
    };
  });

  app.post("/me/credits/topup", { preHandler: [requireAuth] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });
    const rawAmount = Number((req.body as { amount?: unknown })?.amount ?? 0);
    const amount = Math.round(rawAmount);
    if (!Number.isFinite(amount) || amount < 100 || amount > 25000) {
      return reply.code(400).send({ error: "Top-up amount must be between ₹100 and ₹25,000" });
    }
    const [updated, entry] = await prisma.$transaction([
      prisma.providerProfile.update({
        where: { id: profile.id },
        data: { creditBalance: { increment: amount } },
      }),
      prisma.providerCreditLedger.create({
        data: {
          providerProfileId: profile.id,
          amount,
          type: "TOPUP",
          note: `Credit wallet top-up (+₹${amount})`,
        },
      }),
    ]);
    return { creditBalance: updated.creditBalance, entry };
  });

  app.post("/me/staff", { preHandler: [requireAuth] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });
    const body = (req.body ?? {}) as { name?: string; phone?: string; roleTitle?: string };
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (name.length < 2 || name.length > 80) {
      return reply.code(400).send({ error: "Staff name must be 2-80 characters" });
    }
    const rawDigits = typeof body.phone === "string" ? body.phone.replace(/\D/g, "") : "";
    const normalizedPhone = rawDigits.length >= 10 ? rawDigits.slice(-10) : "";
    let linkedUserId: string | null = null;
    if (/^[6-9]\d{9}$/.test(normalizedPhone)) {
      const techUser = await prisma.user.upsert({
        where: { phone: normalizedPhone },
        create: { phone: normalizedPhone, name, role: "TECHNICIAN", phoneVerified: true },
        update: {},
      });
      linkedUserId = techUser.id;
    }
    const staff = await prisma.providerStaff.create({
      data: {
        providerId: profile.id,
        userId: linkedUserId,
        name,
        phone: normalizedPhone || (typeof body.phone === "string" ? body.phone.trim().slice(0, 20) || null : null),
        roleTitle: typeof body.roleTitle === "string" ? body.roleTitle.trim().slice(0, 60) || null : null,
      },
    });
    return reply.code(201).send({ staff });
  });

  app.patch("/me/staff/:id", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });
    const body = (req.body ?? {}) as { onLeave?: boolean; active?: boolean };
    await prisma.providerStaff.updateMany({
      where: { id, providerId: profile.id },
      data: {
        ...(body.onLeave !== undefined ? { onLeave: Boolean(body.onLeave) } : {}),
        ...(body.active !== undefined ? { active: Boolean(body.active) } : {}),
      },
    });
    return { ok: true };
  });

  app.delete("/me/staff/:id", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });
    await prisma.providerStaff.deleteMany({ where: { id, providerId: profile.id } });
    return { ok: true };
  });

  app.post("/me/leaves", { preHandler: [requireAuth] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });
    const body = (req.body ?? {}) as { date?: unknown; reason?: unknown };
    const date = typeof body.date === "string" ? body.date.trim() : "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return reply.code(400).send({ error: "Date must be YYYY-MM-DD" });
    }
    const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 200) : null;
    const leave = await prisma.providerLeave.upsert({
      where: { providerId_date: { providerId: profile.id, date } },
      update: { reason },
      create: { providerId: profile.id, date, reason },
    });
    return reply.code(201).send({ leave });
  });

  app.delete("/me/leaves/:id", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });
    await prisma.providerLeave.deleteMany({
      where: { id, providerId: profile.id },
    });
    return { ok: true };
  });

  app.put("/me/pricing", { preHandler: [requireAuth, validate(UpdatePricingSchema)] }, async (req, reply) => {
    const { items } = req.body as { items: { serviceId: string; price: number; active?: boolean }[] };
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });
    for (const it of items) {
      await prisma.providerService.updateMany({
        where: { providerId: profile.id, serviceId: it.serviceId },
        data: { price: it.price, ...(it.active !== undefined ? { active: it.active } : {}) },
      });
    }
    return { ok: true };
  });

  app.post("/me/services", { preHandler: [requireAuth, validate(AddProviderServiceSchema)] }, async (req, reply) => {
    const { serviceId, price, durationMin, active } = req.body as {
      serviceId: string;
      price: number;
      durationMin?: number;
      active?: boolean;
    };
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });
    const svc = await prisma.service.findUnique({ where: { id: serviceId } });
    if (!svc || !svc.active) return reply.code(400).send({ error: "Service not found or inactive" });

    const providerService = await prisma.providerService.upsert({
      where: { providerId_serviceId: { providerId: profile.id, serviceId } },
      update: {
        price,
        ...(durationMin !== undefined ? { durationMin } : {}),
        active: active ?? true,
      },
      create: {
        providerId: profile.id,
        serviceId,
        price,
        durationMin: durationMin ?? 60,
        active: active ?? true,
      },
      include: { service: { include: { category: true } } },
    });
    return reply.code(201).send({ providerService });
  });

  app.delete("/me/services/:serviceId", { preHandler: [requireAuth] }, async (req, reply) => {
    const { serviceId } = req.params as { serviceId: string };
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });
    await prisma.providerService.updateMany({
      where: { providerId: profile.id, serviceId },
      data: { active: false },
    });
    return { ok: true };
  });

  app.put("/me/coverage", { preHandler: [requireAuth] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });
    const raw = (req.body as { coveredPincodes?: unknown })?.coveredPincodes;
    const list = Array.isArray(raw)
      ? Array.from(new Set(raw.map((x) => String(x).trim()).filter((p) => /^\d{6}$/.test(p)))).slice(0, 20)
      : [];
    const updated = await prisma.providerProfile.update({
      where: { id: profile.id },
      data: { coveredPincodes: list },
    });
    return { coveredPincodes: updated.coveredPincodes };
  });

  app.get("/me/analytics", { preHandler: [requireAuth] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "No provider profile" });
    const [totalBookings, completedBookings, activeSubs, reviews] = await Promise.all([
      prisma.booking.count({ where: { providerId: req.userId! } }),
      prisma.booking.findMany({
        where: { providerId: req.userId!, status: "COMPLETED" },
        select: { priceFinal: true, priceQuoted: true },
      }),
      prisma.serviceSubscription.count({ where: { providerId: req.userId!, status: "ACTIVE" } }),
      prisma.review.findMany({
        where: { providerId: req.userId! },
        include: { consumer: { select: { name: true } }, booking: { select: { service: { select: { name: true } } } } },
        orderBy: { createdAt: "desc" },
        take: 15,
      }),
    ]);
    const grossEarnings = completedBookings.reduce((s, b) => s + (b.priceFinal ?? b.priceQuoted), 0);
    return {
      analytics: {
        cardViews: profile.cardViews,
        cardShares: profile.cardShares,
        totalBookings,
        completedCount: completedBookings.length,
        conversionRatePct: profile.cardViews > 0 ? Math.min(100, Math.round((totalBookings / profile.cardViews) * 100)) : 0,
        grossEarnings,
        netEarnings: Math.round(grossEarnings * 0.95),
        activeSubscribers: activeSubs,
      },
      reviews,
    };
  });

  app.get("/:id/slots", async (req, reply) => {
    const { id } = req.params as { id: string };
    const query = (req.query ?? {}) as { date?: string };
    const p = await prisma.providerProfile.findUnique({
      where: { id },
      include: { leaves: true },
    });
    if (!p || p.verificationStatus !== "APPROVED") return reply.code(404).send({ error: "Provider not found" });

    const dateStr =
      typeof query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.date)
        ? query.date
        : new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

    const leave = p.leaves.find((l) => l.date === dateStr);
    if (!p.isAvailable || leave) {
      return {
        date: dateStr,
        available: false,
        onLeave: Boolean(leave),
        reason: leave?.reason ?? (p.isAvailable ? undefined : "Provider has paused new bookings"),
        slots: [],
      };
    }

    const dayStart = new Date(`${dateStr}T00:00:00+05:30`);
    const dayEnd = new Date(`${dateStr}T23:59:59+05:30`);
    const existing = await prisma.booking.findMany({
      where: {
        providerId: p.userId,
        status: { in: ["REQUESTED", "CONFIRMED", "IN_PROGRESS"] },
        scheduledAt: { gte: dayStart, lte: dayEnd },
      },
      select: { scheduledAt: true },
    });
    const bookedHours = new Set(
      existing.map((b) => new Date(b.scheduledAt.getTime() + 330 * 60_000).getUTCHours())
    );

    const slots: Array<{ hour: number; label: string; iso: string; booked: boolean }> = [];
    for (let h = p.workStartHour; h < p.workEndHour; h++) {
      const hh = String(h).padStart(2, "0");
      const period = h >= 12 ? "PM" : "AM";
      const h12 = h % 12 === 0 ? 12 : h % 12;
      slots.push({
        hour: h,
        label: `${h12}:00 ${period}`,
        iso: new Date(`${dateStr}T${hh}:00:00+05:30`).toISOString(),
        booked: bookedHours.has(h),
      });
    }
    return { date: dateStr, available: true, onLeave: false, slots };
  });

  // Provider: bounded self-serve growth settings (strictly clamped to Super Admin caps)
  app.patch(
    "/me/growth-settings",
    { preHandler: [requireAuth, validate(ProviderGrowthSettingsSchema)] },
    async (req, reply) => {
      const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
      if (!profile) return reply.code(404).send({ error: "Provider profile not found" });
      const config = await getPlatformConfig();
      const body = req.body as {
        comboDiscountEnabled?: boolean;
        comboDiscountPct?: number;
        acceptsGroupBookings?: boolean;
        groupDiscountPct?: number;
      };
      const clampedCombo =
        body.comboDiscountPct !== undefined
          ? Math.max(0, Math.min(config.maxComboDiscountPct, body.comboDiscountPct))
          : undefined;
      const clampedGroup =
        body.groupDiscountPct !== undefined
          ? Math.max(0, Math.min(config.maxGroupDiscountPct, body.groupDiscountPct))
          : undefined;

      const updated = await prisma.providerProfile.update({
        where: { id: profile.id },
        data: {
          ...(body.comboDiscountEnabled !== undefined ? { comboDiscountEnabled: body.comboDiscountEnabled } : {}),
          ...(clampedCombo !== undefined ? { comboDiscountPct: clampedCombo } : {}),
          ...(body.acceptsGroupBookings !== undefined ? { acceptsGroupBookings: body.acceptsGroupBookings } : {}),
          ...(clampedGroup !== undefined ? { groupDiscountPct: clampedGroup } : {}),
        },
        select: {
          id: true,
          comboDiscountEnabled: true,
          comboDiscountPct: true,
          acceptsGroupBookings: true,
          groupDiscountPct: true,
        },
      });
      return {
        ok: true,
        settings: updated,
        caps: {
          maxComboDiscountPct: config.maxComboDiscountPct,
          maxGroupDiscountPct: config.maxGroupDiscountPct,
        },
      };
    }
  );

  // Provider: anonymized local demand hints for Growth tab
  app.get("/me/demand-hints", { preHandler: [requireAuth] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(404).send({ error: "Provider profile not found" });
    const since = new Date(Date.now() - 30 * 86_400_000);
    const logs = await prisma.searchDemandLog.findMany({
      where: {
        createdAt: { gte: since },
        OR: [{ districtId: profile.districtId }, { districtId: null }],
        query: { not: null },
      },
      orderBy: { createdAt: "desc" },
      take: 120,
    });
    const counts = new Map<string, { term: string; searches: number; zeroResults: number }>();
    for (const l of logs) {
      const term = (l.query ?? "").trim().toLowerCase();
      if (!term) continue;
      const cur = counts.get(term) ?? { term, searches: 0, zeroResults: 0 };
      cur.searches += 1;
      if (l.resultCount === 0) cur.zeroResults += 1;
      counts.set(term, cur);
    }
    const hints = Array.from(counts.values())
      .sort((a, b) => b.zeroResults - a.zeroResults || b.searches - a.searches)
      .slice(0, 5);
    return { hints };
  });
}
