"use client";
import { useCallback, useEffect, useState } from "react";
import { adminApi } from "../../lib/api";
import AdminShell from "../AdminShell";
import { useInfiniteScroll } from "../../lib/useInfiniteScroll";
import { downloadCsv } from "../../lib/csvExport";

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
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  async function load(nextStatus = status) {
    setLoading(true);
    setErr("");
    try {
      const qs = nextStatus === "ALL" ? "" : `&status=${nextStatus}`;
      const d = await adminApi().get<{ bookings: BookingRow[]; pagination?: { page: number; hasMore: boolean; total: number } }>(
        `/admin/bookings?page=1&limit=25${qs}`
      );
      const rows = d.bookings ?? [];
      setList(rows);
      setPage(d.pagination?.page ?? 1);
      setHasMore(d.pagination?.hasMore ?? false);
      setTotal(d.pagination?.total ?? rows.length);
    } catch (e) {
      setErr(String(e));
    } finally {
      setLoading(false);
    }
  }

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const qs = status === "ALL" ? "" : `&status=${status}`;
      const d = await adminApi().get<{ bookings: BookingRow[]; pagination?: { page: number; hasMore: boolean; total: number } }>(
        `/admin/bookings?page=${nextPage}&limit=25${qs}`
      );
      const nextRows = d.bookings ?? [];
      setList((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...nextRows.filter((x) => !seen.has(x.id))];
      });
      setPage(d.pagination?.page ?? nextPage);
      setHasMore(d.pagination?.hasMore ?? false);
      if (typeof d.pagination?.total === "number") setTotal(d.pagination.total);
    } catch (e) {
      setErr(String(e));
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page, status]);

  useEffect(() => {
    load(status);
  }, [status]);

  const sentinelRef = useInfiniteScroll({ hasMore, loadingMore, onLoadMore: loadMore });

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
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => downloadCsv(
                "bookings.csv",
                ["ID", "Service", "Consumer", "Provider", "Amount", "Mode", "Status", "Scheduled"],
                list.map((b) => [b.id, b.service?.name, b.consumer?.phone, b.provider?.phone, b.priceFinal ?? b.priceQuoted, b.paymentMode, b.status, b.scheduledAt])
              )}
            >
              ⬇ Export CSV
            </button>
            <span className="table-count">{total || list.length}</span>
          </div>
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
      {(hasMore || loadingMore) && (
        <div ref={sentinelRef} style={{ textAlign: "center", padding: "14px 0", color: "var(--text-muted)", fontSize: 13 }}>
          {loadingMore ? "Loading more bookings…" : ""}
        </div>
      )}
    </AdminShell>
  );
}
