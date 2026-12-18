import { FastifyInstance } from "fastify";
import { prisma } from "../utils/db";
import {
  CreateCategorySchema,
  CreateCustomServiceSchema,
  CreateDistrictSchema,
  CreatePincodeSchema,
  CreateServiceSchema,
  ReviewCatalogSuggestionSchema,
  UpdateCategorySchema,
  UpdateServiceSchema,
} from "@mydistrict/shared-types";
import { validate } from "../middleware/validate";
import { requireAdmin, requireAuth, requireOnboardingAccess } from "../middleware/auth";
import { buildPaginationMeta, parsePageParams } from "../utils/pagination";
import { expandSearchTerms } from "../utils/hinglish";

function toSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 70) || "custom";
}

export default async function catalogRoutes(app: FastifyInstance) {
  app.get("/districts", async () => {
    return { districts: await prisma.district.findMany({ where: { active: true }, include: { pincodes: true } }) };
  });

  app.get("/categories", async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const q = query.q?.trim();
    const terms = expandSearchTerms(q);
    const includeInactive = query.includeInactive === "true";
    const { page, limit, skip } = parsePageParams(query, 12, 150);
    const where = {
      ...(includeInactive ? {} : { active: true }),
      ...(terms.length > 0
        ? {
            OR: terms.flatMap((term) => [
              { name: { contains: term, mode: "insensitive" as const } },
              { searchTags: { has: term } },
              { services: { some: { ...(includeInactive ? {} : { active: true }), OR: [{ name: { contains: term, mode: "insensitive" as const } }, { searchTags: { has: term } }] } } },
            ]),
          }
        : {}),
    };
    const [categories, total] = await Promise.all([
      prisma.serviceCategory.findMany({
        where,
        include: { services: { where: includeInactive ? {} : { active: true }, orderBy: { name: "asc" } } },
        orderBy: { name: "asc" },
        skip,
        take: limit,
      }),
      prisma.serviceCategory.count({ where }),
    ]);
    return { categories, pagination: buildPaginationMeta(page, limit, total) };
  });

  app.get("/services", async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { categoryId, q } = query;
    const includeInactive = query.includeInactive === "true";
    const { page, limit, skip } = parsePageParams(query, 24, 150);
    const where = {
      ...(includeInactive ? {} : { active: true, category: { active: true } }),
      ...(categoryId ? { categoryId } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { searchTags: { has: q.toLowerCase() } },
            ],
          }
        : {}),
    };
    const [services, total] = await Promise.all([
      prisma.service.findMany({
        where,
        include: { category: true },
        skip,
        take: limit,
        orderBy: { name: "asc" },
      }),
      prisma.service.count({ where }),
    ]);
    return { services, pagination: buildPaginationMeta(page, limit, total) };
  });

  app.post("/categories", { preHandler: [...requireOnboardingAccess, validate(CreateCategorySchema)] }, async (req, reply) => {
    const created = await prisma.serviceCategory.create({ data: req.body as never });
    return reply.code(201).send({ category: created });
  });

  app.patch("/categories/:id", { preHandler: [...requireOnboardingAccess, validate(UpdateCategorySchema)] }, async (req) => {
    const { id } = req.params as { id: string };
    const updated = await prisma.serviceCategory.update({ where: { id }, data: req.body as never });
    return { category: updated };
  });

  app.post("/services", { preHandler: [...requireOnboardingAccess, validate(CreateServiceSchema)] }, async (req, reply) => {
    const created = await prisma.service.create({ data: { ...(req.body as object), createdById: req.userId } as never });
    return reply.code(201).send({ service: created });
  });

  app.patch("/services/:id", { preHandler: [...requireOnboardingAccess, validate(UpdateServiceSchema)] }, async (req) => {
    const { id } = req.params as { id: string };
    const updated = await prisma.service.update({ where: { id }, data: req.body as never });
    return { service: updated };
  });

  // Aggregator / Provider: create a custom service (under existing or new category) if not listed
  app.post("/custom-service", { preHandler: [requireAuth, validate(CreateCustomServiceSchema)] }, async (req, reply) => {
    const body = req.body as {
      categoryId?: string;
      newCategoryName?: string;
      newCategoryIcon?: string;
      name: string;
      description?: string;
      basePrice: number;
      unit: string;
      durationMin?: number;
    };

    let category = body.categoryId
      ? await prisma.serviceCategory.findUnique({ where: { id: body.categoryId } })
      : null;

    if (body.categoryId && !category) {
      return reply.code(400).send({ error: "Selected category not found" });
    }

    if (!category && body.newCategoryName) {
      const catName = body.newCategoryName.trim();
      category = await prisma.serviceCategory.findFirst({
        where: { name: { equals: catName, mode: "insensitive" } },
      });
      if (!category) {
        const baseSlug = toSlug(catName);
        const slugCollision = await prisma.serviceCategory.findUnique({ where: { slug: baseSlug } });
        const slug = slugCollision ? `${baseSlug}-${Date.now().toString(36).slice(-4)}` : baseSlug;
        category = await prisma.serviceCategory.create({
          data: {
            name: catName,
            slug,
            icon: body.newCategoryIcon?.trim() || "✨",
            active: true,
          },
        });
      }
    }

    if (!category) {
      return reply.code(400).send({ error: "Category is required" });
    }

    const existingService = await prisma.service.findFirst({
      where: { categoryId: category.id, name: { equals: body.name.trim(), mode: "insensitive" } },
      include: { category: true },
    });

    const service = existingService
      ? await prisma.service.update({
          where: { id: existingService.id },
          data: { active: true },
          include: { category: true },
        })
      : await prisma.service.create({
          data: {
            name: body.name.trim(),
            categoryId: category.id,
            description: body.description?.trim() || null,
            basePrice: body.basePrice,
            unit: body.unit || "visit",
            active: true,
            isCustom: true,
            approvalStatus: "CUSTOM_ACTIVE",
            createdById: req.userId!,
          },
          include: { category: true },
        });

    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (profile) {
      await prisma.providerService.upsert({
        where: { providerId_serviceId: { providerId: profile.id, serviceId: service.id } },
        update: {
          price: body.basePrice,
          ...(body.durationMin ? { durationMin: body.durationMin } : {}),
          active: true,
        },
        create: {
          providerId: profile.id,
          serviceId: service.id,
          price: body.basePrice,
          durationMin: body.durationMin ?? 60,
          active: true,
        },
      });
    }

    return reply.code(201).send({ service, category, attachedToProfile: Boolean(profile) });
  });

  app.get("/custom-services", { preHandler: [...requireOnboardingAccess] }, async () => {
    const services = await prisma.service.findMany({
      where: { isCustom: true },
      include: {
        category: true,
        _count: { select: { providerServices: true, bookings: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return { services };
  });

  app.post("/custom-services/:id/review", { preHandler: [...requireOnboardingAccess] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const action = (req.body as { action?: string } | undefined)?.action;
    if (action !== "PROMOTE" && action !== "DEACTIVATE" && action !== "ACTIVATE") {
      return reply.code(400).send({ error: "action must be PROMOTE, DEACTIVATE, or ACTIVATE" });
    }
    const existing = await prisma.service.findUnique({ where: { id } });
    if (!existing) return reply.code(404).send({ error: "Service not found" });

    const data =
      action === "PROMOTE"
        ? { isCustom: false, approvalStatus: "APPROVED", active: true }
        : action === "DEACTIVATE"
          ? { approvalStatus: "REJECTED", active: false }
          : { approvalStatus: "CUSTOM_ACTIVE", active: true };

    const service = await prisma.service.update({
      where: { id },
      data,
      include: { category: true },
    });
    await prisma.auditLog.create({
      data: {
        actorId: req.userId!,
        action: `CUSTOM_SERVICE_${action}`,
        targetType: "Service",
        targetId: id,
        metadata: { name: service.name },
      },
    });
    return { service };
  });

  app.post("/districts", { preHandler: [...requireAdmin, validate(CreateDistrictSchema)] }, async (req, reply) => {
    return reply.code(201).send({ district: await prisma.district.create({ data: req.body as never }) });
  });

  app.post("/pincodes", { preHandler: [...requireAdmin, validate(CreatePincodeSchema)] }, async (req, reply) => {
    return reply.code(201).send({ pincode: await prisma.pincode.create({ data: req.body as never }) });
  });

  // Provider: suggest a new service / category for Admin review
  app.post("/suggestions", { preHandler: [requireAuth] }, async (req, reply) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return reply.code(400).send({ error: "Complete provider onboarding first" });
    const body = (req.body ?? {}) as { categoryName?: string; serviceName?: string; suggestedPrice?: number; note?: string };
    if (!body.categoryName?.trim() || !body.serviceName?.trim()) {
      return reply.code(400).send({ error: "categoryName and serviceName are required" });
    }
    const suggestion = await prisma.catalogSuggestion.create({
      data: {
        providerId: profile.id,
        categoryName: body.categoryName.trim().slice(0, 80),
        serviceName: body.serviceName.trim().slice(0, 100),
        suggestedPrice: Math.max(0, Math.round(Number(body.suggestedPrice ?? 299))),
        note: body.note?.trim().slice(0, 200),
      },
    });
    return reply.code(201).send({ suggestion });
  });

  app.get("/suggestions", { preHandler: [...requireOnboardingAccess] }, async () => {
    const suggestions = await prisma.catalogSuggestion.findMany({
      orderBy: { createdAt: "desc" },
      include: { provider: { select: { id: true, displayName: true } } },
      take: 50,
    });
    return { suggestions };
  });

  app.post("/suggestions/:id/review", { preHandler: [...requireOnboardingAccess, validate(ReviewCatalogSuggestionSchema)] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { status, basePrice, unit } = req.body as {
      status: "APPROVED" | "REJECTED";
      basePrice?: number;
      unit?: string;
    };
    const suggestion = await prisma.catalogSuggestion.findUnique({
      where: { id },
      include: { provider: { select: { id: true, userId: true, displayName: true } } },
    });
    if (!suggestion) return reply.code(404).send({ error: "Suggestion not found" });

    let createdService = null;
    if (status === "APPROVED") {
      let category = await prisma.serviceCategory.findFirst({
        where: { name: { equals: suggestion.categoryName, mode: "insensitive" } },
      });
      if (!category) {
        const baseSlug = toSlug(suggestion.categoryName);
        const exists = await prisma.serviceCategory.findUnique({ where: { slug: baseSlug } });
        category = await prisma.serviceCategory.create({
          data: {
            name: suggestion.categoryName,
            slug: exists ? `${baseSlug}-${Date.now().toString(36).slice(-4)}` : baseSlug,
            icon: "✨",
            active: true,
          },
        });
      }
      const existingSvc = await prisma.service.findFirst({
        where: { categoryId: category.id, name: { equals: suggestion.serviceName, mode: "insensitive" } },
      });
      const finalPrice = basePrice ?? suggestion.suggestedPrice;
      createdService = existingSvc
        ? await prisma.service.update({ where: { id: existingSvc.id }, data: { active: true } })
        : await prisma.service.create({
            data: {
              categoryId: category.id,
              name: suggestion.serviceName,
              basePrice: finalPrice,
              unit: unit?.trim() || "visit",
              active: true,
              isCustom: false,
              approvalStatus: "APPROVED",
              createdById: req.userId!,
            },
          });

      await prisma.providerService.upsert({
        where: { providerId_serviceId: { providerId: suggestion.providerId, serviceId: createdService.id } },
        update: { active: true, price: finalPrice },
        create: { providerId: suggestion.providerId, serviceId: createdService.id, price: finalPrice },
      });
    }

    const updated = await prisma.catalogSuggestion.update({
      where: { id },
      data: { status },
    });

    await prisma.notification.create({
      data: {
        userId: suggestion.provider.userId,
        channel: "IN_APP",
        title: `Service Suggestion ${status}`,
        body:
          status === "APPROVED"
            ? `"${suggestion.serviceName}" is now live in the MyDistrict catalog and attached to your profile!`
            : `Your suggestion "${suggestion.serviceName}" was not approved.`,
        payload: { suggestionId: id },
      },
    });

    return { suggestion: updated, service: createdService };
  });

  // Public SSR SEO payload for /[district]/[category]
  app.get("/seo/:districtSlug/:categorySlug", async (req, reply) => {
    const { districtSlug, categorySlug } = req.params as { districtSlug: string; categorySlug: string };
    const [district, category, override] = await Promise.all([
      prisma.district.findUnique({ where: { slug: districtSlug.toLowerCase() } }),
      prisma.serviceCategory.findUnique({
        where: { slug: categorySlug.toLowerCase() },
        include: { services: { where: { active: true }, orderBy: { basePrice: "asc" } } },
      }),
      prisma.seoPageOverride.findUnique({
        where: {
          districtSlug_categorySlug: {
            districtSlug: districtSlug.toLowerCase(),
            categorySlug: categorySlug.toLowerCase(),
          },
        },
      }),
    ]);

    if (!district || !category) {
      return reply.code(404).send({ error: "District or service category not found" });
    }

    const providers = await prisma.providerProfile.findMany({
      where: {
        districtId: district.id,
        verificationStatus: "APPROVED",
        services: { some: { active: true, service: { categoryId: category.id } } },
      },
      orderBy: [{ avgRating: "desc" }, { totalReviews: "desc" }],
      take: 10,
      select: {
        id: true,
        displayName: true,
        bio: true,
        avgRating: true,
        totalReviews: true,
        reliabilityScore: true,
        isEmergencyReady: true,
        skillTier: true,
        services: {
          where: { active: true, service: { categoryId: category.id } },
          include: { service: true },
        },
      },
    });

    return { district, category, providers, override };
  });
}
