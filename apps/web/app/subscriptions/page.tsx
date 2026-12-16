"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, getStoredToken } from "../../lib/api";

interface SubscriptionRow {
  id: string;
  status: "ACTIVE" | "PAUSED" | "CANCELLED";
  addressText: string;
  startDate: string;
  pausedUntil?: string | null;
  whatsappOptIn: boolean;
  plan: {
    id: string;
    title: string;
    cadence: string;
    price: number;
    description?: string | null;
  };
  provider?: {
    id: string;
    name?: string | null;
    providerProfile?: { id: string; displayName: string; skillCardNumber?: string | null } | null;
  };
}

export default function SubscriptionsPage() {
  const router = useRouter();
  const [subs, setSubs] = useState<SubscriptionRow[]>([]);
  const [pauseDateById, setPauseDateById] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ text: string; kind: "ok" | "err" } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api().get<{ subscriptions: SubscriptionRow[] }>("/subscriptions/mine");
      setSubs(res.subscriptions ?? []);
    } catch (e) {
      setMsg({ text: (e as Error).message, kind: "err" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/login?next=/subscriptions");
      return;
    }
    void load();
  }, [router, load]);

  async function updateStatus(id: string, status: "ACTIVE" | "PAUSED" | "CANCELLED") {
    setMsg(null);
    try {
      const pausedUntil = status === "PAUSED" ? pauseDateById[id] || undefined : undefined;
      await api().patch(`/subscriptions/${id}/status`, { status, ...(pausedUntil ? { pausedUntil } : {}) });
      setMsg({ text: `✓ Subscription updated to ${status}.`, kind: "ok" });
      await load();
    } catch (e) {
      setMsg({ text: (e as Error).message, kind: "err" });
    }
  }

  return (
    <div style={{ maxWidth: 820, margin: "0 auto", display: "grid", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 className="section-title" style={{ margin: 0, fontSize: 24 }}>🔁 My Recurring Subscriptions</h1>
          <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: 13.5 }}>
            Manage your daily tiffin, cleaning, and recurring service plans. Pause anytime when out of town.
          </p>
        </div>
        <a href="/providers" className="btn btn-outline btn-sm">Explore Plans →</a>
      </div>

      {msg && <div className={`alert ${msg.kind === "err" ? "alert-err" : "alert-ok"}`}>{msg.text}</div>}

      {loading ? (
        <div className="card">Loading subscriptions…</div>
      ) : subs.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: 32, color: "#64748b" }}>
          No active subscriptions yet. Visit any Tiffin or recurring provider to subscribe!
        </div>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          {subs.map((s) => (
            <div key={s.id} className="card" style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
                <div>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <h3 style={{ margin: 0, fontSize: 17 }}>{s.plan.title}</h3>
                    <span className="pill pill-blue">{s.plan.cadence}</span>
                    <span className={`pill ${s.status === "ACTIVE" ? "pill-green" : s.status === "PAUSED" ? "pill-amber" : "pill-red"}`}>
                      {s.status}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>
                    Provider: <strong>{s.provider?.providerProfile?.displayName || s.provider?.name || "Provider"}</strong> · ₹{s.plan.price}
                  </div>
                  <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 2 }}>
                    📍 {s.addressText}
                    {s.pausedUntil ? ` · Paused until ${new Date(s.pausedUntil).toLocaleDateString()}` : ""}
                  </div>
                </div>
              </div>

              {s.status !== "CANCELLED" && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", paddingTop: 8, borderTop: "1px solid var(--border)" }}>
                  {s.status === "ACTIVE" ? (
                    <>
                      <input
                        type="date"
                        className="input"
                        style={{ width: 160 }}
                        min={new Date().toISOString().slice(0, 10)}
                        value={pauseDateById[s.id] ?? ""}
                        onChange={(e) => setPauseDateById({ ...pauseDateById, [s.id]: e.target.value })}
                        title="Pause until date (optional)"
                      />
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => updateStatus(s.id, "PAUSED")}>
                        ⏸ Pause Plan
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn btn-sm" onClick={() => updateStatus(s.id, "ACTIVE")}>
                      ▶ Resume Plan
                    </button>
                  )}
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => updateStatus(s.id, "CANCELLED")}>
                    Cancel Subscription
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
