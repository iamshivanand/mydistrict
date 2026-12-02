"use client";
import { useEffect, useState } from "react";
import { adminApi } from "../lib/api";
import AdminShell from "./AdminShell";

interface KPIs {
  users: number;
  pendingProviders: number;
  bookings: number;
  revenue: number;
}

export default function Dashboard() {
  const [kpis, setKpis] = useState<KPIs | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    adminApi()
      .get<{ kpis: KPIs }>("/admin/dashboard")
      .then((d) => setKpis(d.kpis))
      .catch((e) => setErr(String(e)))
      .finally(() => setLoading(false));
  }, []);

  const cards = kpis
    ? [
        { label: "Total Users", value: kpis.users, icon: "👥", iconClass: "blue", meta: "Registered accounts" },
        { label: "Pending KYC", value: kpis.pendingProviders, icon: "⏳", iconClass: "yellow", meta: "Awaiting review" },
        { label: "Bookings", value: kpis.bookings, icon: "📋", iconClass: "purple", meta: "All time" },
        { label: "Revenue ₹", value: kpis.revenue.toLocaleString("en-IN"), icon: "💰", iconClass: "green", meta: "Total collected" },
      ]
    : [];

  return (
    <AdminShell title="Dashboard" breadcrumb="Overview">
      {loading && (
        <div className="loading">
          <div className="spinner" />
        </div>
      )}

      {err && (
        <div className="msg msg-err">
          ⚠️ {err} — Please <a href="/login">login as admin</a> first.
        </div>
      )}

      {!loading && kpis && (
        <>
          <div className="stats-grid">
            {cards.map((c) => (
              <div className="stat-card" key={c.label}>
                <div className={`stat-icon ${c.iconClass}`}>{c.icon}</div>
                <div className="stat-label">{c.label}</div>
                <div className="stat-value">{c.value}</div>
                <div className="stat-meta">{c.meta}</div>
              </div>
            ))}
          </div>

          <div className="table-card">
            <div className="table-header">
              <span className="table-title">Quick Actions</span>
            </div>
            <div style={{ padding: "20px", display: "flex", gap: "12px", flexWrap: "wrap" }}>
              <a href="/providers" className="btn btn-primary">🏷️ Review Providers</a>
              <a href="/users" className="btn btn-ghost">👥 Manage Users</a>
              <a href="/catalog" className="btn btn-ghost">🗂️ Edit Catalog</a>
            </div>
          </div>
        </>
      )}

      {!loading && !kpis && !err && (
        <div className="msg msg-info">
          ℹ️ Please <a href="/login">login as admin</a> to view dashboard statistics.
        </div>
      )}
    </AdminShell>
  );
}
