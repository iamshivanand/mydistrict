"use client";
import { useEffect, useState } from "react";
import { adminApi, API_FILES } from "../../lib/api";
import AdminShell from "../AdminShell";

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

type Tab = "pending" | "approved" | "rejected" | "credentials";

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
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ text: "", type: "" });
  const [acting, setActing] = useState<string | null>(null);

  async function load(t: Tab = tab) {
    setLoading(true);
    setMsg({ text: "", type: "" });
    try {
      if (t === "credentials") {
        const d = await adminApi().get<{ credentials: Credential[] }>("/admin/credentials");
        setCreds(d.credentials ?? []);
      } else {
        const endpoint =
          t === "pending"
            ? "/admin/providers/pending"
            : `/admin/providers?status=${t.toUpperCase()}`;
        const d = await adminApi().get<{ providers: Provider[] }>(endpoint);
        setList(d.providers ?? []);
      }
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [tab]);

  async function review(id: string, action: "APPROVE" | "REJECT" | "SUSPEND") {
    const reason = prompt(`Reason for ${action} (optional):`) ?? "";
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

  async function reviewCredential(id: string, status: "APPROVED" | "REJECTED") {
    const reviewNote =
      status === "REJECTED" ? (prompt("Reason for rejection (optional):") ?? "") : "";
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

  const TABS: { key: Tab; label: string }[] = [
    { key: "pending", label: "Pending KYC" },
    { key: "approved", label: "Approved" },
    { key: "rejected", label: "Rejected / Suspended" },
    { key: "credentials", label: "🎓 Skill Credentials" },
  ];

  return (
    <AdminShell title="Providers" breadcrumb="Provider Management">
      {/* Tabs */}
      <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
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

      {msg.text && (
        <div className={`msg msg-${msg.type === "ok" ? "ok" : "err"}`}>{msg.text}</div>
      )}

      {loading && (
        <div className="loading"><div className="spinner" /></div>
      )}

      {!loading && tab !== "credentials" && list.length === 0 && (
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
              <a
                href={`${API_FILES}${c.documentUrl}`}
                target="_blank"
                rel="noopener"
                className="provider-doc-link"
              >
                📄 View Uploaded Proof / Certificate
              </a>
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

      {!loading && tab !== "credentials" && list.map((p) => (
        <div className="provider-card" key={p.id}>
          <div className="provider-header">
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
                  <a
                    key={u}
                    href={`${API_FILES}${u}`}
                    target="_blank"
                    rel="noopener"
                    className="provider-doc-link"
                  >
                    📄 {label}
                  </a>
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
    </AdminShell>
  );
}
