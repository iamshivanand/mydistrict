"use client";
import { useEffect, useState } from "react";
import {
  computeEstimatedTotal,
  computeMatrixSubtotal,
  getDefaultProfileValues,
  resolveServiceBlueprint,
  resolveServiceProfile,
  type ServiceFieldConfig,
  type ServiceUiProfile,
} from "@mydistrict/shared-types";
import { PhotoCaptureModule } from "./service-modules/PhotoCaptureModule";
import { PartsRateSheetModule } from "./service-modules/PartsRateSheetModule";
import { ScopeMatrixModule } from "./service-modules/ScopeMatrixModule";
import { RouteAccessModule, type RouteAccessValue } from "./service-modules/RouteAccessModule";
import { SchedulePlannerModule, type SchedulePlannerValue } from "./service-modules/SchedulePlannerModule";
import { ResponsibilityChecklistModule } from "./service-modules/ResponsibilityChecklistModule";
import { ServiceOverlayPanel } from "./service-modules/ServiceOverlays";

export type ServiceSpecs = Record<string, unknown>;

function toScalarRecord(specs: ServiceSpecs): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(specs)) {
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") out[k] = v;
  }
  return out;
}

function storageKey(slug: string) {
  return `md_service_specs:${slug}`;
}

export function loadSavedSpecs(slug: string, profile: ServiceUiProfile): ServiceSpecs {
  const defaults = getDefaultProfileValues(profile);
  if (typeof window === "undefined") return defaults;
  try {
    const raw = sessionStorage.getItem(storageKey(slug));
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as ServiceSpecs;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

export function saveSpecs(slug: string, specs: ServiceSpecs) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(storageKey(slug), JSON.stringify(specs));
  } catch {
    // ignore storage quota errors
  }
}

function FieldRenderer({
  field,
  value,
  accent,
  onChange,
}: {
  field: ServiceFieldConfig;
  value: unknown;
  accent: string;
  onChange: (next: string | number | boolean) => void;
}) {
  if (field.type === "multi_chips" && field.options) {
    const selected = String(value ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    return (
      <div>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#334155", marginBottom: 6 }}>{field.label}</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {field.options.map((opt) => {
            const active = selected.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  const next = active ? selected.filter((x) => x !== opt.value) : [...selected, opt.value];
                  onChange(next.join(", "));
                }}
                style={{
                  padding: "6px 11px",
                  borderRadius: 999,
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: "pointer",
                  border: active ? `1.5px solid ${accent}` : "1px solid #cbd5e1",
                  background: active ? accent : "#ffffff",
                  color: active ? "#ffffff" : "#1e293b",
                }}
              >
                {active ? "✓ " : ""}{opt.label}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (field.type === "dimensions") {
    return (
      <div>
        <label className="field-label">{field.label}</label>
        <input
          className="input"
          value={String(value ?? "")}
          placeholder={field.placeholder ?? "e.g. 10x12"}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    );
  }

  if (field.type === "chips" && field.options) {
    return (
      <div>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#334155", marginBottom: 6 }}>{field.label}</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {field.options.map((opt) => {
            const active = String(value) === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChange(opt.value)}
                style={{
                  padding: "6px 11px",
                  borderRadius: 999,
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: "pointer",
                  border: active ? `1.5px solid ${accent}` : "1px solid #cbd5e1",
                  background: active ? accent : "#ffffff",
                  color: active ? "#ffffff" : "#1e293b",
                }}
              >
                {opt.label}
                {opt.priceDelta ? (
                  <span style={{ opacity: 0.85, marginLeft: 4 }}>
                    ({opt.priceDelta > 0 ? `+₹${opt.priceDelta}` : `-₹${Math.abs(opt.priceDelta)}`})
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (field.type === "counter") {
    const num = Number(value) || field.min || 1;
    const min = field.min ?? 1;
    const max = field.max ?? 20;
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: "#334155" }}>{field.label}</span>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{ width: 30, height: 30, padding: 0 }}
            onClick={() => onChange(Math.max(min, num - 1))}
          >
            −
          </button>
          <strong style={{ minWidth: 24, textAlign: "center" }}>{num}</strong>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{ width: 30, height: 30, padding: 0 }}
            onClick={() => onChange(Math.min(max, num + 1))}
          >
            +
          </button>
        </div>
      </div>
    );
  }

  if (field.type === "select" && field.options) {
    return (
      <div>
        <label className="field-label">{field.label}</label>
        <select className="select" value={String(value)} onChange={(e) => onChange(e.target.value)}>
          {field.options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
              {opt.priceDelta ? ` (${opt.priceDelta > 0 ? `+₹${opt.priceDelta}` : `-₹${Math.abs(opt.priceDelta)}`})` : ""}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (field.type === "toggle") {
    return (
      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, color: "#1e293b", cursor: "pointer" }}>
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span>
          {field.label}
          {field.unitPriceDelta ? (
            <span style={{ color: accent, marginLeft: 5 }}>
              ({field.unitPriceDelta > 0 ? `+₹${field.unitPriceDelta}` : `-₹${Math.abs(field.unitPriceDelta)}`})
            </span>
          ) : null}
        </span>
      </label>
    );
  }

  return (
    <div>
      <label className="field-label">{field.label}</label>
      <input
        className="input"
        value={String(value ?? "")}
        placeholder={field.placeholder ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

export function ServiceDiscoveryHelper({
  category,
  selectedService,
  onFilterUrgent,
  onFilterCertified,
}: {
  category: {
    id: string;
    name: string;
    slug?: string;
    icon?: string | null;
    services: { id: string; name: string; basePrice: number; unit?: string }[];
  };
  selectedService?: { id: string; name: string; basePrice: number; unit?: string } | null;
  onFilterUrgent?: () => void;
  onFilterCertified?: () => void;
}) {
  const profile = resolveServiceProfile(category.slug, category.name, selectedService?.name);
  const [specs, setSpecs] = useState<ServiceSpecs>(() => loadSavedSpecs(profile.slug, profile));

  useEffect(() => {
    setSpecs(loadSavedSpecs(profile.slug, profile));
  }, [profile.slug]);

  const baseRate = selectedService?.basePrice ?? category.services[0]?.basePrice ?? 299;
  const estimated = computeEstimatedTotal(baseRate, profile, toScalarRecord(specs));

  function updateField(key: string, val: string | number | boolean) {
    const next = { ...specs, [key]: val };
    setSpecs(next);
    saveSpecs(profile.slug, next);
  }

  return (
    <div
      className="card"
      style={{
        marginBottom: 18,
        background: profile.softBg,
        border: `1.5px solid ${profile.border}`,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12, marginBottom: 14 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <div
            style={{
              width: 46,
              height: 46,
              borderRadius: 14,
              background: "#ffffff",
              border: `1px solid ${profile.border}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 22,
              flexShrink: 0,
            }}
          >
            {category.icon || profile.icon}
          </div>
          <div>
            <div style={{ fontSize: 16.5, fontWeight: 800, color: "#0f172a" }}>
              {profile.estimatorLabel}
            </div>
            <div style={{ fontSize: 13, color: "#475569", marginTop: 2 }}>{profile.tagline}</div>
          </div>
        </div>
        <div
          style={{
            background: "#ffffff",
            border: `1px solid ${profile.border}`,
            borderRadius: 12,
            padding: "8px 14px",
            textAlign: "right",
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
            Estimated Rate
          </div>
          <div style={{ fontSize: 20, fontWeight: 800, color: profile.accent }}>₹{estimated}</div>
          <div style={{ fontSize: 11, color: "#64748b" }}>Auto-saved for booking</div>
        </div>
      </div>

      <div className="detail-layout" style={{ gridTemplateColumns: "1.4fr 1fr", gap: 16 }}>
        <div style={{ display: "grid", gap: 12, background: "#ffffff", padding: 14, borderRadius: 12, border: `1px solid ${profile.border}` }}>
          {profile.fields.map((field) => (
            <FieldRenderer
              key={field.key}
              field={field}
              value={specs[field.key] ?? field.defaultValue}
              accent={profile.accent}
              onChange={(val) => updateField(field.key, val)}
            />
          ))}
        </div>

        <div style={{ display: "grid", gap: 10, alignContent: "start" }}>
          <div style={{ background: "#ffffff", padding: 12, borderRadius: 12, border: `1px solid ${profile.border}` }}>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: "#0f172a", marginBottom: 6 }}>
              ✓ What&apos;s Included
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: "#334155", display: "grid", gap: 4 }}>
              {profile.highlights.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </div>

          <div style={{ background: "#ffffff", padding: 12, borderRadius: 12, border: `1px solid ${profile.border}` }}>
            <div style={{ fontSize: 12.5, fontWeight: 800, color: "#0f172a", marginBottom: 6 }}>
              💡 Quick Prep Checklist
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: "#475569", display: "grid", gap: 4 }}>
              {profile.prepTips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>

          {(profile.recommendedUrgent || profile.recommendedTier) && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {profile.recommendedUrgent && onFilterUrgent && (
                <button type="button" className="btn btn-outline btn-sm" onClick={onFilterUrgent}>
                  🚨 Filter 24×7 Urgent
                </button>
              )}
              {profile.recommendedTier === "CERTIFIED_PRO" && onFilterCertified && (
                <button type="button" className="btn btn-outline btn-sm" onClick={onFilterCertified}>
                  ★ Certified Pros Only
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ServiceBookingCustomizer({
  categorySlug,
  categoryName,
  categoryUiConfig,
  serviceName,
  basePrice,
  value,
  onChange,
  photos = [],
  onPhotosChange,
  savedMeasurements,
  categorized = false,
}: {
  categorySlug?: string | null;
  categoryName?: string | null;
  categoryUiConfig?: Record<string, unknown> | null;
  serviceName?: string | null;
  basePrice: number;
  value: ServiceSpecs;
  onChange: (next: ServiceSpecs) => void;
  photos?: File[];
  onPhotosChange?: (next: File[]) => void;
  savedMeasurements?: Record<string, string | number> | null;
  categorized?: boolean;
}) {
  const [openDrawer, setOpenDrawer] = useState<Record<string, boolean>>({});
  const toggleDrawer = (k: string) => setOpenDrawer((d) => ({ ...d, [k]: !d[k] }));
  const profile = resolveServiceProfile(categorySlug, categoryName, serviceName);
  const blueprint = resolveServiceBlueprint(categorySlug, categoryName, categoryUiConfig);

  useEffect(() => {
    const loaded = loadSavedSpecs(profile.slug, profile);
    const est = computeEstimatedTotal(basePrice, profile, toScalarRecord(loaded));
    onChange({ ...loaded, estimatedTotal: `₹${est}` });
  }, [profile.slug, basePrice]);

  const scopeMatrix = (value.scopeMatrix as Record<string, number> | undefined) ?? {};
  const matrixSub = computeMatrixSubtotal(blueprint, scopeMatrix);
  const estimated = computeEstimatedTotal(basePrice, profile, toScalarRecord(value)) + matrixSub;

  function patchValue(partial: ServiceSpecs) {
    const raw = { ...value, ...partial };
    const nextMatrixSub = computeMatrixSubtotal(blueprint, (raw.scopeMatrix as Record<string, number> | undefined) ?? {});
    const nextEst = computeEstimatedTotal(basePrice, profile, toScalarRecord(raw)) + nextMatrixSub;
    onChange({ ...raw, estimatedTotal: `₹${nextEst}` });
  }

  return (
    <div
      style={{
        padding: 12,
        borderRadius: 12,
        background: profile.softBg,
        border: `1px solid ${profile.border}`,
        display: "grid",
        gap: 10,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <div style={{ fontSize: 13, fontWeight: 800, color: "#0f172a" }}>
          {profile.icon} {profile.estimatorLabel}
        </div>
        <span className="pill pill-blue" style={{ fontSize: 11.5 }}>
          Est. ₹{estimated}
        </span>
      </div>

      {profile.fields.map((field) => (
        <FieldRenderer
          key={field.key}
          field={field}
          value={value[field.key] ?? field.defaultValue}
          accent={profile.accent}
          onChange={(val) => {
            const raw = { ...value, [field.key]: val };
            saveSpecs(profile.slug, raw);
            patchValue({ [field.key]: val });
          }}
        />
      ))}

      {blueprint.modules.partsRateSheet && (
        categorized ? (
          <div style={{ borderRadius: 10, border: `1px solid ${profile.border}`, background: "#ffffff", overflow: "hidden" }}>
            <button
              type="button"
              onClick={() => toggleDrawer("parts")}
              style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 12px", background: "transparent", border: "none", cursor: "pointer", fontWeight: 700, fontSize: 12.5, color: "#0f172a" }}
            >
              <span>🔧 Symptoms &amp; Parts Rate Guide</span>
              <span style={{ color: profile.accent }}>
                {((value.symptoms as string[] | undefined)?.length ?? 0) > 0 ? `${(value.symptoms as string[]).length} selected · ` : ""}
                {openDrawer.parts ? "▲" : "▼"}
              </span>
            </button>
            {openDrawer.parts && (
              <div style={{ padding: "0 12px 12px", borderTop: `1px solid ${profile.border}` }}>
                <PartsRateSheetModule
                  symptoms={blueprint.symptoms}
                  partsRates={blueprint.partsRates}
                  selectedSymptoms={(value.symptoms as string[] | undefined) ?? []}
                  onSymptomsChange={(symptoms) => patchValue({ symptoms })}
                  accent={profile.accent}
                />
              </div>
            )}
          </div>
        ) : (
          <PartsRateSheetModule
            symptoms={blueprint.symptoms}
            partsRates={blueprint.partsRates}
            selectedSymptoms={(value.symptoms as string[] | undefined) ?? []}
            onSymptomsChange={(symptoms) => patchValue({ symptoms })}
            accent={profile.accent}
          />
        )
      )}

      {blueprint.modules.scopeMatrix && (
        categorized ? (
          <div style={{ borderRadius: 10, border: `1px solid ${profile.border}`, background: "#ffffff", overflow: "hidden" }}>
            <button
              type="button"
              onClick={() => toggleDrawer("scope")}
              style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 12px", background: "transparent", border: "none", cursor: "pointer", fontWeight: 700, fontSize: 12.5, color: "#0f172a" }}
            >
              <span>📐 {blueprint.scopeMatrixTitle || "Room / Item Scope"}</span>
              <span style={{ color: profile.accent }}>
                {matrixSub > 0 ? `+₹${matrixSub} · ` : ""}{openDrawer.scope ? "▲" : "▼"}
              </span>
            </button>
            {openDrawer.scope && (
              <div style={{ padding: "0 12px 12px", borderTop: `1px solid ${profile.border}` }}>
                <ScopeMatrixModule
                  title={blueprint.scopeMatrixTitle}
                  items={blueprint.scopeMatrixItems}
                  values={scopeMatrix}
                  onChange={(nextMatrix) => patchValue({ scopeMatrix: nextMatrix })}
                  accent={profile.accent}
                />
              </div>
            )}
          </div>
        ) : (
          <ScopeMatrixModule
            title={blueprint.scopeMatrixTitle}
            items={blueprint.scopeMatrixItems}
            values={scopeMatrix}
            onChange={(nextMatrix) => patchValue({ scopeMatrix: nextMatrix })}
            accent={profile.accent}
          />
        )
      )}

      {(blueprint.modules.routeAccess || blueprint.modules.schedulePlanner || blueprint.overlay !== "none") && (
        categorized ? (
          <div style={{ borderRadius: 10, border: `1px solid ${profile.border}`, background: "#ffffff", overflow: "hidden" }}>
            <button
              type="button"
              onClick={() => toggleDrawer("extras")}
              style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 12px", background: "transparent", border: "none", cursor: "pointer", fontWeight: 700, fontSize: 12.5, color: "#0f172a" }}
            >
              <span>🚚 Access, Schedule &amp; Specifics</span>
              <span style={{ color: profile.accent }}>{openDrawer.extras ? "▲" : "▼"}</span>
            </button>
            {openDrawer.extras && (
              <div style={{ padding: "8px 12px 12px", borderTop: `1px solid ${profile.border}`, display: "grid", gap: 10 }}>
                {blueprint.modules.routeAccess && (
                  <RouteAccessModule
                    config={blueprint.routeConfig}
                    value={(value.route as RouteAccessValue | undefined) ?? {}}
                    onChange={(route) => patchValue({ route })}
                    itemCount={Object.values(scopeMatrix).reduce((s, n) => s + (Number(n) || 0), 0)}
                  />
                )}
                {blueprint.modules.schedulePlanner && (
                  <SchedulePlannerModule
                    mode={blueprint.scheduleMode}
                    value={(value.schedule as SchedulePlannerValue | undefined) ?? {}}
                    onChange={(schedule) => patchValue({ schedule })}
                    accent={profile.accent}
                  />
                )}
                <ServiceOverlayPanel
                  overlay={blueprint.overlay}
                  value={value}
                  onChange={(nextOverlay) => patchValue(nextOverlay)}
                  savedMeasurements={savedMeasurements}
                />
              </div>
            )}
          </div>
        ) : (
          <>
            {blueprint.modules.routeAccess && (
              <RouteAccessModule
                config={blueprint.routeConfig}
                value={(value.route as RouteAccessValue | undefined) ?? {}}
                onChange={(route) => patchValue({ route })}
                itemCount={Object.values(scopeMatrix).reduce((s, n) => s + (Number(n) || 0), 0)}
              />
            )}
            {blueprint.modules.schedulePlanner && (
              <SchedulePlannerModule
                mode={blueprint.scheduleMode}
                value={(value.schedule as SchedulePlannerValue | undefined) ?? {}}
                onChange={(schedule) => patchValue({ schedule })}
                accent={profile.accent}
              />
            )}
            <ServiceOverlayPanel
              overlay={blueprint.overlay}
              value={value}
              onChange={(nextOverlay) => patchValue(nextOverlay)}
              savedMeasurements={savedMeasurements}
            />
          </>
        )
      )}

      {blueprint.modules.photoCapture && onPhotosChange && (
        categorized ? (
          <div style={{ borderRadius: 10, border: `1px solid ${profile.border}`, background: "#ffffff", overflow: "hidden" }}>
            <button
              type="button"
              onClick={() => toggleDrawer("photos")}
              style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 12px", background: "transparent", border: "none", cursor: "pointer", fontWeight: 700, fontSize: 12.5, color: "#0f172a" }}
            >
              <span>📷 Upload Issue Photos (Optional)</span>
              <span style={{ color: profile.accent }}>
                {photos.length > 0 ? `${photos.length} attached · ` : ""}{openDrawer.photos ? "▲" : "▼"}
              </span>
            </button>
            {openDrawer.photos && (
              <div style={{ padding: "0 12px 12px", borderTop: `1px solid ${profile.border}` }}>
                <PhotoCaptureModule
                  prompt={blueprint.photoPrompt}
                  files={photos}
                  onChange={onPhotosChange}
                  accent={profile.accent}
                />
              </div>
            )}
          </div>
        ) : (
          <PhotoCaptureModule
            prompt={blueprint.photoPrompt}
            files={photos}
            onChange={onPhotosChange}
            accent={profile.accent}
          />
        )
      )}

      {blueprint.modules.responsibilityChecklist && (
        categorized ? (
          <div style={{ borderRadius: 10, border: `1px solid ${profile.border}`, background: "#ffffff", overflow: "hidden" }}>
            <button
              type="button"
              onClick={() => toggleDrawer("prep")}
              style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 12px", background: "transparent", border: "none", cursor: "pointer", fontWeight: 700, fontSize: 12.5, color: "#0f172a" }}
            >
              <span>📋 What Pro Brings &amp; Prep Checklist</span>
              <span style={{ color: profile.accent }}>{openDrawer.prep ? "▲" : "▼"}</span>
            </button>
            {openDrawer.prep && (
              <div style={{ padding: "0 12px 12px", borderTop: `1px solid ${profile.border}` }}>
                <ResponsibilityChecklistModule
                  providerBrings={blueprint.providerBrings}
                  customerArranges={blueprint.customerArranges}
                />
              </div>
            )}
          </div>
        ) : (
          <ResponsibilityChecklistModule
            providerBrings={blueprint.providerBrings}
            customerArranges={blueprint.customerArranges}
          />
        )
      )}
    </div>
  );
}

export function ServiceDetailsBadges({ details }: { details?: Record<string, unknown> | null }) {
  if (!details || typeof details !== "object") return null;
  const chips: Array<{ key: string; label: string; text: string }> = [];

  for (const [k, v] of Object.entries(details)) {
    if (v === undefined || v === null || v === "" || v === false) continue;
    if (k === "scopeMatrix" && typeof v === "object") {
      const items = Object.entries(v as Record<string, number>).filter(([, qty]) => qty > 0);
      if (items.length > 0) {
        chips.push({ key: k, label: "Scope", text: items.map(([item, qty]) => `${item} ×${qty}`).join(", ") });
      }
    } else if (k === "route" && typeof v === "object") {
      const r = v as RouteAccessValue;
      const parts = [r.dropAddress && `To: ${r.dropAddress}`, r.approxKm && `${r.approxKm} km`, r.vehicleClass].filter(Boolean);
      if (parts.length > 0) chips.push({ key: k, label: "Route", text: parts.join(" · ") });
    } else if (k === "schedule" && typeof v === "object") {
      const s = v as SchedulePlannerValue;
      const parts = [s.days?.length ? s.days.join("/") : "", s.shift, s.isTrial ? "Trial" : ""].filter(Boolean);
      if (parts.length > 0) chips.push({ key: k, label: "Schedule", text: parts.join(" · ") });
    } else if (k === "measurements" && typeof v === "object") {
      const m = Object.entries(v as Record<string, string>).filter(([, val]) => val).map(([mk, mv]) => `${mk}:${mv}`);
      if (m.length > 0) chips.push({ key: k, label: "Measurements", text: m.join(", ") });
    } else if (Array.isArray(v)) {
      if (v.length > 0) chips.push({ key: k, label: k, text: v.join(", ") });
    } else if (typeof v !== "object") {
      const label = k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
      chips.push({ key: k, label, text: v === true ? "Yes" : String(v) });
    }
  }

  if (chips.length === 0) return null;

  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
      {chips.map((c) => (
        <span
          key={c.key}
          className="pill"
          style={{ background: "#f1f5f9", color: "#334155", fontSize: 11.5, border: "1px solid #cbd5e1" }}
        >
          {c.label}: <strong>{c.text}</strong>
        </span>
      ))}
    </div>
  );
}
