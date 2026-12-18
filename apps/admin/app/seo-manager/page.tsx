"use client";
import { FormEvent, useEffect, useState } from "react";
import AdminShell from "../AdminShell";
import { adminApi } from "../../lib/api";

interface SeoOverrideItem {
  id: string;
  districtSlug: string;
  categorySlug: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
  updatedAt: string;
}

export default function SeoManagerPage() {
  const [overrides, setOverrides] = useState<SeoOverrideItem[]>([]);
  const [districtSlug, setDistrictSlug] = useState("bareilly");
  const [categorySlug, setCategorySlug] = useState("ac-service-repair");
  const [metaTitle, setMetaTitle] = useState("");
  const [metaDescription, setMetaDescription] = useState("");
  const [msg, setMsg] = useState("");

  async function load() {
    try {
      const res = await adminApi().get<{ overrides: SeoOverrideItem[] }>("/admin/seo-overrides");
      setOverrides(res.overrides ?? []);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      await adminApi().put("/admin/seo-overrides", {
        districtSlug: districtSlug.trim().toLowerCase(),
        categorySlug: categorySlug.trim().toLowerCase(),
        metaTitle: metaTitle.trim() || undefined,
        metaDescription: metaDescription.trim() || undefined,
      });
      setMsg("✓ SEO override saved & active on SSR landing pages!");
      await load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <AdminShell title="District SEO Overrides Manager" breadcrumb="SEO Pages">
      {msg && <div className="card" style={{ marginBottom: 14, background: "#ecfdf5", color: "#065f46" }}>{msg}</div>}

      <form onSubmit={save} className="card" style={{ display: "grid", gap: 12, marginBottom: 18 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>🔎 Customize District × Category Landing Page</h2>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <input className="input" required placeholder="District slug (e.g. bareilly)" value={districtSlug} onChange={(e) => setDistrictSlug(e.target.value)} />
          <input className="input" required placeholder="Category slug (e.g. ac-service-repair)" value={categorySlug} onChange={(e) => setCategorySlug(e.target.value)} />
        </div>
        <input className="input" placeholder="Custom Meta Title (optional)" value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} />
        <textarea className="input" rows={3} placeholder="Custom Meta Description (optional)" value={metaDescription} onChange={(e) => setMetaDescription(e.target.value)} />
        <button type="submit" className="btn" style={{ width: "fit-content" }}>Save SEO Override</button>
      </form>

      <div className="card" style={{ display: "grid", gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>Saved SEO Overrides ({overrides.length})</h2>
        {overrides.length === 0 ? (
          <p style={{ margin: 0, color: "#64748b" }}>No custom overrides yet. Dynamic defaults are active for all 49 categories.</p>
        ) : (
          overrides.map((o) => (
            <div key={o.id} style={{ padding: 10, border: "1px solid #e2e8f0", borderRadius: 10 }}>
              <strong>/{o.districtSlug}/{o.categorySlug}</strong>
              {o.metaTitle && <div style={{ fontSize: 13.5, marginTop: 4 }}>{o.metaTitle}</div>}
              {o.metaDescription && <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 2 }}>{o.metaDescription}</div>}
            </div>
          ))
        )}
      </div>
    </AdminShell>
  );
}
