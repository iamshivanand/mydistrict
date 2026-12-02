"use client";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";

export default function ProvidersPage({ searchParams }: { searchParams: Record<string, string> }) {
  const [list, setList] = useState<{ id: string; displayName: string; bio?: string; avgRating: number; totalReviews: number; district?: { name: string }; services: { service: { id: string; name: string }; price: number }[] }[]>([]);
  const [districts, setDistricts] = useState<{ id: string; name: string }[]>([]);
  const [districtId, setDistrictId] = useState(searchParams.districtId ?? "");
  const [q, setQ] = useState(searchParams.q ?? "");

  useEffect(() => {
    api().get<{ districts: typeof districts }>("/catalog/districts").then((d) => setDistricts(d.districts ?? [])).catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams({ ...(searchParams as object) });
    if (districtId) params.set("districtId", districtId);
    else params.delete("districtId");
    if (q.trim()) params.set("q", q.trim());
    else params.delete("q");
    api().get<{ providers: typeof list }>(`/providers?${params.toString()}`).then((d) => setList(d.providers ?? [])).catch(() => {});
  }, [districtId, q]);

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 18 }}>
        <h1 className="section-title" style={{ margin: 0, fontSize: 24 }}>Verified Providers</h1>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input
            className="input"
            style={{ width: 220 }}
            placeholder="Search by name..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select className="select" style={{ width: 190 }} value={districtId} onChange={(e) => setDistrictId(e.target.value)}>
            <option value="">All Districts</option>
            {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </div>
      </div>

      <div className="grid-2">
        {list.map((p) => (
          <div key={p.id} className="card" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 8 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 18 }}>{p.displayName}</h3>
                  {p.district && <span style={{ fontSize: 12, color: "#64748b" }}>{p.district.name}</span>}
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
        ))}
      </div>

      {list.length === 0 && (
        <div className="card" style={{ textAlign: "center", color: "#64748b", padding: 36 }}>
          No approved providers found for this filter.
        </div>
      )}
    </div>
  );
}
