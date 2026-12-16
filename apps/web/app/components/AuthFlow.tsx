"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, clearAuthTokens, getStoredToken, saveAuthTokens } from "../../lib/api";

type AuthMode = "signin" | "signup";
type AccountType = "CONSUMER" | "PROVIDER";

function AuthFormInner({ defaultMode }: { defaultMode: AuthMode }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "";
  const urlMode = searchParams.get("mode") === "signup" ? "signup" : defaultMode;
  const initialPhone = (searchParams.get("phone") || "").replace(/\D/g, "").slice(0, 10);
  const reason = searchParams.get("reason");

  const [mode, setMode] = useState<AuthMode>(urlMode);
  const [accountType, setAccountType] = useState<AccountType>("CONSUMER");
  const [phone, setPhone] = useState(initialPhone);
  const [name, setName] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [alreadySignedIn, setAlreadySignedIn] = useState(false);
  const [msg, setMsg] = useState<{ text: string; kind: "ok" | "err" } | null>(
    reason === "no-account"
      ? { text: "You need to create the account first.", kind: "err" }
      : null
  );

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
    if (mode === "signup" && name.trim().length < 2) {
      setMsg({ text: "Please enter your full name (at least 2 characters).", kind: "err" });
      return;
    }
    setLoading(true);
    setMsg(null);
    try {
      const res = await api().post<{ ok: boolean; mockHint?: string }>("/auth/send-otp", {
        phone: cleanPhone,
        mode,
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
      const e = err as Error & { status?: number; code?: string };
      if (mode === "signin" && (e.status === 404 || e.code === "ACCOUNT_NOT_FOUND")) {
        setMode("signup");
        setStep("phone");
        setMsg({ text: "You need to create the account first.", kind: "err" });
        router.replace(`/signup?phone=${cleanPhone}&reason=no-account`);
        return;
      }
      setMsg({ text: e.message, kind: "err" });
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
        user: { name?: string | null; role?: string };
      }>("/auth/verify-otp", {
        phone,
        otp: cleanOtp,
        mode,
        ...(name.trim().length >= 2 ? { name: name.trim() } : {}),
      });
      saveAuthTokens(d.accessToken, d.refreshToken);

      const target =
        mode === "signup" && accountType === "PROVIDER"
          ? "/become-provider"
          : nextPath.startsWith("/")
            ? nextPath
            : "/account";

      setMsg({
        text:
          mode === "signup"
            ? `Account ready${d.user?.name ? ` for ${d.user.name}` : ""}! Redirecting…`
            : `Signed in${d.user?.name ? ` as ${d.user.name}` : ""}! Redirecting…`,
        kind: "ok",
      });
      setTimeout(() => {
        router.push(target);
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
              Sign Out &amp; Switch Number
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 460, margin: "36px auto" }}>
      <div className="card">
        {/* Mode Switcher */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 6,
            padding: 4,
            borderRadius: 12,
            background: "#f1f5f9",
            marginBottom: 18,
          }}
        >
          <button
            type="button"
            className={`btn btn-sm ${mode === "signin" ? "" : "btn-outline"}`}
            style={mode === "signin" ? {} : { border: "none", background: "transparent", color: "#475569" }}
            onClick={() => {
              setMode("signin");
              setStep("phone");
              setMsg(null);
            }}
          >
            Login / Sign In
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === "signup" ? "" : "btn-outline"}`}
            style={mode === "signup" ? {} : { border: "none", background: "transparent", color: "#475569" }}
            onClick={() => {
              setMode("signup");
              setStep("phone");
              setMsg(null);
            }}
          >
            Create Account
          </button>
        </div>

        <span className="pill pill-blue" style={{ marginBottom: 10 }}>
          {step === "phone" ? "Step 1 of 2 · Mobile Verification" : "Step 2 of 2 · Enter OTP"}
        </span>
        <h2 style={{ margin: "0 0 6px" }}>
          {step === "otp"
            ? "Verify your OTP"
            : mode === "signup"
              ? "Sign Up for MyDistrict"
              : "Login to MyDistrict"}
        </h2>
        <p style={{ margin: "0 0 20px", color: "#64748b", fontSize: 14 }}>
          {step === "otp"
            ? `Enter the 6-digit verification code sent to +91 ${phone}.`
            : mode === "signup"
              ? "Create your free Consumer or Service Provider account using your mobile number."
              : "Sign in with your 10-digit mobile number."}
        </p>

        {step === "phone" ? (
          <form onSubmit={sendOtp} style={{ display: "grid", gap: 12 }}>
            {mode === "signup" && (
              <>
                <div>
                  <label className="field-label">Full Name *</label>
                  <input
                    className="input"
                    type="text"
                    maxLength={80}
                    placeholder="e.g. Priya Sharma"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="field-label">I want to join as</label>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${accountType === "CONSUMER" ? "" : "btn-outline"}`}
                      onClick={() => setAccountType("CONSUMER")}
                    >
                      🏠 Book Services
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${accountType === "PROVIDER" ? "" : "btn-outline"}`}
                      onClick={() => setAccountType("PROVIDER")}
                    >
                      🛠️ Offer Services
                    </button>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="field-label">Mobile Number *</label>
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

            <button type="submit" className="btn" style={{ width: "100%" }} disabled={loading}>
              {loading ? "Sending OTP…" : mode === "signup" ? "Continue & Send OTP →" : "Send OTP →"}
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
              {loading ? "Verifying…" : mode === "signup" ? "Verify & Create Account" : "Verify & Sign In"}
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

export function AuthFlow({ defaultMode = "signin" }: { defaultMode?: AuthMode }) {
  return (
    <Suspense fallback={<div style={{ padding: 40, textAlign: "center" }}>Loading…</div>}>
      <AuthFormInner defaultMode={defaultMode} />
    </Suspense>
  );
}
