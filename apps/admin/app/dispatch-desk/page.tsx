"use client";
import { useEffect, useState } from "react";
import AdminShell from "../AdminShell";
import { adminApi, getAdminDistrict } from "../../lib/api";

interface DispatchBooking {
  id: string;
  status: string;
  isUrgent: boolean;
  priceQuoted: number;
  scheduledAt: string;
  acceptDeadlineAt?: string | null;
  service: { name: string };
  consumer: { name?: string | null; phone?: string };
  provider: { name?: string | null; providerProfile?: { displayName?: string | null } | null };
}

interface DisputeItem {
  id: string;
  subject: string;
  description: string;
  status: string;
  createdAt: string;
  user: { name?: string | null; phone: string };
}

export default function DispatchDeskPage() {
  const [data, setData] = useState<{
    summary: { stuckCount: number; activeCount: number; openDisputesCount: number };
    stuckRequested: DispatchBooking[];
    activeInProgress: DispatchBooking[];
    openDisputes: DisputeItem[];
  } | null>(null);
  const [msg, setMsg] = useState("");

  async function load() {
    try {
      const d = getAdminDistrict();
      const res = await adminApi().get<typeof data>(`/admin/dispatch-desk?district=${encodeURIComponent(d)}`);
      setData(res);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function forceReassign(id: string) {
    setMsg("");
    try {
      const r = await adminApi().post<{ ok: boolean; reassigned: boolean }>(`/admin/bookings/${id}/force-reassign`, {});
      setMsg(r.reassigned ? "✓ Booking reassigned to next available backup pro!" : "No backup pro available right now.");
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function walletRefund(b: DispatchBooking) {
    setMsg("");
    try {
      await adminApi().post(`/admin/bookings/${b.id}/wallet-refund`, {
        amount: Math.min(b.priceQuoted || 100, 100),
        reason: `Dispatch goodwill credit for booking #${b.id.slice(-6)}`,
      });
      setMsg("✓ Wallet refund credited & customer notified.");
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <AdminShell title="Live Dispatch & Escalation Desk" breadcrumb="Operations Desk">
      {msg && <div className="card" style={{ marginBottom: 14, background: "#eff6ff", color: "#1e3a8a" }}>{msg}</div>}

      {!data ? (
        <div className="card">Loading live dispatch queue…</div>
      ) : (
        <div style={{ display: "grid", gap: 18 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
            <div className="card">
              <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700 }}>STUCK REQUESTED (&gt;5m)</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: "#dc2626" }}>{data.summary.stuckCount}</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700 }}>ACTIVE CONFIRMED / IN_PROGRESS</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: "#16a34a" }}>{data.summary.activeCount}</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700 }}>OPEN DISPUTES</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: "#d97706" }}>{data.summary.openDisputesCount}</div>
            </div>
          </div>

          <div className="card" style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>⏱️ Stuck &amp; Escalation Queue ({data.stuckRequested.length})</h2>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => void load()}>↻ Refresh</button>
            </div>
            {data.stuckRequested.length === 0 ? (
              <p style={{ margin: 0, color: "#64748b" }}>All pending bookings are within SLA.</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Booking</th>
                    <th>Customer</th>
                    <th>Provider</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.stuckRequested.map((b) => (
                    <tr key={b.id}>
                      <td>
                        <strong>#{b.id.slice(-6).toUpperCase()} · {b.service.name}</strong>
                        <div style={{ fontSize: 12, color: "#64748b" }}>
                          ₹{b.priceQuoted} {b.isUrgent ? "· 🚨 Urgent" : ""}
                        </div>
                      </td>
                      <td>{b.consumer.name || "Customer"}</td>
                      <td>{b.provider.providerProfile?.displayName || b.provider.name || "Pro"}</td>
                      <td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <button type="button" className="btn btn-sm" onClick={() => void forceReassign(b.id)}>
                            🔄 Force Reassign
                          </button>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => void walletRefund(b)}>
                            💰 Wallet Refund
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="card" style={{ display: "grid", gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>🛡️ Open Support Disputes ({data.openDisputes.length})</h2>
            {data.openDisputes.length === 0 ? (
              <p style={{ margin: 0, color: "#64748b" }}>No open disputes.</p>
            ) : (
              data.openDisputes.map((d) => (
                <div key={d.id} style={{ padding: 10, border: "1px solid #e2e8f0", borderRadius: 10 }}>
                  <strong>{d.subject}</strong> · <span className="badge badge-amber">{d.status}</span>
                  <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>{d.description}</div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </AdminShell>
  );
}
