"use client";
import { useState } from "react";
import type { ServiceOverlayKey } from "@mydistrict/shared-types";
import { api, getStoredToken } from "../../../lib/api";

const WEEKLY_MENU_SAMPLE = [
  { day: "Mon", lunch: "Dal Tadka, Aloo Jeera, 4 Roti, Rice", dinner: "Rajma Masala, Jeera Rice, Salad" },
  { day: "Tue", lunch: "Kadhi Pakora, Bhindi Fry, 4 Roti", dinner: "Mix Veg, Dal Fry, 4 Roti" },
  { day: "Wed", lunch: "Chole, Jeera Rice, Raita, 3 Roti", dinner: "Matar Paneer, Dal, 4 Roti" },
  { day: "Thu", lunch: "Arhar Dal, Lauki Chana, 4 Roti", dinner: "Aloo Gobhi, Tawa Roti, Kheer" },
  { day: "Fri", lunch: "Dal Makhani, Pulao, Boondi Raita", dinner: "Palak Paneer, 4 Roti, Salad" },
  { day: "Sat", lunch: "Khichdi / Tehri, Curd, Papad", dinner: "Shahi Paneer, Dal, 4 Roti" },
  { day: "Sun", lunch: "Special Thali + Sweet", dinner: "Light Dal Khichdi / Veg Pulao" },
];

const PUJA_SAMAGRI_DEFAULT = [
  "Roli, Moli (Kalawa), Akshat (Rice)",
  "Diya, Pure Ghee, Camphor (Kapur) & Agarbatti",
  "Gangajal, Haldi, Kumkum & Supari (5 pcs)",
  "Mango Leaves, Coconut with Husk & Betel Leaves",
  "Fresh Fruits (5 types), Sweets & Flowers",
];

export function ServiceOverlayPanel({
  overlay,
  value,
  onChange,
  savedMeasurements,
}: {
  overlay: ServiceOverlayKey;
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  savedMeasurements?: Record<string, string | number> | null;
}) {
  const [measMsg, setMeasMsg] = useState("");
  const [copiedSamagri, setCopiedSamagri] = useState(false);

  if (overlay === "none") return null;

  if (overlay === "tiffin_menu") {
    const spice = String(value.spiceLevel ?? "Medium");
    const diet = String(value.dietary ?? "Pure Veg");
    return (
      <div style={{ padding: 10, borderRadius: 10, background: "#fffbeb", border: "1px solid #fde68a", display: "grid", gap: 8 }}>
        <div style={{ fontSize: 12.5, fontWeight: 800, color: "#92400e" }}>🍱 Weekly Home-Style Menu &amp; Diet Preferences</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select className="select" style={{ flex: 1 }} value={diet} onChange={(e) => onChange({ ...value, dietary: e.target.value })}>
            <option value="Pure Veg">Pure Veg</option>
            <option value="Jain (No Onion/Garlic)">Jain (No Onion/Garlic)</option>
            <option value="Veg + Egg">Veg + Egg</option>
          </select>
          <select className="select" style={{ flex: 1 }} value={spice} onChange={(e) => onChange({ ...value, spiceLevel: e.target.value })}>
            <option value="Mild / Less Oil">Mild / Less Oil</option>
            <option value="Medium">Medium Home Spice</option>
            <option value="Spicy">Spicy</option>
          </select>
        </div>
        <div style={{ display: "grid", gap: 4, maxHeight: 140, overflowY: "auto", background: "#fff", padding: 8, borderRadius: 8, fontSize: 11.5 }}>
          {WEEKLY_MENU_SAMPLE.map((m) => (
            <div key={m.day} style={{ borderBottom: "1px dashed #e2e8f0", paddingBottom: 3 }}>
              <strong>{m.day}:</strong> {m.lunch} <span style={{ color: "#64748b" }}>| Dinner: {m.dinner}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (overlay === "tailoring_measurements") {
    const meas = (value.measurements as Record<string, string>) ?? {
      chestBust: String(savedMeasurements?.chestBust ?? ""),
      waist: String(savedMeasurements?.waist ?? ""),
      length: String(savedMeasurements?.length ?? ""),
      sleeve: String(savedMeasurements?.sleeve ?? ""),
    };
    async function saveProfileMeas() {
      if (!getStoredToken()) return;
      try {
        await api().patch("/auth/me", { savedMeasurements: meas });
        setMeasMsg("✓ Saved to your profile!");
      } catch {
        setMeasMsg("Could not save");
      }
    }
    return (
      <div style={{ padding: 10, borderRadius: 10, background: "#fdf2f8", border: "1px solid #fbcfe8", display: "grid", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12.5, fontWeight: 800, color: "#9d174d" }}>🧵 Measurement Card (Inches)</span>
          {getStoredToken() && (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => void saveProfileMeas()}>
              Save to My Profile
            </button>
          )}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
          {(
            [
              ["chestBust", "Chest / Bust (in)"],
              ["waist", "Waist (in)"],
              ["length", "Garment Length (in)"],
              ["sleeve", "Sleeve (in)"],
            ] as const
          ).map(([k, label]) => (
            <input
              key={k}
              className="input"
              placeholder={label}
              value={meas[k] ?? ""}
              onChange={(e) => onChange({ ...value, measurements: { ...meas, [k]: e.target.value } })}
            />
          ))}
        </div>
        {measMsg && <span style={{ fontSize: 11.5, color: "#15803d" }}>{measMsg}</span>}
      </div>
    );
  }

  if (overlay === "puja_samagri") {
    const samagriMode = String(value.samagriBy ?? "Pandit Brings Complete Samagri");
    const muhurat = String(value.muhuratNote ?? "");
    return (
      <div style={{ padding: 10, borderRadius: 10, background: "#fffbeb", border: "1px solid #fde68a", display: "grid", gap: 8 }}>
        <div style={{ fontSize: 12.5, fontWeight: 800, color: "#92400e" }}>🪔 Puja Samagri &amp; Muhurat Details</div>
        <select className="select" value={samagriMode} onChange={(e) => onChange({ ...value, samagriBy: e.target.value })}>
          <option value="Pandit Brings Complete Samagri">Pandit Brings Complete Samagri</option>
          <option value="Customer Arranges Samagri">Customer Arranges Samagri (Use Checklist Below)</option>
        </select>
        <input
          className="input"
          placeholder="Gotra / Sankalp Name / Muhurat Preference"
          value={muhurat}
          onChange={(e) => onChange({ ...value, muhuratNote: e.target.value })}
        />
        <div style={{ background: "#fff", padding: 8, borderRadius: 8, fontSize: 11.5 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
            <strong>Samagri Checklist:</strong>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                void navigator.clipboard?.writeText(PUJA_SAMAGRI_DEFAULT.join("\n"));
                setCopiedSamagri(true);
              }}
            >
              {copiedSamagri ? "✓ Copied" : "📋 Copy List"}
            </button>
          </div>
          <ul style={{ margin: 0, paddingLeft: 16, color: "#475569" }}>
            {PUJA_SAMAGRI_DEFAULT.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  if (overlay === "tuition_profile") {
    return (
      <div style={{ padding: 10, borderRadius: 10, background: "#f0f9ff", border: "1px solid #bae6fd", display: "grid", gap: 6 }}>
        <div style={{ fontSize: 12.5, fontWeight: 800, color: "#0369a1" }}>📚 Student / Learner Profile</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
          <input
            className="input"
            placeholder="Class / Level (e.g. Class 10 CBSE)"
            value={String(value.studentLevel ?? "")}
            onChange={(e) => onChange({ ...value, studentLevel: e.target.value })}
          />
          <input
            className="input"
            placeholder="Subjects / Focus (e.g. Maths, Science)"
            value={String(value.subjects ?? "")}
            onChange={(e) => onChange({ ...value, subjects: e.target.value })}
          />
        </div>
      </div>
    );
  }

  if (overlay === "nursing_brief") {
    return (
      <div style={{ padding: 10, borderRadius: 10, background: "#f0fdf4", border: "1px solid #bbf7d0", display: "grid", gap: 6 }}>
        <div style={{ fontSize: 12.5, fontWeight: 800, color: "#166534" }}>🩺 Patient &amp; Care Brief</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
          <select
            className="select"
            value={String(value.caregiverPref ?? "Any Verified Caregiver")}
            onChange={(e) => onChange({ ...value, caregiverPref: e.target.value })}
          >
            <option value="Any Verified Caregiver">Any Verified Caregiver</option>
            <option value="Female Nurse Preferred">Female Nurse Preferred</option>
            <option value="Male Caretaker Preferred">Male Caretaker Preferred</option>
          </select>
          <select
            className="select"
            value={String(value.mobility ?? "Walking with Support")}
            onChange={(e) => onChange({ ...value, mobility: e.target.value })}
          >
            <option value="Independent">Independent</option>
            <option value="Walking with Support">Walking with Support</option>
            <option value="Bedridden / Wheelchair">Bedridden / Wheelchair</option>
          </select>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: 10, borderRadius: 10, background: "#faf5ff", border: "1px solid #e9d5ff", display: "grid", gap: 6 }}>
      <div style={{ fontSize: 12.5, fontWeight: 800, color: "#6b21a8" }}>🎪 Event Scale &amp; Deliverables</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
        <input
          className="input"
          type="number"
          min={10}
          placeholder="Expected Guests (e.g. 50)"
          value={String(value.guests ?? "50")}
          onChange={(e) => onChange({ ...value, guests: e.target.value })}
        />
        <input
          className="input"
          placeholder="Deliverables / Theme (e.g. Floral + Drone)"
          value={String(value.eventTheme ?? "")}
          onChange={(e) => onChange({ ...value, eventTheme: e.target.value })}
        />
      </div>
    </div>
  );
}
