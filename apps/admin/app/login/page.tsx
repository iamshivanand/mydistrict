"use client";
import { useState } from "react";
import { createApiClient } from "@mydistrict/api-client";
import { setAdminUser, type AdminUserInfo } from "../../lib/api";

const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export default function AdminLogin() {
  const [phone, setPhone] = useState(process.env.NODE_ENV === "production" ? "" : "9999999999");
  const [otp, setOtp] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [needsTotp, setNeedsTotp] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ text: "", type: "" });

  const client = createApiClient({ baseUrl, getToken: () => null });

  async function sendOtp() {
    setLoading(true);
    setMsg({ text: "", type: "" });
    try {
      await client.post("/auth/send-otp", { phone });
      setMsg({ text: "OTP sent! Check console for dev OTP (123456).", type: "ok" });
      setStep(2);
    } catch (e) {
      setMsg({ text: `Error: ${(e as Error).message}`, type: "err" });
    } finally {
      setLoading(false);
    }
  }

  async function verifyOtp() {
    setLoading(true);
    setMsg({ text: "", type: "" });
    try {
      const d = await client.post<{ adminToken?: string; token?: string; user?: AdminUserInfo; permissions?: string[] }>(
        "/auth/verify-otp",
        { phone, otp, ...(totpCode.trim() ? { totpCode: totpCode.trim() } : {}) }
      );
      const token = d.adminToken ?? d.token ?? "";
      if (!token) throw new Error("No admin token returned — ensure this phone has a staff or admin role.");
      localStorage.setItem("md_admin_token", token);
      if (d.user) {
        setAdminUser({ ...d.user, permissions: d.permissions });
      }
      setMsg({ text: "✓ Logged in! Redirecting…", type: "ok" });
      const role = d.user?.role;
      const target =
        role === "ONBOARDING_MANAGER"
          ? "/providers"
          : role === "EVENT_MANAGER"
            ? "/events"
            : role === "SUPPORT_AGENT"
              ? "/disputes"
              : "/";
      setTimeout(() => { window.location.href = target; }, 900);
    } catch (e) {
      const text = (e as Error).message;
      if (text.includes("2FA") || text.includes("TOTP_REQUIRED") || text.includes("authenticator")) {
        setNeedsTotp(true);
      }
      setMsg({ text: `Error: ${text}`, type: "err" });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-logo">
          <div className="login-logo-mark">M</div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700 }}>MyDistrict</div>
            <div style={{ fontSize: 11, color: "var(--text-dim)" }}>Admin Panel</div>
          </div>
        </div>

        <div className="login-title">Admin Login</div>
        <div className="login-sub">
          {process.env.NODE_ENV === "production" ? (
            "OTP-based administrator authentication."
          ) : (
            <>
              Super-admin: <strong>9999999999</strong> · Onboarding: <strong>7777777777</strong> · Event Mgr: <strong>7777777771</strong> · Support: <strong>7777777772</strong> · OTP <strong>123456</strong>
            </>
          )}
        </div>

        {msg.text && (
          <div className={`msg msg-${msg.type === "ok" ? "ok" : "err"}`}>{msg.text}</div>
        )}

        {step === 1 && (
          <div className="login-step">
            <div className="form-col" style={{ marginBottom: 12 }}>
              <label className="form-label">Phone Number</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit mobile number"
                maxLength={10}
              />
            </div>
            <button className="btn btn-primary" style={{ width: "100%" }} onClick={sendOtp} disabled={loading}>
              {loading ? "Sending…" : "Send OTP →"}
            </button>
          </div>
        )}

        {step === 2 && (
          <div className="login-step">
            <div className="form-col" style={{ marginBottom: 12 }}>
              <label className="form-label">Enter OTP</label>
              <input
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="6-digit OTP"
                maxLength={6}
                autoFocus
              />
            </div>
            {needsTotp && (
              <div className="form-col" style={{ marginBottom: 12 }}>
                <label className="form-label">2FA Authenticator Code (6 digits)</label>
                <input
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="6-digit TOTP code"
                  maxLength={6}
                />
              </div>
            )}
            <div style={{ display: "flex", gap: 10 }}>
              <button className="btn btn-ghost" onClick={() => setStep(1)} disabled={loading}>
                ← Back
              </button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={verifyOtp} disabled={loading}>
                {loading ? "Verifying…" : "Verify & Login"}
              </button>
            </div>
          </div>
        )}

        <div style={{ marginTop: 20, fontSize: 11, color: "var(--text-dim)", textAlign: "center" }}>
          Promote users to ADMIN via DB: <code style={{ background: "rgba(255,255,255,0.07)", padding: "1px 6px", borderRadius: 4 }}>role=ADMIN</code>
        </div>
      </div>
    </div>
  );
}
