"use client";
import { useCallback, useEffect, useState } from "react";
import { adminApi } from "../../lib/api";
import { useInfiniteScroll } from "../../lib/useInfiniteScroll";
import AdminShell from "../AdminShell";

interface DisputeRow {
  id: string;
  subject: string;
  description: string;
  bookingId?: string | null;
  eventBookingId?: string | null;
  status: "OPEN" | "IN_REVIEW" | "RESOLVED" | "DISMISSED";
  resolutionNote?: string | null;
  createdAt: string;
  user?: { name?: string | null; phone: string };
}

interface Pagination {
  page: number;
  total: number;
  hasMore: boolean;
  nextPage: number | null;
}

const TABS = ["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED", "ALL"] as const;

export default function AdminDisputesPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("OPEN");
  const [disputes, setDisputes] = useState<DisputeRow[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");

  const fetchPage = useCallback(async (pageNum: number, append: boolean, statusTab: string) => {
    const qs = new URLSearchParams({ page: String(pageNum), limit: "25" });
    if (statusTab !== "ALL") qs.set("status", statusTab);
    const d = await adminApi().get<{ disputes: DisputeRow[]; pagination: Pagination }>(`/admin/disputes?${qs.toString()}`);
    setDisputes((prev) => (append ? [...prev, ...(d.disputes ?? [])] : d.disputes ?? []));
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

  async function resolve(id: string, status: "IN_REVIEW" | "RESOLVED" | "DISMISSED") {
    try {
      await adminApi().post(`/admin/disputes/${id}/resolve`, {
        status,
        resolutionNote: noteMap[id] ?? "",
      });
      setMsg(`Dispute updated to ${status}.`);
      await fetchPage(1, false, tab);
    } catch (e) {
      setMsg(String(e));
    }
  }

  return (
    <AdminShell title="Support & Dispute Desk" breadcrumb="Disputes">
      {msg ? <div className="msg msg-info">{msg}</div> : null}

      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`btn ${tab === t ? "btn-primary" : "btn-ghost"} btn-sm`}
          >
            {t.replace("_", " ")}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="loading"><div className="spinner" /></div>
      ) : disputes.length === 0 ? (
        <div className="table-card" style={{ padding: 28, textAlign: "center", color: "var(--muted)" }}>
          No {tab.toLowerCase().replace("_", " ")} disputes.
        </div>
      ) : (
        <div className="table-card">
          <div className="table-header">
            <span className="table-title">Disputes ({pagination?.total ?? disputes.length})</span>
          </div>
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Subject &amp; Details</th>
                <th>Resolution Note</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {disputes.map((d) => (
                <tr key={d.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{d.user?.name || "User"}</div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>{d.user?.phone}</div>
                  </td>
                  <td style={{ maxWidth: 320 }}>
                    <div style={{ fontWeight: 700 }}>{d.subject}</div>
                    <div style={{ fontSize: 12, color: "var(--muted)" }}>{d.description}</div>
                  </td>
                  <td>
                    <input
                      placeholder="Resolution note..."
                      style={{ padding: "5px 8px", border: "1px solid var(--border)", borderRadius: 6, width: 180 }}
                      value={noteMap[d.id] ?? d.resolutionNote ?? ""}
                      onChange={(e) => setNoteMap((m) => ({ ...m, [d.id]: e.target.value }))}
                    />
                  </td>
                  <td>
                    <span className={`badge ${d.status === "RESOLVED" ? "badge-green" : d.status === "DISMISSED" ? "badge-red" : "badge-yellow"}`}>
                      {d.status}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button className="btn btn-primary btn-sm" onClick={() => resolve(d.id, "RESOLVED")}>
                        Resolve
                      </button>
                      <button className="btn btn-ghost btn-sm" onClick={() => resolve(d.id, "DISMISSED")}>
                        Dismiss
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div ref={sentinelRef} style={{ padding: 12, textAlign: "center", fontSize: 12, color: "var(--muted)" }}>
            {loadingMore ? "Loading more disputes…" : pagination?.hasMore ? "" : `Showing all ${disputes.length} disputes`}
          </div>
        </div>
      )}
    </AdminShell>
  );
}
