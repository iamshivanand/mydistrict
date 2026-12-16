"use client";
import { useState } from "react";
import type { PartsRateItem } from "@mydistrict/shared-types";

export function PartsRateSheetModule({
  symptoms,
  partsRates,
  selectedSymptoms,
  onSymptomsChange,
  accent = "#2563eb",
}: {
  symptoms: string[];
  partsRates: PartsRateItem[];
  selectedSymptoms: string[];
  onSymptomsChange: (next: string[]) => void;
  accent?: string;
}) {
  const [openRates, setOpenRates] = useState(false);

  if (symptoms.length === 0 && partsRates.length === 0) return null;

  function toggleSymptom(sym: string) {
    onSymptomsChange(
      selectedSymptoms.includes(sym)
        ? selectedSymptoms.filter((s) => s !== sym)
        : [...selectedSymptoms, sym]
    );
  }

  return (
    <div style={{ padding: 10, borderRadius: 10, background: "#ffffff", border: "1px solid #e2e8f0", display: "grid", gap: 8 }}>
      {symptoms.length > 0 && (
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: "#0f172a", marginBottom: 6 }}>
            🩺 What issue are you facing? (Tap all that apply)
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {symptoms.map((sym) => {
              const active = selectedSymptoms.includes(sym);
              return (
                <button
                  key={sym}
                  type="button"
                  onClick={() => toggleSymptom(sym)}
                  style={{
                    padding: "5px 10px",
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: "pointer",
                    border: active ? `1.5px solid ${accent}` : "1px solid #cbd5e1",
                    background: active ? accent : "#f8fafc",
                    color: active ? "#fff" : "#334155",
                  }}
                >
                  {active ? "✓ " : ""}{sym}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {partsRates.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setOpenRates((v) => !v)}
            style={{
              background: "none",
              border: "none",
              padding: 0,
              color: accent,
              fontSize: 12.5,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {openRates ? "▾ Hide Standard Spare Parts Rate Card" : "▸ View Standard Spare Parts Rate Card (Transparent Pricing)"}
          </button>
          {openRates && (
            <div style={{ marginTop: 6, display: "grid", gap: 4, fontSize: 12, color: "#334155", background: "#f8fafc", padding: 8, borderRadius: 8 }}>
              {partsRates.map((p) => (
                <div key={p.name} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span>{p.name}</span>
                  <strong>
                    {p.minPrice === p.maxPrice ? `₹${p.minPrice}` : `₹${p.minPrice}–₹${p.maxPrice}`}
                    {p.unit ? ` / ${p.unit}` : ""}
                  </strong>
                </div>
              ))}
              <div style={{ fontSize: 11, color: "#64748b", marginTop: 2 }}>
                * Final part replacement requires your approval on site before work.
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
