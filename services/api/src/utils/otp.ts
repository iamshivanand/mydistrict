import crypto from "crypto";
import { prisma } from "./db";

const MAX_OTP_ATTEMPTS = Number(process.env.MAX_OTP_ATTEMPTS ?? 5);

// Dev mock: OTP_MODE=mock logs code to console. Prod: plug MSG91/Twilio here.
export async function sendOtp(phone: string): Promise<string> {
  const isMock = (process.env.OTP_MODE ?? "mock") === "mock" && process.env.NODE_ENV !== "production";
  const code = isMock
    ? "123456"
    : crypto.randomInt(100000, 1000000).toString();
  await prisma.otpCode.create({
    data: { phone, code, expiresAt: new Date(Date.now() + 5 * 60 * 1000) },
  });
  if (isMock) {
    console.log(`[OTP mock] ${phone} -> ${code}`);
  } else {
    const msg91Key = process.env.MSG91_AUTH_KEY?.trim();
    const templateId = process.env.MSG91_TEMPLATE_ID?.trim();
    if (msg91Key && templateId) {
      await fetch("https://control.msg91.com/api/v5/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json", authkey: msg91Key },
        body: JSON.stringify({ template_id: templateId, mobile: `91${phone}`, otp: code }),
      }).catch((err) => console.error("[OTP prod] MSG91 error:", err));
    } else {
      console.log(`[OTP prod] send code to ${phone}`);
    }
  }
  return code;
}

export async function verifyOtp(phone: string, code: string): Promise<boolean> {
  const latest = await prisma.otpCode.findFirst({
    where: { phone },
    orderBy: { createdAt: "desc" },
  });
  if (!latest) return false;
  if (latest.expiresAt < new Date()) return false;
  if (latest.attempts >= MAX_OTP_ATTEMPTS) return false;
  if (latest.code !== code) {
    await prisma.otpCode.update({ where: { id: latest.id }, data: { attempts: { increment: 1 } } });
    return false;
  }
  await prisma.otpCode.deleteMany({ where: { phone } });
  return true;
}
