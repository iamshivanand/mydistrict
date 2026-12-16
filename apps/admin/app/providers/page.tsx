"use client";
import { useCallback, useEffect, useState } from "react";
import { adminApi, API_FILES, getAdminDistrict, getAdminPincode } from "../../lib/api";
import AdminShell from "../AdminShell";
import { ActionModal } from "../components/ActionModal";
import { useInfiniteScroll } from "../../lib/useInfiniteScroll";
import { downloadCsv } from "../../lib/csvExport";

interface Credential {
  id: string;
  type: string;
  title: string;
  issuer?: string | null;
  year?: number | null;
  description?: string | null;
  documentUrl?: string | null;
  status: string;
  reviewNote?: string | null;
  createdAt: string;
  provider?: {
    id: string;
    displayName: string;
    skillCardNumber?: string | null;
    skillTier: string;
    district?: { name: string };
    user?: { phone: string; name?: string | null };
  };
}

interface Provider {
  id: string;
  displayName: string;
  bio?: string;
  addressLine: string;
  pincodeCode?: string;
  idType: string;
  idFrontUrl?: string;
  idBackUrl?: string;
  addressProofUrl?: string;
  selfieUrl?: string;
  certificateUrls: string[];
  verificationStatus: string;
  skillCardNumber?: string | null;
  skillTier?: string;
  experienceYears?: number;
  skillHeadline?: string | null;
  user: { phone: string; name?: string };
  district: { name: string };
  services: { service: { name: string } }[];
}

type Tab = "pending" | "approved" | "rejected" | "credentials" | "onboard";

const TIER_LABEL: Record<string, string> = {
  BASIC: "ID Verified",
  WORK_VERIFIED: "Work Verified",
  CERTIFIED_PRO: "Certified Pro",
};

const STATUS_BADGE: Record<string, string> = {
  PENDING: "badge-yellow",
  APPROVED: "badge-green",
  REJECTED: "badge-red",
  SUSPENDED: "badge-red",
};

export default function Providers() {
  const [tab, setTab] = useState<Tab>("pending");
  const [list, setList] = useState<Provider[]>([]);
  const [creds, setCreds] = useState<Credential[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ text: "", type: "" });
  const [acting, setActing] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [districts, setDistricts] = useState<Array<{ id: string; name: string }>>([]);
  const [catalogCats, setCatalogCats] = useState<Array<{ id: string; name: string; icon?: string; services: Array<{ id: string; name: string; basePrice: number }> }>>([]);
  const [onboardForm, setOnboardForm] = useState({
    phone: "",
    ownerName: "",
    displayName: "",
    providerType: "INDIVIDUAL" as "INDIVIDUAL" | "SHOP",
    shopName: "",
    addressLine: "",
    pincode: "243001",
    districtId: "",
    bio: "",
    autoApprove: true,
  });
  const [onboardServiceIds, setOnboardServiceIds] = useState<string[]>([]);
  const [onboardSubmitting, setOnboardSubmitting] = useState(false);
  const [modal, setModal] = useState<{
    kind: "provider" | "credential";
    id: string;
    action: string;
    title: string;
    danger: boolean;
  } | null>(null);

  async function load(t: Tab = tab) {
    if (t === "onboard") {
      try {
        const [dRes, cRes] = await Promise.all([
          adminApi().get<{ districts: Array<{ id: string; name: string }> }>("/catalog/districts"),
          adminApi().get<{ categories: Array<{ id: string; name: string; icon?: string; services: Array<{ id: string; name: string; basePrice: number }> }> }>("/catalog/categories?page=1&limit=100"),
        ]);
        setDistricts(dRes.districts ?? []);
        setCatalogCats(cRes.categories ?? []);
        if (dRes.districts?.[0]?.id && !onboardForm.districtId) {
          setOnboardForm((f) => ({ ...f, districtId: dRes.districts[0].id }));
        }
      } catch (e) {
        setMsg({ text: String(e), type: "err" });
      }
      return;
    }
    setLoading(true);
    setMsg({ text: "", type: "" });
    const dist = getAdminDistrict();
    const pin = getAdminPincode();
    const filterQs = `${dist ? `&district=${encodeURIComponent(dist)}` : ""}${pin ? `&pincode=${encodeURIComponent(pin)}` : ""}`;
    try {
      if (t === "credentials") {
        const d = await adminApi().get<{ credentials: Credential[]; pagination?: { page: number; hasMore: boolean; total: number } }>("/admin/credentials?page=1&limit=25");
        const rows = d.credentials ?? [];
        setCreds(rows);
        setPage(d.pagination?.page ?? 1);
        setHasMore(d.pagination?.hasMore ?? false);
        setTotal(d.pagination?.total ?? rows.length);
      } else {
        const statusParam = t === "rejected" ? "REJECTED,SUSPENDED" : t.toUpperCase();
        const endpoint =
          t === "pending"
            ? `/admin/providers/pending?page=1&limit=25${filterQs}`
            : `/admin/providers?status=${statusParam}&page=1&limit=25${filterQs}`;
        const d = await adminApi().get<{ providers: Provider[]; pagination?: { page: number; hasMore: boolean; total: number } }>(endpoint);
        const rows = d.providers ?? [];
        setList(rows);
        setPage(d.pagination?.page ?? 1);
        setHasMore(d.pagination?.hasMore ?? false);
        setTotal(d.pagination?.total ?? rows.length);
      }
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
      if (tab === "credentials") {
        const d = await adminApi().get<{ credentials: Credential[]; pagination?: { page: number; hasMore: boolean; total: number } }>(
          `/admin/credentials?page=${nextPage}&limit=25`
        );
        const nextRows = d.credentials ?? [];
        setCreds((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...nextRows.filter((x) => !seen.has(x.id))];
        });
        setPage(d.pagination?.page ?? nextPage);
        setHasMore(d.pagination?.hasMore ?? false);
        if (typeof d.pagination?.total === "number") setTotal(d.pagination.total);
      } else {
        const dist = getAdminDistrict();
        const pin = getAdminPincode();
        const filterQs = `${dist ? `&district=${encodeURIComponent(dist)}` : ""}${pin ? `&pincode=${encodeURIComponent(pin)}` : ""}`;
        const statusParam = tab === "rejected" ? "REJECTED,SUSPENDED" : tab.toUpperCase();
        const endpoint =
          tab === "pending"
            ? `/admin/providers/pending?page=${nextPage}&limit=25${filterQs}`
            : `/admin/providers?status=${statusParam}&page=${nextPage}&limit=25${filterQs}`;
        const d = await adminApi().get<{ providers: Provider[]; pagination?: { page: number; hasMore: boolean; total: number } }>(endpoint);
        const nextRows = d.providers ?? [];
        setList((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...nextRows.filter((x) => !seen.has(x.id))];
        });
        setPage(d.pagination?.page ?? nextPage);
        setHasMore(d.pagination?.hasMore ?? false);
        if (typeof d.pagination?.total === "number") setTotal(d.pagination.total);
      }
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page, tab]);

  useEffect(() => { load(); }, [tab]);

  const sentinelRef = useInfiniteScroll({ hasMore, loadingMore, onLoadMore: loadMore });

  async function review(id: string, action: "APPROVE" | "REJECT" | "SUSPEND") {
    if (action === "APPROVE") {
      await execProviderReview(id, action, "");
      return;
    }
    setModal({
      kind: "provider",
      id,
      action,
      title: `${action === "REJECT" ? "Reject" : "Suspend"} Provider`,
      danger: true,
    });
  }

  async function openKycDoc(rawPath: string) {
    if (!rawPath) return;
    try {
      if (rawPath.includes("/files/kyc/")) {
        const res = await adminApi().get<{ url: string }>(`/admin/files/sign?path=${encodeURIComponent(rawPath)}`);
        window.open(`${API_FILES}${res.url}`, "_blank", "noopener,noreferrer");
      } else {
        window.open(rawPath.startsWith("http") ? rawPath : `${API_FILES}${rawPath}`, "_blank", "noopener,noreferrer");
      }
    } catch (e) {
      setMsg({ text: `Failed to open document: ${String(e)}`, type: "err" });
    }
  }

  async function execProviderReview(id: string, action: "APPROVE" | "REJECT" | "SUSPEND", reason: string) {
    setActing(id);
    try {
      await adminApi().post(`/admin/providers/${id}/review`, { action, reason });
      setMsg({ text: `✓ Provider ${action.toLowerCase()}d.`, type: "ok" });
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setActing(null);
    }
  }

  async function bulkApproveSelected() {
    const ids = Object.keys(selectedIds).filter((k) => selectedIds[k]);
    if (ids.length === 0) return;
    setActing("bulk");
    try {
      for (const id of ids) {
        await adminApi().post(`/admin/providers/${id}/review`, { action: "APPROVE", reason: "Bulk approved" });
      }
      setSelectedIds({});
      setMsg({ text: `✓ Approved ${ids.length} selected provider(s).`, type: "ok" });
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setActing(null);
    }
  }

  async function reviewCredential(id: string, status: "APPROVED" | "REJECTED") {
    if (status === "APPROVED") {
      await execCredentialReview(id, status, "");
      return;
    }
    setModal({
      kind: "credential",
      id,
      action: status,
      title: "Reject Credential",
      danger: true,
    });
  }

  async function execCredentialReview(id: string, status: "APPROVED" | "REJECTED", reviewNote: string) {
    setActing(id);
    try {
      const res = await adminApi().post<{ skillTier: string }>(`/admin/credentials/${id}/review`, {
        status,
        ...(reviewNote ? { reviewNote } : {}),
      });
      setMsg({
        text: `✓ Credential ${status.toLowerCase()}. Provider tier: ${TIER_LABEL[res.skillTier] ?? res.skillTier}`,
        type: "ok",
      });
      load("credentials");
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setActing(null);
    }
  }

  async function submitAssistedOnboard(e: React.FormEvent) {
    e.preventDefault();
    if (onboardServiceIds.length === 0) {
      setMsg({ text: "Please select at least one service.", type: "err" });
      return;
    }
    setOnboardSubmitting(true);
    setMsg({ text: "", type: "" });
    try {
      await adminApi().post("/admin/providers/assisted-onboard", {
        ...onboardForm,
        serviceIds: onboardServiceIds,
      });
      setMsg({ text: `✓ Provider "${onboardForm.displayName}" onboarded!`, type: "ok" });
      setOnboardForm((f) => ({ ...f, phone: "", ownerName: "", displayName: "", shopName: "", addressLine: "", bio: "" }));
      setOnboardServiceIds([]);
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setOnboardSubmitting(false);
    }
  }

  const TABS: { key: Tab; label: string }[] = [
    { key: "pending", label: "Pending KYC" },
    { key: "approved", label: "Approved" },
    { key: "rejected", label: "Rejected / Suspended" },
    { key: "credentials", label: "🎓 Skill Credentials" },
    { key: "onboard", label: "+ Onboard Provider" },
  ];

  return (
    <AdminShell title="Providers" breadcrumb="Provider Management">
      {/* Tabs */}
      <div style={{ display: "flex", gap: 8, marginBottom: 20, justifyContent: "space-between", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {TABS.map((t) => (
            <button
              key={t.key}
              className={`btn ${tab === t.key ? "btn-primary" : "btn-ghost"} btn-sm`}
              onClick={() => { setTab(t.key); }}
            >
              {t.label}
            </button>
          ))}
        </div>
        {list.length > 0 && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => downloadCsv(
              "providers.csv",
              ["ID", "Display Name", "Phone", "Status", "Skill Card", "District"],
              list.map((p) => [p.id, p.displayName, p.user?.phone ?? "", p.verificationStatus, p.skillCardNumber ?? "", p.district?.name ?? ""])
            )}
          >
            ⬇ Export CSV
          </button>
        )}
      </div>

      {msg.text && (
        <div className={`msg msg-${msg.type === "ok" ? "ok" : "err"}`}>{msg.text}</div>
      )}

      {loading && (
        <div className="loading"><div className="spinner" /></div>
      )}

      {!loading && tab === "onboard" && (
        <form className="form-card" onSubmit={submitAssistedOnboard}>
          <div className="form-title">➕ Assisted Provider / Aggregator Onboarding</div>
          <div className="form-row" style={{ marginBottom: 12 }}>
            <div className="form-col" style={{ maxWidth: 160 }}>
              <label className="form-label">10-Digit Mobile *</label>
              <input
                required
                maxLength={10}
                placeholder="9876543210"
                value={onboardForm.phone}
                onChange={(e) => setOnboardForm({ ...onboardForm, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })}
              />
            </div>
            <div className="form-col">
              <label className="form-label">Owner Name *</label>
              <input
                required
                placeholder="e.g. Rajesh Kumar"
                value={onboardForm.ownerName}
                onChange={(e) => setOnboardForm({ ...onboardForm, ownerName: e.target.value })}
              />
            </div>
            <div className="form-col">
              <label className="form-label">Business / Display Name *</label>
              <input
                required
                placeholder="e.g. Rajesh AC & Refrigeration"
                value={onboardForm.displayName}
                onChange={(e) => setOnboardForm({ ...onboardForm, displayName: e.target.value })}
              />
            </div>
          </div>

          <div className="form-row" style={{ marginBottom: 12 }}>
            <div className="form-col" style={{ maxWidth: 180 }}>
              <label className="form-label">Type</label>
              <select
                value={onboardForm.providerType}
                onChange={(e) => setOnboardForm({ ...onboardForm, providerType: e.target.value as "INDIVIDUAL" | "SHOP" })}
              >
                <option value="INDIVIDUAL">Individual Pro</option>
                <option value="SHOP">Shop / Aggregator</option>
              </select>
            </div>
            <div className="form-col">
              <label className="form-label">District *</label>
              <select
                required
                value={onboardForm.districtId}
                onChange={(e) => setOnboardForm({ ...onboardForm, districtId: e.target.value })}
              >
                {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div className="form-col" style={{ maxWidth: 140 }}>
              <label className="form-label">Pincode *</label>
              <input
                required
                maxLength={6}
                value={onboardForm.pincode}
                onChange={(e) => setOnboardForm({ ...onboardForm, pincode: e.target.value.replace(/\D/g, "").slice(0, 6) })}
              />
            </div>
          </div>

          <div className="form-row" style={{ marginBottom: 12 }}>
            <div className="form-col">
              <label className="form-label">Address *</label>
              <input
                required
                placeholder="Shop / street address"
                value={onboardForm.addressLine}
                onChange={(e) => setOnboardForm({ ...onboardForm, addressLine: e.target.value })}
              />
            </div>
            <div className="form-col">
              <label className="form-label">Bio (optional)</label>
              <input
                placeholder="Experience & specialties"
                value={onboardForm.bio}
                onChange={(e) => setOnboardForm({ ...onboardForm, bio: e.target.value })}
              />
            </div>
          </div>

          <div style={{ marginBottom: 12 }}>
            <label className="form-label">Select Services ({onboardServiceIds.length} selected) *</label>
            <div style={{ maxHeight: 200, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 8, padding: 10, display: "grid", gap: 8 }}>
              {catalogCats.map((cat) => (
                <div key={cat.id}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text-dim)", marginBottom: 4 }}>
                    {cat.icon ?? ""} {cat.name}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {cat.services.map((sv) => {
                      const active = onboardServiceIds.includes(sv.id);
                      return (
                        <button
                          key={sv.id}
                          type="button"
                          className={`btn btn-xs ${active ? "btn-primary" : "btn-ghost"}`}
                          onClick={() =>
                            setOnboardServiceIds((prev) =>
                              prev.includes(sv.id) ? prev.filter((x) => x !== sv.id) : [...prev, sv.id]
                            )
                          }
                        >
                          {active ? "✓ " : ""}{sv.name} (₹{sv.basePrice})
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={onboardForm.autoApprove}
                onChange={(e) => setOnboardForm({ ...onboardForm, autoApprove: e.target.checked })}
              />
              Auto-approve &amp; issue Skill Card immediately
            </label>
            <button type="submit" className="btn btn-primary" disabled={onboardSubmitting}>
              {onboardSubmitting ? "Onboarding…" : "Onboard Provider"}
            </button>
          </div>
        </form>
      )}

      {!loading && tab !== "credentials" && tab !== "onboard" && list.length === 0 && (
        <div className="empty-state">
          <div className="empty-state-icon">📭</div>
          <div className="empty-state-text">No providers in this category.</div>
        </div>
      )}

      {!loading && tab === "credentials" && creds.length === 0 && (
        <div className="empty-state">
          <div className="empty-state-icon">🎓</div>
          <div className="empty-state-text">No skill credentials submitted yet.</div>
        </div>
      )}

      {!loading && tab === "credentials" && creds.map((c) => (
        <div className="provider-card" key={c.id}>
          <div className="provider-header">
            <div className="provider-avatar">🎓</div>
            <div style={{ flex: 1 }}>
              <div className="provider-name">
                {c.title}{" "}
                <span className="badge badge-gray" style={{ marginLeft: 6 }}>{c.type.replace("_", " ")}</span>
              </div>
              <div className="provider-meta">
                Provider: <strong>{c.provider?.displayName ?? "—"}</strong>
                {c.provider?.skillCardNumber ? ` · Card ${c.provider.skillCardNumber}` : ""}
                {c.issuer ? ` · Issuer: ${c.issuer}` : ""}
                {c.year ? ` · ${c.year}` : ""}
                {" · "}<span className={`badge ${STATUS_BADGE[c.status] ?? "badge-gray"}`}>{c.status}</span>
              </div>
            </div>
          </div>

          {c.description && <p className="provider-bio">{c.description}</p>}
          {c.reviewNote && (
            <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 8 }}>
              Note: {c.reviewNote}
            </div>
          )}

          {c.documentUrl && (
            <div className="provider-docs">
              <button
                type="button"
                onClick={() => void openKycDoc(c.documentUrl!)}
                className="provider-doc-link"
              >
                📄 View Uploaded Proof / Certificate
              </button>
            </div>
          )}

          <div className="provider-actions">
            <button
              className="btn btn-success btn-sm"
              disabled={acting === c.id || c.status === "APPROVED"}
              onClick={() => reviewCredential(c.id, "APPROVED")}
            >
              ✓ Verify &amp; Approve
            </button>
            <button
              className="btn btn-danger btn-sm"
              disabled={acting === c.id || c.status === "REJECTED"}
              onClick={() => reviewCredential(c.id, "REJECTED")}
            >
              ✗ Reject
            </button>
          </div>
        </div>
      ))}

      {!loading && tab !== "credentials" && tab !== "onboard" && tab === "pending" && list.length > 0 && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, padding: "8px 12px", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 10 }}>
          <span style={{ fontSize: 13, color: "var(--text-muted)" }}>
            {Object.values(selectedIds).filter(Boolean).length} selected
          </span>
          <button
            type="button"
            className="btn btn-success btn-sm"
            disabled={acting === "bulk" || Object.values(selectedIds).filter(Boolean).length === 0}
            onClick={() => void bulkApproveSelected()}
          >
            ✓ Approve Selected
          </button>
        </div>
      )}

      {!loading && tab !== "credentials" && tab !== "onboard" && list.map((p) => (
        <div className="provider-card" key={p.id}>
          <div className="provider-header">
            {tab === "pending" && (
              <input
                type="checkbox"
                aria-label={`Select ${p.displayName}`}
                checked={Boolean(selectedIds[p.id])}
                onChange={(e) => setSelectedIds((m) => ({ ...m, [p.id]: e.target.checked }))}
                style={{ width: 16, height: 16, cursor: "pointer" }}
              />
            )}
            <div className="provider-avatar">{p.displayName.slice(0, 1).toUpperCase()}</div>
            <div style={{ flex: 1 }}>
              <div className="provider-name">
                {p.displayName}
                {p.skillTier && (
                  <span className="badge badge-green" style={{ marginLeft: 8, fontSize: 11 }}>
                    🪪 {TIER_LABEL[p.skillTier] ?? p.skillTier}
                  </span>
                )}
              </div>
              <div className="provider-meta">
                📞 {p.user.phone}
                {p.user.name ? ` · ${p.user.name}` : ""}
                {" · "}📍 {p.district.name}
                {p.pincodeCode ? ` - ${p.pincodeCode}` : ""}
                {p.skillCardNumber ? ` · 🪪 ${p.skillCardNumber}` : ""}
                {" · "}<span className={`badge ${STATUS_BADGE[p.verificationStatus] ?? "badge-gray"}`}>{p.verificationStatus}</span>
              </div>
            </div>
          </div>

          {p.bio && <p className="provider-bio">{p.bio}</p>}

          <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 8 }}>
            📋 Address: {p.addressLine} · ID Type: <strong style={{ color: "var(--text-muted)" }}>{p.idType}</strong>
          </div>

          {/* Services */}
          {(p.services ?? []).length > 0 && (
            <div className="services-list">
              {(p.services ?? []).map((s, i) => (
                <span key={i} className="service-tag">{s.service.name}</span>
              ))}
            </div>
          )}

          {/* KYC Docs */}
          {[p.idFrontUrl, p.idBackUrl, p.addressProofUrl, p.selfieUrl, ...(p.certificateUrls ?? [])]
            .filter(Boolean)
            .length > 0 && (
            <div className="provider-docs">
              {[
                [p.idFrontUrl, "ID Front"],
                [p.idBackUrl, "ID Back"],
                [p.addressProofUrl, "Address Proof"],
                [p.selfieUrl, "Selfie"],
                ...p.certificateUrls.map((u) => [u, u.split("/").pop() ?? "Cert"]),
              ]
                .filter(([u]) => Boolean(u))
                .map(([u, label]) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => { if (u) void openKycDoc(u); }}
                    className="provider-doc-link"
                  >
                    📄 {label}
                  </button>
                ))}
            </div>
          )}

          {/* Actions */}
          <div className="provider-actions">
            <button
              className="btn btn-success btn-sm"
              disabled={acting === p.id || p.verificationStatus === "APPROVED"}
              onClick={() => review(p.id, "APPROVE")}
            >
              ✓ Approve
            </button>
            <button
              className="btn btn-danger btn-sm"
              disabled={acting === p.id}
              onClick={() => review(p.id, "REJECT")}
            >
              ✗ Reject
            </button>
            <button
              className="btn btn-warning btn-sm"
              disabled={acting === p.id}
              onClick={() => review(p.id, "SUSPEND")}
            >
              ⏸ Suspend
            </button>
          </div>
        </div>
      ))}
      {(hasMore || loadingMore) && (
        <div ref={sentinelRef} style={{ textAlign: "center", padding: "14px 0", color: "var(--text-muted)", fontSize: 13 }}>
          {loadingMore ? "Loading more…" : ""}
        </div>
      )}
      <ActionModal
        open={Boolean(modal)}
        title={modal?.title ?? ""}
        confirmLabel={modal?.action ?? "Confirm"}
        danger={modal?.danger}
        onClose={() => setModal(null)}
        onConfirm={(reason) => {
          const cur = modal;
          setModal(null);
          if (!cur) return;
          if (cur.kind === "provider") {
            void execProviderReview(cur.id, cur.action as "REJECT" | "SUSPEND", reason);
          } else {
            void execCredentialReview(cur.id, "REJECTED", reason);
          }
        }}
      />
    </AdminShell>
  );
}
