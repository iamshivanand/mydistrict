"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, clearAuthTokens, getStoredToken } from "../../lib/api";

interface SavedAddr {
  id: string;
  label: string;
  addressText: string;
  pincode?: string | null;
}

interface AccountUser {
  id: string;
  phone: string;
  name?: string | null;
  role: string;
  status: string;
  providerProfile?: {
    id: string;
    displayName: string;
    verificationStatus: string;
    rejectionReason?: string | null;
    district?: { name: string };
  } | null;
}

const KYC_PILL: Record<string, string> = {
  APPROVED: "pill-green",
  PENDING: "pill-yellow",
  REJECTED: "pill-red",
  SUSPENDED: "pill-red",
};

export default function AccountPage() {
  const router = useRouter();
  const [user, setUser] = useState<AccountUser | null>(null);
  const [addresses, setAddresses] = useState<SavedAddr[]>([]);
  const [wallet, setWallet] = useState<{
    walletBalance: number;
    referralCode: string | null;
    referredById: string | null;
    entries: Array<{ id: string; amount: number; type: string; reason: string; createdAt: string }>;
  } | null>(null);
  const [refInput, setRefInput] = useState("");
  const [rewardAmt, setRewardAmt] = useState(100);
  const [carePassName, setCarePassName] = useState<string | null>(null);
  const [logbook, setLogbook] = useState<Array<{ bookingId: string; serviceName: string; providerId: string; providerName: string; daysUntilDue: number; urgency: string; recommendedAction: string }>>([]);
  const [pools, setPools] = useState<Array<{ id: string; pincode: string; targetDate: string; joinedCount: number; minHomes: number; discountPct: number; status: string }>>([]);
  const [poolPin, setPoolPin] = useState("");
  const [poolDate, setPoolDate] = useState(() => new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10));
  const [name, setName] = useState("");
  const [addrForm, setAddrForm] = useState({ label: "Home", addressText: "", pincode: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; kind: "ok" | "err" } | null>(null);

  async function loadAll() {
    try {
      const [meRes, addrRes, walletRes, pubRes, cpRes, poolRes, logRes] = await Promise.all([
        api().get<{ user: AccountUser }>("/auth/me"),
        api().get<{ addresses: SavedAddr[] }>("/auth/addresses").catch(() => ({ addresses: [] })),
        api().get<{
          walletBalance: number;
          referralCode: string | null;
          referredById: string | null;
          entries: Array<{ id: string; amount: number; type: string; reason: string; createdAt: string }>;
        }>("/coupons/wallet").catch(() => null),
        api().get<{ config?: { referralRewardAmount?: number } }>("/platform/public").catch(() => ({})),
        api().get<{ activePass?: { planSnapshot?: { name?: string } } | null }>("/care-pass/me").catch(() => ({})),
        api().get<{ pools?: Array<{ id: string; pincode: string; targetDate: string; joinedCount: number; minHomes: number; discountPct: number; status: string }> }>("/group-pools").catch(() => ({ pools: [] })),
        api().get<{ items?: Array<{ bookingId: string; serviceName: string; providerId: string; providerName: string; daysUntilDue: number; urgency: string; recommendedAction: string }> }>("/bookings/maintenance-logbook").catch(() => ({ items: [] })),
      ]);
      if (pubRes && "config" in pubRes && pubRes.config?.referralRewardAmount != null) {
        setRewardAmt(pubRes.config.referralRewardAmount);
      }
      setCarePassName(cpRes && "activePass" in cpRes ? cpRes.activePass?.planSnapshot?.name ?? null : null);
      setPools(poolRes && "pools" in poolRes ? poolRes.pools ?? [] : []);
      setLogbook(logRes && "items" in logRes ? logRes.items ?? [] : []);
      setUser(meRes.user);
      setName(meRes.user?.name ?? "");
      setAddresses(addrRes.addresses ?? []);
      setWallet(walletRes);
    } catch {
      router.replace("/login?next=/account");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/login?next=/account");
      return;
    }
    loadAll();
  }, [router]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await api().patch<{ user: AccountUser }>("/auth/me", { name });
      setUser((prev) => (prev ? { ...prev, name: res.user.name } : prev));
      window.dispatchEvent(new Event("md-auth-change"));
      setMsg({ text: "Profile updated.", kind: "ok" });
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    } finally {
      setSaving(false);
    }
  }

  async function addAddress(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      await api().post("/auth/addresses", addrForm);
      setAddrForm({ label: "Home", addressText: "", pincode: "" });
      setMsg({ text: "Address saved.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function removeAddress(id: string) {
    try {
      await api().request(`/auth/addresses/${id}`, "DELETE");
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  function logout() {
    clearAuthTokens();
    router.push("/");
  }

  async function applyReferral(e: React.FormEvent) {
    e.preventDefault();
    if (!refInput.trim()) return;
    setMsg(null);
    try {
      const res = await api().post<{ message: string }>("/coupons/apply-referral", { code: refInput.trim() });
      setRefInput("");
      setMsg({ text: res.message, kind: "ok" });
      void loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  if (loading) return <div className="card">Loading your account…</div>;
  if (!user) return null;

  return (
    <div style={{ display: "grid", gap: 20, maxWidth: 760, margin: "0 auto" }}>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div>
            <span className="pill pill-blue">{user.role}</span>
            <h1 style={{ margin: "8px 0 4px", fontSize: 24 }}>{user.name || "MyDistrict Member"}</h1>
            <p style={{ margin: 0, color: "#64748b", fontSize: 14 }}>+91 {user.phone}</p>
          </div>
          <button type="button" className="btn btn-outline" onClick={logout}>
            Sign Out
          </button>
        </div>

        <form onSubmit={saveProfile} style={{ display: "grid", gap: 12, marginTop: 20, maxWidth: 420 }}>
          <div>
            <label className="field-label">Display Name</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your full name"
              minLength={2}
              maxLength={80}
              required
            />
          </div>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? "Saving…" : "Save Name"}
          </button>
        </form>
        {msg && (
          <div className={`alert ${msg.kind === "err" ? "alert-err" : "alert-ok"}`}>{msg.text}</div>
        )}
      </div>

      {/* Wallet & Referrals + Subscriptions Quick Link */}
      <div className="card" style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3 style={{ margin: 0 }}>💰 MyDistrict Wallet &amp; Referrals</h3>
            <div style={{ fontSize: 13, color: "#64748b", marginTop: 2 }}>
              Earn ₹100 wallet credit for every neighbour you refer after their first completed booking.
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span className="pill pill-green" style={{ fontSize: 15, fontWeight: 800 }}>
              ₹{wallet?.walletBalance ?? 0}
            </span>
            <a href="/subscriptions" className="btn btn-outline btn-sm">🔁 My Subscriptions</a>
          </div>
        </div>

        {wallet?.referralCode && (
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", background: "#f8fafc", padding: 10, borderRadius: 10, border: "1px solid var(--border)" }}>
            <span style={{ fontSize: 13 }}>Your Referral Code:</span>
            <strong style={{ fontFamily: "monospace", fontSize: 15, color: "#1d4ed8" }}>{wallet.referralCode}</strong>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                void navigator.clipboard?.writeText(wallet.referralCode!);
                setMsg({ text: "Referral code copied!", kind: "ok" });
              }}
            >
              📋 Copy
            </button>
            <a
              className="btn btn-sm"
              style={{ background: "#16a34a", color: "#fff" }}
              href={`https://wa.me/?text=${encodeURIComponent(`Join MyDistrict for verified local services! Use my referral code ${wallet.referralCode} to earn ₹${rewardAmt} credit on your first booking.`)}`}
              target="_blank"
              rel="noreferrer"
            >
              💬 Share on WhatsApp
            </a>
          </div>
        )}

        {wallet && !wallet.referredById && (
          <form onSubmit={applyReferral} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              className="input"
              style={{ maxWidth: 220 }}
              placeholder="Have a referral code?"
              value={refInput}
              onChange={(e) => setRefInput(e.target.value.toUpperCase())}
            />
            <button type="submit" className="btn btn-outline btn-sm">Apply Code</button>
          </form>
        )}

        {(wallet?.entries ?? []).length > 0 && (
          <div style={{ display: "grid", gap: 6, marginTop: 4 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b" }}>RECENT WALLET ACTIVITY</div>
            {(wallet?.entries ?? []).slice(0, 5).map((en) => (
              <div key={en.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                <span>{en.reason}</span>
                <strong style={{ color: en.type === "CREDIT" ? "#15803d" : "#dc2626" }}>
                  {en.type === "CREDIT" ? "+" : "-"}₹{en.amount}
                </strong>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Family Care Pass, Home Maintenance Logbook & Mohalla Group Pools */}
      <div className="card" style={{ display: "grid", gap: 12 }}>
        <h3 style={{ margin: 0 }}>🛠️ Home Maintenance Logbook</h3>
        {logbook.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>
            Completed AC, RO, pest control &amp; cleaning services appear here with automatic seasonal reminders.
          </p>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            {logbook.slice(0, 5).map((item) => (
              <div key={item.bookingId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 10, border: "1px solid var(--border)", borderRadius: 10, flexWrap: "wrap", gap: 8 }}>
                <div>
                  <strong>{item.serviceName}</strong> · <span style={{ fontSize: 12.5, color: "#64748b" }}>{item.providerName}</span>
                  <div style={{ fontSize: 12, color: item.urgency === "OVERDUE" ? "#dc2626" : "#d97706", fontWeight: 600 }}>
                    {item.urgency === "OVERDUE"
                      ? `⚠️ Overdue by ${Math.abs(item.daysUntilDue)} days`
                      : item.urgency === "DUE_SOON"
                        ? `⏰ Due in ${item.daysUntilDue} days`
                        : `✓ Next check in ${item.daysUntilDue} days`} · {item.recommendedAction}
                  </div>
                </div>
                <a href={`/providers/${item.providerId}`} className="btn btn-outline btn-sm">
                  Book Repeat →
                </a>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card" style={{ display: "grid", gap: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3 style={{ margin: 0 }}>👑 MyDistrict Family Care Pass</h3>
            <div style={{ fontSize: 13, color: "#64748b", marginTop: 2 }}>
              {carePassName ? `Active Plan: ${carePassName}` : "Get 15-min Priority SLA & 15-day warranty for your home & parents."}
            </div>
          </div>
          <a href="/care-pass" className="btn btn-sm">
            {carePassName ? "Manage Care Pass →" : "Explore Care Pass →"}
          </a>
        </div>
      </div>

      <div className="card" style={{ display: "grid", gap: 12 }}>
        <h3 style={{ margin: 0 }}>🏘️ Mohalla Group Booking Pools</h3>
        <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>
          Pool with neighbors in your pincode for the same day to unlock group discounts!
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            className="input"
            style={{ width: 130 }}
            placeholder="6-digit Pincode"
            value={poolPin}
            onChange={(e) => setPoolPin(e.target.value)}
          />
          <input
            className="input"
            type="date"
            style={{ width: 160 }}
            value={poolDate}
            onChange={(e) => setPoolDate(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-sm"
            onClick={async () => {
              try {
                const cats = await api().get<{ categories: Array<{ id: string }> }>("/catalog/categories?limit=1");
                const dists = await api().get<{ districts: Array<{ id: string }> }>("/catalog/districts");
                await api().post("/group-pools", {
                  districtId: dists.districts?.[0]?.id ?? "",
                  categoryId: cats.categories?.[0]?.id ?? "",
                  pincode: poolPin.trim(),
                  targetDate: poolDate,
                });
                setPoolPin("");
                setMsg({ text: "Mohalla Group Pool created! Share with neighbors to unlock discount.", kind: "ok" });
                await loadAll();
              } catch (e) {
                setMsg({ text: (e as Error).message, kind: "err" });
              }
            }}
          >
            + Start Mohalla Pool
          </button>
        </div>
        {pools.length > 0 && (
          <div style={{ display: "grid", gap: 8 }}>
            {pools.slice(0, 5).map((pl) => (
              <div key={pl.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 10, border: "1px solid var(--border)", borderRadius: 10, flexWrap: "wrap", gap: 8 }}>
                <div>
                  <strong>📍 Pincode {pl.pincode} · {pl.targetDate}</strong>
                  <div style={{ fontSize: 12.5, color: "#64748b" }}>
                    {pl.joinedCount}/{pl.minHomes} homes joined · {pl.discountPct}% OFF · {pl.status}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={async () => {
                    try {
                      await api().post(`/group-pools/${pl.id}/join`, {});
                      setMsg({ text: "Joined Mohalla Group Pool!", kind: "ok" });
                      await loadAll();
                    } catch (e) {
                      setMsg({ text: (e as Error).message, kind: "err" });
                    }
                  }}
                >
                  Join Pool
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 12px" }}>Saved Addresses</h3>
        {addresses.length > 0 && (
          <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
            {addresses.map((a) => (
              <div
                key={a.id}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: 10,
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                }}
              >
                <div>
                  <strong>{a.label}</strong>
                  <div style={{ fontSize: 13, color: "#64748b" }}>
                    {a.addressText}{a.pincode ? ` (${a.pincode})` : ""}
                  </div>
                </div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => removeAddress(a.id)}>
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
        <form onSubmit={addAddress} style={{ display: "grid", gap: 10, maxWidth: 520 }}>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              className="input"
              style={{ maxWidth: 130 }}
              placeholder="Label (Home)"
              value={addrForm.label}
              onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
              required
            />
            <input
              className="input"
              style={{ maxWidth: 130 }}
              placeholder="Pincode"
              value={addrForm.pincode}
              onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value })}
            />
          </div>
          <input
            className="input"
            placeholder="Full street address & landmark"
            value={addrForm.addressText}
            onChange={(e) => setAddrForm({ ...addrForm, addressText: e.target.value })}
            required
          />
          <button type="submit" className="btn btn-outline" style={{ width: "fit-content" }}>
            + Add Saved Address
          </button>
        </form>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 8px" }}>Service Provider Status</h3>
        {user.providerProfile ? (
          <div style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <strong>{user.providerProfile.displayName}</strong>
              <span className={`pill ${KYC_PILL[user.providerProfile.verificationStatus] ?? "pill-blue"}`}>
                {user.providerProfile.verificationStatus}
              </span>
              {user.providerProfile.district?.name && (
                <span style={{ color: "#64748b", fontSize: 13 }}>
                  · {user.providerProfile.district.name}
                </span>
              )}
            </div>
            {user.providerProfile.rejectionReason && (
              <div className="alert alert-err">
                Review note: {user.providerProfile.rejectionReason}
              </div>
            )}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 4 }}>
              <a href="/provider-dashboard" className="btn">Open Provider Hub →</a>
              <a href="/become-provider" className="btn btn-outline">Update KYC Details</a>
            </div>
          </div>
        ) : (
          <div>
            <p style={{ margin: "0 0 12px", color: "#64748b", fontSize: 14 }}>
              Want to offer plumbing, electrical, or home services on MyDistrict? Complete KYC verification to start receiving bookings.
            </p>
            <a href="/become-provider" className="btn">Become a Verified Provider →</a>
          </div>
        )}
      </div>
    </div>
  );
}
