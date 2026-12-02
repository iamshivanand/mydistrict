"use client";
import { useEffect, useState } from "react";
import { adminApi } from "../../lib/api";
import AdminShell from "../AdminShell";

interface BookingRow {
  id: string;
  status: string;
  paymentStatus: string;
  paymentMode: string;
  priceQuoted: number;
  priceFinal?: number | null;
  scheduledAt: string;
  service: { name: string };
  consumer: { phone: string; name?: string | null };
  provider: { phone: string; name?: string | null };
}

const STATUS_BADGE: Record<string, string> = {
  REQUESTED: "badge-yellow",
  CONFIRMED: "badge-blue",
  IN_PROGRESS: "badge-purple",
  COMPLETED: "badge-green",
  CANCELLED: "badge-red",
};

const FILTERS = ["ALL", "REQUESTED", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;

export default function Bookings() {
  const [status, setStatus] = useState<string>("ALL");
  const [list, setList] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  async function load(nextStatus = status) {
    setLoading(true);
    setErr("");
    try {
      const qs = nextStatus === "ALL" ? "" : `?status=${nextStatus}`;
      const d = await adminApi().get<{ bookings: BookingRow[] }>(`/admin/bookings${qs}`);
      setList(d.bookings ?? []);
    } catch (e) {
      setErr(String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(status);
  }, [status]);

  return (
    <AdminShell title="Bookings" breadcrumb="Booking Oversight">
      <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
        {FILTERS.map((f) => (
          <button
            key={f}
            className={`btn ${status === f ? "btn-primary" : "btn-ghost"} btn-sm`}
            onClick={() => setStatus(f)}
          >
            {f}
          </button>
        ))}
      </div>

      {err && <div className="msg msg-err">⚠️ {err}</div>}

      <div className="table-card">
        <div className="table-header">
          <span className="table-title">Platform Bookings</span>
          <span className="table-count">{list.length}</span>
        </div>

        {loading ? (
          <div className="loading"><div className="spinner" /></div>
        ) : list.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">📋</div>
            <div className="empty-state-text">No bookings found for this filter.</div>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Service</th>
                <th>Consumer</th>
                <th>Provider</th>
                <th>Status</th>
                <th>Payment</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {list.map((b) => (
                <tr key={b.id}>
                  <td style={{ fontWeight: 600 }}>{b.service?.name ?? "—"}</td>
                  <td style={{ color: "var(--text-muted)" }}>{b.consumer?.phone ?? "—"}</td>
                  <td style={{ color: "var(--text-muted)" }}>{b.provider?.phone ?? "—"}</td>
                  <td>
                    <span className={`badge ${STATUS_BADGE[b.status] ?? "badge-gray"}`}>{b.status}</span>
                  </td>
                  <td>
                    <span className="badge badge-gray">{b.paymentMode} · {b.paymentStatus}</span>
                  </td>
                  <td style={{ fontWeight: 700, color: "var(--success)" }}>
                    ₹{b.priceFinal ?? b.priceQuoted}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AdminShell>
  );
}
