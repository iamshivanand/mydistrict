import { useMemo } from "react";
import { View, Text, TouchableOpacity, TextInput, StyleSheet } from "react-native";
import {
  resolveServiceProfile,
  computeEstimatedTotal,
  type ServiceUiProfile,
} from "@mydistrict/shared-types";
import { COLORS } from "../theme";

interface Props {
  categoryName?: string | null;
  categorySlug?: string | null;
  basePrice?: number;
  values: Record<string, string | number | boolean>;
  onChange: (next: Record<string, string | number | boolean>) => void;
  compact?: boolean;
}

export function ServiceCustomizer({
  categoryName,
  categorySlug,
  basePrice = 0,
  values,
  onChange,
  compact = false,
}: Props) {
  const profile: ServiceUiProfile = useMemo(
    () => resolveServiceProfile(categorySlug, categoryName),
    [categorySlug, categoryName]
  );

  const estimate = useMemo(
    () => (basePrice > 0 ? computeEstimatedTotal(basePrice, profile, values) : 0),
    [basePrice, profile, values]
  );

  function setField(key: string, val: string | number | boolean) {
    onChange({ ...values, [key]: val });
  }

  return (
    <View style={[styles.box, compact && styles.boxCompact]}>
      <View style={styles.header}>
        <Text style={styles.title}>{profile.icon} {profile.estimatorLabel}</Text>
        {basePrice > 0 && <Text style={styles.est}>Est. ₹{estimate}</Text>}
      </View>
      <Text style={styles.subtitle}>{profile.tagline}</Text>

      {profile.fields.map((field) => {
        const current = values[field.key];
        if ((field.type === "chips" || field.type === "select") && field.options) {
          return (
            <View key={field.key} style={styles.fieldWrap}>
              <Text style={styles.label}>{field.label}</Text>
              <View style={styles.chipRow}>
                {field.options.map((opt) => {
                  const active = current === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setField(field.key, opt.value)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {opt.label}{opt.priceDelta ? ` (+₹${opt.priceDelta})` : ""}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          );
        }

        if (field.type === "toggle") {
          const active = Boolean(current);
          return (
            <TouchableOpacity
              key={field.key}
              style={[styles.toggleRow, active && styles.toggleRowActive]}
              onPress={() => setField(field.key, !active)}
            >
              <Text style={styles.label}>{field.label}</Text>
              <Text style={[styles.toggleBadge, active && styles.toggleBadgeActive]}>
                {active ? "YES" : "NO"}
              </Text>
            </TouchableOpacity>
          );
        }

        if (field.type === "counter") {
          const num = Number(current ?? field.min ?? 1);
          return (
            <View key={field.key} style={styles.stepperRow}>
              <Text style={styles.label}>{field.label}</Text>
              <View style={styles.stepperControls}>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setField(field.key, Math.max(field.min ?? 1, num - 1))}
                >
                  <Text style={styles.stepBtnText}>-</Text>
                </TouchableOpacity>
                <Text style={styles.stepVal}>{num}</Text>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => setField(field.key, Math.min(field.max ?? 10, num + 1))}
                >
                  <Text style={styles.stepBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        }

        return (
          <View key={field.key} style={styles.fieldWrap}>
            <Text style={styles.label}>{field.label}</Text>
            <TextInput
              style={styles.input}
              placeholder={field.placeholder ?? ""}
              value={String(current ?? "")}
              onChangeText={(t) => setField(field.key, t)}
            />
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: "#f8fafc",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    gap: 8,
  },
  boxCompact: { padding: 10 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 14, fontWeight: "700", color: COLORS.ink },
  est: { fontSize: 13, fontWeight: "800", color: COLORS.primary },
  subtitle: { fontSize: 12, color: COLORS.muted },
  fieldWrap: { gap: 4 },
  label: { fontSize: 12, fontWeight: "600", color: COLORS.ink },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#fff",
  },
  chipActive: { borderColor: COLORS.primary, backgroundColor: "#eff6ff" },
  chipText: { fontSize: 11.5, color: COLORS.ink },
  chipTextActive: { color: COLORS.primary, fontWeight: "700" },
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 6,
  },
  toggleRowActive: {},
  toggleBadge: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.muted,
    backgroundColor: "#e2e8f0",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  toggleBadgeActive: { color: "#fff", backgroundColor: COLORS.primary },
  stepperRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  stepperControls: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#e2e8f0",
    alignItems: "center",
    justifyContent: "center",
  },
  stepBtnText: { fontSize: 16, fontWeight: "700", color: COLORS.ink },
  stepVal: { fontSize: 14, fontWeight: "700", color: COLORS.ink, minWidth: 20, textAlign: "center" },
  input: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
  },
});
