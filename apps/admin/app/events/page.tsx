"use client";
import { useCallback, useEffect, useState } from "react";
import { adminApi, API_FILES, getAdminDistrict } from "../../lib/api";
import { useInfiniteScroll } from "../../lib/useInfiniteScroll";
import AdminShell from "../AdminShell";
import { ActionModal } from "../components/ActionModal";

interface EventTier {
  id: string;
  name: string;
  price: number;
  totalSeats: number;
  soldSeats: number;
}

interface AdminEvent {
  id: string;
  title: string;
  category: string;
  description: string;
  venueName: string;
  addressText: string;
  startsAt: string;
  commissionPct: number;
  status: string;
  posterUrl?: string | null;
  rejectionReason?: string | null;
  district?: { name: string };
  organizer?: { name?: string | null; phone: string };
  tiers?: EventTier[];
  _count?: { bookings: number };
}

interface Pagination {
  page: number;
  total: number;
  hasMore: boolean;
  nextPage: number | null;
}

const TABS = ["PENDING", "APPROVED", "REJECTED", "ALL"] as const;

export default function AdminEventsPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("PENDING");
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [msg, setMsg] = useState("");
  const [commissionMap, setCommissionMap] = useState<Record<string, string>>({});
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);

  const fetchPage = useCallback(async (pageNum: number, append: boolean, statusTab: string) => {
    const qs = new URLSearchParams({ page: String(pageNum), limit: "25", district: getAdminDistrict() });
    if (statusTab !== "ALL") qs.set("status", statusTab);
    const d = await adminApi().get<{ events: AdminEvent[]; pagination: Pagination }>(`/admin/events?${qs.toString()}`);
    setEvents((prev) => (append ? [...prev, ...(d.events ?? [])] : d.events ?? []));
    setPagination(d.pagination ?? null);
  }, []);

  useEffect(() => {
    setLoading(true);
    fetchPage(1, false, tab)
      .catch((e) => setMsg(String(e)))
      .finally(() => setLoading(false));
  }, [tab, fetchPage]);

  const loadMore = useCallback(async () => {
    if (!pagination?.hasMore || !pagination.nextPage || loadingMore) return;
    setLoadingMore(true);
    try {
      await fetchPage(pagination.nextPage, true, tab);
    } finally {
      setLoadingMore(false);
    }
  }, [pagination, loadingMore, fetchPage, tab]);

  const sentinelRef = useInfiniteScroll({
    hasMore: Boolean(pagination?.hasMore),
    loadingMore,
    onLoadMore: loadMore,
  });

  async function execReview(id: string, status: "APPROVED" | "REJECTED", reason?: string) {
    const rawPct = commissionMap[id];
    const commissionPct = rawPct !== undefined && rawPct.trim() !== "" ? Number(rawPct) : undefined;
    try {
      await adminApi().post(`/admin/events/${id}/review`, { status, reason, commissionPct });
      setMsg(`Event ${status.toLowerCase()}!`);
      await fetchPage(1, false, tab);
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function review(id: string, status: "APPROVED" | "REJECTED") {
    if (status === "REJECTED") {
      setRejectTargetId(id);
      return;
    }
    await execReview(id, "APPROVED");
  }

  return (
    <AdminShell title="City Events & Ticketing" breadcrumb="Events">
      {msg ? <div className="msg msg-info">{msg}</div> : null}

      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`btn ${tab === t ? "btn-primary" : "btn-ghost"} btn-sm`}
          >
            {t}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="loading"><div className="spinner" /></div>
      ) : events.length === 0 ? (
        <div className="table-card" style={{ padding: 28, textAlign: "center", color: "var(--muted)" }}>
          No {tab.toLowerCase()} city events found.
        </div>
      ) : (
        <div className="table-card">
          <div className="table-header">
            <span className="table-title">Events ({pagination?.total ?? events.length})</span>
          </div>
          <table>
            <thead>
              <tr>
                <th>Event &amp; Venue</th>
                <th>Organizer</th>
                <th>Tiers &amp; Seats</th>
                <th>Commission %</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td>
                    {ev.posterUrl && (
                      <img
                        src={ev.posterUrl.startsWith("http") ? ev.posterUrl : `${API_FILES}${ev.posterUrl}`}
                        alt={ev.title}
                        style={{ width: 64, height: 38, objectFit: "cover", borderRadius: 6, marginBottom: 4 }}
                      />
                    )}
                    <div style={{ fontWeight: 700 }}>{ev.title}</div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      {ev.category} · {ev.venueName} ({ev.district?.name ?? "District"})
                    </div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>
                      {new Date(ev.startsAt).toLocaleString()}
                    </div>
                  </td>
                  <td>
                    <div>{ev.organizer?.name || "Organizer"}</div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>{ev.organizer?.phone}</div>
                  </td>
                  <td>
                    {(ev.tiers ?? []).map((t) => (
                      <div key={t.id} style={{ fontSize: 12 }}>
                        {t.name}: ₹{t.price} ({t.soldSeats}/{t.totalSeats})
                      </div>
                    ))}
                    <div style={{ fontSize: 11, color: "var(--muted)", marginTop: 2 }}>
                      {ev._count?.bookings ?? 0} bookings
                    </div>
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      style={{ width: 64, padding: "4px 6px", border: "1px solid var(--border)", borderRadius: 6 }}
                      value={commissionMap[ev.id] ?? String(ev.commissionPct)}
                      onChange={(e) => setCommissionMap((m) => ({ ...m, [ev.id]: e.target.value }))}
                    />
                    %
                  </td>
                  <td>
                    <span className={`badge ${ev.status === "APPROVED" ? "badge-green" : ev.status === "REJECTED" ? "badge-red" : "badge-yellow"}`}>
                      {ev.status}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      {ev.status !== "APPROVED" ? (
                        <button className="btn btn-primary btn-sm" onClick={() => review(ev.id, "APPROVED")}>
                          Approve
                        </button>
                      ) : null}
                      {ev.status !== "REJECTED" ? (
                        <button className="btn btn-ghost btn-sm" onClick={() => review(ev.id, "REJECTED")}>
                          Reject
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div ref={sentinelRef} style={{ padding: 12, textAlign: "center", fontSize: 12, color: "var(--muted)" }}>
            {loadingMore ? "Loading more events…" : pagination?.hasMore ? "" : `Showing all ${events.length} events`}
          </div>
        </div>
      )}
      <ActionModal
        open={Boolean(rejectTargetId)}
        title="Reject City Event"
        placeholder="Rejection reason (shown to organizer)"
        confirmLabel="Reject Event"
        danger
        onClose={() => setRejectTargetId(null)}
        onConfirm={(reason) => {
          const id = rejectTargetId;
          setRejectTargetId(null);
          if (id) void execReview(id, "REJECTED", reason || "Incomplete venue or ticket details");
        }}
      />
    </AdminShell>
  );
}
