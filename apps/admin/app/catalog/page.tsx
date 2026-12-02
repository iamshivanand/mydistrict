"use client";
import { useEffect, useState } from "react";
import { adminApi } from "../../lib/api";
import AdminShell from "../AdminShell";

interface Category { id: string; name: string; slug: string; icon?: string; }
interface Service { id: string; name: string; basePrice: number; category: { name: string }; }

export default function Catalog() {
  const [cats, setCats] = useState<Category[]>([]);
  const [svcs, setSvcs] = useState<Service[]>([]);
  const [catForm, setCatForm] = useState({ name: "", slug: "", icon: "" });
  const [svcForm, setSvcForm] = useState({ name: "", categoryId: "", basePrice: "299" });
  const [msg, setMsg] = useState({ text: "", type: "" });
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      const [catData, svcData] = await Promise.all([
        adminApi().get<{ categories: Category[] }>("/catalog/categories"),
        adminApi().get<{ services: Service[] }>("/catalog/services"),
      ]);
      setCats(catData.categories ?? []);
      setSvcs(svcData.services ?? []);
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function createCategory() {
    if (!catForm.name.trim()) return;
    try {
      await adminApi().post("/catalog/categories", {
        name: catForm.name,
        slug: catForm.slug || catForm.name.toLowerCase().replace(/\s+/g, "-"),
        icon: catForm.icon || "🔧",
      });
      setMsg({ text: "✓ Category created!", type: "ok" });
      setCatForm({ name: "", slug: "", icon: "" });
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    }
  }

  async function createService() {
    if (!svcForm.name.trim() || !svcForm.categoryId) return;
    try {
      await adminApi().post("/catalog/services", {
        name: svcForm.name,
        categoryId: svcForm.categoryId,
        basePrice: Number(svcForm.basePrice),
      });
      setMsg({ text: "✓ Service created!", type: "ok" });
      setSvcForm({ name: "", categoryId: "", basePrice: "299" });
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    }
  }

  return (
    <AdminShell title="Catalog" breadcrumb="Service Catalog">
      {msg.text && (
        <div className={`msg msg-${msg.type === "ok" ? "ok" : "err"}`}>{msg.text}</div>
      )}

      {/* Create Category */}
      <div className="form-card section-gap">
        <div className="form-title">➕ New Service Category</div>
        <div className="form-row">
          <div className="form-col">
            <label className="form-label">Category Name *</label>
            <input
              placeholder="e.g. Plumbing"
              value={catForm.name}
              onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
            />
          </div>
          <div className="form-col">
            <label className="form-label">Slug (auto-generated)</label>
            <input
              placeholder="e.g. plumbing"
              value={catForm.slug}
              onChange={(e) => setCatForm({ ...catForm, slug: e.target.value })}
            />
          </div>
          <div className="form-col" style={{ maxWidth: 100 }}>
            <label className="form-label">Icon Emoji</label>
            <input
              placeholder="🔧"
              value={catForm.icon}
              onChange={(e) => setCatForm({ ...catForm, icon: e.target.value })}
            />
          </div>
          <button className="btn btn-primary" onClick={createCategory} style={{ alignSelf: "flex-end" }}>
            Create
          </button>
        </div>
      </div>

      {/* Create Service */}
      <div className="form-card section-gap">
        <div className="form-title">➕ New Service</div>
        <div className="form-row">
          <div className="form-col">
            <label className="form-label">Category *</label>
            <select
              value={svcForm.categoryId}
              onChange={(e) => setSvcForm({ ...svcForm, categoryId: e.target.value })}
            >
              <option value="">Select category…</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
              ))}
            </select>
          </div>
          <div className="form-col">
            <label className="form-label">Service Name *</label>
            <input
              placeholder="e.g. Pipe Repair"
              value={svcForm.name}
              onChange={(e) => setSvcForm({ ...svcForm, name: e.target.value })}
            />
          </div>
          <div className="form-col" style={{ maxWidth: 140 }}>
            <label className="form-label">Base Price ₹</label>
            <input
              type="number"
              placeholder="299"
              value={svcForm.basePrice}
              onChange={(e) => setSvcForm({ ...svcForm, basePrice: e.target.value })}
            />
          </div>
          <button className="btn btn-primary" onClick={createService} style={{ alignSelf: "flex-end" }}>
            Create
          </button>
        </div>
      </div>

      {/* Categories table */}
      <div className="table-card section-gap">
        <div className="table-header">
          <span className="table-title">Service Categories</span>
          <span className="table-count">{cats.length}</span>
        </div>
        {loading ? (
          <div className="loading"><div className="spinner" /></div>
        ) : cats.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">🗂️</div>
            <div className="empty-state-text">No categories yet. Create one above.</div>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Icon</th>
                <th>Name</th>
                <th>Slug</th>
              </tr>
            </thead>
            <tbody>
              {cats.map((c) => (
                <tr key={c.id}>
                  <td style={{ fontSize: 20 }}>{c.icon ?? "🔧"}</td>
                  <td style={{ fontWeight: 600 }}>{c.name}</td>
                  <td><code style={{ background: "rgba(255,255,255,0.05)", padding: "2px 8px", borderRadius: 5, fontSize: 12 }}>{c.slug}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Services table */}
      <div className="table-card">
        <div className="table-header">
          <span className="table-title">Services</span>
          <span className="table-count">{svcs.length}</span>
        </div>
        {loading ? (
          <div className="loading"><div className="spinner" /></div>
        ) : svcs.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">🛠️</div>
            <div className="empty-state-text">No services yet. Create one above.</div>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Category</th>
                <th>Base Price</th>
              </tr>
            </thead>
            <tbody>
              {svcs.map((s) => (
                <tr key={s.id}>
                  <td style={{ fontWeight: 600 }}>{s.name}</td>
                  <td><span className="badge badge-blue">{s.category?.name ?? "—"}</span></td>
                  <td style={{ fontWeight: 700, color: "var(--success)" }}>₹{s.basePrice}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AdminShell>
  );
}
