"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, API_FILES, getStoredToken } from "../../../lib/api";

interface District {
  id: string;
  name: string;
}

interface TierDraft {
  name: string;
  price: string;
  totalSeats: string;
}

interface OrganizedEvent {
  id: string;
  title: string;
  category: string;
  status: string;
  posterUrl?: string | null;
  startsAt: string;
  tiers: { id: string; name: string; price: number; totalSeats: number; soldSeats: number }[];
  _count?: { bookings: number };
}

interface EventPromoRow {
  id: string;
  code: string;
  discountPct: number;
  flatOff: number;
  maxUses: number;
  usedCount: number;
  active: boolean;
}

interface EventAnalytics {
  totalSeats: number;
  soldSeats: number;
  checkedInCount: number;
  grossRevenue: number;
  platformFee: number;
  organizerNet: number;
}

interface GatePassRow {
  id: string;
  token: string;
  label: string;
  expiresAt: string;
  revokedAt?: string | null;
  scansCount: number;
}

const CATS = ["MELA", "CONCERT", "EXHIBITION", "WORKSHOP", "SPORTS"];

export default function EventOrganizerManagePage() {
  const [districts, setDistricts] = useState<District[]>([]);
  const [events, setEvents] = useState<OrganizedEvent[]>([]);
  const [gatePassesMap, setGatePassesMap] = useState<Record<string, GatePassRow[]>>({});
  const [gateLabel, setGateLabel] = useState<Record<string, string>>({});
  const [gateHours, setGateHours] = useState<Record<string, number>>({});
  const [gatePin, setGatePin] = useState<Record<string, string>>({});
  const [promosMap, setPromosMap] = useState<Record<string, EventPromoRow[]>>({});
  const [analyticsMap, setAnalyticsMap] = useState<Record<string, EventAnalytics>>({});
  const [promoCode, setPromoCode] = useState<Record<string, string>>({});
  const [promoPct, setPromoPct] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");

  // Multi-tier creation form
  const [districtId, setDistrictId] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("MELA");
  const [venueName, setVenueName] = useState("");
  const [addressText, setAddressText] = useState("");
  const [description, setDescription] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [tiers, setTiers] = useState<TierDraft[]>([
    { name: "General Entry", price: "99", totalSeats: "200" },
    { name: "VIP Front Row", price: "499", totalSeats: "50" },
  ]);

  const load = useCallback(async () => {
    if (!getStoredToken()) {
      window.location.href = "/login?next=/events/manage";
      return;
    }
    try {
      const [dRes, eRes] = await Promise.all([
        api().get<{ districts: District[] }>("/catalog/districts"),
        api().get<{ events: OrganizedEvent[] }>("/events/mine/organized"),
      ]);
      const dists = dRes.districts ?? [];
      setDistricts(dists);
      if (!districtId && dists[0]) setDistrictId(dists[0].id);
      const list = eRes.events ?? [];
      setEvents(list);
      for (const ev of list) {
        api()
          .get<{ gatePasses: GatePassRow[] }>(`/events/${ev.id}/gate-passes`)
          .then((g) => setGatePassesMap((m) => ({ ...m, [ev.id]: g.gatePasses ?? [] })))
          .catch(() => {});
        api()
          .get<{ promos: EventPromoRow[] }>(`/events/${ev.id}/promos`)
          .then((p) => setPromosMap((m) => ({ ...m, [ev.id]: p.promos ?? [] })))
          .catch(() => {});
        api()
          .get<{ analytics: EventAnalytics }>(`/events/${ev.id}/analytics`)
          .then((a) => {
            if (a.analytics) setAnalyticsMap((m) => ({ ...m, [ev.id]: a.analytics }));
          })
          .catch(() => {});
      }
    } catch (e) {
      setMsg((e as Error).message);
    }
  }, [districtId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitEvent(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      await api().post("/events", {
        districtId: districtId || districts[0]?.id,
        title,
        category,
        venueName,
        addressText,
        description,
        startsAt: startsAt ? new Date(startsAt).toISOString() : new Date(Date.now() + 86400_000).toISOString(),
        ...(endsAt ? { endsAt: new Date(endsAt).toISOString() } : {}),
        tiers: tiers
          .filter((t) => t.name.trim())
          .map((t) => ({
            name: t.name.trim(),
            price: Math.max(0, Number(t.price) || 0),
            totalSeats: Math.max(1, Number(t.totalSeats) || 50),
          })),
      });
      setTitle("");
      setVenueName("");
      setAddressText("");
      setDescription("");
      setMsg("✓ Multi-tier event submitted for Admin approval!");
      await load();
    } catch (err) {
      setMsg(`Error: ${(err as Error).message}`);
    }
  }

  async function issueGatePass(eventId: string) {
    setMsg("");
    try {
      const res = await api().post<{ gatePass: GatePassRow }>(`/events/${eventId}/gate-passes`, {
        label: gateLabel[eventId]?.trim() || "Main Gate Guard",
        expiresInHours: gateHours[eventId] ?? 12,
        ...(gatePin[eventId]?.trim() ? { pin: gatePin[eventId].trim() } : {}),
      });
      setGateLabel((m) => ({ ...m, [eventId]: "" }));
      setGatePin((m) => ({ ...m, [eventId]: "" }));
      setMsg(`✓ Gate Scanner Link created: ${window.location.origin}/events/gate/${res.gatePass.token}`);
      await load();
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    }
  }

  async function revokeGatePass(passId: string) {
    try {
      await api().post(`/events/gate-passes/${passId}/revoke`, {});
      setMsg("Gate checker access revoked.");
      await load();
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    }
  }

  async function cancelEvent(eventId: string) {
    if (!window.confirm("Cancel this entire event?")) return;
    try {
      await api().post(`/events/${eventId}/cancel`, {});
      setMsg("Event cancelled.");
      await load();
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    }
  }

  async function uploadPoster(eventId: string, file: File | null) {
    if (!file) return;
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("poster", file);
      await api().postForm(`/events/${eventId}/poster`, fd);
      setMsg("✓ Event poster updated!");
      await load();
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    }
  }

  async function createPromo(eventId: string) {
    const code = promoCode[eventId]?.trim();
    const pct = Number(promoPct[eventId] || 15);
    if (!code) return;
    setMsg("");
    try {
      await api().post(`/events/${eventId}/promos`, { code, discountPct: pct, flatOff: 0, maxUses: 100 });
      setPromoCode((m) => ({ ...m, [eventId]: "" }));
      setMsg(`✓ Promo ${code.toUpperCase()} (${pct}% off) created!`);
      await load();
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    }
  }

  return (
    <div style={{ maxWidth: 960, margin: "20px auto", display: "grid", gap: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ margin: 0 }}>🛠️ Event Organizer Hub</h1>
          <p style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: 13.5 }}>
            Create multi-tier city events and issue temporary, limited-access Gate Scanner links for your staff.
          </p>
        </div>
        <Link href="/events" className="btn btn-outline btn-sm">← Discover Events</Link>
      </div>

      {msg && (
        <div className="card" style={{ background: msg.startsWith("Error") ? "#fef2f2" : "#f0fdf4" }}>{msg}</div>
      )}

      <form onSubmit={submitEvent} className="card" style={{ display: "grid", gap: 12 }}>
        <h3 style={{ margin: 0 }}>+ Create New City Event</h3>
        <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))" }}>
          <select className="input" value={districtId} onChange={(e) => setDistrictId(e.target.value)}>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
          <input className="input" placeholder="Event Title *" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input className="input" placeholder="Venue Name *" value={venueName} onChange={(e) => setVenueName(e.target.value)} required />
          <input className="input" placeholder="Full Address *" value={addressText} onChange={(e) => setAddressText(e.target.value)} required />
          <input className="input" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required />
          <input className="input" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} title="End time (optional)" />
        </div>
        <textarea className="input" rows={2} placeholder="Event description..." value={description} onChange={(e) => setDescription(e.target.value)} required />

        <div style={{ display: "grid", gap: 8 }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>Ticket Tiers</div>
          {tiers.map((t, idx) => (
            <div key={idx} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr auto", gap: 8 }}>
              <input
                className="input"
                placeholder="Tier name (e.g. VIP)"
                value={t.name}
                onChange={(e) => {
                  const next = [...tiers];
                  next[idx] = { ...next[idx], name: e.target.value };
                  setTiers(next);
                }}
              />
              <input
                className="input"
                type="number"
                min={0}
                placeholder="Price ₹"
                value={t.price}
                onChange={(e) => {
                  const next = [...tiers];
                  next[idx] = { ...next[idx], price: e.target.value };
                  setTiers(next);
                }}
              />
              <input
                className="input"
                type="number"
                min={1}
                placeholder="Seats"
                value={t.totalSeats}
                onChange={(e) => {
                  const next = [...tiers];
                  next[idx] = { ...next[idx], totalSeats: e.target.value };
                  setTiers(next);
                }}
              />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => tiers.length > 1 && setTiers(tiers.filter((_, i) => i !== idx))}
              >
                ✕
              </button>
            </div>
          ))}
          <div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setTiers([...tiers, { name: "", price: "199", totalSeats: "100" }])}
            >
              + Add Ticket Tier
            </button>
          </div>
        </div>

        <button className="btn" type="submit" style={{ width: "fit-content" }}>Submit Event for Admin Approval</button>
      </form>

      <div style={{ display: "grid", gap: 14 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>My Organized Events ({events.length})</h2>
        {events.map((ev) => {
          const passes = gatePassesMap[ev.id] ?? [];
          return (
            <div key={ev.id} className="card" style={{ display: "grid", gap: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <div>
                  <strong>{ev.title}</strong> · <span style={{ fontSize: 12.5, color: "#64748b" }}>{new Date(ev.startsAt).toLocaleString()}</span>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span className="pill pill-blue">{ev.status} · {ev._count?.bookings ?? 0} bookings</span>
                  {ev.status !== "CANCELLED" && (
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => void cancelEvent(ev.id)}>
                      Cancel Event
                    </button>
                  )}
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {ev.tiers.map((t) => (
                  <span key={t.id} className="pill" style={{ background: "#f1f5f9", color: "#0f172a" }}>
                    {t.name}: ₹{t.price} ({t.soldSeats}/{t.totalSeats} sold)
                  </span>
                ))}
              </div>

              {analyticsMap[ev.id] && (
                <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 12.5, padding: "8px 12px", background: "#f8fafc", borderRadius: 8 }}>
                  <span>🎟️ Sold: <strong>{analyticsMap[ev.id].soldSeats} / {analyticsMap[ev.id].totalSeats}</strong></span>
                  <span>💰 Gross: <strong>₹{analyticsMap[ev.id].grossRevenue}</strong> (Net ₹{analyticsMap[ev.id].organizerNet})</span>
                  <span>✅ Gate Scans: <strong>{analyticsMap[ev.id].checkedInCount}</strong></span>
                </div>
              )}

              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                {ev.posterUrl && (
                  <img
                    src={ev.posterUrl.startsWith("http") ? ev.posterUrl : `${API_FILES}${ev.posterUrl}`}
                    alt={ev.title}
                    style={{ width: 64, height: 40, objectFit: "cover", borderRadius: 6 }}
                  />
                )}
                <label className="btn btn-outline btn-sm" style={{ cursor: "pointer" }}>
                  🖼️ {ev.posterUrl ? "Replace Poster" : "Upload Poster"}
                  <input type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => void uploadPoster(ev.id, e.target.files?.[0] ?? null)} />
                </label>
              </div>

              <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10, display: "grid", gap: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>🏷️ Event Promo Codes</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <input
                    className="input"
                    style={{ width: 160 }}
                    placeholder="Code (e.g. MELA20)"
                    value={promoCode[ev.id] ?? ""}
                    onChange={(e) => setPromoCode((m) => ({ ...m, [ev.id]: e.target.value.toUpperCase() }))}
                  />
                  <input
                    className="input"
                    type="number"
                    min={1}
                    max={90}
                    style={{ width: 110 }}
                    placeholder="% off (15)"
                    value={promoPct[ev.id] ?? ""}
                    onChange={(e) => setPromoPct((m) => ({ ...m, [ev.id]: e.target.value }))}
                  />
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => void createPromo(ev.id)}>
                    + Add Promo
                  </button>
                </div>
                {(promosMap[ev.id] ?? []).length > 0 && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {(promosMap[ev.id] ?? []).map((p) => (
                      <span key={p.id} className="pill pill-green" style={{ fontSize: 11.5 }}>
                        {p.code}: {p.flatOff > 0 ? `₹${p.flatOff} off` : `${p.discountPct}% off`} ({p.usedCount}/{p.maxUses})
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ borderTop: "1px solid var(--border)", paddingTop: 10, display: "grid", gap: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>🛡️ Temporary Gate Checker Links</div>
                <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr auto", gap: 8 }}>
                  <input
                    className="input"
                    placeholder="Guard / Gate label (e.g. Gate 1 - Raju)"
                    value={gateLabel[ev.id] ?? ""}
                    onChange={(e) => setGateLabel((m) => ({ ...m, [ev.id]: e.target.value }))}
                  />
                  <select
                    className="input"
                    value={gateHours[ev.id] ?? 12}
                    onChange={(e) => setGateHours((m) => ({ ...m, [ev.id]: Number(e.target.value) }))}
                  >
                    <option value={6}>6 hours</option>
                    <option value={12}>12 hours</option>
                    <option value={24}>24 hours</option>
                    <option value={72}>3 days</option>
                  </select>
                  <input
                    className="input"
                    placeholder="Optional PIN"
                    maxLength={6}
                    value={gatePin[ev.id] ?? ""}
                    onChange={(e) => setGatePin((m) => ({ ...m, [ev.id]: e.target.value }))}
                  />
                  <button type="button" className="btn btn-sm" onClick={() => void issueGatePass(ev.id)}>
                    + Issue Gate Link
                  </button>
                </div>

                {passes.map((gp) => {
                  const active = !gp.revokedAt && new Date(gp.expiresAt) > new Date();
                  return (
                    <div key={gp.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, padding: "6px 10px", background: "#f8fafc", borderRadius: 6, flexWrap: "wrap", gap: 8 }}>
                      <span>
                        <strong>{gp.label}</strong> · {gp.scansCount} scans · Expires {new Date(gp.expiresAt).toLocaleString()}
                      </span>
                      <div style={{ display: "flex", gap: 6 }}>
                        {active ? (
                          <>
                            <a href={`/events/gate/${gp.token}`} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                              Open Scanner ↗
                            </a>
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => void revokeGatePass(gp.id)}>
                              Revoke
                            </button>
                          </>
                        ) : (
                          <span className="pill pill-red">{gp.revokedAt ? "Revoked" : "Expired"}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
