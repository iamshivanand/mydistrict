"use client";
import { useEffect, useState } from "react";
import {
  resolveServiceBlueprint,
  type ModuleVisibilityConfig,
  type ServiceOverlayKey,
} from "@mydistrict/shared-types";
import { adminApi } from "../../lib/api";
import AdminShell from "../AdminShell";

interface Category {
  id: string;
  name: string;
  slug: string;
  icon?: string;
  requiresLocation?: boolean;
  requiresCertificate?: boolean;
  active?: boolean;
  uiConfig?: Record<string, unknown> | null;
}

interface Service {
  id: string;
  name: string;
  basePrice: number;
  unit?: string;
  active?: boolean;
  isCustom?: boolean;
  approvalStatus?: string;
  category: { id: string; name: string };
  _count?: { providerServices: number; bookings: number };
}

interface Suggestion {
  id: string;
  categoryName: string;
  serviceName: string;
  suggestedPrice: number;
  note?: string | null;
  status: string;
  createdAt: string;
  provider?: { id: string; displayName: string };
}

export default function Catalog() {
  const [tab, setTab] = useState<"catalog" | "custom">("catalog");
  const [cats, setCats] = useState<Category[]>([]);
  const [svcs, setSvcs] = useState<Service[]>([]);
  const [customSvcs, setCustomSvcs] = useState<Service[]>([]);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [catForm, setCatForm] = useState({
    name: "",
    slug: "",
    icon: "",
    requiresLocation: false,
    requiresCertificate: false,
  });
  const [svcForm, setSvcForm] = useState({ name: "", categoryId: "", basePrice: "299", unit: "visit" });
  const [svcFilter, setSvcFilter] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState("");
  const [editUnit, setEditUnit] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [configCat, setConfigCat] = useState<Category | null>(null);
  const [uiModules, setUiModules] = useState<ModuleVisibilityConfig | null>(null);
  const [uiOverlay, setUiOverlay] = useState<ServiceOverlayKey>("none");
  const [uiPhotoPrompt, setUiPhotoPrompt] = useState("");
  const [uiProviderBrings, setUiProviderBrings] = useState("");
  const [uiCustomerArranges, setUiCustomerArranges] = useState("");
  const [savingUi, setSavingUi] = useState(false);
  const [msg, setMsg] = useState({ text: "", type: "" });
  const [loading, setLoading] = useState(true);

  function openUiConfig(cat: Category) {
    const bp = resolveServiceBlueprint(cat.slug, cat.name, cat.uiConfig ?? null);
    setConfigCat(cat);
    setUiModules({ ...bp.modules });
    setUiOverlay(bp.overlay);
    setUiPhotoPrompt(bp.photoPrompt);
    setUiProviderBrings(bp.providerBrings.join(", "));
    setUiCustomerArranges(bp.customerArranges.join(", "));
  }

  async function saveUiConfig() {
    if (!configCat || !uiModules) return;
    setSavingUi(true);
    try {
      const uiConfig = {
        ...(configCat.uiConfig ?? {}),
        modules: uiModules,
        overlay: uiOverlay,
        photoPrompt: uiPhotoPrompt.trim(),
        providerBrings: uiProviderBrings.split(",").map((s) => s.trim()).filter(Boolean),
        customerArranges: uiCustomerArranges.split(",").map((s) => s.trim()).filter(Boolean),
      };
      await adminApi().patch(`/catalog/categories/${configCat.id}`, { uiConfig });
      setMsg({ text: `✓ Saved UI modules for ${configCat.name}.`, type: "ok" });
      setConfigCat(null);
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setSavingUi(false);
    }
  }

  async function load(incInactive = showInactive) {
    setLoading(true);
    try {
      const incQs = incInactive ? "&includeInactive=true" : "";
      const [catData, svcData, customData, sugData] = await Promise.all([
        adminApi().get<{ categories: Category[] }>(`/catalog/categories?page=1&limit=100${incQs}`),
        adminApi().get<{ services: Service[] }>(`/catalog/services?page=1&limit=100${incQs}`),
        adminApi().get<{ services: Service[] }>("/catalog/custom-services").catch(() => ({ services: [] })),
        adminApi().get<{ suggestions: Suggestion[] }>("/catalog/suggestions").catch(() => ({ suggestions: [] })),
      ]);
      setCats(catData.categories ?? []);
      setSvcs(svcData.services ?? []);
      setCustomSvcs(customData.services ?? []);
      setSuggestions(sugData.suggestions ?? []);
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(showInactive); }, [showInactive]);

  async function createCategory() {
    if (!catForm.name.trim()) return;
    try {
      await adminApi().post("/catalog/categories", {
        name: catForm.name.trim(),
        slug: catForm.slug.trim() || catForm.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-"),
        icon: catForm.icon || "🔧",
        requiresLocation: catForm.requiresLocation,
        requiresCertificate: catForm.requiresCertificate,
      });
      setMsg({ text: "✓ Category created!", type: "ok" });
      setCatForm({ name: "", slug: "", icon: "", requiresLocation: false, requiresCertificate: false });
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    }
  }

  async function createService() {
    if (!svcForm.name.trim() || !svcForm.categoryId) return;
    try {
      await adminApi().post("/catalog/services", {
        name: svcForm.name.trim(),
        categoryId: svcForm.categoryId,
        basePrice: Number(svcForm.basePrice),
        unit: svcForm.unit.trim() || "visit",
      });
      setMsg({ text: "✓ Service created!", type: "ok" });
      setSvcForm({ name: "", categoryId: "", basePrice: "299", unit: "visit" });
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    }
  }

  async function saveServiceEdit(id: string) {
    try {
      await adminApi().patch(`/catalog/services/${id}`, {
        basePrice: Math.max(0, Math.round(Number(editPrice) || 0)),
        unit: editUnit.trim() || "visit",
      });
      setEditingId(null);
      setMsg({ text: "✓ Service updated!", type: "ok" });
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    }
  }

  async function toggleServiceActive(s: Service) {
    try {
      await adminApi().patch(`/catalog/services/${s.id}`, { active: !s.active });
      setMsg({ text: `Service ${!s.active ? "activated" : "deactivated"}.`, type: "ok" });
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    }
  }

  async function reviewCustomService(id: string, action: "PROMOTE" | "DEACTIVATE" | "ACTIVATE") {
    try {
      await adminApi().post(`/catalog/custom-services/${id}/review`, { action });
      setMsg({ text: `✓ Custom service ${action.toLowerCase()}d.`, type: "ok" });
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    }
  }

  async function reviewSuggestion(id: string, status: "APPROVED" | "REJECTED") {
    try {
      await adminApi().post(`/catalog/suggestions/${id}/review`, { status });
      setMsg({ text: `✓ Suggestion ${status.toLowerCase()}.`, type: "ok" });
      load();
    } catch (e) {
      setMsg({ text: String(e), type: "err" });
    }
  }

  const filteredServices = svcs.filter((s) => {
    const q = svcFilter.trim().toLowerCase();
    if (!q) return true;
    return s.name.toLowerCase().includes(q) || (s.category?.name ?? "").toLowerCase().includes(q);
  });

  const pendingSuggestionsCount = suggestions.filter((s) => s.status === "PENDING").length;

  return (
    <AdminShell title="Service Catalog & Listings" breadcrumb="Service Catalog">
      <div style={{ display: "flex", gap: 8, marginBottom: 18, alignItems: "center", flexWrap: "wrap" }}>
        <button
          type="button"
          className={`btn btn-sm ${tab === "catalog" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => { setTab("catalog"); setMsg({ text: "", type: "" }); }}
        >
          🗂️ Categories &amp; Services ({svcs.length})
        </button>
        <button
          type="button"
          className={`btn btn-sm ${tab === "custom" ? "btn-primary" : "btn-ghost"}`}
          onClick={() => { setTab("custom"); setMsg({ text: "", type: "" }); }}
        >
          ✨ Custom Aggregator Services ({customSvcs.length}) &amp; Suggestions ({pendingSuggestionsCount})
        </button>
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5, marginLeft: "auto", cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
          />
          Show Archived / Inactive
        </label>
      </div>

      {msg.text && (
        <div className={`msg msg-${msg.type === "ok" ? "ok" : "err"}`}>{msg.text}</div>
      )}

      {tab === "custom" && (
        <div style={{ display: "grid", gap: 18 }}>
          <div className="table-card">
            <div className="table-header">
              <span className="table-title">Custom Services Created by Aggregators / Providers</span>
              <span className="table-count">{customSvcs.length}</span>
            </div>
            {customSvcs.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">✨</div>
                <div className="empty-state-text">No custom aggregator services created yet.</div>
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>Category</th>
                    <th>Base Rate</th>
                    <th>Providers</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {customSvcs.map((s) => (
                    <tr key={s.id}>
                      <td style={{ fontWeight: 600 }}>{s.name}</td>
                      <td><span className="badge badge-blue">{s.category?.name ?? "—"}</span></td>
                      <td style={{ fontWeight: 700 }}>₹{s.basePrice} / {s.unit ?? "visit"}</td>
                      <td>{s._count?.providerServices ?? 0}</td>
                      <td>
                        <span className={`badge ${s.active ? "badge-green" : "badge-red"}`}>
                          {s.active ? s.approvalStatus ?? "CUSTOM_ACTIVE" : "INACTIVE"}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <button
                            type="button"
                            className="btn btn-success btn-xs"
                            onClick={() => reviewCustomService(s.id, "PROMOTE")}
                          >
                            Promote to Standard
                          </button>
                          {s.active ? (
                            <button
                              type="button"
                              className="btn btn-danger btn-xs"
                              onClick={() => reviewCustomService(s.id, "DEACTIVATE")}
                            >
                              Deactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-ghost btn-xs"
                              onClick={() => reviewCustomService(s.id, "ACTIVATE")}
                            >
                              Activate
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="table-card">
            <div className="table-header">
              <span className="table-title">Provider Catalog Suggestions</span>
              <span className="table-count">{suggestions.length}</span>
            </div>
            {suggestions.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">💡</div>
                <div className="empty-state-text">No catalog suggestions submitted yet.</div>
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Suggested Service</th>
                    <th>Category</th>
                    <th>Suggested ₹</th>
                    <th>Provider</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {suggestions.map((sg) => (
                    <tr key={sg.id}>
                      <td style={{ fontWeight: 600 }}>{sg.serviceName}</td>
                      <td>{sg.categoryName}</td>
                      <td>₹{sg.suggestedPrice}</td>
                      <td>{sg.provider?.displayName ?? "—"}</td>
                      <td>
                        <span className={`badge ${sg.status === "APPROVED" ? "badge-green" : sg.status === "REJECTED" ? "badge-red" : "badge-yellow"}`}>
                          {sg.status}
                        </span>
                      </td>
                      <td>
                        {sg.status === "PENDING" && (
                          <div style={{ display: "flex", gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-success btn-xs"
                              onClick={() => reviewSuggestion(sg.id, "APPROVED")}
                            >
                              Approve &amp; Publish
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-xs"
                              onClick={() => reviewSuggestion(sg.id, "REJECTED")}
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === "catalog" && (
        <>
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
            <div style={{ display: "flex", gap: 16, marginTop: 10, fontSize: 12.5 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type="checkbox"
                  checked={catForm.requiresLocation}
                  onChange={(e) => setCatForm({ ...catForm, requiresLocation: e.target.checked })}
                />
                Requires Location Pin
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <input
                  type="checkbox"
                  checked={catForm.requiresCertificate}
                  onChange={(e) => setCatForm({ ...catForm, requiresCertificate: e.target.checked })}
                />
                Requires Certificate Upload
              </label>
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
              <div className="form-col" style={{ maxWidth: 130 }}>
                <label className="form-label">Base Price ₹</label>
                <input
                  type="number"
                  placeholder="299"
                  value={svcForm.basePrice}
                  onChange={(e) => setSvcForm({ ...svcForm, basePrice: e.target.value })}
                />
              </div>
              <div className="form-col" style={{ maxWidth: 120 }}>
                <label className="form-label">Unit</label>
                <input
                  placeholder="visit"
                  value={svcForm.unit}
                  onChange={(e) => setSvcForm({ ...svcForm, unit: e.target.value })}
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
                    <th>Rules</th>
                    <th>UI Modules</th>
                  </tr>
                </thead>
                <tbody>
                  {cats.map((c) => {
                    const bp = resolveServiceBlueprint(c.slug, c.name, c.uiConfig ?? null);
                    return (
                    <tr key={c.id}>
                      <td style={{ fontSize: 20 }}>{c.icon ?? "🔧"}</td>
                      <td style={{ fontWeight: 600 }}>{c.name}</td>
                      <td><code style={{ background: "rgba(255,255,255,0.05)", padding: "2px 8px", borderRadius: 5, fontSize: 12 }}>{c.slug}</code></td>
                      <td>
                        <div style={{ display: "flex", gap: 6 }}>
                          {c.requiresLocation && <span className="badge badge-blue">Location</span>}
                          {c.requiresCertificate && <span className="badge badge-yellow">Certificate</span>}
                          <span className="badge badge-gray">{bp.archetype}</span>
                        </div>
                      </td>
                      <td>
                        <button type="button" className="btn btn-ghost btn-xs" onClick={() => openUiConfig(c)}>
                          ⚙️ Configure UI
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Services table */}
          <div className="table-card">
            <div className="table-header">
              <span className="table-title">Services</span>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <input
                  style={{ width: 220, margin: 0 }}
                  placeholder="🔍 Filter services…"
                  value={svcFilter}
                  onChange={(e) => setSvcFilter(e.target.value)}
                />
                <span className="table-count">{filteredServices.length}</span>
              </div>
            </div>
            {loading ? (
              <div className="loading"><div className="spinner" /></div>
            ) : filteredServices.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">🛠️</div>
                <div className="empty-state-text">No services found.</div>
              </div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Category</th>
                    <th>Base Price</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredServices.map((s) => (
                    <tr key={s.id}>
                      <td style={{ fontWeight: 600 }}>
                        {s.name}
                        {s.isCustom && <span className="badge badge-purple" style={{ marginLeft: 6 }}>Custom</span>}
                      </td>
                      <td><span className="badge badge-blue">{s.category?.name ?? "—"}</span></td>
                      <td style={{ fontWeight: 700, color: "var(--success)" }}>
                        {editingId === s.id ? (
                          <div style={{ display: "flex", gap: 6 }}>
                            <input
                              type="number"
                              style={{ width: 80, padding: "2px 6px" }}
                              value={editPrice}
                              onChange={(e) => setEditPrice(e.target.value)}
                            />
                            <input
                              style={{ width: 70, padding: "2px 6px" }}
                              value={editUnit}
                              onChange={(e) => setEditUnit(e.target.value)}
                            />
                          </div>
                        ) : (
                          `₹${s.basePrice} / ${s.unit ?? "visit"}`
                        )}
                      </td>
                      <td>
                        <span className={`badge ${s.active !== false ? "badge-green" : "badge-red"}`}>
                          {s.active !== false ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6 }}>
                          {editingId === s.id ? (
                            <>
                              <button type="button" className="btn btn-success btn-xs" onClick={() => saveServiceEdit(s.id)}>
                                Save
                              </button>
                              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setEditingId(null)}>
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                onClick={() => {
                                  setEditingId(s.id);
                                  setEditPrice(String(s.basePrice));
                                  setEditUnit(s.unit ?? "visit");
                                }}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className={`btn btn-xs ${s.active !== false ? "btn-danger" : "btn-success"}`}
                                onClick={() => toggleServiceActive(s)}
                              >
                                {s.active !== false ? "Disable" : "Enable"}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {configCat && uiModules && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 90,
            background: "rgba(0,0,0,0.65)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
          onClick={() => setConfigCat(null)}
        >
          <div
            className="form-card"
            style={{ width: "100%", maxWidth: 640, maxHeight: "90vh", overflowY: "auto", margin: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div className="form-title" style={{ margin: 0 }}>
                ⚙️ Configure UI Modules — {configCat.icon} {configCat.name}
              </div>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setConfigCat(null)}>✕</button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 14, fontSize: 13 }}>
              {(
                [
                  ["photoCapture", "M2: Pre-Booking Photo Capture"],
                  ["partsRateSheet", "M3: Symptoms & Spare-Parts Sheet"],
                  ["scopeMatrix", "M4: Room / Area / Load Matrix"],
                  ["routeAccess", "M5: Pickup → Drop Route & Floors"],
                  ["schedulePlanner", "M6: Schedule / Shift Planner"],
                  ["responsibilityChecklist", "M7: Who Brings What Checklist"],
                  ["itemizedQuote", "M8: Itemized Quote Builder"],
                  ["completionProof", "M9: Completion Proof & SOP"],
                  ["requireCompletionProof", "Strict: Require M9 Proof on Complete"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                  <input
                    type="checkbox"
                    checked={Boolean(uiModules[key])}
                    onChange={(e) => setUiModules({ ...uiModules, [key]: e.target.checked })}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <div className="form-col" style={{ marginBottom: 10 }}>
              <label className="form-label">Service-Specific Overlay</label>
              <select value={uiOverlay} onChange={(e) => setUiOverlay(e.target.value as ServiceOverlayKey)}>
                <option value="none">None (Common Modules Only)</option>
                <option value="tiffin_menu">Tiffin Weekly Menu &amp; Pause</option>
                <option value="tailoring_measurements">Tailoring Measurement Card</option>
                <option value="puja_samagri">Pandit Puja Samagri Checklist</option>
                <option value="tuition_profile">Tuition / Coaching Profile</option>
                <option value="nursing_brief">Home Nursing Care Brief</option>
                <option value="event_guest_builder">Events / Catering Guest &amp; Deliverables</option>
              </select>
            </div>

            <div className="form-col" style={{ marginBottom: 10 }}>
              <label className="form-label">M2 Photo Prompt</label>
              <input value={uiPhotoPrompt} onChange={(e) => setUiPhotoPrompt(e.target.value)} />
            </div>

            <div className="form-col" style={{ marginBottom: 10 }}>
              <label className="form-label">M7 Provider Brings (comma-separated)</label>
              <input value={uiProviderBrings} onChange={(e) => setUiProviderBrings(e.target.value)} />
            </div>

            <div className="form-col" style={{ marginBottom: 14 }}>
              <label className="form-label">M7 Customer Arranges (comma-separated)</label>
              <input value={uiCustomerArranges} onChange={(e) => setUiCustomerArranges(e.target.value)} />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfigCat(null)}>Cancel</button>
              <button type="button" className="btn btn-primary btn-sm" disabled={savingUi} onClick={() => void saveUiConfig()}>
                {savingUi ? "Saving…" : "Save UI Config"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
