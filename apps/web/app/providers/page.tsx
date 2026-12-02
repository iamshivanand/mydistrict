"use client";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import { SKILL_TIER_META } from "../components/SkillCard";

interface CategoryItem {
  id: string;
  name: string;
  services: { id: string; name: string; basePrice: number }[];
}

export default function ProvidersPage({ searchParams }: { searchParams: Record<string, string> }) {
  const [list, setList] = useState<{
    id: string;
    displayName: string;
    bio?: string;
    avgRating: number;
    totalReviews: number;
    skillTier?: string;
    skillCardNumber?: string | null;
    experienceYears?: number;
    district?: { name: string };
    services: { service: { id: string; name: string }; price: number }[];
  }[]>([]);
  const [districts, setDistricts] = useState<{ id: string; name: string }[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [categoryId, setCategoryId] = useState(searchParams.categoryId ?? "");
  const [serviceId, setServiceId] = useState(searchParams.serviceId ?? "");
  const [districtId, setDistrictId] = useState(searchParams.districtId ?? "");
  const [skillTier, setSkillTier] = useState(searchParams.skillTier ?? "");
  const [q, setQ] = useState(searchParams.q ?? "");

  useEffect(() => {
    api().get<{ districts: typeof districts }>("/catalog/districts").then((d) => setDistricts(d.districts ?? [])).catch(() => {});
    api().get<{ categories: CategoryItem[] }>("/catalog/categories").then((d) => setCategories(d.categories ?? [])).catch(() => {});
  }, []);

  const activeCategory =
    categories.find((c) => c.id === categoryId) ??
    (serviceId ? categories.find((c) => c.services.some((s) => s.id === serviceId)) : undefined);

  useEffect(() => {
    const params = new URLSearchParams({ ...(searchParams as object) });
    if (categoryId) params.set("categoryId", categoryId);
    else params.delete("categoryId");
    if (serviceId) params.set("serviceId", serviceId);
    else params.delete("serviceId");
    if (districtId) params.set("districtId", districtId);
    else params.delete("districtId");
    if (skillTier) params.set("skillTier", skillTier);
    else params.delete("skillTier");
    if (q.trim()) params.set("q", q.trim());
    else params.delete("q");
    api().get<{ providers: typeof list }>(`/providers?${params.toString()}`).then((d) => setList(d.providers ?? [])).catch(() => {});
  }, [categoryId, serviceId, districtId, skillTier, q]);

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 18 }}>
        <h1 className="section-title" style={{ margin: 0, fontSize: 24 }}>
          {activeCategory ? `${activeCategory.name} — Services & Providers` : "Verified Providers"}
        </h1>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input
            className="input"
            style={{ width: 200 }}
            placeholder="Search by name..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select
            className="select"
            style={{ width: 190 }}
            value={categoryId || activeCategory?.id || ""}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setServiceId("");
            }}
          >
            <option value="">All Categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="select" style={{ width: 170 }} value={districtId} onChange={(e) => setDistrictId(e.target.value)}>
            <option value="">All Districts</option>
            {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select className="select" style={{ width: 165 }} value={skillTier} onChange={(e) => setSkillTier(e.target.value)}>
            <option value="">All Skill Tiers</option>
            <option value="CERTIFIED_PRO">★ Certified Pro</option>
            <option value="WORK_VERIFIED">✓ Work Verified</option>
            <option value="BASIC">ID Verified</option>
          </select>
        </div>
      </div>

      {activeCategory && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
            <strong style={{ fontSize: 15 }}>Services in {activeCategory.name}</strong>
            <span style={{ fontSize: 12.5, color: "#64748b" }}>
              Select a service to filter providers
            </span>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className={`btn btn-sm ${!serviceId ? "" : "btn-outline"}`}
              onClick={() => {
                setCategoryId(activeCategory.id);
                setServiceId("");
              }}
            >
              All in {activeCategory.name}
            </button>
            {activeCategory.services.map((s) => {
              const selected = serviceId === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`btn btn-sm ${selected ? "" : "btn-outline"}`}
                  onClick={() => {
                    setCategoryId(activeCategory.id);
                    setServiceId(selected ? "" : s.id);
                  }}
                >
                  {s.name} · ₹{s.basePrice}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid-2">
        {list.map((p) => {
          const tier = SKILL_TIER_META[p.skillTier ?? "BASIC"] ?? SKILL_TIER_META.BASIC;
          return (
          <div key={p.id} className="card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 8 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 18 }}>{p.displayName}</h3>
                  <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 4 }}>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        padding: "2px 8px",
                        borderRadius: 999,
                        background: tier.bg,
                        color: tier.color,
                        border: `1px solid ${tier.border}`,
                      }}
                    >
                      🪪 {tier.label}
                    </span>
                    {p.district && <span style={{ fontSize: 12, color: "#64748b" }}>{p.district.name}</span>}
                    {typeof p.experienceYears === "number" && p.experienceYears > 0 && (
                      <span style={{ fontSize: 12, color: "#64748b" }}>· {p.experienceYears}+ yrs</span>
                    )}
                  </div>
                </div>
                <span className="pill pill-amber">★ {p.avgRating.toFixed(1)} ({p.totalReviews})</span>
              </div>
              {p.bio && <p style={{ color: "#475569", fontSize: 14, margin: "10px 0" }}>{p.bio}</p>}
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                {p.services.map((s) => (
                  <span key={s.service.id} className="pill pill-blue">{s.service.name} · ₹{s.price}</span>
                ))}
              </div>
            </div>
            <a href={`/providers/${p.id}`} className="btn" style={{ width: "100%" }}>View & Book →</a>
          </div>
          );
        })}
      </div>

      {list.length === 0 && (
        <div className="card" style={{ textAlign: "center", color: "#64748b", padding: 36 }}>
          No approved providers found for this filter.
        </div>
      )}
    </div>
  );
}
