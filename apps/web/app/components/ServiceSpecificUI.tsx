"use client";
import { useEffect, useState } from "react";
import {
  computeEstimatedTotal,
  getDefaultProfileValues,
  resolveServiceProfile,
  type ServiceFieldConfig,
  type ServiceUiProfile,
} from "../../lib/serviceProfiles";

export type ServiceSpecs = Record<string, string | number | boolean>;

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
  value: string | number | boolean;
  accent: string;
  onChange: (next: string | number | boolean) => void;
}) {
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
  const estimated = computeEstimatedTotal(baseRate, profile, specs);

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
  serviceName,
  basePrice,
  value,
  onChange,
}: {
  categorySlug?: string | null;
  categoryName?: string | null;
  serviceName?: string | null;
  basePrice: number;
  value: ServiceSpecs;
  onChange: (next: ServiceSpecs) => void;
}) {
  const profile = resolveServiceProfile(categorySlug, categoryName, serviceName);

  useEffect(() => {
    const loaded = loadSavedSpecs(profile.slug, profile);
    const est = computeEstimatedTotal(basePrice, profile, loaded);
    onChange({ ...loaded, estimatedTotal: `₹${est}` });
  }, [profile.slug, basePrice]);

  const estimated = computeEstimatedTotal(basePrice, profile, value);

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
            const nextEst = computeEstimatedTotal(basePrice, profile, raw);
            const next = { ...raw, estimatedTotal: `₹${nextEst}` };
            onChange(next);
            saveSpecs(profile.slug, raw);
          }}
        />
      ))}

      <div style={{ fontSize: 11.5, color: "#475569", borderTop: `1px dashed ${profile.border}`, paddingTop: 6 }}>
        <strong>Included:</strong> {profile.highlights.slice(0, 2).join(" · ")}
      </div>
    </div>
  );
}

export function ServiceDetailsBadges({ details }: { details?: Record<string, unknown> | null }) {
  if (!details || typeof details !== "object") return null;
  const entries = Object.entries(details).filter(
    ([, v]) => v !== undefined && v !== null && v !== "" && v !== false
  );
  if (entries.length === 0) return null;

  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
      {entries.map(([k, v]) => {
        const label = k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
        return (
          <span
            key={k}
            className="pill"
            style={{ background: "#f1f5f9", color: "#334155", fontSize: 11.5, border: "1px solid #cbd5e1" }}
          >
            {label}: <strong>{v === true ? "Yes" : String(v)}</strong>
          </span>
        );
      })}
    </div>
  );
}
