import crypto from "crypto";
import { FastifyInstance } from "fastify";
import { SendOtpSchema, VerifyOtpSchema } from "@mydistrict/shared-types";
import { validate } from "../middleware/validate";
import { prisma } from "../utils/db";
import { sendOtp, verifyOtp } from "../utils/otp";
import { signAccess, signAdmin, signRefresh, verifyRefresh } from "../utils/jwt";
import { requireAuth, getRolePermissions, STAFF_ADMIN_ROLES } from "../middleware/auth";
import { buildTotpUri, generateTotpSecret, verifyTotp } from "../utils/totp";

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function makeReferralCode(): string {
  return `MD${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

export default async function authRoutes(app: FastifyInstance) {
  app.post(
    "/send-otp",
    {
      config: { rateLimit: { max: 5, timeWindow: 60_000 } },
      preHandler: [validate(SendOtpSchema)],
    },
    async (req, reply) => {
    const { phone, mode } = req.body as { phone: string; mode?: "signin" | "signup" };
    if (mode === "signin") {
      const existing = await prisma.user.findUnique({ where: { phone } });
      if (!existing) {
        return reply.code(404).send({
          error: "You need to create the account first.",
          code: "ACCOUNT_NOT_FOUND",
        });
      }
    }
    await sendOtp(phone);
    return { ok: true, mockHint: (process.env.OTP_MODE ?? "mock") === "mock" ? "Use 123456" : undefined };
  });

  app.post(
    "/verify-otp",
    {
      config: { rateLimit: { max: 10, timeWindow: 60_000 } },
      preHandler: [validate(VerifyOtpSchema)],
    },
    async (req, reply) => {
    const { phone, otp, name, mode, totpCode } = req.body as {
      phone: string;
      otp: string;
      name?: string;
      mode?: "signin" | "signup";
      totpCode?: string;
    };
    const ok = await verifyOtp(phone, otp);
    if (!ok) return reply.code(400).send({ error: "Invalid or expired OTP" });

    let user = await prisma.user.findUnique({ where: { phone } });
    if (mode === "signin" && !user) {
      return reply.code(404).send({
        error: "You need to create the account first.",
        code: "ACCOUNT_NOT_FOUND",
      });
    }
    const isNewUser = !user;
    if (!user) {
      user = await prisma.user.create({
        data: { phone, phoneVerified: true, name: name ?? null, referralCode: makeReferralCode() },
      });
    } else if (!user.phoneVerified || (name && !user.name) || !user.referralCode) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          phoneVerified: true,
          ...(name && !user.name ? { name } : {}),
          ...(!user.referralCode ? { referralCode: makeReferralCode() } : {}),
        },
      });
    }
    if (user.status === "BLOCKED") return reply.code(403).send({ error: "ACCOUNT_BLOCKED" });
    if (user.status === "SUSPENDED") return reply.code(403).send({ error: "ACCOUNT_SUSPENDED" });

    if (user.totpEnabled && user.totpSecret) {
      if (!totpCode) {
        return reply.code(401).send({
          error: "2FA authenticator code is required for this account",
          code: "TOTP_REQUIRED",
        });
      }
      if (!verifyTotp(user.totpSecret, totpCode)) {
        return reply.code(401).send({ error: "Invalid 2FA authenticator code", code: "INVALID_TOTP" });
      }
    }

    const refreshToken = signRefresh({ sub: user.id, phone: user.phone, role: user.role });
    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + 30 * 86_400_000),
      },
    });

    const techStaffCount = await prisma.providerStaff.count({ where: { userId: user.id, active: true } });
    const isTechnician = user.role === "TECHNICIAN" || techStaffCount > 0;
    const userPayload = { ...user, isTechnician };

    if ((STAFF_ADMIN_ROLES as readonly string[]).includes(user.role)) {
      const adminToken = signAdmin({ sub: user.id, phone: user.phone, role: user.role });
      return {
        user: userPayload,
        isNewUser,
        adminToken,
        permissions: getRolePermissions(user.role),
        accessToken: signAccess({ sub: user.id, phone: user.phone, role: user.role }),
        refreshToken,
      };
    }
    return {
      user: userPayload,
      isNewUser,
      permissions: getRolePermissions(user.role),
      accessToken: signAccess({ sub: user.id, phone: user.phone, role: user.role }),
      refreshToken,
    };
  });

  app.post("/refresh", async (req, reply) => {
    const { refreshToken } = (req.body ?? {}) as { refreshToken?: string };
    if (!refreshToken) return reply.code(400).send({ error: "Missing refreshToken" });
    try {
      const p = verifyRefresh(refreshToken);
      const tokenHash = hashToken(refreshToken);
      const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });
      if (stored && (stored.revokedAt || stored.expiresAt < new Date())) {
        return reply.code(401).send({ error: "Refresh token revoked or expired" });
      }
      const user = await prisma.user.findUnique({ where: { id: p.sub } });
      if (!user || user.status === "BLOCKED" || user.status === "SUSPENDED") {
        return reply.code(401).send({ error: "Invalid session" });
      }
      const nextRefresh = signRefresh({ sub: user.id, phone: user.phone, role: user.role });
      if (stored) {
        await prisma.$transaction([
          prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } }),
          prisma.refreshToken.create({
            data: {
              userId: user.id,
              tokenHash: hashToken(nextRefresh),
              expiresAt: new Date(Date.now() + 30 * 86_400_000),
            },
          }),
        ]);
      }
      return {
        accessToken: signAccess({ sub: user.id, phone: user.phone, role: user.role }),
        refreshToken: nextRefresh,
      };
    } catch {
      return reply.code(401).send({ error: "Invalid refresh token" });
    }
  });

  app.post("/logout", async (req) => {
    const { refreshToken } = (req.body ?? {}) as { refreshToken?: string };
    if (refreshToken) {
      await prisma.refreshToken.updateMany({
        where: { tokenHash: hashToken(refreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return { ok: true };
  });

  app.post("/admin/totp/setup", { preHandler: [requireAuth] }, async (req, reply) => {
    if (!(STAFF_ADMIN_ROLES as readonly string[]).includes(req.userRole ?? "")) {
      return reply.code(403).send({ error: "Staff role required" });
    }
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) return reply.code(404).send({ error: "User not found" });
    const secret = generateTotpSecret();
    await prisma.user.update({ where: { id: user.id }, data: { totpSecret: secret } });
    return { secret, otpauthUri: buildTotpUri(secret, user.phone) };
  });

  app.post("/admin/totp/enable", { preHandler: [requireAuth] }, async (req, reply) => {
    const code = String((req.body as { code?: string })?.code ?? "");
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user?.totpSecret) return reply.code(400).send({ error: "Run TOTP setup first" });
    if (!verifyTotp(user.totpSecret, code)) {
      return reply.code(400).send({ error: "Invalid 6-digit authenticator code" });
    }
    await prisma.user.update({ where: { id: user.id }, data: { totpEnabled: true } });
    return { ok: true, totpEnabled: true };
  });

  app.post("/admin/totp/disable", { preHandler: [requireAuth] }, async (req) => {
    await prisma.user.update({
      where: { id: req.userId! },
      data: { totpEnabled: false, totpSecret: null },
    });
    return { ok: true, totpEnabled: false };
  });

  app.get("/me", { preHandler: [requireAuth] }, async (req) => {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      include: { providerProfile: { include: { district: true, services: { include: { service: true } } } } },
    });
    const techStaffCount = user ? await prisma.providerStaff.count({ where: { userId: user.id, active: true } }) : 0;
    const isTechnician = Boolean(user && (user.role === "TECHNICIAN" || techStaffCount > 0));
    return { user: user ? { ...user, isTechnician } : null, permissions: user ? getRolePermissions(user.role) : [] };
  });

  app.patch("/me", { preHandler: [requireAuth] }, async (req, reply) => {
    const body = (req.body ?? {}) as { name?: unknown; savedMeasurements?: unknown };
    const name = typeof body.name === "string" ? body.name.trim() : undefined;
    if (name !== undefined && (name.length < 2 || name.length > 80)) {
      return reply.code(400).send({ error: "Name must be between 2 and 80 characters" });
    }
    const hasMeas = body.savedMeasurements !== undefined && (body.savedMeasurements === null || typeof body.savedMeasurements === "object");
    if (name === undefined && !hasMeas) {
      return reply.code(400).send({ error: "Provide name or savedMeasurements to update" });
    }
    const user = await prisma.user.update({
      where: { id: req.userId! },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(hasMeas ? { savedMeasurements: body.savedMeasurements as never } : {}),
      },
    });
    return { user };
  });

  app.get("/addresses", { preHandler: [requireAuth] }, async (req) => {
    const addresses = await prisma.savedAddress.findMany({
      where: { userId: req.userId! },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });
    return { addresses };
  });

  app.post("/addresses", { preHandler: [requireAuth] }, async (req, reply) => {
    const body = (req.body ?? {}) as { label?: unknown; addressText?: unknown; pincode?: unknown; isDefault?: unknown };
    const label = typeof body.label === "string" ? body.label.trim() : "";
    const addressText = typeof body.addressText === "string" ? body.addressText.trim() : "";
    const pincode = typeof body.pincode === "string" ? body.pincode.trim() : undefined;
    const isDefault = Boolean(body.isDefault);
    if (label.length < 1 || label.length > 40) return reply.code(400).send({ error: "Label is required" });
    if (addressText.length < 5 || addressText.length > 300) return reply.code(400).send({ error: "Address must be 5-300 chars" });
    if (isDefault) {
      await prisma.savedAddress.updateMany({ where: { userId: req.userId! }, data: { isDefault: false } });
    }
    const address = await prisma.savedAddress.create({
      data: { userId: req.userId!, label, addressText, pincode: pincode || null, isDefault },
    });
    return reply.code(201).send({ address });
  });

  app.delete("/addresses/:id", { preHandler: [requireAuth] }, async (req) => {
    const { id } = req.params as { id: string };
    await prisma.savedAddress.deleteMany({ where: { id, userId: req.userId! } });
    return { ok: true };
  });

  app.post("/push-token", { preHandler: [requireAuth] }, async (req, reply) => {
    const body = (req.body ?? {}) as { token?: unknown; platform?: unknown };
    const token = typeof body.token === "string" ? body.token.trim() : "";
    const platform = typeof body.platform === "string" && body.platform.trim() ? body.platform.trim().slice(0, 20) : "android";
    if (token.length < 8 || token.length > 300) {
      return reply.code(400).send({ error: "Valid push token required" });
    }
    const row = await prisma.devicePushToken.upsert({
      where: { token },
      update: { userId: req.userId!, platform, active: true },
      create: { userId: req.userId!, token, platform, active: true },
    });
    return { ok: true, pushToken: row };
  });

  app.delete("/push-token", { preHandler: [requireAuth] }, async (req) => {
    const token = typeof (req.body as { token?: unknown })?.token === "string"
      ? (req.body as { token: string }).token.trim()
      : "";
    if (token) {
      await prisma.devicePushToken.updateMany({
        where: { token, userId: req.userId! },
        data: { active: false },
      });
    }
    return { ok: true };
  });
}
