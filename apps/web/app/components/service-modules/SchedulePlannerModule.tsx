"use client";

export interface SchedulePlannerValue {
  days?: string[];
  shift?: string;
  isTrial?: boolean;
  endDate?: string;
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SHIFTS = ["Morning (7–10 AM)", "Lunch (12–2 PM)", "Evening (5–8 PM)", "Full Day (12h)"];

export function SchedulePlannerModule({
  mode = "recurring",
  value,
  onChange,
  accent = "#2563eb",
}: {
  mode?: "recurring" | "multi_day";
  value: SchedulePlannerValue;
  onChange: (next: SchedulePlannerValue) => void;
  accent?: string;
}) {
  const days = value.days ?? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function toggleDay(d: string) {
    const next = days.includes(d) ? days.filter((x) => x !== d) : [...days, d];
    onChange({ ...value, days: next });
  }

  return (
    <div style={{ padding: 10, borderRadius: 10, background: "#ffffff", border: "1px solid #e2e8f0", display: "grid", gap: 8 }}>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: "#0f172a" }}>
        📅 {mode === "multi_day" ? "Event Schedule & Duration" : "Preferred Days & Shift"}
      </div>

      {mode === "recurring" ? (
        <>
          <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
            {DAYS.map((d) => {
              const active = days.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggleDay(d)}
                  style={{
                    padding: "4px 9px",
                    borderRadius: 6,
                    fontSize: 11.5,
                    fontWeight: 700,
                    cursor: "pointer",
                    border: active ? `1px solid ${accent}` : "1px solid #cbd5e1",
                    background: active ? accent : "#f8fafc",
                    color: active ? "#fff" : "#334155",
                  }}
                >
                  {d}
                </button>
              );
            })}
          </div>
          <select
            className="select"
            value={value.shift ?? SHIFTS[0]}
            onChange={(e) => onChange({ ...value, shift: e.target.value })}
          >
            {SHIFTS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
            <input
              type="checkbox"
              checked={Boolean(value.isTrial)}
              onChange={(e) => onChange({ ...value, isTrial: e.target.checked })}
            />
            Request 1-day Trial / Demo Session first
          </label>
        </>
      ) : (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <label style={{ fontSize: 12, color: "#475569" }}>
            Event End Date (if multi-day):
            <input
              type="date"
              className="input"
              style={{ marginTop: 4 }}
              value={value.endDate ?? ""}
              onChange={(e) => onChange({ ...value, endDate: e.target.value })}
            />
          </label>
        </div>
      )}
    </div>
  );
}
