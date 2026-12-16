"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, getStoredToken } from "../../../lib/api";
import { QrCodeSvg } from "../../components/QrCodeSvg";
import { SkeletonCards } from "../../components/SkeletonCards";

interface MyTicket {
  id: string;
  quantity: number;
  checkedInCount: number;
  totalAmount: number;
  paymentMode: "ONLINE" | "OFFLINE";
  paymentStatus: string;
  status: string;
  holdExpiresAt?: string | null;
  passCode: string;
  event: { id: string; title: string; venueName: string; startsAt: string };
  tier: { name: string; price: number };
}

export default function MyEventPassesPage() {
  const [tickets, setTickets] = useState<MyTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    if (!getStoredToken()) {
      window.location.href = "/login?next=/events/passes";
      return;
    }
    setLoading(true);
    try {
      const d = await api().get<{ tickets: MyTicket[] }>("/events/mine/tickets");
      setTickets(d.tickets ?? []);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function payHold(ticketId: string) {
    setMsg("");
    try {
      const order = await api().post<{ orderId: string; keyId?: string; amount: number; currency: string; mock?: boolean }>(
        "/payments/razorpay/event-order",
        { eventBookingId: ticketId }
      );
      if (order.mock || !(window as unknown as { Razorpay?: unknown }).Razorpay) {
        await api().post("/payments/razorpay/event-verify", {
          eventBookingId: ticketId,
          razorpay_payment_id: `pay_mock_${Date.now()}`,
          razorpay_signature: "mock",
        });
        setMsg("✓ Payment confirmed! Your QR Pass is now active.");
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
            eventBookingId: ticketId,
            razorpay_payment_id: resp.razorpay_payment_id,
            razorpay_signature: resp.razorpay_signature,
          });
          setMsg("✓ Payment confirmed! Your QR Pass is now active.");
          await load();
        },
      }).open();
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    }
  }

  async function cancelTicket(ticketId: string) {
    if (!window.confirm("Cancel this ticket booking?")) return;
    setMsg("");
    try {
      await api().post(`/events/tickets/${ticketId}/cancel`, {});
      setMsg("✓ Ticket cancelled and seats released.");
      await load();
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`);
    }
  }

  return (
    <div style={{ maxWidth: 900, margin: "20px auto", display: "grid", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ margin: 0 }}>🎫 My Event Passes</h1>
          <p style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: 13.5 }}>
            Show your QR code at the venue gate. Groups on one booking can enter together or separately.
          </p>
        </div>
        <Link href="/events" className="btn btn-outline btn-sm">← Browse Events</Link>
      </div>

      {msg && (
        <div className="card" style={{ background: msg.startsWith("Error") ? "#fef2f2" : "#f0fdf4" }}>{msg}</div>
      )}

      {loading ? (
        <SkeletonCards count={2} />
      ) : tickets.length === 0 ? (
        <div className="card">
          No event passes yet. <Link href="/events" style={{ fontWeight: 700 }}>Discover City Events →</Link>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))" }}>
          {tickets.map((t) => {
            const isCancelled = t.status === "CANCELLED" || t.status === "EXPIRED";
            const qrReady = !isCancelled && (t.paymentStatus === "PAID" || t.paymentMode === "OFFLINE");
            const canCancel =
              !isCancelled &&
              t.checkedInCount === 0 &&
              (t.status === "HOLD" || new Date(t.event.startsAt).getTime() - Date.now() >= 24 * 3600_000);

            return (
              <div key={t.id} className="card" style={{ display: "flex", justifyContent: "space-between", gap: 14, alignItems: "center" }}>
                <div style={{ display: "grid", gap: 5 }}>
                  <div style={{ fontWeight: 800, fontSize: 16 }}>{t.event.title}</div>
                  <div style={{ fontSize: 12.5, color: "#64748b" }}>
                    📍 {t.event.venueName} · 📅 {new Date(t.event.startsAt).toLocaleString()}
                  </div>
                  <div style={{ fontSize: 13 }}>
                    <strong>{t.quantity}× {t.tier.name}</strong> · ₹{t.totalAmount} ({t.paymentMode})
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                    <span className={`pill ${isCancelled ? "pill-red" : qrReady ? "pill-green" : "pill-amber"}`}>
                      {t.status} · {t.paymentStatus}
                    </span>
                    {qrReady && (
                      <span className="pill pill-blue">
                        Admitted: {t.checkedInCount} / {t.quantity}
                      </span>
                    )}
                  </div>
                  {qrReady && (
                    <div style={{ fontFamily: "monospace", fontWeight: 800, color: "#1d4ed8", fontSize: 13 }}>
                      {t.passCode}
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 8, marginTop: 4, flexWrap: "wrap" }}>
                    {t.status === "HOLD" && t.paymentStatus !== "PAID" && (
                      <button type="button" className="btn btn-sm" onClick={() => void payHold(t.id)}>
                        Pay ₹{t.totalAmount} Now
                      </button>
                    )}
                    {canCancel && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => void cancelTicket(t.id)}>
                        Cancel Ticket
                      </button>
                    )}
                  </div>
                </div>
                {qrReady && <QrCodeSvg value={t.passCode} size={108} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
