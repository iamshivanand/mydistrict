"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, clearAuthTokens, getStoredToken, saveAuthTokens } from "../../lib/api";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/account";

  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [alreadySignedIn, setAlreadySignedIn] = useState(false);
  const [msg, setMsg] = useState<{ text: string; kind: "ok" | "err" } | null>(null);

  useEffect(() => {
    if (getStoredToken()) {
      setAlreadySignedIn(true);
    }
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  function normalizePhone(val: string) {
    return val.replace(/\D/g, "").slice(0, 10);
  }

  async function sendOtp(e?: React.FormEvent) {
    e?.preventDefault();
    const cleanPhone = normalizePhone(phone);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setMsg({ text: "Please enter a valid 10-digit Indian mobile number.", kind: "err" });
      return;
    }
    setLoading(true);
    setMsg(null);
    try {
      const res = await api().post<{ ok: boolean; mockHint?: string }>("/auth/send-otp", {
        phone: cleanPhone,
      });
      setPhone(cleanPhone);
      setStep("otp");
      setCooldown(30);
      setMsg({
        text: res.mockHint
          ? `OTP sent to ${cleanPhone} (${res.mockHint}).`
          : `OTP sent to ${cleanPhone}.`,
        kind: "ok",
      });
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    } finally {
      setLoading(false);
    }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    const cleanOtp = otp.replace(/\D/g, "").slice(0, 6);
    if (cleanOtp.length !== 6) {
      setMsg({ text: "Please enter the 6-digit OTP.", kind: "err" });
      return;
    }
    setLoading(true);
    setMsg(null);
    try {
      const d = await api().post<{
        accessToken: string;
        refreshToken?: string;
        user: { name?: string | null };
      }>("/auth/verify-otp", {
        phone,
        otp: cleanOtp,
        ...(name.trim().length >= 2 ? { name: name.trim() } : {}),
      });
      saveAuthTokens(d.accessToken, d.refreshToken);
      setMsg({
        text: `Signed in${d.user?.name ? ` as ${d.user.name}` : ""}! Redirecting…`,
        kind: "ok",
      });
      setTimeout(() => {
        router.push(nextPath.startsWith("/") ? nextPath : "/account");
      }, 600);
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    } finally {
      setLoading(false);
    }
  }

  if (alreadySignedIn) {
    return (
      <div style={{ maxWidth: 440, margin: "40px auto" }}>
        <div className="card" style={{ textAlign: "center" }}>
          <span className="pill pill-green" style={{ marginBottom: 12 }}>
            ✓ Signed In
          </span>
          <h2 style={{ margin: "0 0 8px" }}>You are already logged in</h2>
          <p style={{ margin: "0 0 20px", color: "#64748b", fontSize: 14 }}>
            Manage your profile, view your bookings, or switch to another account.
          </p>
          <div style={{ display: "grid", gap: 10 }}>
            <a href="/account" className="btn" style={{ width: "100%" }}>
              Go to My Account
            </a>
            <a href="/bookings" className="btn btn-outline" style={{ width: "100%" }}>
              View My Bookings
            </a>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                clearAuthTokens();
                setAlreadySignedIn(false);
              }}
            >
              Sign Out & Switch Number
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 440, margin: "40px auto" }}>
      <div className="card">
        <span className="pill pill-blue" style={{ marginBottom: 10 }}>
          {step === "phone" ? "Step 1 of 2 · Mobile Verification" : "Step 2 of 2 · Enter OTP"}
        </span>
        <h2 style={{ margin: "0 0 6px" }}>
          {step === "phone" ? "Login to MyDistrict" : "Verify your OTP"}
        </h2>
        <p style={{ margin: "0 0 20px", color: "#64748b", fontSize: 14 }}>
          {step === "phone"
            ? "Use your 10-digit mobile number. New accounts are created automatically."
            : `Enter the 6-digit verification code sent to +91 ${phone}.`}
        </p>

        {step === "phone" ? (
          <form onSubmit={sendOtp} style={{ display: "grid", gap: 12 }}>
            <div>
              <label className="field-label">Mobile Number</label>
              <input
                className="input"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder="10-digit mobile (e.g. 9876543210)"
                value={phone}
                onChange={(e) => setPhone(normalizePhone(e.target.value))}
                required
              />
            </div>
            <div>
              <label className="field-label">Your Name (optional, for new users)</label>
              <input
                className="input"
                type="text"
                maxLength={80}
                placeholder="e.g. Priya Sharma"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <button type="submit" className="btn" style={{ width: "100%" }} disabled={loading}>
              {loading ? "Sending OTP…" : "Send OTP →"}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyOtp} style={{ display: "grid", gap: 12 }}>
            <div>
              <label className="field-label">6-Digit OTP</label>
              <input
                className="input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                autoFocus
                required
              />
            </div>
            <button type="submit" className="btn" style={{ width: "100%" }} disabled={loading}>
              {loading ? "Verifying…" : "Verify & Sign In"}
            </button>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ flex: 1 }}
                disabled={loading || cooldown > 0}
                onClick={() => sendOtp()}
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend OTP"}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ flex: 1 }}
                disabled={loading}
                onClick={() => {
                  setStep("phone");
                  setOtp("");
                  setMsg(null);
                }}
              >
                Change Number
              </button>
            </div>
          </form>
        )}

        {msg && (
          <div className={`alert ${msg.kind === "err" ? "alert-err" : "alert-ok"}`}>{msg.text}</div>
        )}

        <p style={{ margin: "18px 0 0", fontSize: 12, color: "#64748b", textAlign: "center" }}>
          By continuing, you agree to our <a href="/terms">Terms of Service</a> and{" "}
          <a href="/privacy">Privacy Policy</a>.
        </p>
      </div>
    </div>
  );
}

export default function Login() {
  return (
    <Suspense fallback={<div style={{ padding: 40, textAlign: "center" }}>Loading…</div>}>
      <LoginForm />
    </Suspense>
  );
}
