import type { Metadata } from "next";
import { notFound } from "next/navigation";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

interface SeoPayload {
  district: { id: string; name: string; state: string; slug: string };
  category: {
    id: string;
    name: string;
    slug: string;
    icon?: string | null;
    services: Array<{ id: string; name: string; basePrice: number; unit: string }>;
  };
  providers: Array<{
    id: string;
    displayName: string;
    bio?: string | null;
    avgRating: number;
    totalReviews: number;
    reliabilityScore: number;
    isEmergencyReady: boolean;
    services: Array<{ price: number; service: { id: string; name: string } }>;
  }>;
  override?: {
    metaTitle?: string | null;
    metaDescription?: string | null;
    faqJson?: Array<{ q: string; a: string }> | null;
  } | null;
}

async function fetchSeoData(district: string, category: string): Promise<SeoPayload | null> {
  try {
    const res = await fetch(
      `${API_BASE}/catalog/seo/${encodeURIComponent(district)}/${encodeURIComponent(category)}`,
      { next: { revalidate: 300 } }
    );
    if (!res.ok) return null;
    return (await res.json()) as SeoPayload;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ district: string; category: string }>;
}): Promise<Metadata> {
  const { district, category } = await params;
  const data = await fetchSeoData(district, category);
  if (!data) {
    return { title: "Local Service | MyDistrict" };
  }
  const minPrice = data.category.services.length
    ? Math.min(...data.category.services.map((s) => s.basePrice))
    : 199;
  const title =
    data.override?.metaTitle ||
    `Best ${data.category.name} in ${data.district.name} — Starting ₹${minPrice} | MyDistrict`;
  const description =
    data.override?.metaDescription ||
    `Book ID-verified ${data.category.name} pros in ${data.district.name}, ${data.district.state}. Fixed upfront rates, platform-only safe chat, and 7-day warranty.`;
  return { title, description };
}

export default async function DistrictCategorySeoPage({
  params,
}: {
  params: Promise<{ district: string; category: string }>;
}) {
  const { district, category } = await params;
  const data = await fetchSeoData(district, category);
  if (!data) notFound();

  const minPrice = data.category.services.length
    ? Math.min(...data.category.services.map((s) => s.basePrice))
    : 199;

  const faqs = data.override?.faqJson?.length
    ? data.override.faqJson
    : [
        {
          q: `How much does ${data.category.name} cost in ${data.district.name}?`,
          a: `Rates start at ₹${minPrice} with transparent upfront estimates before booking.`,
        },
        {
          q: `Are ${data.category.name} technicians verified?`,
          a: `Yes, every partner on MyDistrict completes Aadhaar/ID verification and carries a 7-day re-visit warranty.`,
        },
      ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Service",
        name: `${data.category.name} in ${data.district.name}`,
        areaServed: `${data.district.name}, ${data.district.state}`,
        provider: { "@type": "LocalBusiness", name: "MyDistrict Local Services" },
      },
      {
        "@type": "FAQPage",
        mainEntity: faqs.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };

  return (
    <div style={{ display: "grid", gap: 22 }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <section className="card" style={{ background: "linear-gradient(135deg, #fff5f1 0%, #ffffff 100%)" }}>
        <span className="pill pill-green">
          📍 {data.district.name}, {data.district.state} · Verified Local Pros
        </span>
        <h1 style={{ margin: "10px 0 6px", fontSize: 30 }}>
          {data.category.icon || "🛠️"} {data.category.name} in {data.district.name}
        </h1>
        <p style={{ margin: "0 0 14px", color: "var(--muted)", fontSize: 15.5 }}>
          Starting at ₹{minPrice} · Fixed upfront estimate, masked in-app communication &amp; 6-digit OTP completion.
        </p>
        <a href={`/providers?categoryId=${data.category.id}`} className="btn">
          Browse All {data.category.name} Pros →
        </a>
      </section>

      <section className="card" style={{ display: "grid", gap: 10 }}>
        <h2 className="section-title" style={{ margin: 0 }}>Standard Rate Card</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>
          {data.category.services.map((s) => (
            <div key={s.id} style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontWeight: 600 }}>{s.name}</span>
              <strong style={{ color: "var(--primary-dark)" }}>₹{s.basePrice}</strong>
            </div>
          ))}
        </div>
      </section>

      <section style={{ display: "grid", gap: 12 }}>
        <h2 className="section-title" style={{ margin: 0 }}>
          Top Verified {data.category.name} Pros in {data.district.name} ({data.providers.length})
        </h2>
        <div className="grid-2">
          {data.providers.map((p) => {
            const start = p.services.length ? Math.min(...p.services.map((x) => x.price)) : minPrice;
            return (
              <div key={p.id} className="card" style={{ display: "grid", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <strong style={{ fontSize: 16.5 }}>{p.displayName}</strong>
                  <span className="pill pill-amber">★ {p.avgRating.toFixed(1)} ({p.totalReviews})</span>
                </div>
                <div style={{ fontSize: 13, color: "var(--muted)" }}>
                  Starts at ₹{start} · ⭐ {p.reliabilityScore}% Reliability
                  {p.isEmergencyReady ? " · 🚨 24×7 Express" : ""}
                </div>
                {p.bio && <p style={{ margin: 0, fontSize: 13.5, color: "var(--ink-2)" }}>{p.bio}</p>}
                <a href={`/providers/${p.id}`} className="btn btn-sm" style={{ width: "fit-content" }}>
                  Book Now →
                </a>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card" style={{ display: "grid", gap: 10 }}>
        <h2 className="section-title" style={{ margin: 0 }}>Frequently Asked Questions</h2>
        {faqs.map((f, i) => (
          <div key={i} style={{ paddingBottom: 8, borderBottom: "1px solid var(--border)" }}>
            <strong>{f.q}</strong>
            <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "var(--muted)" }}>{f.a}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
