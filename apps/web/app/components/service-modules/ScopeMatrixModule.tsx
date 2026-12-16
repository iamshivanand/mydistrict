"use client";
import type { ScopeMatrixItem } from "@mydistrict/shared-types";

export function ScopeMatrixModule({
  title = "Select Scope / Items",
  items,
  values,
  onChange,
  accent = "#2563eb",
}: {
  title?: string;
  items: ScopeMatrixItem[];
  values: Record<string, number>;
  onChange: (next: Record<string, number>) => void;
  accent?: string;
}) {
  if (items.length === 0) return null;

  const subtotal = items.reduce((s, it) => s + Math.max(0, values[it.key] ?? 0) * it.unitPrice, 0);

  return (
    <div style={{ padding: 10, borderRadius: 10, background: "#ffffff", border: "1px solid #e2e8f0", display: "grid", gap: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#0f172a" }}>📐 {title}</div>
        {subtotal > 0 && (
          <span style={{ fontSize: 12, fontWeight: 700, color: accent }}>+₹{subtotal}</span>
        )}
      </div>
      <div style={{ display: "grid", gap: 6 }}>
        {items.map((it) => {
          const qty = Math.max(0, Number(values[it.key] ?? 0) || 0);
          const max = it.max ?? 20;
          return (
            <div
              key={it.key}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "6px 8px",
                borderRadius: 8,
                background: qty > 0 ? "#eff6ff" : "#f8fafc",
                border: qty > 0 ? `1px solid ${accent}` : "1px solid #e2e8f0",
              }}
            >
              <div style={{ fontSize: 12.5 }}>
                <span style={{ marginRight: 6 }}>{it.icon}</span>
                <strong>{it.label}</strong>
                {it.unitPrice > 0 && (
                  <span style={{ color: "#64748b", marginLeft: 6 }}>₹{it.unitPrice}</span>
                )}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ width: 26, height: 26, padding: 0 }}
                  onClick={() => onChange({ ...values, [it.key]: Math.max(0, qty - 1) })}
                >
                  −
                </button>
                <strong style={{ minWidth: 18, textAlign: "center", fontSize: 13 }}>{qty}</strong>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ width: 26, height: 26, padding: 0 }}
                  onClick={() => onChange({ ...values, [it.key]: Math.min(max, qty + 1) })}
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
