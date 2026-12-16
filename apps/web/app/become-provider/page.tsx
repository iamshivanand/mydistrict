"use client";
import { useEffect, useMemo, useState } from "react";
import { api, getStoredToken } from "../../lib/api";

interface CategoryRow {
  id: string;
  name: string;
  icon?: string | null;
  requiresLocation?: boolean;
  requiresCertificate?: boolean;
  services: ServiceRow[];
}

interface ServiceRow {
  id: string;
  name: string;
  categoryId: string;
  basePrice: number;
  unit?: string;
  isCustom?: boolean;
}

export default function BecomeProvider() {
  const [districts, setDistricts] = useState<{ id: string; name: string }[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [providerType, setProviderType] = useState<"INDIVIDUAL" | "SHOP">("INDIVIDUAL");
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [svcSearch, setSvcSearch] = useState("");

  // Inline custom service creator state
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customCategoryId, setCustomCategoryId] = useState("");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryIcon, setNewCategoryIcon] = useState("✨");
  const [customSvcName, setCustomSvcName] = useState("");
  const [customSvcPrice, setCustomSvcPrice] = useState("299");
  const [customSvcUnit, setCustomSvcUnit] = useState("visit");
  const [customSvcDesc, setCustomSvcDesc] = useState("");
  const [creatingCustom, setCreatingCustom] = useState(false);

  // Location / GPS
  const [showLocation, setShowLocation] = useState(false);
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");

  const [msg, setMsg] = useState<{ text: string; kind: "ok" | "err" } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function loadCatalog() {
    try {
      const [distRes, catRes] = await Promise.all([
        api().get<{ districts: { id: string; name: string }[] }>("/catalog/districts"),
        api().get<{ categories: CategoryRow[] }>("/catalog/categories?page=1&limit=100"),
      ]);
      setDistricts(distRes.districts ?? []);
      setCategories(catRes.categories ?? []);
    } catch {
      // ignore initial error
    }
  }

  useEffect(() => {
    loadCatalog();
  }, []);

  const filteredCategories = useMemo(() => {
    const q = svcSearch.trim().toLowerCase();
    if (!q) return categories;
    return categories
      .map((c) => {
        const catMatches = c.name.toLowerCase().includes(q);
        const matchingSvcs = catMatches
          ? c.services
          : c.services.filter((s) => s.name.toLowerCase().includes(q));
        return { ...c, services: matchingSvcs };
      })
      .filter((c) => c.services.length > 0);
  }, [categories, svcSearch]);

  const selectedCategories = useMemo(() => {
    const set = new Set(selectedServiceIds);
    return categories.filter((c) => c.services.some((s) => set.has(s.id)));
  }, [categories, selectedServiceIds]);

  const needsCertificate = selectedCategories.some((c) => c.requiresCertificate);
  const recommendsLocation = selectedCategories.some((c) => c.requiresLocation);

  function toggleService(id: string) {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleCreateCustomService() {
    setMsg(null);
    if (!getStoredToken()) {
      setMsg({ text: "Please sign in first before creating a custom service.", kind: "err" });
      return;
    }
    if (!customSvcName.trim()) {
      setMsg({ text: "Enter a custom service name.", kind: "err" });
      return;
    }
    if (!customCategoryId && !newCategoryName.trim()) {
      setMsg({ text: "Select an existing category or enter a new category name.", kind: "err" });
      return;
    }

    setCreatingCustom(true);
    try {
      const res = await api().post<{ service: ServiceRow; category: CategoryRow }>("/catalog/custom-service", {
        ...(customCategoryId && customCategoryId !== "__NEW__" ? { categoryId: customCategoryId } : {}),
        ...(customCategoryId === "__NEW__" || !customCategoryId
          ? { newCategoryName: newCategoryName.trim(), newCategoryIcon: newCategoryIcon.trim() || "✨" }
          : {}),
        name: customSvcName.trim(),
        basePrice: Math.max(0, Math.round(Number(customSvcPrice) || 0)),
        unit: customSvcUnit.trim() || "visit",
        description: customSvcDesc.trim() || undefined,
      });

      await loadCatalog();
      setSelectedServiceIds((prev) => (prev.includes(res.service.id) ? prev : [...prev, res.service.id]));
      setCustomSvcName("");
      setCustomSvcDesc("");
      setNewCategoryName("");
      setShowCustomForm(false);
      setMsg({
        text: `✓ Custom service "${res.service.name}" created & selected!`,
        kind: "ok",
      });
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    } finally {
      setCreatingCustom(false);
    }
  }

  function captureGps() {
    if (!navigator.geolocation) {
      setMsg({ text: "Geolocation is not supported in this browser.", kind: "err" });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setShowLocation(true);
        setMsg({ text: "✓ Shop/service GPS coordinates captured.", kind: "ok" });
      },
      () => setMsg({ text: "Could not read GPS location. You can enter coordinates manually or proceed without.", kind: "err" }),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMsg(null);
    if (!getStoredToken()) {
      setMsg({ text: "Please sign in or sign up first before submitting provider onboarding.", kind: "err" });
      return;
    }
    if (selectedServiceIds.length === 0) {
      setMsg({ text: "Please select or create at least one service you offer.", kind: "err" });
      return;
    }

    const fd = new FormData(e.currentTarget);
    fd.delete("serviceIds");
    for (const sid of selectedServiceIds) {
      fd.append("serviceIds", sid);
    }
    fd.set("showLocation", showLocation ? "true" : "false");
    if (lat.trim()) fd.set("lat", lat.trim());
    if (lng.trim()) fd.set("lng", lng.trim());

    setSubmitting(true);
    try {
      await api().postForm("/providers/onboard", fd);
      window.dispatchEvent(new Event("md-auth-change"));
      setMsg({ text: "✓ Submitted! Admin / Onboarding team will review your ID + address.", kind: "ok" });
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ maxWidth: 820, margin: "0 auto" }}>
      <div className="card">
        <h1 className="section-title" style={{ fontSize: 24, marginBottom: 6 }}>
          Become a Verified Provider / Aggregator
        </h1>
        <p style={{ color: "#64748b", fontSize: 14, marginTop: 0, marginBottom: 20 }}>
          Sign in with Phone OTP first. Choose your services (or create your own custom service if not listed) and upload KYC documents.
        </p>

        <form onSubmit={submit} style={{ display: "grid", gap: 16 }}>
          <div className="grid-2">
            <div>
              <label className="field-label">Registration Type</label>
              <select
                className="select"
                name="providerType"
                value={providerType}
                onChange={(e) => setProviderType(e.target.value as "INDIVIDUAL" | "SHOP")}
              >
                <option value="INDIVIDUAL">👤 Individual / Solo Pro (Multi-Service)</option>
                <option value="SHOP">🏪 Shop / Agency / Aggregator (With Team)</option>
              </select>
            </div>
            {providerType === "SHOP" && (
              <div>
                <label className="field-label">Shop / Agency Name</label>
                <input className="input" name="shopName" placeholder="e.g. Sharma Electricals & Plumbing" />
              </div>
            )}
          </div>

          <div>
            <label className="field-label">{providerType === "SHOP" ? "Owner / Business Display Name *" : "Display Name *"}</label>
            <input className="input" name="displayName" placeholder="e.g. Sharma Electricals" required />
          </div>

          <div>
            <label className="field-label">Bio (experience &amp; skills)</label>
            <input className="input" name="bio" placeholder="10+ years experience..." />
          </div>

          <div className="grid-2">
            <div>
              <label className="field-label">Full Address *</label>
              <input className="input" name="addressLine" placeholder="Shop / House address" required />
            </div>
            <div>
              <label className="field-label">Pincode *</label>
              <input className="input" name="pincode" placeholder="6-digit pincode" required pattern="\d{6}" />
            </div>
          </div>

          <div className="grid-2">
            <div>
              <label className="field-label">District *</label>
              <select className="select" name="districtId" required>
                <option value="">Select district</option>
                {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="field-label">UPI ID for Payouts</label>
              <input className="input" name="bankUpiId" placeholder="name@upi" />
            </div>
          </div>

          {/* Searchable Service Picker + Inline Custom Service Creator */}
          <div style={{ border: "1px solid var(--border)", borderRadius: 14, padding: 14, background: "#f8fafc" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
              <div>
                <label className="field-label" style={{ margin: 0 }}>
                  Services Offered ({selectedServiceIds.length} selected) *
                </label>
                <div style={{ fontSize: 12, color: "#64748b" }}>
                  Pick from catalog or create your own service if it&apos;s not listed
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setShowCustomForm((v) => !v)}
              >
                {showCustomForm ? "✕ Close Custom Service" : "+ Create Your Own Service"}
              </button>
            </div>

            {showCustomForm && (
              <div
                style={{
                  background: "#ffffff",
                  border: "1.5px solid #bfdbfe",
                  borderRadius: 12,
                  padding: 12,
                  marginBottom: 12,
                  display: "grid",
                  gap: 10,
                }}
              >
                <div style={{ fontWeight: 800, fontSize: 13.5, color: "#1e3a8a" }}>
                  ✨ Create Custom Service (Immediately Listed &amp; Bookable)
                </div>
                <div className="grid-2">
                  <div>
                    <label className="field-label">Category</label>
                    <select
                      className="select"
                      value={customCategoryId}
                      onChange={(e) => setCustomCategoryId(e.target.value)}
                    >
                      <option value="">Select existing category…</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.icon ?? ""} {c.name}</option>
                      ))}
                      <option value="__NEW__">+ Create New Category</option>
                    </select>
                  </div>
                  {(customCategoryId === "__NEW__" || !customCategoryId) && (
                    <div style={{ display: "flex", gap: 8 }}>
                      <div style={{ flex: 1 }}>
                        <label className="field-label">New Category Name</label>
                        <input
                          className="input"
                          placeholder="e.g. Drone & Aerial Shoot"
                          value={newCategoryName}
                          onChange={(e) => setNewCategoryName(e.target.value)}
                        />
                      </div>
                      <div style={{ width: 70 }}>
                        <label className="field-label">Icon</label>
                        <input
                          className="input"
                          value={newCategoryIcon}
                          onChange={(e) => setNewCategoryIcon(e.target.value)}
                        />
                      </div>
                    </div>
                  )}
                </div>
                <div className="grid-3">
                  <div>
                    <label className="field-label">Service Name *</label>
                    <input
                      className="input"
                      placeholder="e.g. Solar Inverter Check"
                      value={customSvcName}
                      onChange={(e) => setCustomSvcName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="field-label">Your Price ₹ *</label>
                    <input
                      className="input"
                      type="number"
                      min={0}
                      value={customSvcPrice}
                      onChange={(e) => setCustomSvcPrice(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="field-label">Unit</label>
                    <select className="select" value={customSvcUnit} onChange={(e) => setCustomSvcUnit(e.target.value)}>
                      <option value="visit">per visit</option>
                      <option value="hour">per hour</option>
                      <option value="session">per session</option>
                      <option value="day">per day</option>
                      <option value="month">per month</option>
                      <option value="trip">per trip</option>
                      <option value="item">per item</option>
                    </select>
                  </div>
                </div>
                <input
                  className="input"
                  placeholder="Short description of what is included (optional)"
                  value={customSvcDesc}
                  onChange={(e) => setCustomSvcDesc(e.target.value)}
                />
                <div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={creatingCustom}
                    onClick={handleCreateCustomService}
                  >
                    {creatingCustom ? "Adding…" : "Add Custom Service & Select"}
                  </button>
                </div>
              </div>
            )}

            <input
              className="input"
              placeholder="🔍 Filter services or categories..."
              value={svcSearch}
              onChange={(e) => setSvcSearch(e.target.value)}
              style={{ marginBottom: 10, background: "#ffffff" }}
            />

            <div style={{ maxHeight: 260, overflowY: "auto", display: "grid", gap: 10, paddingRight: 4 }}>
              {filteredCategories.map((cat) => (
                <div key={cat.id} style={{ background: "#ffffff", borderRadius: 10, padding: 10, border: "1px solid var(--border)" }}>
                  <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span>{cat.icon ?? "🛠️"} {cat.name}</span>
                    {cat.requiresCertificate && <span className="pill pill-amber" style={{ fontSize: 10 }}>Certificate Required</span>}
                    {cat.requiresLocation && <span className="pill pill-blue" style={{ fontSize: 10 }}>Location Pin Recommended</span>}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {cat.services.map((s) => {
                      const checked = selectedServiceIds.includes(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => toggleService(s.id)}
                          style={{
                            padding: "5px 10px",
                            borderRadius: 999,
                            fontSize: 12.5,
                            fontWeight: 600,
                            cursor: "pointer",
                            border: checked ? "1.5px solid #2563eb" : "1px solid #cbd5e1",
                            background: checked ? "#2563eb" : "#f8fafc",
                            color: checked ? "#ffffff" : "#1e293b",
                          }}
                        >
                          {checked ? "✓ " : ""}{s.isCustom ? "✨ " : ""}{s.name} (₹{s.basePrice})
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Location Pin */}
          <div style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 12, background: recommendsLocation ? "#eff6ff" : "#ffffff" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, fontWeight: 600, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={showLocation}
                  onChange={(e) => setShowLocation(e.target.checked)}
                />
                <span>📍 Show my shop / service pin on consumer Map View {recommendsLocation ? "(Recommended for selected category)" : ""}</span>
              </label>
              <button type="button" className="btn btn-outline btn-sm" onClick={captureGps}>
                🛰️ Use Current GPS
              </button>
            </div>
            {(showLocation || lat || lng) && (
              <div className="grid-2" style={{ marginTop: 10 }}>
                <input className="input" placeholder="Latitude (e.g. 28.367)" value={lat} onChange={(e) => setLat(e.target.value)} />
                <input className="input" placeholder="Longitude (e.g. 79.430)" value={lng} onChange={(e) => setLng(e.target.value)} />
              </div>
            )}
          </div>

          <div className="grid-2">
            <div>
              <label className="field-label">ID Type</label>
              <select className="select" name="idType">
                <option value="AADHAAR">Aadhaar</option>
                <option value="PAN">PAN</option>
                <option value="DL">Driving Licence</option>
                <option value="VOTER">Voter ID</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="field-label">ID Number (masked ok)</label>
              <input className="input" name="idNumber" placeholder="XXXX-XXXX-1234" />
            </div>
          </div>

          <div className="grid-2">
            <div>
              <label className="field-label">ID Front *</label>
              <input className="input" type="file" name="idFront" accept="image/*,.pdf" required />
            </div>
            <div>
              <label className="field-label">ID Back</label>
              <input className="input" type="file" name="idBack" accept="image/*,.pdf" />
            </div>
            <div>
              <label className="field-label">Address Proof *</label>
              <input className="input" type="file" name="addressProof" accept="image/*,.pdf" required />
            </div>
            <div>
              <label className="field-label">Selfie *</label>
              <input className="input" type="file" name="selfie" accept="image/*" required />
            </div>
          </div>

          <div>
            <label className="field-label">
              Trade / Professional Certificates {needsCertificate ? "* (Required for selected category)" : "(Optional)"}
            </label>
            <input
              className="input"
              type="file"
              name="certificates"
              accept="image/*,.pdf"
              multiple
              required={needsCertificate}
            />
          </div>

          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "#475569" }}>
            <input type="checkbox" name="consentAccepted" value="true" required />
            I consent to KYC verification and public display of my provider profile.
          </label>

          <button type="submit" className="btn" style={{ width: "100%" }} disabled={submitting}>
            {submitting ? "Submitting…" : "Submit for Approval"}
          </button>
        </form>

        {msg && (
          <div className={`alert ${msg.kind === "err" ? "alert-err" : "alert-ok"}`} style={{ marginTop: 14 }}>
            {msg.text}
          </div>
        )}
      </div>
    </div>
  );
}
