"use client";
import type { RouteModuleConfig } from "@mydistrict/shared-types";

export interface RouteAccessValue {
  dropAddress?: string;
  pickupFloor?: string;
  pickupLift?: boolean;
  dropFloor?: string;
  dropLift?: boolean;
  approxKm?: string;
  vehicleClass?: string;
}

export function RouteAccessModule({
  config,
  value,
  onChange,
  itemCount = 0,
}: {
  config?: RouteModuleConfig;
  value: RouteAccessValue;
  onChange: (next: RouteAccessValue) => void;
  itemCount?: number;
}) {
  const recommendedVehicle =
    itemCount >= 8 ? "14ft Eicher / Large Pickup" : itemCount >= 3 ? "Tata Ace (Chota Hathi)" : "Auto / E-Rickshaw";

  return (
    <div style={{ padding: 10, borderRadius: 10, background: "#ffffff", border: "1px solid #e2e8f0", display: "grid", gap: 8 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#0f172a" }}>🚚 Pickup → Drop Route &amp; Access</div>
        {config?.showVehicleRec && (
          <span className="pill pill-blue" style={{ fontSize: 11 }}>
            Suggested: {value.vehicleClass || recommendedVehicle}
          </span>
        )}
      </div>

      <input
        className="input"
        placeholder="Drop / Destination Address *"
        value={value.dropAddress ?? ""}
        onChange={(e) => onChange({ ...value, dropAddress: e.target.value })}
      />

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input
          className="input"
          style={{ width: 140 }}
          placeholder="Approx Distance (km)"
          value={value.approxKm ?? ""}
          onChange={(e) => onChange({ ...value, approxKm: e.target.value })}
        />
        {config?.showVehicleRec && config.vehicleOptions && (
          <select
            className="select"
            style={{ flex: 1 }}
            value={value.vehicleClass ?? ""}
            onChange={(e) => onChange({ ...value, vehicleClass: e.target.value })}
          >
            <option value="">Auto-Recommend ({recommendedVehicle})</option>
            {config.vehicleOptions.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
        )}
      </div>

      {config?.showFloors && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, fontSize: 12 }}>
          <div style={{ background: "#f8fafc", padding: 8, borderRadius: 8 }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Pickup Floor</div>
            <input
              className="input"
              placeholder="e.g. 2nd Floor"
              value={value.pickupFloor ?? ""}
              onChange={(e) => onChange({ ...value, pickupFloor: e.target.value })}
            />
            <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
              <input
                type="checkbox"
                checked={Boolean(value.pickupLift)}
                onChange={(e) => onChange({ ...value, pickupLift: e.target.checked })}
              />
              Lift available
            </label>
          </div>
          <div style={{ background: "#f8fafc", padding: 8, borderRadius: 8 }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Drop Floor</div>
            <input
              className="input"
              placeholder="e.g. Ground / 1st"
              value={value.dropFloor ?? ""}
              onChange={(e) => onChange({ ...value, dropFloor: e.target.value })}
            />
            <label style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
              <input
                type="checkbox"
                checked={Boolean(value.dropLift)}
                onChange={(e) => onChange({ ...value, dropLift: e.target.checked })}
              />
              Lift available
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
