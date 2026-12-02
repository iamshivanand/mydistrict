"use client";
import { useEffect, useState } from "react";
import { adminApi } from "../../lib/api";
import AdminShell from "../AdminShell";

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
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    adminApi()
      .get<{ logs: AuditRow[] }>("/admin/audit-logs")
      .then((d) => setLogs(d.logs ?? []))
      .catch((e) => setErr(String(e)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminShell title="Audit Logs" breadcrumb="Security & Compliance">
      {err && <div className="msg msg-err">⚠️ {err}</div>}

      <div className="table-card">
        <div className="table-header">
          <span className="table-title">Recent Admin Actions</span>
          <span className="table-count">{logs.length}</span>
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
    </AdminShell>
  );
}
