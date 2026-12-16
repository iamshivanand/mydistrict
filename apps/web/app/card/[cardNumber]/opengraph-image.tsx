import { ImageResponse } from "next/og";

export const runtime = "edge";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

const TIER_LABELS: Record<string, { label: string; bg: string; fg: string }> = {
  CERTIFIED_PRO: { label: "Certified Pro", bg: "#fef3c7", fg: "#92400e" },
  WORK_VERIFIED: { label: "Work Verified", bg: "#dbeafe", fg: "#1e40af" },
  BASIC: { label: "ID Verified", bg: "#dcfce7", fg: "#166534" },
};

export default async function OpenGraphImage({ params }: { params: Promise<{ cardNumber: string }> }) {
  const { cardNumber } = await params;

  let name = "Verified Local Pro";
  let headline = "KYC & Skill Verified on MyDistrict";
  let district = "Bareilly";
  let tierKey = "BASIC";
  let rating = "5.0";
  let reviews = 0;
  let exp = 0;
  let services: string[] = [];

  try {
    const res = await fetch(`${API_BASE}/providers/card/${encodeURIComponent(cardNumber)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const data = (await res.json()) as {
        provider?: {
          displayName?: string;
          skillHeadline?: string | null;
          skillTier?: string;
          avgRating?: number;
          totalReviews?: number;
          experienceYears?: number;
          district?: { name?: string };
          services?: { service?: { name?: string } }[];
        };
      };
      const p = data.provider;
      if (p) {
        name = p.displayName || name;
        headline = p.skillHeadline || headline;
        district = p.district?.name || district;
        tierKey = p.skillTier || tierKey;
        rating = (p.avgRating ?? 0).toFixed(1);
        reviews = p.totalReviews ?? 0;
        exp = p.experienceYears ?? 0;
        services = (p.services ?? []).map((s) => s.service?.name ?? "").filter(Boolean).slice(0, 4);
      }
    }
  } catch {
    // Fallback to default branded card if API is unreachable during build
  }

  const tier = TIER_LABELS[tierKey] ?? TIER_LABELS.BASIC;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(135deg, #0f172a 0%, #1e3a8a 65%, #1d4ed8 100%)",
          color: "#ffffff",
          padding: "56px 64px",
          fontFamily: "sans-serif",
        }}
      >
        {/* Top Row */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: "#3b82f6",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                fontSize: 24,
              }}
            >
              M
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: 16, letterSpacing: 2, color: "#93c5fd", fontWeight: 700 }}>
                MYDISTRICT VERIFIED SKILL CARD
              </span>
              <span style={{ fontSize: 14, color: "#cbd5e1" }}>ID: {cardNumber.toUpperCase()}</span>
            </div>
          </div>

          <div
            style={{
              background: tier.bg,
              color: tier.fg,
              padding: "10px 22px",
              borderRadius: 999,
              fontSize: 20,
              fontWeight: 800,
              display: "flex",
            }}
          >
            ★ {tier.label}
          </div>
        </div>

        {/* Center Identity */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 56, fontWeight: 800, lineHeight: 1.1 }}>{name}</div>
          <div style={{ fontSize: 26, color: "#cbd5e1" }}>{headline}</div>
          <div style={{ display: "flex", gap: 28, fontSize: 22, color: "#e2e8f0", marginTop: 8 }}>
            <span>📍 {district}</span>
            <span>⭐ {rating} ({reviews} reviews)</span>
            <span>🛠️ {exp}+ yrs exp</span>
          </div>
          {services.length > 0 && (
            <div style={{ display: "flex", gap: 12, marginTop: 12, flexWrap: "wrap" }}>
              {services.map((srv) => (
                <div
                  key={srv}
                  style={{
                    background: "rgba(255,255,255,0.14)",
                    border: "1px solid rgba(255,255,255,0.25)",
                    padding: "8px 18px",
                    borderRadius: 999,
                    fontSize: 18,
                    fontWeight: 600,
                  }}
                >
                  {srv}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer CTA */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid rgba(255,255,255,0.2)",
            paddingTop: 22,
            fontSize: 20,
            color: "#93c5fd",
          }}
        >
          <span>Verified Local Professional • KYC Checked</span>
          <span style={{ fontWeight: 800, color: "#ffffff" }}>Book Directly on MyDistrict →</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
