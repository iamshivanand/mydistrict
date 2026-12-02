"use client";
import { useEffect, useState } from "react";
import { api } from "../lib/api";

export default function Home() {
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
          <section key={c.id} className="card">
            <h3 style={{ margin: "0 0 12px", fontSize: 17 }}>{c.name}</h3>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {c.services.map((s) => (
                <a key={s.id} href={`/providers?serviceId=${s.id}`} className="service-chip">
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
