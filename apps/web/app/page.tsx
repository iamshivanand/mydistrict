"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "../lib/api";

export default function Home() {
  const router = useRouter();
  const [cats, setCats] = useState<{ id: string; name: string; services: { id: string; name: string; basePrice: number }[] }[]>([]);
  useEffect(() => {
    api().get<{ categories: typeof cats }>("/catalog/categories").then((d) => setCats(d.categories ?? [])).catch(() => {});
  }, []);

  return (
    <div>
      <section className="hero">
        <h1>Book trusted services in your district</h1>
        <p>Plumbers, electricians, salons, repairs — verified local providers with upfront pricing and flexible online or cash/UPI payment.</p>
        <form action="/providers" method="get" className="hero-search">
          <input name="q" placeholder="Search plumber, facial, electrician..." />
          <button type="submit" className="btn">Search</button>
        </form>
        <div className="trust-row">
          <span className="trust-pill">✓ KYC Verified Providers</span>
          <span className="trust-pill">✓ Upfront Base Pricing</span>
          <span className="trust-pill">✓ OTP Completion Safety</span>
        </div>
      </section>

      <h2 className="section-title">Browse by Category</h2>
      <div className="grid-2">
        {cats.map((c) => (
          <section
            key={c.id}
            className="card"
            role="link"
            tabIndex={0}
            style={{ cursor: "pointer" }}
            onClick={() => router.push(`/providers?categoryId=${c.id}`)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                router.push(`/providers?categoryId=${c.id}`);
              }
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <a
                href={`/providers?categoryId=${c.id}`}
                onClick={(e) => e.stopPropagation()}
                style={{ fontSize: 17, fontWeight: 700, color: "#0f172a", textDecoration: "none" }}
              >
                {c.name}
              </a>
              <a
                href={`/providers?categoryId=${c.id}`}
                onClick={(e) => e.stopPropagation()}
                style={{ fontSize: 13, fontWeight: 600, color: "#2563eb", textDecoration: "none", whiteSpace: "nowrap" }}
              >
                Explore ({c.services.length}) →
              </a>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {c.services.map((s) => (
                <a
                  key={s.id}
                  href={`/providers?categoryId=${c.id}&serviceId=${s.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="service-chip"
                >
                  <span>{s.name}</span>
                  <span style={{ color: "#2563eb" }}>₹{s.basePrice}</span>
                </a>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
