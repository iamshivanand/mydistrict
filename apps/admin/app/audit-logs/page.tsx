"use client";
import { useCallback, useEffect, useState } from "react";
import { adminApi } from "../../lib/api";
import AdminShell from "../AdminShell";
import { useInfiniteScroll } from "../../lib/useInfiniteScroll";

interface AuditRow {
  id: string;
  actorId: string;
  action: string;
  targetType: string;
  targetId: string;
  createdAt: string;
  metadata?: Record<string, unknown> | null;
}

export default function AuditLogs() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    adminApi()
      .get<{ logs: AuditRow[]; pagination?: { page: number; hasMore: boolean; total: number } }>("/admin/audit-logs?page=1&limit=30")
      .then((d) => {
        const rows = d.logs ?? [];
        setLogs(rows);
        setPage(d.pagination?.page ?? 1);
        setHasMore(d.pagination?.hasMore ?? false);
        setTotal(d.pagination?.total ?? rows.length);
      })
      .catch((e) => setErr(String(e)))
      .finally(() => setLoading(false));
  }, []);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const d = await adminApi().get<{ logs: AuditRow[]; pagination?: { page: number; hasMore: boolean; total: number } }>(
        `/admin/audit-logs?page=${nextPage}&limit=30`
      );
      const nextRows = d.logs ?? [];
      setLogs((prev) => {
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
  }, [loadingMore, hasMore, page]);

  const sentinelRef = useInfiniteScroll({ hasMore, loadingMore, onLoadMore: loadMore });

  return (
    <AdminShell title="Audit Logs" breadcrumb="Security & Compliance">
      {err && <div className="msg msg-err">⚠️ {err}</div>}

      <div className="table-card">
        <div className="table-header">
          <span className="table-title">Recent Admin Actions</span>
          <span className="table-count">{total || logs.length}</span>
        </div>

        {loading ? (
          <div className="loading"><div className="spinner" /></div>
        ) : logs.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">📜</div>
            <div className="empty-state-text">No audit events recorded yet.</div>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Action</th>
                <th>Target</th>
                <th>Actor</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td><span className="badge badge-purple">{l.action}</span></td>
                  <td style={{ color: "var(--text-muted)" }}>
                    {l.targetType} · <code style={{ fontSize: 11 }}>{l.targetId.slice(0, 10)}</code>
                  </td>
                  <td style={{ fontFamily: "monospace", fontSize: 12, color: "var(--text-dim)" }}>
                    {l.actorId.slice(0, 10)}
                  </td>
                  <td style={{ color: "var(--text-muted)", fontSize: 12 }}>
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {(hasMore || loadingMore) && (
        <div ref={sentinelRef} style={{ textAlign: "center", padding: "14px 0", color: "var(--text-muted)", fontSize: 13 }}>
          {loadingMore ? "Loading more logs…" : ""}
        </div>
      )}
    </AdminShell>
  );
}
