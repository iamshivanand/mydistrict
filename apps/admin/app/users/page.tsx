"use client";
import { useCallback, useEffect, useState } from "react";
import { adminApi, getAdminUser } from "../../lib/api";
import AdminShell from "../AdminShell";
import { ActionModal } from "../components/ActionModal";
import { useInfiniteScroll } from "../../lib/useInfiniteScroll";
import { downloadCsv } from "../../lib/csvExport";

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
  ONBOARDING_MANAGER: "badge-yellow",
  EVENT_MANAGER: "badge-purple",
  SUPPORT_AGENT: "badge-blue",
  PROVIDER: "badge-green",
  CONSUMER: "badge-gray",
  USER: "badge-gray",
};

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: "badge-green",
  BLOCKED: "badge-red",
};

export default function Users() {
  const [list, setList] = useState<User[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState({ text: "", type: "" });
  const [acting, setActing] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [blockTargetId, setBlockTargetId] = useState<string | null>(null);
  const [staffPhone, setStaffPhone] = useState("");
  const [staffName, setStaffName] = useState("");
  const [staffRole, setStaffRole] = useState<"ONBOARDING_MANAGER" | "EVENT_MANAGER" | "SUPPORT_AGENT" | "ADMIN">("ONBOARDING_MANAGER");
  const [districts, setDistricts] = useState<{ id: string; name: string }[]>([]);
  const [assignedDistrictIds, setAssignedDistrictIds] = useState<string[]>([]);
  const [grantingStaff, setGrantingStaff] = useState(false);
  const currentAdmin = getAdminUser();
  const isSuperAdmin = currentAdmin?.role === "SUPER_ADMIN";

  async function load(q = search, rf = roleFilter) {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: "1", limit: "50" });
      if (q.trim()) qs.set("q", q.trim());
      if (rf) qs.set("role", rf);
      const d = await adminApi().get<{ users: User[]; total?: number; pagination?: { page: number; hasMore: boolean; total: number } }>(
        `/admin/users?${qs.toString()}`
      );
      const rows = d.users ?? [];
      setList(rows);
      setTotal(d.pagination?.total ?? d.total ?? rows.length);
      setPage(d.pagination?.page ?? 1);
      setHasMore(d.pagination?.hasMore ?? false);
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
      const qs = new URLSearchParams({ page: String(nextPage), limit: "50" });
      if (search.trim()) qs.set("q", search.trim());
      if (roleFilter) qs.set("role", roleFilter);
      const d = await adminApi().get<{ users: User[]; total?: number; pagination?: { page: number; hasMore: boolean; total: number } }>(
        `/admin/users?${qs.toString()}`
      );
      const nextRows = d.users ?? [];
      setList((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...nextRows.filter((x) => !seen.has(x.id))];
      });
      setPage(d.pagination?.page ?? nextPage);
      setHasMore(d.pagination?.hasMore ?? false);
      if (typeof d.pagination?.total === "number") setTotal(d.pagination.total);
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page, search, roleFilter]);

  useEffect(() => {
    adminApi().get<{ districts: { id: string; name: string }[] }>("/catalog/districts").then((d) => setDistricts(d.districts ?? [])).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(search, roleFilter), 250);
    return () => clearTimeout(t);
  }, [search, roleFilter]);

  const sentinelRef = useInfiniteScroll({ hasMore, loadingMore, onLoadMore: loadMore });

  async function blockUser(id: string) {
    setBlockTargetId(id);
  }

  async function execBlockUser(id: string, reason: string) {
    setActing(id);
    try {
      await adminApi().post(`/admin/users/${id}/block`, { reason: reason || "misuse" });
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

  async function updateUserRole(id: string, role: string) {
    setActing(id);
    try {
      await adminApi().patch(`/admin/users/${id}/role`, { role });
      setMsg({ text: `✓ Role updated to ${role}.`, type: "ok" });
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setActing(null);
    }
  }

  async function grantStaffAccess(e: React.FormEvent) {
    e.preventDefault();
    if (!staffPhone.trim() || !staffName.trim()) return;
    setGrantingStaff(true);
    setMsg({ text: "", type: "" });
    try {
      await adminApi().post("/admin/staff", {
        phone: staffPhone.trim(),
        name: staffName.trim(),
        role: staffRole,
        ...(assignedDistrictIds.length > 0 ? { assignedDistrictIds } : {}),
      });
      setStaffPhone("");
      setStaffName("");
      setAssignedDistrictIds([]);
      setMsg({ text: `✓ Granted ${staffRole} access to ${staffPhone}.`, type: "ok" });
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setGrantingStaff(false);
    }
  }

  const filtered = list.filter(
    (u) =>
      !search ||
      u.phone.includes(search) ||
      (u.name ?? "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AdminShell title="Users & Staff Roles" breadcrumb="User Management">
      {msg.text && (
        <div className={`msg msg-${msg.type === "ok" ? "ok" : "err"}`}>{msg.text}</div>
      )}

      {/* Grant Role-Based Onboarding / Admin Access */}
      <form className="form-card section-gap" onSubmit={grantStaffAccess}>
        <div className="form-title">🔑 Grant Staff / Onboarding Role Access</div>
        <p style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 12 }}>
          Assign <strong>ONBOARDING_MANAGER</strong> to staff who should only access Provider Onboarding &amp; Service Listing/Catalog.
        </p>
        <div className="form-row">
          <div className="form-col" style={{ maxWidth: 180 }}>
            <label className="form-label">10-Digit Mobile *</label>
            <input
              placeholder="e.g. 7777777788"
              maxLength={10}
              value={staffPhone}
              onChange={(e) => setStaffPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
              required
            />
          </div>
          <div className="form-col">
            <label className="form-label">Staff Name *</label>
            <input
              placeholder="e.g. Priya Onboarding"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              required
            />
          </div>
          <div className="form-col" style={{ maxWidth: 260 }}>
            <label className="form-label">Access Role</label>
            <select value={staffRole} onChange={(e) => setStaffRole(e.target.value as "ONBOARDING_MANAGER" | "EVENT_MANAGER" | "SUPPORT_AGENT" | "ADMIN")}>
              <option value="ONBOARDING_MANAGER">ONBOARDING_MANAGER (Onboarding &amp; Catalog)</option>
              <option value="EVENT_MANAGER">EVENT_MANAGER (City Events)</option>
              <option value="SUPPORT_AGENT">SUPPORT_AGENT (Disputes &amp; Notices)</option>
              {isSuperAdmin && <option value="ADMIN">ADMIN (Full Operations)</option>}
            </select>
          </div>
          {districts.length > 0 && (
            <div className="form-col" style={{ maxWidth: 220 }}>
              <label className="form-label">District Scope (optional)</label>
              <select
                value={assignedDistrictIds[0] ?? ""}
                onChange={(e) => setAssignedDistrictIds(e.target.value ? [e.target.value] : [])}
              >
                <option value="">All Districts</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          )}
          <button type="submit" className="btn btn-primary" disabled={grantingStaff} style={{ alignSelf: "flex-end" }}>
            {grantingStaff ? "Granting…" : "Grant Access"}
          </button>
        </div>
      </form>

      <div className="table-card">
        <div className="table-header">
          <span className="table-title">All Users</span>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              style={{ width: 170, margin: 0 }}
            >
              <option value="">All Roles</option>
              <option value="ONBOARDING_MANAGER">ONBOARDING_MANAGER</option>
              <option value="EVENT_MANAGER">EVENT_MANAGER</option>
              <option value="SUPPORT_AGENT">SUPPORT_AGENT</option>
              <option value="ADMIN">ADMIN</option>
              <option value="SUPER_ADMIN">SUPER_ADMIN</option>
              <option value="PROVIDER">PROVIDER</option>
              <option value="CONSUMER">CONSUMER</option>
            </select>
            <input
              style={{ width: 200, margin: 0 }}
              placeholder="🔍  Search phone or name…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => downloadCsv("users.csv", ["Phone", "Name", "Role", "Status"], filtered.map((u) => [u.phone, u.name ?? "", u.role, u.status]))}
            >
              ⬇ Export CSV
            </button>
            <span className="table-count">
              {filtered.length}{total > filtered.length ? ` / ${total}` : ""}
            </span>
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
                    <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                      {u.id !== currentAdmin?.id && (
                        <select
                          aria-label={`Change role for ${u.phone}`}
                          value={u.role}
                          disabled={acting === u.id}
                          onChange={(e) => updateUserRole(u.id, e.target.value)}
                          style={{ padding: "3px 6px", fontSize: 11.5, borderRadius: 6 }}
                        >
                          <option value="CONSUMER">CONSUMER</option>
                          <option value="PROVIDER">PROVIDER</option>
                          <option value="ONBOARDING_MANAGER">ONBOARDING_MANAGER</option>
                          <option value="EVENT_MANAGER">EVENT_MANAGER</option>
                          <option value="SUPPORT_AGENT">SUPPORT_AGENT</option>
                          {isSuperAdmin && <option value="ADMIN">ADMIN</option>}
                          {isSuperAdmin && <option value="SUPER_ADMIN">SUPER_ADMIN</option>}
                        </select>
                      )}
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
      {(hasMore || loadingMore) && (
        <div ref={sentinelRef} style={{ textAlign: "center", padding: "14px 0", color: "var(--text-muted)", fontSize: 13 }}>
          {loadingMore ? "Loading more users…" : ""}
        </div>
      )}
      <ActionModal
        open={Boolean(blockTargetId)}
        title="Block User Account"
        placeholder="Reason for blocking (default: misuse)"
        confirmLabel="Block User"
        danger
        onClose={() => setBlockTargetId(null)}
        onConfirm={(reason) => {
          const id = blockTargetId;
          setBlockTargetId(null);
          if (id) void execBlockUser(id, reason);
        }}
      />
    </AdminShell>
  );
}
