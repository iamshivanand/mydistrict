import { Router } from "express";
import { SendOtpSchema, VerifyOtpSchema } from "@mydistrict/shared-types";
import { validate } from "../middleware/validate";
import { prisma } from "../utils/db";
import { sendOtp, verifyOtp } from "../utils/otp";
import { signAccess, signAdmin, signRefresh, verifyRefresh } from "../utils/jwt";
import { requireAuth, AuthRequest } from "../middleware/auth";

const r = Router();

r.post("/send-otp", validate(SendOtpSchema), async (req, res) => {
  const { phone } = req.body as { phone: string };
  await sendOtp(phone);
  res.json({ ok: true, mockHint: (process.env.OTP_MODE ?? "mock") === "mock" ? "Use 123456" : undefined });
});

r.post("/verify-otp", validate(VerifyOtpSchema), async (req, res) => {
  const { phone, otp, name } = req.body as { phone: string; otp: string; name?: string };
  const ok = await verifyOtp(phone, otp);
  if (!ok) return res.status(400).json({ error: "Invalid or expired OTP" });

  let user = await prisma.user.findUnique({ where: { phone } });
  if (!user) {
    user = await prisma.user.create({ data: { phone, phoneVerified: true, name: name ?? null } });
  } else if (!user.phoneVerified) {
    user = await prisma.user.update({ where: { id: user.id }, data: { phoneVerified: true, ...(name ? { name } : {}) } });
  }
  if (user.status === "BLOCKED") return res.status(403).json({ error: "ACCOUNT_BLOCKED" });

  // Admins get a separate admin token for the admin portal
  if (user.role === "ADMIN" || user.role === "SUPER_ADMIN") {
    const adminToken = signAdmin({ sub: user.id, phone: user.phone, role: user.role });
    return res.json({ user, adminToken, accessToken: signAccess({ sub: user.id, phone: user.phone, role: user.role }), refreshToken: signRefresh({ sub: user.id, phone: user.phone, role: user.role }) });
  }
  res.json({
    user,
    accessToken: signAccess({ sub: user.id, phone: user.phone, role: user.role }),
    refreshToken: signRefresh({ sub: user.id, phone: user.phone, role: user.role }),
  });
});

r.post("/refresh", async (req, res) => {
  const { refreshToken } = req.body as { refreshToken?: string };
  if (!refreshToken) return res.status(400).json({ error: "Missing refreshToken" });
  try {
    const p = verifyRefresh(refreshToken);
    const user = await prisma.user.findUnique({ where: { id: p.sub } });
    if (!user || user.status === "BLOCKED") return res.status(401).json({ error: "Invalid session" });
    res.json({
      accessToken: signAccess({ sub: user.id, phone: user.phone, role: user.role }),
      refreshToken: signRefresh({ sub: user.id, phone: user.phone, role: user.role }),
    });
  } catch {
    res.status(401).json({ error: "Invalid refresh token" });
  }
});

r.get("/me", requireAuth, async (req: AuthRequest, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId! },
    include: { providerProfile: { include: { district: true, services: { include: { service: true } } } } },
  });
  res.json({ user });
});

r.patch("/me", requireAuth, async (req: AuthRequest, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (name.length < 2 || name.length > 80) {
    return res.status(400).json({ error: "Name must be between 2 and 80 characters" });
  }
  const user = await prisma.user.update({
    where: { id: req.userId! },
    data: { name },
  });
  res.json({ user });
});

r.get("/addresses", requireAuth, async (req: AuthRequest, res) => {
  const addresses = await prisma.savedAddress.findMany({
    where: { userId: req.userId! },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });
  res.json({ addresses });
});

r.post("/addresses", requireAuth, async (req: AuthRequest, res) => {
  const label = typeof req.body?.label === "string" ? req.body.label.trim() : "";
  const addressText = typeof req.body?.addressText === "string" ? req.body.addressText.trim() : "";
  const pincode = typeof req.body?.pincode === "string" ? req.body.pincode.trim() : undefined;
  const isDefault = Boolean(req.body?.isDefault);
  if (label.length < 1 || label.length > 40) return res.status(400).json({ error: "Label is required" });
  if (addressText.length < 5 || addressText.length > 300) return res.status(400).json({ error: "Address must be 5-300 chars" });
  if (isDefault) {
    await prisma.savedAddress.updateMany({ where: { userId: req.userId! }, data: { isDefault: false } });
  }
  const address = await prisma.savedAddress.create({
    data: { userId: req.userId!, label, addressText, pincode: pincode || null, isDefault },
  });
  res.status(201).json({ address });
});

r.delete("/addresses/:id", requireAuth, async (req: AuthRequest, res) => {
  await prisma.savedAddress.deleteMany({ where: { id: req.params.id, userId: req.userId! } });
  res.json({ ok: true });
});

export default r;
