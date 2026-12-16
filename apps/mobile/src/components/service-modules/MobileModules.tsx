import { useState } from "react";
import { View, Text, TouchableOpacity, TextInput, StyleSheet } from "react-native";
import type {
  PartsRateItem,
  RouteModuleConfig,
  ScopeMatrixItem,
  ServiceOverlayKey,
} from "@mydistrict/shared-types";
import { COLORS } from "../../theme";

export function MobilePartsRateSheet({
  symptoms,
  partsRates,
  selectedSymptoms,
  onSymptomsChange,
}: {
  symptoms: string[];
  partsRates: PartsRateItem[];
  selectedSymptoms: string[];
  onSymptomsChange: (next: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  if (symptoms.length === 0 && partsRates.length === 0) return null;

  return (
    <View style={s.box}>
      {symptoms.length > 0 && (
        <View style={{ gap: 6 }}>
          <Text style={s.title}>🩺 What issue are you facing?</Text>
          <View style={s.wrap}>
            {symptoms.map((sym) => {
              const active = selectedSymptoms.includes(sym);
              return (
                <TouchableOpacity
                  key={sym}
                  style={[s.chip, active && s.chipActive]}
                  onPress={() =>
                    onSymptomsChange(
                      active ? selectedSymptoms.filter((x) => x !== sym) : [...selectedSymptoms, sym]
                    )
                  }
                >
                  <Text style={[s.chipText, active && s.chipTextActive]}>
                    {active ? "✓ " : ""}{sym}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      )}
      {partsRates.length > 0 && (
        <View style={{ gap: 4 }}>
          <TouchableOpacity onPress={() => setOpen((v) => !v)}>
            <Text style={s.link}>
              {open ? "▾ Hide Standard Spare Parts Rates" : "▸ View Standard Spare Parts Rate Card"}
            </Text>
          </TouchableOpacity>
          {open && (
            <View style={s.rateBox}>
              {partsRates.map((p) => (
                <View key={p.name} style={s.rowBetween}>
                  <Text style={s.rateName}>{p.name}</Text>
                  <Text style={s.rateVal}>
                    {p.minPrice === p.maxPrice ? `₹${p.minPrice}` : `₹${p.minPrice}–₹${p.maxPrice}`}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

export function MobileScopeMatrix({
  title = "Select Scope / Items",
  items,
  values,
  onChange,
}: {
  title?: string;
  items: ScopeMatrixItem[];
  values: Record<string, number>;
  onChange: (next: Record<string, number>) => void;
}) {
  if (items.length === 0) return null;
  const subtotal = items.reduce((sum, it) => sum + Math.max(0, values[it.key] ?? 0) * it.unitPrice, 0);

  return (
    <View style={s.box}>
      <View style={s.rowBetween}>
        <Text style={s.title}>📐 {title}</Text>
        {subtotal > 0 && <Text style={s.link}>+₹{subtotal}</Text>}
      </View>
      {items.map((it) => {
        const qty = Math.max(0, Number(values[it.key] ?? 0) || 0);
        return (
          <View key={it.key} style={[s.matrixRow, qty > 0 && s.matrixRowActive]}>
            <Text style={s.rateName}>
              {it.icon} {it.label} {it.unitPrice > 0 ? `(₹${it.unitPrice})` : ""}
            </Text>
            <View style={s.counterRow}>
              <TouchableOpacity
                style={s.stepBtn}
                onPress={() => onChange({ ...values, [it.key]: Math.max(0, qty - 1) })}
              >
                <Text style={s.stepText}>−</Text>
              </TouchableOpacity>
              <Text style={s.stepVal}>{qty}</Text>
              <TouchableOpacity
                style={s.stepBtn}
                onPress={() => onChange({ ...values, [it.key]: Math.min(it.max ?? 20, qty + 1) })}
              >
                <Text style={s.stepText}>+</Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function MobileRouteAccess({
  config,
  value,
  onChange,
  itemCount = 0,
}: {
  config?: RouteModuleConfig;
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  itemCount?: number;
}) {
  const recommended =
    itemCount >= 8 ? "14ft Eicher" : itemCount >= 3 ? "Tata Ace (Chota Hathi)" : "Auto / E-Rickshaw";
  return (
    <View style={s.box}>
      <View style={s.rowBetween}>
        <Text style={s.title}>🚚 Pickup → Drop Route</Text>
        {config?.showVehicleRec && <Text style={s.badge}>Suggested: {recommended}</Text>}
      </View>
      <TextInput
        style={s.input}
        placeholder="Drop / Destination Address *"
        value={String(value.dropAddress ?? "")}
        onChangeText={(t) => onChange({ ...value, dropAddress: t })}
      />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TextInput
          style={[s.input, { flex: 1 }]}
          placeholder="Approx KM"
          value={String(value.approxKm ?? "")}
          onChangeText={(t) => onChange({ ...value, approxKm: t })}
        />
        {config?.showFloors && (
          <TextInput
            style={[s.input, { flex: 1 }]}
            placeholder="Pickup / Drop Floor"
            value={String(value.pickupFloor ?? "")}
            onChangeText={(t) => onChange({ ...value, pickupFloor: t })}
          />
        )}
      </View>
    </View>
  );
}

export function MobileSchedulePlanner({
  mode = "recurring",
  value,
  onChange,
}: {
  mode?: "recurring" | "multi_day";
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
}) {
  const days = (value.days as string[] | undefined) ?? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return (
    <View style={s.box}>
      <Text style={s.title}>📅 {mode === "multi_day" ? "Event Duration" : "Preferred Days & Trial"}</Text>
      {mode === "recurring" ? (
        <>
          <View style={s.wrap}>
            {DAYS.map((d) => {
              const active = days.includes(d);
              return (
                <TouchableOpacity
                  key={d}
                  style={[s.chip, active && s.chipActive]}
                  onPress={() =>
                    onChange({
                      ...value,
                      days: active ? days.filter((x) => x !== d) : [...days, d],
                    })
                  }
                >
                  <Text style={[s.chipText, active && s.chipTextActive]}>{d}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TouchableOpacity
            style={s.rowBetween}
            onPress={() => onChange({ ...value, isTrial: !value.isTrial })}
          >
            <Text style={s.rateName}>Request 1-day Trial / Demo first</Text>
            <Text style={s.badge}>{value.isTrial ? "YES" : "NO"}</Text>
          </TouchableOpacity>
        </>
      ) : (
        <TextInput
          style={s.input}
          placeholder="End Date (YYYY-MM-DD, optional)"
          value={String(value.endDate ?? "")}
          onChangeText={(t) => onChange({ ...value, endDate: t })}
        />
      )}
    </View>
  );
}

export function MobileResponsibilityChecklist({
  providerBrings,
  customerArranges,
}: {
  providerBrings: string[];
  customerArranges: string[];
}) {
  if (providerBrings.length === 0 && customerArranges.length === 0) return null;
  return (
    <View style={[s.box, { backgroundColor: "#f0fdf4", borderColor: "#bbf7d0" }]}>
      <Text style={[s.title, { color: "#166534" }]}>🧰 Provider Brings</Text>
      {providerBrings.map((it) => (
        <Text key={it} style={s.listItem}>• {it}</Text>
      ))}
      <Text style={[s.title, { color: "#92400e", marginTop: 4 }]}>🏡 You Arrange</Text>
      {customerArranges.map((it) => (
        <Text key={it} style={s.listItem}>• {it}</Text>
      ))}
    </View>
  );
}

export function MobileServiceOverlay({
  overlay,
  value,
  onChange,
}: {
  overlay: ServiceOverlayKey;
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
}) {
  if (overlay === "none") return null;

  if (overlay === "tiffin_menu") {
    return (
      <View style={[s.box, { backgroundColor: "#fffbeb", borderColor: "#fde68a" }]}>
        <Text style={s.title}>🍱 Dietary &amp; Weekly Menu</Text>
        <View style={s.wrap}>
          {["Pure Veg", "Jain (No Onion/Garlic)", "Mild Spice"].map((opt) => {
            const active = value.dietary === opt;
            return (
              <TouchableOpacity
                key={opt}
                style={[s.chip, active && s.chipActive]}
                onPress={() => onChange({ ...value, dietary: opt })}
              >
                <Text style={[s.chipText, active && s.chipTextActive]}>{opt}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <Text style={s.listItem}>Mon–Sun rotation: Dal, Sabzi, 4 Roti, Rice &amp; Sunday Special Thali.</Text>
      </View>
    );
  }

  if (overlay === "tailoring_measurements") {
    const meas = (value.measurements as Record<string, string> | undefined) ?? {};
    return (
      <View style={[s.box, { backgroundColor: "#fdf2f8", borderColor: "#fbcfe8" }]}>
        <Text style={s.title}>🧵 Measurement Card (Inches)</Text>
        <View style={{ flexDirection: "row", gap: 6 }}>
          <TextInput
            style={[s.input, { flex: 1 }]}
            placeholder="Chest/Bust"
            value={meas.chestBust ?? ""}
            onChangeText={(t) => onChange({ ...value, measurements: { ...meas, chestBust: t } })}
          />
          <TextInput
            style={[s.input, { flex: 1 }]}
            placeholder="Waist"
            value={meas.waist ?? ""}
            onChangeText={(t) => onChange({ ...value, measurements: { ...meas, waist: t } })}
          />
          <TextInput
            style={[s.input, { flex: 1 }]}
            placeholder="Length"
            value={meas.length ?? ""}
            onChangeText={(t) => onChange({ ...value, measurements: { ...meas, length: t } })}
          />
        </View>
      </View>
    );
  }

  if (overlay === "puja_samagri") {
    return (
      <View style={[s.box, { backgroundColor: "#fffbeb", borderColor: "#fde68a" }]}>
        <Text style={s.title}>🪔 Puja Samagri &amp; Muhurat</Text>
        <View style={s.wrap}>
          {["Pandit Brings Samagri", "Customer Arranges"].map((opt) => {
            const active = (value.samagriBy ?? "Pandit Brings Samagri") === opt;
            return (
              <TouchableOpacity
                key={opt}
                style={[s.chip, active && s.chipActive]}
                onPress={() => onChange({ ...value, samagriBy: opt })}
              >
                <Text style={[s.chipText, active && s.chipTextActive]}>{opt}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <TextInput
          style={s.input}
          placeholder="Gotra / Sankalp / Muhurat note"
          value={String(value.muhuratNote ?? "")}
          onChangeText={(t) => onChange({ ...value, muhuratNote: t })}
        />
      </View>
    );
  }

  if (overlay === "tuition_profile") {
    return (
      <View style={[s.box, { backgroundColor: "#f0f9ff", borderColor: "#bae6fd" }]}>
        <Text style={s.title}>📚 Student Level &amp; Subjects</Text>
        <TextInput
          style={s.input}
          placeholder="e.g. Class 10 CBSE — Maths & Science"
          value={String(value.studentLevel ?? "")}
          onChangeText={(t) => onChange({ ...value, studentLevel: t })}
        />
      </View>
    );
  }

  if (overlay === "nursing_brief") {
    return (
      <View style={[s.box, { backgroundColor: "#f0fdf4", borderColor: "#bbf7d0" }]}>
        <Text style={s.title}>🩺 Patient &amp; Caregiver Preference</Text>
        <View style={s.wrap}>
          {["Any Caregiver", "Female Nurse", "Male Caretaker"].map((opt) => {
            const active = value.caregiverPref === opt;
            return (
              <TouchableOpacity
                key={opt}
                style={[s.chip, active && s.chipActive]}
                onPress={() => onChange({ ...value, caregiverPref: opt })}
              >
                <Text style={[s.chipText, active && s.chipTextActive]}>{opt}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <View style={[s.box, { backgroundColor: "#faf5ff", borderColor: "#e9d5ff" }]}>
      <Text style={s.title}>🎪 Event Scale &amp; Deliverables</Text>
      <TextInput
        style={s.input}
        placeholder="Expected Guests & Deliverables (e.g. 80 guests)"
        value={String(value.guests ?? "")}
        onChangeText={(t) => onChange({ ...value, guests: t })}
      />
    </View>
  );
}

const s = StyleSheet.create({
  box: { backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, padding: 10, gap: 6 },
  title: { fontSize: 12.5, fontWeight: "700", color: COLORS.ink },
  link: { fontSize: 12, fontWeight: "700", color: COLORS.primary },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: "#f8fafc" },
  chipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primary },
  chipText: { fontSize: 11.5, color: COLORS.ink },
  chipTextActive: { color: "#fff", fontWeight: "700" },
  rateBox: { backgroundColor: "#f8fafc", padding: 8, borderRadius: 8, gap: 4 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 6 },
  rateName: { fontSize: 12, color: COLORS.ink, flex: 1 },
  rateVal: { fontSize: 12, fontWeight: "700", color: COLORS.ink },
  matrixRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 6, borderRadius: 8, backgroundColor: "#f8fafc" },
  matrixRowActive: { backgroundColor: "#eff6ff", borderWidth: 1, borderColor: COLORS.primary },
  counterRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepBtn: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#e2e8f0", alignItems: "center", justifyContent: "center" },
  stepText: { fontSize: 15, fontWeight: "700", color: COLORS.ink },
  stepVal: { fontSize: 13, fontWeight: "700", color: COLORS.ink, minWidth: 16, textAlign: "center" },
  badge: { fontSize: 11, fontWeight: "700", color: COLORS.primary, backgroundColor: "#eff6ff", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  input: { backgroundColor: "#fff", borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, fontSize: 12.5 },
  listItem: { fontSize: 11.5, color: COLORS.ink2 },
});
