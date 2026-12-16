import crypto from "crypto";
import jwt from "jsonwebtoken";

const DEV_ACCESS = "dev-access-secret-change-me-32chars-min";
const DEV_REFRESH = "dev-refresh-secret-change-me-32chars-min";
const DEV_ADMIN = "dev-admin-secret-change-me-32chars-min";

const ACCESS = process.env.JWT_ACCESS_SECRET ?? DEV_ACCESS;
const REFRESH = process.env.JWT_REFRESH_SECRET ?? DEV_REFRESH;
const ADMIN = process.env.JWT_ADMIN_SECRET ?? DEV_ADMIN;

if (process.env.NODE_ENV === "production") {
  for (const [name, val, def] of [
    ["JWT_ACCESS_SECRET", ACCESS, DEV_ACCESS],
    ["JWT_REFRESH_SECRET", REFRESH, DEV_REFRESH],
    ["JWT_ADMIN_SECRET", ADMIN, DEV_ADMIN],
  ] as const) {
    if (!val || val === def || val.length < 32) {
      throw new Error(`${name} must be configured (>= 32 chars) in production`);
    }
  }
}

export interface TokenPayload { sub: string; phone: string; role: string; kind: "access" | "refresh" | "admin"; }

export function signAccess(p: Omit<TokenPayload, "kind">) {
  return jwt.sign({ ...p, kind: "access", jti: crypto.randomUUID() }, ACCESS, { expiresIn: "15m" });
}
export function signRefresh(p: Omit<TokenPayload, "kind">) {
  return jwt.sign({ ...p, kind: "refresh", jti: crypto.randomUUID() }, REFRESH, { expiresIn: "30d" });
}
export function signAdmin(p: Omit<TokenPayload, "kind">) {
  return jwt.sign({ ...p, kind: "admin" }, ADMIN, { expiresIn: "8h" });
}
export function verifyAccess(t: string): TokenPayload { return jwt.verify(t, ACCESS) as TokenPayload; }
export function verifyRefresh(t: string): TokenPayload { return jwt.verify(t, REFRESH) as TokenPayload; }
export function verifyAdmin(t: string): TokenPayload { return jwt.verify(t, ADMIN) as TokenPayload; }
