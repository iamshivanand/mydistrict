import crypto from "crypto";
import { FastifyInstance } from "fastify";
import { prisma } from "../utils/db";
import { requireAuth } from "../middleware/auth";
import { parseMultipartForm, publicFileUrl } from "../middleware/upload";
import { emitToUser } from "../utils/realtime";

export default async function jobRoutes(app: FastifyInstance) {
  // List open jobs (or consumer's own jobs with ?mine=true)
  app.get("/", { preHandler: [requireAuth] }, async (req) => {
    const { mine, districtId } = (req.query ?? {}) as { mine?: string; districtId?: string };
    const where =
      mine === "true"
        ? { consumerId: req.userId! }
        : { status: "OPEN", ...(districtId ? { districtId } : {}) };
    const jobs = await prisma.jobRequest.findMany({
      where,
      include: {
        district: { select: { id: true, name: true } },
        consumer: { select: { id: true, name: true } },
        bids: {
          orderBy: { price: "asc" },
          include: {
            provider: {
              select: {
                id: true,
                name: true,
                providerProfile: { select: { id: true, displayName: true, avgRating: true, skillCardNumber: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    });
    return { jobs };
  });

  // Consumer posts a custom job request for nearby providers to bid on
  app.post("/", { preHandler: [requireAuth] }, async (req, reply) => {
    const body = (req.body ?? {}) as {
      districtId?: string;
      categoryId?: string;
      title?: string;
      description?: string;
      addressText?: string;
      pincode?: string;
      budgetMax?: number;
    };
    if (!body.districtId || !body.title?.trim() || !body.description?.trim() || !body.addressText?.trim()) {
      return reply.code(400).send({ error: "districtId, title, description, and addressText are required" });
    }
    const job = await prisma.jobRequest.create({
      data: {
        consumerId: req.userId!,
        districtId: body.districtId,
        categoryId: body.categoryId || undefined,
        title: body.title.trim().slice(0, 120),
        description: body.description.trim().slice(0, 500),
        addressText: body.addressText.trim().slice(0, 250),
        pincode: body.pincode?.trim().slice(0, 6),
        budgetMax: body.budgetMax ? Math.max(0, Math.round(Number(body.budgetMax))) : null,
      },
    });

    // Notify matching approved providers in the same district
    const matchingProviders = await prisma.providerProfile.findMany({
      where: {
        districtId: body.districtId,
        verificationStatus: "APPROVED",
        userId: { not: req.userId! },
        ...(body.categoryId
          ? { services: { some: { active: true, service: { categoryId: body.categoryId } } } }
          : {}),
      },
      select: { userId: true },
      take: 30,
    });
    if (matchingProviders.length > 0) {
      await prisma.notification.createMany({
        data: matchingProviders.map((p) => ({
          userId: p.userId,
          channel: "IN_APP",
          title: "New Custom Job Request",
          body: `"${job.title}" posted in your district${job.budgetMax ? ` (Budget up to ₹${job.budgetMax})` : ""}.`,
          payload: { jobId: job.id },
        })),
      });
      for (const p of matchingProviders) {
        emitToUser(p.userId, "notification", { title: "New Custom Job Request", jobId: job.id });
      }
    }

    return reply.code(201).send({ job });
  });

  // Upload photos to a job request
  app.post("/:id/photos", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const job = await prisma.jobRequest.findUnique({ where: { id } });
    if (!job || job.consumerId !== req.userId) return reply.code(404).send({ error: "Job not found" });
    const { files } = await parseMultipartForm(req, "public");
    const uploaded = (files.photos ?? files.photo ?? []).map((f) => publicFileUrl(f.filename));
    if (uploaded.length === 0) return reply.code(400).send({ error: "Attach at least one photo" });
    const updated = await prisma.jobRequest.update({
      where: { id },
      data: { photoUrls: [...job.photoUrls, ...uploaded].slice(0, 4) },
    });
    return { job: updated };
  });

  // Provider places or updates a competitive bid
  app.post("/:id/bid", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile || profile.verificationStatus !== "APPROVED") {
      return reply.code(403).send({ error: "Only approved providers can place bids" });
    }
    const job = await prisma.jobRequest.findUnique({ where: { id } });
    if (!job || job.status !== "OPEN") return reply.code(404).send({ error: "Job is not open" });
    if (job.consumerId === req.userId) return reply.code(400).send({ error: "Cannot bid on your own job" });

    const body = (req.body ?? {}) as { price?: number; etaNote?: string; message?: string };
    const price = Number(body.price);
    if (!Number.isFinite(price) || price <= 0) return reply.code(400).send({ error: "Valid positive price required" });

    const bid = await prisma.jobBid.upsert({
      where: { jobId_providerId: { jobId: job.id, providerId: req.userId! } },
      update: {
        price: Math.round(price),
        etaNote: body.etaNote?.trim().slice(0, 80),
        message: body.message?.trim().slice(0, 240),
      },
      create: {
        jobId: job.id,
        providerId: req.userId!,
        price: Math.round(price),
        etaNote: body.etaNote?.trim().slice(0, 80),
        message: body.message?.trim().slice(0, 240),
      },
    });

    await prisma.notification.create({
      data: {
        userId: job.consumerId,
        channel: "IN_APP",
        title: "New Bid on Your Job",
        body: `${profile.displayName} quoted ₹${bid.price} for "${job.title}".`,
        payload: { jobId: job.id, bidId: bid.id },
      },
    });
    emitToUser(job.consumerId, "job_bid", { jobId: job.id, bid });
    return reply.code(201).send({ bid });
  });

  // Consumer accepts a bid -> converts directly into a Booking
  app.post("/:id/accept-bid", { preHandler: [requireAuth] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const { bidId } = (req.body ?? {}) as { bidId?: string };
    if (!bidId) return reply.code(400).send({ error: "bidId is required" });

    const job = await prisma.jobRequest.findUnique({ where: { id }, include: { bids: true } });
    if (!job || job.consumerId !== req.userId) return reply.code(404).send({ error: "Job not found" });
    if (job.status !== "OPEN") return reply.code(400).send({ error: "Job is no longer open" });

    const bid = job.bids.find((b) => b.id === bidId);
    if (!bid) return reply.code(404).send({ error: "Bid not found" });

    const provService = await prisma.providerService.findFirst({
      where: { provider: { userId: bid.providerId }, active: true },
    });
    const fallbackService = provService?.serviceId ?? (await prisma.service.findFirst({ where: { active: true } }))?.id;
    if (!fallbackService) return reply.code(400).send({ error: "No active service available to bind booking" });

    const booking = await prisma.$transaction(async (tx) => {
      const created = await tx.booking.create({
        data: {
          consumerId: job.consumerId,
          providerId: bid.providerId,
          serviceId: fallbackService,
          districtId: job.districtId,
          scheduledAt: new Date(Date.now() + 2 * 3600_000),
          addressText: job.addressText,
          paymentMode: "OFFLINE",
          paymentStatus: "CASH_DUE",
          priceQuoted: bid.price,
          priceNote: `Accepted bid: ${job.title}`,
          status: "CONFIRMED",
          completionOtp: crypto.randomInt(100000, 1000000).toString(),
        },
      });
      await tx.jobBid.update({ where: { id: bid.id }, data: { status: "ACCEPTED" } });
      await tx.jobRequest.update({ where: { id: job.id }, data: { status: "BOOKED", bookingId: created.id } });
      return created;
    });

    return { ok: true, booking };
  });
}
