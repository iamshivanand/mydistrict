"use client";
import { useEffect, useState } from "react";
import { api, getStoredToken } from "../../../lib/api";
import { SkillCard, type SkillCredentialItem } from "../../components/SkillCard";

interface SlotItem {
  hour: number;
  label: string;
  iso: string;
  booked: boolean;
}

interface SavedAddr {
  id: string;
  label: string;
  addressText: string;
  pincode?: string | null;
}

function tomorrowDateStr() {
  return new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
}

export default function ProviderDetail({ params }: { params: { id: string } }) {
  const [data, setData] = useState<{
    provider: {
      id: string;
      userId?: string;
      displayName: string;
      bio?: string;
      avgRating: number;
      totalReviews?: number;
      isAvailable?: boolean;
      skillCardNumber?: string | null;
      skillTier?: string;
      skillHeadline?: string | null;
      experienceYears?: number;
      district?: { name: string } | null;
      credentials?: SkillCredentialItem[];
      showLocation: boolean;
      lat?: number;
      lng?: number;
      services: { serviceId: string; service: { id: string; name: string }; price: number }[];
    };
    reviews: { rating: number; comment?: string }[];
  } | null>(null);

  const [dateStr, setDateStr] = useState(tomorrowDateStr());
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [slotInfo, setSlotInfo] = useState<{ available: boolean; onLeave: boolean; reason?: string }>({
    available: true,
    onLeave: false,
  });
  const [savedAddrs, setSavedAddrs] = useState<SavedAddr[]>([]);
  const [form, setForm] = useState({
    serviceId: "",
    scheduledAt: "",
    addressText: "",
    paymentMode: "OFFLINE" as "ONLINE" | "OFFLINE",
  });
  const [msg, setMsg] = useState("");

  useEffect(() => {
    api()
      .get(`/providers/${params.id}`)
      .then((res: unknown) => {
        const typed = res as typeof data;
        setData(typed);
        if (typed?.provider?.services?.[0]?.serviceId) {
          setForm((f) => ({ ...f, serviceId: f.serviceId || typed.provider.services[0].serviceId }));
        }
      })
      .catch((e) => setMsg(String(e)));

    if (getStoredToken()) {
      api()
        .get<{ addresses: SavedAddr[] }>("/auth/addresses")
        .then((r) => {
          setSavedAddrs(r.addresses ?? []);
          if (r.addresses?.[0]?.addressText) {
            setForm((f) => ({ ...f, addressText: f.addressText || r.addresses[0].addressText }));
          }
        })
        .catch(() => {});
    }
  }, [params.id]);

  useEffect(() => {
    api()
      .get<{ available: boolean; onLeave: boolean; reason?: string; slots: SlotItem[] }>(
        `/providers/${params.id}/slots?date=${dateStr}`
      )
      .then((r) => {
        setSlotInfo({ available: r.available, onLeave: r.onLeave, reason: r.reason });
        setSlots(r.slots ?? []);
        const firstFree = (r.slots ?? []).find((s) => !s.booked);
        setForm((f) => ({ ...f, scheduledAt: firstFree ? firstFree.iso : "" }));
      })
      .catch(() => {});
  }, [params.id, dateStr]);

  async function book(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      if (!getStoredToken()) {
        setMsg("Please sign in first from the top-right Sign In button.");
        return;
      }
      if (!form.scheduledAt) {
        setMsg("Please select an available time slot.");
        return;
      }
      const res = await api().post<{ booking: { id: string } }>("/bookings", {
        providerId: data?.provider.userId ?? "",
        serviceId: form.serviceId,
        scheduledAt: form.scheduledAt,
        addressText: form.addressText,
        paymentMode: form.paymentMode,
      });
      setMsg(
        `Booked! ID ${res.booking.id}. ${
          form.paymentMode === "ONLINE"
            ? "Pay online from My Bookings."
            : "Pay cash/UPI after completion."
        }`
      );
    } catch (err) {
      setMsg(String((err as Error).message));
    }
  }

  if (!data) return <div className="card">Loading provider… {msg}</div>;

  return (
    <div>
      <a href="/providers" style={{ display: "inline-block", marginBottom: 14, color: "#2563eb", fontWeight: 600, fontSize: 14 }}>
        ← Back to Providers
      </a>
      <div className="detail-layout">
        <div style={{ display: "grid", gap: 16 }}>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <h1 style={{ margin: 0, fontSize: 24 }}>{data.provider.displayName}</h1>
              <span className="pill pill-amber">★ {data.provider.avgRating.toFixed(1)}</span>
            </div>
            <p style={{ color: "#475569", marginTop: 10 }}>{data.provider.bio}</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
              <span className="pill pill-green">✓ KYC Verified</span>
              <span className={`pill ${data.provider.isAvailable === false ? "pill-yellow" : "pill-blue"}`}>
                {data.provider.isAvailable === false ? "Bookings Paused" : "Accepting Bookings"}
              </span>
              {data.provider.showLocation && data.provider.lat ? (
                <a href={`https://maps.google.com/?q=${data.provider.lat},${data.provider.lng}`} target="_blank" className="pill pill-blue">
                  📍 Get Directions
                </a>
              ) : null}
            </div>
          </div>

          <SkillCard provider={data.provider} />

          <div className="card">
            <h3 style={{ margin: "0 0 12px" }}>Customer Reviews ({data.reviews.length})</h3>
            {data.reviews.length === 0 ? (
              <p style={{ color: "#64748b", margin: 0 }}>No reviews yet.</p>
            ) : (
              data.reviews.map((r, i) => (
                <div key={i} style={{ padding: "10px 0", borderBottom: "1px solid #f1f5f9" }}>
                  <span className="pill pill-amber">★ {r.rating}</span>
                  {r.comment && <p style={{ margin: "6px 0 0", color: "#334155", fontSize: 14 }}>{r.comment}</p>}
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card" style={{ position: "sticky", top: 84 }}>
          <h3 style={{ margin: "0 0 14px" }}>Book a Service</h3>
          <form onSubmit={book} style={{ display: "grid", gap: 12 }}>
            <div>
              <label className="field-label">Service</label>
              <select className="select" required value={form.serviceId} onChange={(e) => setForm({ ...form, serviceId: e.target.value })}>
                <option value="">Choose service</option>
                {data.provider.services.map((s) => (
                  <option key={s.serviceId} value={s.serviceId}>{s.service.name} — ₹{s.price}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="field-label">Select Date</label>
              <input
                className="input"
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="field-label">Available Time Slots</label>
              {!slotInfo.available ? (
                <div className="alert alert-err" style={{ marginTop: 4 }}>
                  {slotInfo.onLeave
                    ? `Provider is on leave on ${dateStr}${slotInfo.reason ? ` (${slotInfo.reason})` : ""}.`
                    : slotInfo.reason || "Provider is unavailable on this date."}
                </div>
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {slots.map((s) => {
                    const selected = form.scheduledAt === s.iso;
                    return (
                      <button
                        key={s.hour}
                        type="button"
                        disabled={s.booked}
                        onClick={() => setForm({ ...form, scheduledAt: s.iso })}
                        className={`btn btn-sm ${selected ? "" : "btn-outline"}`}
                        style={{ opacity: s.booked ? 0.4 : 1 }}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="field-label">Service Address</label>
              {savedAddrs.length > 0 && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                  {savedAddrs.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setForm({ ...form, addressText: a.addressText })}
                    >
                      📍 {a.label}
                    </button>
                  ))}
                </div>
              )}
              <input
                className="input"
                required
                placeholder="House no, street, landmark"
                value={form.addressText}
                onChange={(e) => setForm({ ...form, addressText: e.target.value })}
              />
            </div>

            <div>
              <label className="field-label">Payment Mode</label>
              <select className="select" value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value as never })}>
                <option value="OFFLINE">Cash / UPI to provider</option>
                <option value="ONLINE">Pay online (Razorpay)</option>
              </select>
            </div>
            <button type="submit" className="btn" style={{ width: "100%" }} disabled={!slotInfo.available}>
              Confirm Booking
            </button>
          </form>
          {msg && <div className="alert">{msg}</div>}
        </div>
      </div>
    </div>
  );
}
