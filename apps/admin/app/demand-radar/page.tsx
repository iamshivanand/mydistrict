"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import AdminShell from "../AdminShell";
import { adminApi, getAdminDistrict } from "../../lib/api";

interface RadarResponse {
  summary: {
    totalSearches30d: number;
    zeroResultCount30d: number;
    underservedCategories: number;
  };
  zeroResultHotspots: Array<{ query: string; pincode: string; count: number; lastSeen: string }>;
  supplyDemandMatrix: Array<{
    categoryId: string;
    name: string;
    slug: string;
    icon?: string | null;
    searchDemand: number;
    bookingDemand: number;
    cancelledCount: number;
    providerCount: number;
    gapRatio: number;
  }>;
}

export default function DemandRadarPage() {
  const [data, setData] = useState<RadarResponse | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    const d = getAdminDistrict();
    adminApi()
      .get<RadarResponse>(`/admin/demand-radar?district=${encodeURIComponent(d)}`)
      .then(setData)
      .catch((e) => setErr((e as Error).message));
  }, []);

  return (
    <AdminShell title="Demand-Gap Radar" breadcrumb="Supply vs. Demand & Recruitment Hotspots">
      {err && <div className="card" style={{ background: "#fef2f2", color: "#991b1b", marginBottom: 14 }}>{err}</div>}

      {!data ? (
        <div className="card">Analyzing 30-day search &amp; booking demand…</div>
      ) : (
        <div style={{ display: "grid", gap: 18 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
            <div className="card">
              <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700 }}>TRACKED SEARCHES (30D)</div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>{data.summary.totalSearches30d}</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700 }}>ZERO-RESULT SEARCHES</div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4, color: "#dc2626" }}>{data.summary.zeroResultCount30d}</div>
            </div>
            <div className="card">
              <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700 }}>UNDERSERVED CATEGORIES</div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4, color: "#d97706" }}>{data.summary.underservedCategories}</div>
            </div>
          </div>

          {/* Zero-Result Hotspots */}
          <div className="card" style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>🚨 Unmet / Zero-Result Search Hotspots</h2>
              <div style={{ display: "flex", gap: 8 }}>
                <Link href="/providers" className="btn">Onboard Pro →</Link>
                <Link href="/bulk-import" className="btn btn-outline">Bulk Import →</Link>
              </div>
            </div>
            {data.zeroResultHotspots.length === 0 ? (
              <p style={{ margin: 0, color: "#64748b", fontSize: 13.5 }}>No zero-result searches recorded in the last 30 days.</p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Search Query</th>
                    <th>Pincode</th>
                    <th>Missed Count</th>
                    <th>Last Searched</th>
                  </tr>
                </thead>
                <tbody>
                  {data.zeroResultHotspots.map((row, idx) => (
                    <tr key={`${row.query}-${row.pincode}-${idx}`}>
                      <td><strong>{row.query}</strong></td>
                      <td>{row.pincode}</td>
                      <td><span className="badge badge-red">{row.count}</span></td>
                      <td>{new Date(row.lastSeen).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Supply vs Demand Matrix */}
          <div className="card" style={{ display: "grid", gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 18 }}>📊 Category Supply vs. Demand Gap (Top 15)</h2>
            <table className="table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Searches</th>
                  <th>Bookings</th>
                  <th>Cancelled</th>
                  <th>Approved Pros</th>
                  <th>Gap Ratio</th>
                </tr>
              </thead>
              <tbody>
                {data.supplyDemandMatrix.map((c) => (
                  <tr key={c.categoryId}>
                    <td><strong>{c.icon || "🛠️"} {c.name}</strong></td>
                    <td>{c.searchDemand}</td>
                    <td>{c.bookingDemand}</td>
                    <td>{c.cancelledCount}</td>
                    <td>{c.providerCount}</td>
                    <td>
                      <span className={`badge ${c.gapRatio >= 3 ? "badge-red" : c.gapRatio >= 1 ? "badge-amber" : "badge-green"}`}>
                        {c.gapRatio}x
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
