"use client";
import { useEffect, useState } from "react";
import { adminApi } from "../../lib/api";
import AdminShell from "../AdminShell";

interface User {
  id: string;
  phone: string;
  name?: string;
  role: string;
  status: string;
  createdAt?: string;
}

const ROLE_BADGE: Record<string, string> = {
  SUPER_ADMIN: "badge-purple",
  ADMIN: "badge-blue",
  PROVIDER: "badge-green",
  USER: "badge-gray",
};

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: "badge-green",
  BLOCKED: "badge-red",
};

export default function Users() {
  const [list, setList] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState({ text: "", type: "" });
  const [acting, setActing] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  async function load() {
    setLoading(true);
    try {
      const d = await adminApi().get<{ users: User[] }>("/admin/users");
      setList(d.users ?? []);
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function blockUser(id: string) {
    const reason = prompt("Block reason?") ?? "misuse";
    if (!reason) return;
    setActing(id);
    try {
      await adminApi().post(`/admin/users/${id}/block`, { reason });
      setMsg({ text: "User blocked.", type: "ok" });
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setActing(null);
    }
  }

  async function unblockUser(id: string) {
    setActing(id);
    try {
      await adminApi().post(`/admin/users/${id}/unblock`, {});
      setMsg({ text: "User unblocked.", type: "ok" });
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setActing(null);
    }
  }

  const filtered = list.filter(
    (u) =>
      !search ||
      u.phone.includes(search) ||
      (u.name ?? "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AdminShell title="Users" breadcrumb="User Management">
      {msg.text && (
        <div className={`msg msg-${msg.type === "ok" ? "ok" : "err"}`}>{msg.text}</div>
      )}

      <div className="table-card">
        <div className="table-header">
          <span className="table-title">All Users</span>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <input
              style={{ width: 200, margin: 0 }}
              placeholder="🔍  Search phone or name…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <span className="table-count">{filtered.length}</span>
          </div>
        </div>

        {loading ? (
          <div className="loading"><div className="spinner" /></div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">👥</div>
            <div className="empty-state-text">No users found.</div>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Phone</th>
                <th>Name</th>
                <th>Role</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id}>
                  <td>
                    <span style={{ fontWeight: 600, fontFamily: "monospace", letterSpacing: 0.5 }}>
                      {u.phone}
                    </span>
                  </td>
                  <td style={{ color: "var(--text-muted)" }}>{u.name ?? "—"}</td>
                  <td>
                    <span className={`badge ${ROLE_BADGE[u.role] ?? "badge-gray"}`}>{u.role}</span>
                  </td>
                  <td>
                    <span className={`badge ${STATUS_BADGE[u.status] ?? "badge-gray"}`}>{u.status}</span>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      {u.status !== "BLOCKED" ? (
                        <button
                          className="btn btn-danger btn-xs"
                          disabled={acting === u.id}
                          onClick={() => blockUser(u.id)}
                        >
                          Block
                        </button>
                      ) : (
                        <button
                          className="btn btn-success btn-xs"
                          disabled={acting === u.id}
                          onClick={() => unblockUser(u.id)}
                        >
                          Unblock
                        </button>
                      )}
                    </div>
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
