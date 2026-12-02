"use client";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";

interface BookingRow {
  id: string;
  status: string;
  paymentStatus: string;
  paymentMode: "ONLINE" | "OFFLINE";
  priceQuoted: number;
  priceFinal?: number | null;
  priceNote?: string | null;
  scheduledAt: string;
  addressText?: string;
  service: { name: string };
  provider?: { id: string; name?: string | null };
  review?: { rating: number } | null;
}

const STEPS = ["REQUESTED", "CONFIRMED", "IN_PROGRESS", "COMPLETED"] as const;

export default function Bookings() {
  const [list, setList] = useState<BookingRow[]>([]);
  const [msg, setMsg] = useState("");
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleAt, setRescheduleAt] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  function load() {
    api()
      .get<{ bookings: BookingRow[] }>("/bookings/mine")
      .then((d) => setList(d.bookings ?? []))
      .catch((e) => setMsg(String(e)));
  }
  useEffect(load, []);

  async function showCode(id: string) {
    try {
      const d = await api().get<{ code: string }>(`/bookings/${id}/completion-code`);
      setMsg(`Share this OTP with provider at completion: ${d.code}`);
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function payOnline(bookingId: string) {
    try {
      const ord = await api().post<{ orderId: string }>("/payments/razorpay/order", { bookingId });
      await api().post("/payments/razorpay/verify", {
        bookingId,
        razorpay_order_id: ord.orderId,
        razorpay_payment_id: `pay_web_${Date.now()}`,
        razorpay_signature: "mock_sig",
      });
      setMsg("Online payment completed!");
      load();
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function cancelBooking(id: string) {
    const reason = prompt("Reason for cancellation (optional):") ?? "Schedule changed";
    try {
      await api().patch(`/bookings/${id}/status`, { status: "CANCELLED", reason });
      setMsg("Booking cancelled.");
      load();
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function submitReschedule(id: string) {
    if (!rescheduleAt) return;
    try {
      await api().patch(`/bookings/${id}/reschedule`, {
        scheduledAt: new Date(rescheduleAt).toISOString(),
      });
      setMsg("Booking rescheduled.");
      setRescheduleId(null);
      setRescheduleAt("");
      load();
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function submitReview(id: string) {
    try {
      await api().post(`/bookings/${id}/review`, { rating, comment });
      setMsg("Thanks for rating!");
      setReviewingId(null);
      setComment("");
      load();
    } catch (e) {
      setMsg(String(e));
    }
  }

  return (
    <div>
      <h1 className="section-title" style={{ fontSize: 24 }}>My Bookings</h1>
      {msg && <div className="alert" style={{ marginBottom: 16 }}>{msg}</div>}
      <div style={{ display: "grid", gap: 14 }}>
        {list.map((b) => {
          const stepIdx = STEPS.indexOf(b.status as (typeof STEPS)[number]);
          const total = b.priceFinal ?? b.priceQuoted;
          return (
            <div key={b.id} className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 17 }}>{b.service.name}</h3>
                  <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: 13 }}>
                    {b.paymentMode} / {b.paymentStatus} · ₹{total}
                    {b.priceNote ? ` (${b.priceNote})` : ""} · {new Date(b.scheduledAt).toLocaleString()}
                  </p>
                  {b.addressText && (
                    <p style={{ margin: "2px 0 0", color: "#64748b", fontSize: 12.5 }}>
                      📍 {b.addressText}
                    </p>
                  )}
                </div>
                <span className={`pill ${b.status === "COMPLETED" ? "pill-green" : b.status === "CANCELLED" ? "pill-red" : "pill-blue"}`}>
                  {b.status}
                </span>
              </div>

              {b.status !== "CANCELLED" && (
                <div style={{ display: "flex", gap: 6, marginTop: 12, flexWrap: "wrap" }}>
                  {STEPS.map((st, idx) => (
                    <span
                      key={st}
                      className={`pill ${idx <= stepIdx ? "pill-green" : ""}`}
                      style={{
                        fontSize: 11,
                        background: idx <= stepIdx ? undefined : "#f1f5f9",
                        color: idx <= stepIdx ? undefined : "#64748b",
                      }}
                    >
                      {idx <= stepIdx ? "✓ " : ""}{st.replace("_", " ")}
                    </span>
                  ))}
                </div>
              )}

              <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                {b.status !== "COMPLETED" && b.status !== "CANCELLED" && (
                  <button className="btn btn-outline btn-sm" onClick={() => showCode(b.id)}>
                    Show Completion OTP
                  </button>
                )}
                {b.paymentMode === "ONLINE" && b.paymentStatus === "PENDING" && b.status !== "CANCELLED" && (
                  <button className="btn btn-sm" onClick={() => payOnline(b.id)}>
                    Pay ₹{total} Online
                  </button>
                )}
                {["REQUESTED", "CONFIRMED"].includes(b.status) && (
                  <>
                    <button
                      className="btn btn-outline btn-sm"
                      onClick={() => setRescheduleId(rescheduleId === b.id ? null : b.id)}
                    >
                      Reschedule
                    </button>
                    <button className="btn btn-outline btn-sm" onClick={() => cancelBooking(b.id)}>
                      Cancel Booking
                    </button>
                  </>
                )}
                {b.status === "COMPLETED" && !b.review && (
                  <button className="btn btn-sm" onClick={() => setReviewingId(reviewingId === b.id ? null : b.id)}>
                    Rate Service
                  </button>
                )}
                {b.status === "COMPLETED" && (
                  <a href="/providers" className="btn btn-outline btn-sm">
                    Book Again
                  </a>
                )}
              </div>

              {rescheduleId === b.id && (
                <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 12, borderTop: "1px solid #e2e8f0" }}>
                  <input
                    className="input"
                    type="datetime-local"
                    style={{ maxWidth: 240 }}
                    value={rescheduleAt}
                    onChange={(e) => setRescheduleAt(e.target.value)}
                  />
                  <button className="btn btn-sm" onClick={() => submitReschedule(b.id)}>
                    Save New Time
                  </button>
                </div>
              )}

              {reviewingId === b.id && (
                <div style={{ marginTop: 12, display: "grid", gap: 8, paddingTop: 12, borderTop: "1px solid #e2e8f0" }}>
                  <select className="select" value={rating} onChange={(e) => setRating(Number(e.target.value))}>
                    {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>★ {n} Stars</option>)}
                  </select>
                  <input className="input" placeholder="Write a short review..." value={comment} onChange={(e) => setComment(e.target.value)} />
                  <button className="btn" onClick={() => submitReview(b.id)}>Submit Review</button>
                </div>
              )}
            </div>
          );
        })}
        {list.length === 0 && (
          <div className="card" style={{ textAlign: "center", color: "#64748b", padding: 36 }}>
            No bookings yet. <a href="/providers" style={{ color: "#2563eb", fontWeight: 600 }}>Browse services →</a>
          </div>
        )}
      </div>
    </div>
  );
}
