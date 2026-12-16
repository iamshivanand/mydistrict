"use client";
import { useState } from "react";
import { api, API_FILES } from "../../lib/api";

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
  cardViews?: number;
  cardShares?: number;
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
  const [posterBusy, setPosterBusy] = useState(false);
  const tierKey = provider.skillTier ?? "BASIC";
  const tier = SKILL_TIER_META[tierKey] ?? SKILL_TIER_META.BASIC;
  const cardCode = provider.skillCardNumber || `MD-PRO-${provider.id.slice(-6).toUpperCase()}`;
  const approvedCreds = (provider.credentials ?? []).filter(
    (c) => !c.status || c.status === "APPROVED"
  );
  const formalCreds = approvedCreds.filter((c) => c.type !== "PRIOR_WORK");
  const priorWork = approvedCreds.filter((c) => c.type === "PRIOR_WORK");

  function getCardUrl(utm?: string) {
    if (typeof window === "undefined") return "";
    const base = `${window.location.origin}/card/${cardCode}`;
    return utm ? `${base}?utm_source=${utm}` : base;
  }

  function trackShare() {
    api()
      .post(`/providers/card/${encodeURIComponent(cardCode)}/track`, { event: "share" })
      .catch(() => {});
  }

  function copyLink() {
    const url = getCardUrl("copy");
    if (!url) return;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      trackShare();
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function shareWhatsApp() {
    const url = getCardUrl("whatsapp");
    const text = `Check out my Verified Skill Card on MyDistrict (${provider.district?.name ?? "Local District"}):\n★ ${provider.displayName} — ${tier.label}\nBook directly: ${url}`;
    trackShare();
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  async function shareNative() {
    const url = getCardUrl("social");
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `${provider.displayName} — MyDistrict Verified Skill Card`,
          text: `${provider.skillHeadline ?? "Verified Local Pro"} (${tier.label}) on MyDistrict`,
          url,
        });
        trackShare();
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    copyLink();
  }

  function downloadPoster() {
    if (typeof document === "undefined") return;
    setPosterBusy(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1080;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
      grad.addColorStop(0, "#0f172a");
      grad.addColorStop(0.65, "#1e3a8a");
      grad.addColorStop(1, "#1d4ed8");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1080);

      // Header badge
      ctx.fillStyle = "#93c5fd";
      ctx.font = "bold 26px sans-serif";
      ctx.fillText("MYDISTRICT VERIFIED SKILL CARD", 72, 96);

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "22px monospace";
      ctx.fillText(`ID: ${cardCode}`, 72, 134);

      // Tier pill
      ctx.fillStyle = tier.bg;
      ctx.beginPath();
      ctx.roundRect(72, 170, 320, 56, 28);
      ctx.fill();
      ctx.fillStyle = tier.color;
      ctx.font = "bold 26px sans-serif";
      ctx.fillText(`★ ${tier.label}`, 100, 207);

      // Provider Name
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 64px sans-serif";
      ctx.fillText(provider.displayName.slice(0, 26), 72, 320);

      if (provider.skillHeadline) {
        ctx.fillStyle = "#cbd5e1";
        ctx.font = "32px sans-serif";
        ctx.fillText(provider.skillHeadline.slice(0, 48), 72, 376);
      }

      // Stats box
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.roundRect(72, 430, 936, 120, 20);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 30px sans-serif";
      const statsLine = `📍 ${provider.district?.name ?? "Local"}   •   ⭐ ${(provider.avgRating ?? 0).toFixed(1)} (${provider.totalReviews ?? 0})   •   🛠️ ${provider.experienceYears ?? 0}+ yrs`;
      ctx.fillText(statsLine, 104, 500);

      // Services
      const srvNames = (provider.services ?? []).map((s) => s.service.name).slice(0, 4);
      if (srvNames.length > 0) {
        ctx.fillStyle = "#93c5fd";
        ctx.font = "bold 24px sans-serif";
        ctx.fillText("VERIFIED SERVICES", 72, 620);
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "30px sans-serif";
        srvNames.forEach((name, idx) => {
          ctx.fillText(`✓  ${name}`, 72, 675 + idx * 52);
        });
      }

      // Co-branded MyDistrict Footer
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(0, 910, 1080, 170);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 34px sans-serif";
      ctx.fillText("Verified & Bookable on MyDistrict", 72, 978);
      ctx.fillStyle = "#93c5fd";
      ctx.font = "24px monospace";
      ctx.fillText(getCardUrl("poster"), 72, 1024);

      const link = document.createElement("a");
      link.download = `mydistrict-skill-card-${cardCode}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
      trackShare();
    } finally {
      setPosterBusy(false);
    }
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
          <div style={{ display: "grid", gap: 10, borderTop: "1px solid #e2e8f0", paddingTop: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <span style={{ fontSize: 12, color: "#64748b", fontWeight: 600 }}>
                Share &amp; Promote Your Verified Skill Card
              </span>
              {(provider.cardViews !== undefined || provider.cardShares !== undefined) && (
                <span style={{ fontSize: 12, color: "#475569" }}>
                  👁️ {provider.cardViews ?? 0} views • 🔗 {provider.cardShares ?? 0} shares
                </span>
              )}
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="btn btn-sm" style={{ background: "#16a34a", color: "#fff" }} onClick={shareWhatsApp}>
                💬 Share on WhatsApp
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={shareNative}>
                📱 Share Social
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={downloadPoster} disabled={posterBusy}>
                {posterBusy ? "Generating…" : "🖼️ Download Poster (PNG)"}
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()}>
                🖨️ Print Card / Sticker
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={copyLink}>
                {copied ? "✓ Link Copied" : "🔗 Copy Link"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
