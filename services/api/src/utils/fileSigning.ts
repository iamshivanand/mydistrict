import crypto from "crypto";

const SIGN_SECRET =
  process.env.FILE_SIGNING_SECRET ??
  process.env.JWT_ADMIN_SECRET ??
  "dev-file-signing-secret-change-me";

export function signFileAccess(filename: string, ttlSeconds = 900): { exp: number; sig: string } {
  const clean = filename.replace(/^.*\//, "");
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = crypto
    .createHmac("sha256", SIGN_SECRET)
    .update(`${clean}:${exp}`)
    .digest("hex");
  return { exp, sig };
}

export function verifyFileAccess(filename: string, expStr?: string, sig?: string): boolean {
  if (!expStr || !sig) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const clean = filename.replace(/^.*\//, "");
  const expected = crypto
    .createHmac("sha256", SIGN_SECRET)
    .update(`${clean}:${exp}`)
    .digest("hex");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
