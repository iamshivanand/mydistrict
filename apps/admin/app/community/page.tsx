"use client";
import { useCallback, useEffect, useState } from "react";
import { adminApi } from "../../lib/api";
import AdminShell from "../AdminShell";
import { useInfiniteScroll } from "../../lib/useInfiniteScroll";

interface NoticeItem {
  id: string;
  category: string;
  title: string;
  body: string;
  contactInfo?: string | null;
  status: string;
  createdAt: string;
  district?: { name: string } | null;
  author?: { name?: string | null; phone: string } | null;
}

export default function AdminCommunityPage() {
  const [statusFilter, setStatusFilter] = useState("PENDING");
  const [list, setList] = useState<NoticeItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState({ text: "", type: "" });
  const [acting, setActing] = useState<string | null>(null);

  async function load(st = statusFilter) {
    setLoading(true);
    try {
      const qs = st ? `&status=${st}` : "";
      const res = await adminApi().get<{ notices: NoticeItem[]; pagination?: { page: number; hasMore: boolean; total: number } }>(
        `/admin/notices?page=1&limit=25${qs}`
      );
      const rows = res.notices ?? [];
      setList(rows);
      setPage(res.pagination?.page ?? 1);
      setHasMore(res.pagination?.hasMore ?? false);
      setTotal(res.pagination?.total ?? rows.length);
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setLoading(false);
    }
  }

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const qs = statusFilter ? `&status=${statusFilter}` : "";
      const res = await adminApi().get<{ notices: NoticeItem[]; pagination?: { page: number; hasMore: boolean; total: number } }>(
        `/admin/notices?page=${nextPage}&limit=25${qs}`
      );
      const nextRows = res.notices ?? [];
      setList((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...nextRows.filter((x) => !seen.has(x.id))];
      });
      setPage(res.pagination?.page ?? nextPage);
      setHasMore(res.pagination?.hasMore ?? false);
      if (typeof res.pagination?.total === "number") setTotal(res.pagination.total);
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page, statusFilter]);

  useEffect(() => {
    load();
  }, [statusFilter]);

  const sentinelRef = useInfiniteScroll({ hasMore, loadingMore, onLoadMore: loadMore });

  async function review(id: string, status: "APPROVED" | "REJECTED") {
    setActing(id);
    setMsg({ text: "", type: "" });
    try {
      await adminApi().post(`/admin/notices/${id}/review`, { status });
      setMsg({ text: `✓ Notice ${status.toLowerCase()}.`, type: "ok" });
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setActing(null);
    }
  }

  return (
    <AdminShell title="Community Noticeboard" breadcrumb="Moderation">
      <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
        {[
          { k: "PENDING", l: "Pending" },
          { k: "APPROVED", l: "Approved" },
          { k: "REJECTED", l: "Rejected" },
          { k: "", l: "All" },
        ].map((t) => (
          <button
            key={t.k || "all"}
            className={`btn ${statusFilter === t.k ? "btn-primary" : "btn-ghost"} btn-sm`}
            onClick={() => setStatusFilter(t.k)}
          >
            {t.l}
          </button>
        ))}
      </div>

      {msg.text && <div className={`msg msg-${msg.type === "ok" ? "ok" : "err"}`}>{msg.text}</div>}
      {loading && (
        <div className="loading">
          <div className="spinner" />
        </div>
      )}

      {!loading && list.length === 0 && (
        <div className="empty-state">
          <div className="empty-state-icon">📢</div>
          <div className="empty-state-text">No community notices in this filter.</div>
        </div>
      )}

      {!loading &&
        list.map((n) => (
          <div className="provider-card" key={n.id}>
            <div className="provider-header">
              <div className="provider-avatar">📢</div>
              <div style={{ flex: 1 }}>
                <div className="provider-name">
                  {n.title}{" "}
                  <span className="badge badge-gray" style={{ marginLeft: 6 }}>
                    {n.category.replace("_", " ")}
                  </span>
                </div>
                <div className="provider-meta">
                  By {n.author?.name || n.author?.phone || "Citizen"}
                  {n.district ? ` · 📍 ${n.district.name}` : " · District-wide"}
                  {n.contactInfo ? ` · 📞 ${n.contactInfo}` : ""}
                  {" · "}
                  <span className={`badge ${n.status === "APPROVED" ? "badge-green" : n.status === "REJECTED" ? "badge-red" : "badge-yellow"}`}>
                    {n.status}
                  </span>
                </div>
              </div>
            </div>
            <p className="provider-bio">{n.body}</p>
            <div className="provider-actions">
              <button
                className="btn btn-success btn-sm"
                disabled={acting === n.id || n.status === "APPROVED"}
                onClick={() => review(n.id, "APPROVED")}
              >
                ✓ Approve
              </button>
              <button
                className="btn btn-danger btn-sm"
                disabled={acting === n.id || n.status === "REJECTED"}
                onClick={() => review(n.id, "REJECTED")}
              >
                ✗ Reject
              </button>
            </div>
          </div>
        ))}
      {(hasMore || loadingMore) && (
        <div ref={sentinelRef} style={{ textAlign: "center", padding: "14px 0", color: "var(--text-muted)", fontSize: 13 }}>
          {loadingMore ? "Loading more notices…" : ""}
        </div>
      )}
    </AdminShell>
  );
}
