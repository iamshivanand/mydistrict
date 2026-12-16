import { FastifyInstance } from "fastify";
import { prisma } from "../utils/db";
import { requireAuth } from "../middleware/auth";
import { buildPaginationMeta, parsePageParams } from "../utils/pagination";

export default async function disputeRoutes(app: FastifyInstance) {
  app.get("/mine", { preHandler: [requireAuth] }, async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { page, limit, skip } = parsePageParams(query, 20, 50);
    const where = { userId: req.userId! };
    const [disputes, total] = await Promise.all([
      prisma.supportDispute.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.supportDispute.count({ where }),
    ]);
    return { disputes, pagination: buildPaginationMeta(page, limit, total) };
  });

  app.post("/", { preHandler: [requireAuth] }, async (req, reply) => {
    const body = (req.body ?? {}) as {
      bookingId?: string;
      eventBookingId?: string;
      subject?: string;
      description?: string;
    };
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    if (subject.length < 4 || description.length < 10) {
      return reply.code(400).send({ error: "Please provide a clear subject and description (at least 10 chars)." });
    }
    const dispute = await prisma.supportDispute.create({
      data: {
        userId: req.userId!,
        bookingId: body.bookingId || null,
        eventBookingId: body.eventBookingId || null,
        subject,
        description,
      },
    });
    return reply.code(201).send({ dispute });
  });
}
