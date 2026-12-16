"use client";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";

interface PlanItem {
  id: string;
  title: string;
  description?: string | null;
  cadence: string;
  price: number;
}

interface FlyerItem {
  id: string;
  templateType: string;
  title: string;
  subtitle?: string | null;
  items: { name: string; price: string; note?: string }[];
}

export function ProviderSubscriptions({ providerId }: { providerId: string }) {
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [flyers, setFlyers] = useState<FlyerItem[]>([]);
  const [subscribingId, setSubscribingId] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    Promise.all([
      api().get<{ plans: PlanItem[] }>(`/subscriptions/plans?providerId=${encodeURIComponent(providerId)}`),
      api().get<{ flyers: FlyerItem[] }>(`/flyers?providerId=${encodeURIComponent(providerId)}`),
    ])
      .then(([pRes, fRes]) => {
        setPlans(pRes.plans ?? []);
        setFlyers(fRes.flyers ?? []);
      })
      .catch(() => {});
  }, [providerId]);

  async function subscribe(planId: string) {
    if (!address.trim()) {
      setMsg("Please enter your delivery/service address first.");
      return;
    }
    setMsg("");
    try {
      await api().post("/subscriptions", {
        planId,
        addressText: address.trim(),
        whatsappOptIn: true,
      });
      setSubscribingId(null);
      setAddress("");
      setMsg("✓ Subscribed! You'll receive updates on MyDistrict & WhatsApp.");
    } catch (err) {
      setMsg(`Error: ${(err as Error).message}`);
    }
  }

  if (plans.length === 0 && flyers.length === 0) return null;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {msg && (
        <div className="card" style={{ background: msg.startsWith("Error") ? "#fef2f2" : "#f0fdf4" }}>
          {msg}
        </div>
      )}

      {flyers.length > 0 && (
        <div className="card">
          <h3 style={{ margin: "0 0 12px" }}>📋 Menus &amp; Rate Cards</h3>
          <div style={{ display: "grid", gap: 12 }}>
            {flyers.map((f) => (
              <div key={f.id} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 12 }}>
                <div style={{ fontWeight: 700 }}>{f.title}</div>
                {f.subtitle && <div style={{ fontSize: 12.5, color: "#64748b", marginBottom: 8 }}>{f.subtitle}</div>}
                <div style={{ display: "grid", gap: 4 }}>
                  {(Array.isArray(f.items) ? f.items : []).map((it, idx) => (
                    <div key={idx} style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5 }}>
                      <span>{it.name}</span>
                      <strong>{it.price}</strong>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {plans.length > 0 && (
        <div className="card">
          <h3 style={{ margin: "0 0 12px" }}>🔁 Recurring Subscription Plans</h3>
          <div style={{ display: "grid", gap: 10 }}>
            {plans.map((p) => (
              <div key={p.id} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 12, display: "grid", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <div>
                    <strong>{p.title}</strong> <span className="pill pill-blue">{p.cadence}</span>
                    {p.description && <div style={{ fontSize: 12.5, color: "#64748b" }}>{p.description}</div>}
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontWeight: 800 }}>₹{p.price}</div>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ marginTop: 4 }}
                      onClick={() => setSubscribingId(subscribingId === p.id ? null : p.id)}
                    >
                      Subscribe
                    </button>
                  </div>
                </div>
                {subscribingId === p.id && (
                  <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                    <input
                      className="input"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Delivery / service address"
                    />
                    <button type="button" className="btn btn-sm" onClick={() => subscribe(p.id)}>
                      Confirm
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
