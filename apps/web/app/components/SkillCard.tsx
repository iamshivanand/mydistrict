"use client";
import { useState } from "react";
import { API_FILES } from "../../lib/api";

export interface SkillCredentialItem {
  id: string;
  type: string;
  title: string;
  issuer?: string | null;
  year?: number | null;
  description?: string | null;
  documentUrl?: string | null;
  status?: string;
}

export interface SkillCardData {
  id: string;
  displayName: string;
  skillCardNumber?: string | null;
  skillTier?: string;
  skillHeadline?: string | null;
  experienceYears?: number;
  avgRating?: number;
  totalReviews?: number;
  district?: { name: string } | null;
  services?: { service: { name: string } }[];
  credentials?: SkillCredentialItem[];
}

export const SKILL_TIER_META: Record<
  string,
  { label: string; bg: string; color: string; border: string; desc: string }
> = {
  CERTIFIED_PRO: {
    label: "Certified Pro",
    bg: "#fef3c7",
    color: "#92400e",
    border: "#f59e0b",
    desc: "ID + Formal Diploma / Certificate Verified",
  },
  WORK_VERIFIED: {
    label: "Work Verified",
    bg: "#dbeafe",
    color: "#1e40af",
    border: "#3b82f6",
    desc: "ID + Prior Work Portfolio Verified",
  },
  BASIC: {
    label: "ID Verified",
    bg: "#dcfce7",
    color: "#166534",
    border: "#22c55e",
    desc: "Government ID & KYC Verified",
  },
};

export function SkillCard({
  provider,
  showShare = true,
}: {
  provider: SkillCardData;
  showShare?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const tierKey = provider.skillTier ?? "BASIC";
  const tier = SKILL_TIER_META[tierKey] ?? SKILL_TIER_META.BASIC;
  const approvedCreds = (provider.credentials ?? []).filter(
    (c) => !c.status || c.status === "APPROVED"
  );
  const formalCreds = approvedCreds.filter((c) => c.type !== "PRIOR_WORK");
  const priorWork = approvedCreds.filter((c) => c.type === "PRIOR_WORK");

  function copyLink() {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/providers/${provider.id}#skill-card`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div
      id="skill-card"
      style={{
        borderRadius: 16,
        overflow: "hidden",
        border: "1px solid #cbd5e1",
        background: "#ffffff",
        boxShadow: "0 8px 24px rgba(15, 23, 42, 0.08)",
      }}
    >
      {/* Card Header (ID Card Banner) */}
      <div
        style={{
          background: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)",
          color: "#ffffff",
          padding: "16px 20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div>
          <div style={{ fontSize: 11, letterSpacing: 1.2, textTransform: "uppercase", color: "#93c5fd", fontWeight: 700 }}>
            MyDistrict Verified Skill Card
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>{provider.displayName}</div>
          {provider.skillHeadline && (
            <div style={{ fontSize: 13, color: "#cbd5e1", marginTop: 2 }}>{provider.skillHeadline}</div>
          )}
        </div>
        <div style={{ textAlign: "right" }}>
          <span
            style={{
              display: "inline-block",
              padding: "4px 10px",
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 700,
              background: tier.bg,
              color: tier.color,
              border: `1px solid ${tier.border}`,
            }}
          >
            ★ {tier.label}
          </span>
          <div style={{ fontSize: 11.5, color: "#cbd5e1", marginTop: 6, fontFamily: "monospace" }}>
            ID: {provider.skillCardNumber || `MD-PRO-${provider.id.slice(-6).toUpperCase()}`}
          </div>
        </div>
      </div>

      {/* Card Body */}
      <div style={{ padding: "16px 20px", display: "grid", gap: 14 }}>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 13.5, color: "#334155" }}>
          <span>📍 <strong>{provider.district?.name ?? "Local District"}</strong></span>
          <span>🛠️ <strong>{provider.experienceYears ?? 0}+ yrs</strong> experience</span>
          {provider.avgRating !== undefined && (
            <span>⭐ <strong>{provider.avgRating.toFixed(1)}</strong> ({provider.totalReviews ?? 0} reviews)</span>
          )}
        </div>

        <div style={{ fontSize: 12.5, color: "#475569", background: "#f8fafc", padding: "8px 12px", borderRadius: 8 }}>
          ✓ {tier.desc}
        </div>

        {(provider.services ?? []).length > 0 && (
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", marginBottom: 6, textTransform: "uppercase" }}>
              Verified Trade Skills
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {(provider.services ?? []).map((s, idx) => (
                <span key={idx} className="pill pill-blue">{s.service.name}</span>
              ))}
            </div>
          </div>
        )}

        {formalCreds.length > 0 && (
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", marginBottom: 6, textTransform: "uppercase" }}>
              Verified Education, Diplomas &amp; Certificates ({formalCreds.length})
            </div>
            <div style={{ display: "grid", gap: 8 }}>
              {formalCreds.map((c) => (
                <div
                  key={c.id}
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: 10,
                    padding: "10px 12px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14, color: "#0f172a" }}>
                      🎓 {c.title}{" "}
                      <span className="pill pill-green" style={{ fontSize: 11 }}>{c.type}</span>
                    </div>
                    <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 2 }}>
                      {[c.issuer, c.year].filter(Boolean).join(" · ") || "Verified by MyDistrict"}
                    </div>
                  </div>
                  {c.documentUrl && (
                    <a
                      href={`${API_FILES}${c.documentUrl}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-outline btn-sm"
                    >
                      View Certificate ↗
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {priorWork.length > 0 && (
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", marginBottom: 6, textTransform: "uppercase" }}>
              Verified Prior Work Portfolio ({priorWork.length})
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 10 }}>
              {priorWork.map((w) => (
                <div
                  key={w.id}
                  style={{
                    border: "1px solid #e2e8f0",
                    borderRadius: 10,
                    padding: 10,
                    background: "#f8fafc",
                  }}
                >
                  {w.documentUrl && /\.(png|jpe?g|webp|gif)$/i.test(w.documentUrl) && (
                    <img
                      src={`${API_FILES}${w.documentUrl}`}
                      alt={w.title}
                      style={{ width: "100%", height: 100, objectFit: "cover", borderRadius: 6, marginBottom: 6 }}
                    />
                  )}
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{w.title}</div>
                  {w.description && (
                    <div style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>{w.description}</div>
                  )}
                  {w.documentUrl && (
                    <a
                      href={`${API_FILES}${w.documentUrl}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ fontSize: 12, color: "#2563eb", display: "inline-block", marginTop: 4 }}
                    >
                      Open Proof ↗
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {showShare && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #e2e8f0", paddingTop: 10 }}>
            <span style={{ fontSize: 12, color: "#64748b" }}>Shareable Verified Trade Card</span>
            <button type="button" className="btn btn-outline btn-sm" onClick={copyLink}>
              {copied ? "✓ Link Copied" : "Share Skill Card 🔗"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
