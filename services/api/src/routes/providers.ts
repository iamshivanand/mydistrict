import { Router } from "express";
import { prisma } from "../utils/db";
import {
  CreateCredentialSchema,
  OnboardProviderSchema,
  UpdateSkillCardSchema,
} from "@mydistrict/shared-types";
import { requireAuth, AuthRequest } from "../middleware/auth";
import { validate } from "../middleware/validate";
import { kycUpload, publicFileUrl } from "../middleware/upload";
import { generateSkillCardNumber, recomputeProviderSkillTier } from "../utils/skillCard";

const r = Router();

const PUBLIC_PROVIDER_SELECT = {
  id: true,
  userId: true,
  displayName: true,
  bio: true,
  districtId: true,
  pincodeCode: true,
  lat: true,
  lng: true,
  showLocation: true,
  avgRating: true,
  totalReviews: true,
  isAvailable: true,
  workStartHour: true,
  workEndHour: true,
  skillCardNumber: true,
  experienceYears: true,
  skillHeadline: true,
  skillTier: true,
  verificationStatus: true,
  createdAt: true,
  updatedAt: true,
  district: true,
  services: { where: { active: true }, include: { service: { include: { category: true } } } },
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

// Public provider discovery (APPROVED only)
r.get("/", async (req, res) => {
  const { categoryId, serviceId, districtId, pincode, minRating, q, skillTier } = req.query as Record<string, string | undefined>;
  const providers = await prisma.providerProfile.findMany({
    where: {
      verificationStatus: "APPROVED",
      ...(districtId ? { districtId } : {}),
      ...(pincode ? { pincodeCode: pincode } : {}),
      ...(minRating ? { avgRating: { gte: Number(minRating) } } : {}),
      ...(skillTier && ["BASIC", "WORK_VERIFIED", "CERTIFIED_PRO"].includes(skillTier)
        ? { skillTier: skillTier as never }
        : {}),
      ...(q ? { displayName: { contains: q, mode: "insensitive" } } : {}),
      ...(serviceId
        ? { services: { some: { serviceId, active: true } } }
        : categoryId
          ? { services: { some: { active: true, service: { categoryId } } } }
          : {}),
    },
    select: PUBLIC_PROVIDER_SELECT,
    take: 50,
    orderBy: [{ avgRating: "desc" }, { totalReviews: "desc" }],
  });
  res.json({ providers: providers.map(sanitizePublicProvider) });
});

r.get("/:id", async (req, res) => {
  const p = await prisma.providerProfile.findUnique({
    where: { id: req.params.id },
    select: PUBLIC_PROVIDER_SELECT,
  });
  if (!p || p.verificationStatus !== "APPROVED") return res.status(404).json({ error: "Provider not found" });
  const reviews = await prisma.review.findMany({
    where: { providerId: p.userId }, orderBy: { createdAt: "desc" }, take: 20,
  });
  res.json({ provider: sanitizePublicProvider(p), reviews });
});

// Onboard / update own provider profile (multipart docs)
r.post(
  "/onboard",
  requireAuth,
  kycUpload.fields([
    { name: "idFront", maxCount: 1 }, { name: "idBack", maxCount: 1 },
    { name: "addressProof", maxCount: 1 }, { name: "selfie", maxCount: 1 },
    { name: "certificates", maxCount: 4 },
  ]),
  async (req: AuthRequest, res) => {
    const parsed = OnboardProviderSchema.safeParse({
      ...req.body,
      lat: req.body.lat ? Number(req.body.lat) : undefined,
      lng: req.body.lng ? Number(req.body.lng) : undefined,
      showLocation: req.body.showLocation === "true" || req.body.showLocation === true,
      serviceIds: Array.isArray(req.body.serviceIds) ? req.body.serviceIds : req.body.serviceIds ? [req.body.serviceIds] : [],
      consentAccepted: req.body.consentAccepted === "true" || req.body.consentAccepted === true,
    });
    if (!parsed.success) return res.status(400).json({ error: "Validation failed", details: parsed.error.flatten() });
    const d = parsed.data;
    const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
    const first = (k?: Express.Multer.File[]) => (k?.[0] ? publicFileUrl(k[0].filename) : undefined);

    const district = await prisma.district.findUnique({ where: { id: d.districtId } });
    if (!district) return res.status(400).json({ error: "Invalid district" });
    const pin = await prisma.pincode.findUnique({ where: { code: d.pincode } });

    const existing = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    // Validate requested services exist
    const services = await prisma.service.findMany({ where: { id: { in: d.serviceIds }, active: true }, include: { category: true } });
    if (services.length !== d.serviceIds.length) return res.status(400).json({ error: "One or more services invalid" });
    for (const s of services) {
      if (s.category.requiresCertificate && !(files.certificates?.length)) {
        return res.status(400).json({ error: `Certificate required for ${s.name}` });
      }
    }

    const data = {
      displayName: d.displayName, bio: d.bio, addressLine: d.addressLine,
      pincodeId: pin?.id, pincodeCode: d.pincode, districtId: d.districtId,
      lat: d.lat, lng: d.lng, showLocation: d.showLocation,
      idType: d.idType, idNumber: d.idNumber, bankUpiId: d.bankUpiId,
      ...(first(files.idFront) ? { idFrontUrl: first(files.idFront) } : {}),
      ...(first(files.idBack) ? { idBackUrl: first(files.idBack) } : {}),
      ...(first(files.addressProof) ? { addressProofUrl: first(files.addressProof) } : {}),
      ...(first(files.selfie) ? { selfieUrl: first(files.selfie) } : {}),
      ...(files.certificates?.length ? { certificateUrls: files.certificates.map((f) => publicFileUrl(f.filename)) } : {}),
      verificationStatus: "PENDING" as const, rejectionReason: null,
    };

    const profile = existing
      ? await prisma.providerProfile.update({ where: { userId: req.userId! }, data })
      : await prisma.providerProfile.create({ data: { ...data, userId: req.userId! } });

    // Upsert provider services with default price = service basePrice
    for (const s of services) {
      await prisma.providerService.upsert({
        where: { providerId_serviceId: { providerId: profile.id, serviceId: s.id } },
        update: { active: true },
        create: { providerId: profile.id, serviceId: s.id, price: s.basePrice },
      });
    }
    await prisma.user.update({ where: { id: req.userId! }, data: { role: "PROVIDER" } });
    res.status(201).json({ profile, message: "Submitted for admin review" });
  }
);

r.get("/me/status", requireAuth, async (req: AuthRequest, res) => {
  const p = await prisma.providerProfile.findUnique({
    where: { userId: req.userId! },
    include: {
      district: true,
      services: { include: { service: true } },
      leaves: { orderBy: { date: "asc" } },
      credentials: { orderBy: { createdAt: "desc" } },
    },
  });
  res.json({ profile: p });
});

r.put("/me/skill-card", requireAuth, validate(UpdateSkillCardSchema), async (req: AuthRequest, res) => {
  const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
  if (!profile) return res.status(404).json({ error: "No provider profile" });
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
  res.json({ profile: updated });
});

r.post(
  "/me/credentials",
  requireAuth,
  kycUpload.single("document"),
  async (req: AuthRequest, res) => {
    const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) return res.status(404).json({ error: "No provider profile" });

    const parsed = CreateCredentialSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid credential" });
    }
    const { type, title, issuer, year, description } = parsed.data;
    const documentUrl = req.file ? publicFileUrl(req.file.filename) : null;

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
    res.status(201).json({ credential });
  }
);

r.delete("/me/credentials/:id", requireAuth, async (req: AuthRequest, res) => {
  const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
  if (!profile) return res.status(404).json({ error: "No provider profile" });
  await prisma.providerCredential.deleteMany({
    where: { id: req.params.id, providerId: profile.id },
  });
  const skillTier = await recomputeProviderSkillTier(profile.id);
  res.json({ ok: true, skillTier });
});

r.put("/me/availability", requireAuth, async (req: AuthRequest, res) => {
  const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
  if (!profile) return res.status(404).json({ error: "No provider profile" });
  const isAvailable = req.body?.isAvailable !== undefined ? Boolean(req.body.isAvailable) : profile.isAvailable;
  const workStartHour =
    typeof req.body?.workStartHour === "number"
      ? Math.max(0, Math.min(22, Math.floor(req.body.workStartHour)))
      : profile.workStartHour;
  const workEndHour =
    typeof req.body?.workEndHour === "number"
      ? Math.max(workStartHour + 1, Math.min(23, Math.floor(req.body.workEndHour)))
      : profile.workEndHour;
  const updated = await prisma.providerProfile.update({
    where: { id: profile.id },
    data: { isAvailable, workStartHour, workEndHour },
  });
  res.json({ profile: updated });
});

r.post("/me/leaves", requireAuth, async (req: AuthRequest, res) => {
  const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
  if (!profile) return res.status(404).json({ error: "No provider profile" });
  const date = typeof req.body?.date === "string" ? req.body.date.trim() : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: "Date must be YYYY-MM-DD" });
  }
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 200) : null;
  const leave = await prisma.providerLeave.upsert({
    where: { providerId_date: { providerId: profile.id, date } },
    update: { reason },
    create: { providerId: profile.id, date, reason },
  });
  res.status(201).json({ leave });
});

r.delete("/me/leaves/:id", requireAuth, async (req: AuthRequest, res) => {
  const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
  if (!profile) return res.status(404).json({ error: "No provider profile" });
  await prisma.providerLeave.deleteMany({
    where: { id: req.params.id, providerId: profile.id },
  });
  res.json({ ok: true });
});

r.put("/me/pricing", requireAuth, async (req: AuthRequest, res) => {
  const { items } = req.body as { items: { serviceId: string; price: number; active?: boolean }[] };
  const profile = await prisma.providerProfile.findUnique({ where: { userId: req.userId! } });
  if (!profile) return res.status(404).json({ error: "No provider profile" });
  for (const it of items ?? []) {
    await prisma.providerService.updateMany({
      where: { providerId: profile.id, serviceId: it.serviceId },
      data: { price: it.price, ...(it.active !== undefined ? { active: it.active } : {}) },
    });
  }
  res.json({ ok: true });
});

r.get("/:id/slots", async (req, res) => {
  const p = await prisma.providerProfile.findUnique({
    where: { id: req.params.id },
    include: { leaves: true },
  });
  if (!p || p.verificationStatus !== "APPROVED") return res.status(404).json({ error: "Provider not found" });

  const dateStr =
    typeof req.query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);

  const leave = p.leaves.find((l) => l.date === dateStr);
  if (!p.isAvailable || leave) {
    return res.json({
      date: dateStr,
      available: false,
      onLeave: Boolean(leave),
      reason: leave?.reason ?? (p.isAvailable ? undefined : "Provider has paused new bookings"),
      slots: [],
    });
  }

  const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
  const dayEnd = new Date(`${dateStr}T23:59:59.999Z`);
  const existing = await prisma.booking.findMany({
    where: {
      providerId: p.userId,
      status: { in: ["REQUESTED", "CONFIRMED", "IN_PROGRESS"] },
      scheduledAt: { gte: dayStart, lte: dayEnd },
    },
    select: { scheduledAt: true },
  });
  const bookedHours = new Set(existing.map((b) => new Date(b.scheduledAt).getUTCHours()));

  const slots: Array<{ hour: number; label: string; iso: string; booked: boolean }> = [];
  for (let h = p.workStartHour; h < p.workEndHour; h++) {
    const hh = String(h).padStart(2, "0");
    const period = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    slots.push({
      hour: h,
      label: `${h12}:00 ${period}`,
      iso: `${dateStr}T${hh}:00:00.000Z`,
      booked: bookedHours.has(h),
    });
  }
  res.json({ date: dateStr, available: true, onLeave: false, slots });
});

export default r;
