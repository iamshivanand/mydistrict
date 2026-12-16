"use client";
import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, API_FILES, getStoredToken } from "../../../lib/api";

interface EventTier {
  id: string;
  name: string;
  price: number;
  totalSeats: number;
  soldSeats: number;
}

interface CityEvent {
  id: string;
  title: string;
  category: string;
  description: string;
  venueName: string;
  addressText: string;
  posterUrl?: string | null;
  lat?: number | null;
  lng?: number | null;
  startsAt: string;
  endsAt?: string | null;
  status: string;
  district?: { id: string; name: string };
  organizer?: { id: string; name?: string | null };
  tiers: EventTier[];
}

export default function EventDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [event, setEvent] = useState<CityEvent | null>(null);
  const [tierId, setTierId] = useState("");
  const [qty, setQty] = useState(1);
  const [payMode, setPayMode] = useState<"ONLINE" | "OFFLINE">("ONLINE");
  const [promoCode, setPromoCode] = useState("");
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [promoMsg, setPromoMsg] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api().get<{ event: CityEvent }>(`/events/${encodeURIComponent(id)}`);
      setEvent(d.event);
      if (!tierId && d.event?.tiers?.[0]) setTierId(d.event.tiers[0].id);
    } catch (e) {
      setMsg((e as Error).message || "Event not found");
    }
  }, [id, tierId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function applyPromo() {
    if (!event || !tierId || !promoCode.trim()) return;
    setPromoMsg("");
    try {
      const res = await api().post<{ ok: boolean; code: string; discountAmount: number }>(
        `/events/${event.id}/promos/validate`,
        { code: promoCode.trim(), rawAmount: (activeTier?.price ?? 0) * qty }
      );
      setPromoDiscount(res.discountAmount ?? 0);
      setPromoMsg(`✓ Applied! You save ₹${res.discountAmount}`);
    } catch (e) {
      setPromoDiscount(0);
      setPromoMsg(`✕ ${(e as Error).message}`);
    }
  }

  async function handleBook() {
    if (!getStoredToken()) {
      window.location.href = `/login?next=/events/${id}`;
      return;
    }
    if (!event || !tierId) return;
    setBusy(true);
    setMsg("");
    try {
      const res = await api().post<{
        booking: { id: string; passCode: string; totalAmount: number; paymentMode: string; status: string };
      }>(`/events/${event.id}/book`, {
        tierId,
        quantity: qty,
        paymentMode: payMode,
        ...(promoCode.trim() ? { promoCode: promoCode.trim() } : {}),
      });

      if (res.booking.paymentMode === "ONLINE" && res.booking.status === "HOLD" && res.booking.totalAmount > 0) {
        const order = await api().post<{ orderId: string; keyId?: string; amount: number; currency: string; mock?: boolean }>(
          "/payments/razorpay/event-order",
          { eventBookingId: res.booking.id }
        );
        if (order.mock || !(window as unknown as { Razorpay?: unknown }).Razorpay) {
          await api().post("/payments/razorpay/event-verify", {
            eventBookingId: res.booking.id,
            razorpay_payment_id: `pay_mock_${Date.now()}`,
            razorpay_signature: "mock",
          });
          setMsg(`✓ Payment confirmed! Your QR Pass (${res.booking.passCode}) is ready in My Passes.`);
          await load();
          return;
        }
        const Rzp = (window as unknown as { Razorpay: new (opts: Record<string, unknown>) => { open: () => void } }).Razorpay;
        new Rzp({
          key: order.keyId,
          amount: order.amount,
          currency: order.currency,
          name: "MyDistrict Events",
          order_id: order.orderId,
          handler: async (resp: { razorpay_payment_id: string; razorpay_signature: string }) => {
            await api().post("/payments/razorpay/event-verify", {
              eventBookingId: res.booking.id,
              razorpay_payment_id: resp.razorpay_payment_id,
              razorpay_signature: resp.razorpay_signature,
            });
            setMsg(`✓ Payment confirmed! Your QR Pass (${res.booking.passCode}) is ready in My Passes.`);
            await load();
          },
        }).open();
      } else {
        setMsg(`✓ Ticket confirmed! Pass Code: ${res.booking.passCode}. View your QR Pass in My Passes.`);
        await load();
      }
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  if (!event) {
    return <div className="card" style={{ maxWidth: 760, margin: "24px auto" }}>{msg || "Loading event…"}</div>;
  }

  const activeTier = event.tiers.find((t) => t.id === tierId) ?? event.tiers[0];

  return (
    <div style={{ maxWidth: 880, margin: "20px auto", display: "grid", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <Link href="/events" style={{ color: "#2563eb", fontWeight: 600 }}>← Back to Events</Link>
        <Link href="/events/passes" className="btn btn-outline btn-sm">🎫 My Event Passes</Link>
      </div>

      {msg && (
        <div className="card" style={{ background: msg.startsWith("Error") ? "#fef2f2" : "#f0fdf4" }}>
          {msg}{" "}
          {!msg.startsWith("Error") && (
            <Link href="/events/passes" style={{ fontWeight: 700, marginLeft: 8 }}>Open My Passes →</Link>
          )}
        </div>
      )}

      <div className="card" style={{ display: "grid", gap: 12 }}>
        {event.posterUrl && (
          <img
            src={event.posterUrl.startsWith("http") ? event.posterUrl : `${API_FILES}${event.posterUrl}`}
            alt={event.title}
            style={{ width: "100%", maxHeight: 280, objectFit: "cover", borderRadius: 10, border: "1px solid var(--border)" }}
          />
        )}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <span className="pill pill-blue">{event.category}</span>
          <span style={{ fontSize: 13, color: "var(--muted)" }}>
            📅 {new Date(event.startsAt).toLocaleString()}
          </span>
        </div>
        <h1 style={{ margin: 0, fontSize: 28 }}>{event.title}</h1>
        <p style={{ margin: 0, color: "#334155", lineHeight: 1.6 }}>{event.description}</p>
        <div style={{ fontSize: 14, color: "#475569" }}>
          📍 <strong>{event.venueName}</strong> — {event.addressText} ({event.district?.name ?? "Bareilly"})
          {event.lat != null && event.lng != null && (
            <a href={`https://maps.google.com/?q=${event.lat},${event.lng}`} target="_blank" rel="noopener noreferrer" style={{ marginLeft: 8 }}>
              View on Map ↗
            </a>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <a
            href={`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(event.title)}&dates=${new Date(event.startsAt).toISOString().replace(/[-:]/g, "").split(".")[0]}Z/${new Date(event.endsAt || new Date(new Date(event.startsAt).getTime() + 7200_000)).toISOString().replace(/[-:]/g, "").split(".")[0]}Z&location=${encodeURIComponent(`${event.venueName}, ${event.addressText}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-outline btn-sm"
          >
            📅 Add to Google Calendar
          </a>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(`Check out ${event.title} at ${event.venueName} on ${new Date(event.startsAt).toLocaleDateString()}! ${typeof window !== "undefined" ? window.location.href : ""}`)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-outline btn-sm"
          >
            💬 Share on WhatsApp
          </a>
        </div>
      </div>

      <div className="card" style={{ display: "grid", gap: 14 }}>
        <h3 style={{ margin: 0 }}>Select Tickets</h3>
        <div style={{ display: "grid", gap: 8 }}>
          {event.tiers.map((t) => {
            const left = Math.max(0, t.totalSeats - t.soldSeats);
            const selected = activeTier?.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                disabled={left === 0}
                onClick={() => setTierId(t.id)}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "12px 14px",
                  borderRadius: 10,
                  border: `2px solid ${selected ? "#2563eb" : "#e2e8f0"}`,
                  background: selected ? "#eff6ff" : "#fff",
                  cursor: left === 0 ? "not-allowed" : "pointer",
                  textAlign: "left",
                }}
              >
                <div>
                  <div style={{ fontWeight: 700 }}>{t.name}</div>
                  <div style={{ fontSize: 12.5, color: "#64748b" }}>{left} seats left</div>
                </div>
                <div style={{ fontWeight: 800, fontSize: 16 }}>{t.price === 0 ? "Free" : `₹${t.price}`}</div>
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input
            className="input"
            style={{ width: 180 }}
            placeholder="Promo code (e.g. MELA20)"
            value={promoCode}
            onChange={(e) => {
              setPromoCode(e.target.value.toUpperCase());
              setPromoDiscount(0);
              setPromoMsg("");
            }}
          />
          <button type="button" className="btn btn-outline btn-sm" onClick={() => void applyPromo()}>
            Apply Promo
          </button>
          {promoMsg && <span style={{ fontSize: 12.5, color: promoMsg.startsWith("✓") ? "#15803d" : "#b91c1c" }}>{promoMsg}</span>}
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <select className="input" style={{ width: 90 }} value={qty} onChange={(e) => { setQty(Number(e.target.value)); setPromoDiscount(0); }}>
            {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
              <option key={n} value={n}>{n}x</option>
            ))}
          </select>
          <select className="input" style={{ width: 160 }} value={payMode} onChange={(e) => setPayMode(e.target.value as "ONLINE" | "OFFLINE")}>
            <option value="ONLINE">Pay Online (Razorpay)</option>
            <option value="OFFLINE">Pay at Gate (Cash/UPI)</option>
          </select>
          <button type="button" className="btn" style={{ flex: 1 }} disabled={busy || !activeTier} onClick={() => void handleBook()}>
            {busy ? "Reserving…" : `Book ${qty} Ticket${qty > 1 ? "s" : ""} · ₹${Math.max(0, (activeTier?.price ?? 0) * qty - promoDiscount)}`}
          </button>
        </div>
        <div style={{ fontSize: 12, color: "#64748b" }}>
          ℹ️ Online bookings hold seats for 10 minutes during payment. Free cancellation up to 24 hours before event start.
        </div>
      </div>
    </div>
  );
}
