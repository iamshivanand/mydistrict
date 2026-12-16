import { FastifyInstance } from "fastify";
import { prisma } from "../utils/db";
import { requireAuth } from "../middleware/auth";
import { buildPaginationMeta, parsePageParams } from "../utils/pagination";

const CIVIC_HELPLINES = [
  { name: "Emergency / Police", number: "112", tag: "24x7 SOS" },
  { name: "Ambulance / Medical", number: "108", tag: "Medical" },
  { name: "Fire & Rescue", number: "101", tag: "Emergency" },
  { name: "Electricity Fault Helpline", number: "1912", tag: "Power" },
  { name: "Municipal / Water Supply", number: "1916", tag: "Civic" },
  { name: "Women & Senior Citizen Help", number: "1091", tag: "Safety" },
];

const VALID_CATEGORIES = new Set([
  "ALERT",
  "BLOOD_HELP",
  "LOST_FOUND",
  "POWER_WATER",
  "CIVIC",
  "RENTAL",
  "JOB",
  "VEHICLE_SALE",
  "MANDI_RATE",
]);

export default async function noticeRoutes(app: FastifyInstance) {
  app.get("/", async (req) => {
    const query = (req.query ?? {}) as Record<string, string | undefined>;
    const { districtId, category } = query;
    const { page, limit, skip } = parsePageParams(query, 15, 50);
    const where = {
      status: "APPROVED",
      ...(districtId ? { districtId } : {}),
      ...(category && VALID_CATEGORIES.has(category) ? { category } : {}),
    };
    const [notices, total] = await Promise.all([
      prisma.districtNotice.findMany({
        where,
        include: {
          district: true,
          author: { select: { id: true, name: true, role: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.districtNotice.count({ where }),
    ]);
    return {
      notices,
      helplines: CIVIC_HELPLINES,
      pagination: buildPaginationMeta(page, limit, total),
    };
  });

  app.post("/", { preHandler: [requireAuth] }, async (req, reply) => {
    const body = (req.body ?? {}) as {
      districtId?: string;
      category?: string;
      title?: string;
      body?: string;
      contactInfo?: string;
    };
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const content = typeof body.body === "string" ? body.body.trim() : "";
    const category = typeof body.category === "string" && VALID_CATEGORIES.has(body.category) ? body.category : "ALERT";
    if (title.length < 4 || title.length > 120) {
      return reply.code(400).send({ error: "Title must be 4-120 characters" });
    }
    if (content.length < 8 || content.length > 1000) {
      return reply.code(400).send({ error: "Details must be 8-1000 characters" });
    }
    const isAdmin = req.userRole === "ADMIN" || req.userRole === "SUPER_ADMIN";
    const notice = await prisma.districtNotice.create({
      data: {
        districtId: body.districtId || null,
        authorId: req.userId!,
        category,
        title,
        body: content,
        contactInfo: typeof body.contactInfo === "string" ? body.contactInfo.trim().slice(0, 120) || null : null,
        status: isAdmin ? "APPROVED" : "PENDING",
      },
    });
    return reply.code(201).send({ notice });
  });
}
