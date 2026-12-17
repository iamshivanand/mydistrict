import { useMemo, useState } from "react";
import { View, Text, TouchableOpacity, TextInput, StyleSheet } from "react-native";
import {
  resolveServiceProfile,
  resolveServiceBlueprint,
  computeEstimatedTotal,
  computeMatrixSubtotal,
  type ServiceUiProfile,
} from "@mydistrict/shared-types";
import { COLORS } from "../theme";
import {
  MobilePartsRateSheet,
  MobileScopeMatrix,
  MobileRouteAccess,
  MobileSchedulePlanner,
  MobileResponsibilityChecklist,
  MobileServiceOverlay,
} from "./service-modules/MobileModules";

interface Props {
  categoryName?: string | null;
  categorySlug?: string | null;
  categoryUiConfig?: Record<string, unknown> | null;
  basePrice?: number;
  values: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  compact?: boolean;
  categorized?: boolean;
}

function toScalars(v: Record<string, unknown>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, val] of Object.entries(v)) {
    if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") out[k] = val;
  }
  return out;
}

export function ServiceCustomizer({
  categoryName,
  categorySlug,
  categoryUiConfig,
  basePrice = 0,
  values,
  onChange,
  compact = false,
  categorized = false,
}: Props) {
  const [openDrawer, setOpenDrawer] = useState<Record<string, boolean>>({});
  const toggleDrawer = (key: string) => setOpenDrawer((d) => ({ ...d, [key]: !d[key] }));
  const profile: ServiceUiProfile = useMemo(
    () => resolveServiceProfile(categorySlug, categoryName),
    [categorySlug, categoryName]
  );

  const blueprint = useMemo(
    () => resolveServiceBlueprint(categorySlug, categoryName, categoryUiConfig),
    [categorySlug, categoryName, categoryUiConfig]
  );

  const scopeMatrix = (values.scopeMatrix as Record<string, number> | undefined) ?? {};
  const estimate = useMemo(
    () =>
      basePrice > 0
        ? computeEstimatedTotal(basePrice, profile, toScalars(values)) + computeMatrixSubtotal(blueprint, scopeMatrix)
        : 0,
    [basePrice, profile, blueprint, values, scopeMatrix]
  );

  function setField(key: string, val: unknown) {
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
        if (field.type === "multi_chips" && field.options) {
          const selected = String(current ?? "").split(",").map((x) => x.trim()).filter(Boolean);
          return (
            <View key={field.key} style={styles.fieldWrap}>
              <Text style={styles.label}>{field.label}</Text>
              <View style={styles.chipRow}>
                {field.options.map((opt) => {
                  const active = selected.includes(opt.value);
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => {
                        const next = active ? selected.filter((x) => x !== opt.value) : [...selected, opt.value];
                        setField(field.key, next.join(", "));
                      }}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {active ? "✓ " : ""}{opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          );
        }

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

      {!compact && (
        <View style={{ gap: 8, marginTop: 4 }}>
          {blueprint.modules.partsRateSheet && (
            categorized ? (
              <View style={styles.drawer}>
                <TouchableOpacity style={styles.drawerBtn} onPress={() => toggleDrawer("parts")}>
                  <Text style={styles.drawerTitle}>🔧 Symptoms &amp; Parts Rate Guide</Text>
                  <Text style={styles.drawerMeta}>
                    {((values.symptoms as string[] | undefined)?.length ?? 0) > 0
                      ? `${(values.symptoms as string[]).length} selected · `
                      : ""}
                    {openDrawer.parts ? "▲" : "▼"}
                  </Text>
                </TouchableOpacity>
                {openDrawer.parts && (
                  <View style={styles.drawerBody}>
                    <MobilePartsRateSheet
                      symptoms={blueprint.symptoms}
                      partsRates={blueprint.partsRates}
                      selectedSymptoms={(values.symptoms as string[] | undefined) ?? []}
                      onSymptomsChange={(symptoms) => setField("symptoms", symptoms)}
                    />
                  </View>
                )}
              </View>
            ) : (
              <MobilePartsRateSheet
                symptoms={blueprint.symptoms}
                partsRates={blueprint.partsRates}
                selectedSymptoms={(values.symptoms as string[] | undefined) ?? []}
                onSymptomsChange={(symptoms) => setField("symptoms", symptoms)}
              />
            )
          )}
          {blueprint.modules.scopeMatrix && (
            categorized ? (
              <View style={styles.drawer}>
                <TouchableOpacity style={styles.drawerBtn} onPress={() => toggleDrawer("scope")}>
                  <Text style={styles.drawerTitle}>📐 {blueprint.scopeMatrixTitle || "Room / Item Scope"}</Text>
                  <Text style={styles.drawerMeta}>
                    {computeMatrixSubtotal(blueprint, scopeMatrix) > 0
                      ? `+₹${computeMatrixSubtotal(blueprint, scopeMatrix)} · `
                      : ""}
                    {openDrawer.scope ? "▲" : "▼"}
                  </Text>
                </TouchableOpacity>
                {openDrawer.scope && (
                  <View style={styles.drawerBody}>
                    <MobileScopeMatrix
                      title={blueprint.scopeMatrixTitle}
                      items={blueprint.scopeMatrixItems}
                      values={scopeMatrix}
                      onChange={(nextMatrix) => setField("scopeMatrix", nextMatrix)}
                    />
                  </View>
                )}
              </View>
            ) : (
              <MobileScopeMatrix
                title={blueprint.scopeMatrixTitle}
                items={blueprint.scopeMatrixItems}
                values={scopeMatrix}
                onChange={(nextMatrix) => setField("scopeMatrix", nextMatrix)}
              />
            )
          )}
          {(blueprint.modules.routeAccess || blueprint.modules.schedulePlanner || blueprint.overlay !== "none") && (
            categorized ? (
              <View style={styles.drawer}>
                <TouchableOpacity style={styles.drawerBtn} onPress={() => toggleDrawer("extras")}>
                  <Text style={styles.drawerTitle}>🚚 Access, Schedule &amp; Specifics</Text>
                  <Text style={styles.drawerMeta}>{openDrawer.extras ? "▲" : "▼"}</Text>
                </TouchableOpacity>
                {openDrawer.extras && (
                  <View style={styles.drawerBody}>
                    {blueprint.modules.routeAccess && (
                      <MobileRouteAccess
                        config={blueprint.routeConfig}
                        value={(values.route as Record<string, unknown> | undefined) ?? {}}
                        onChange={(route) => setField("route", route)}
                        itemCount={Object.values(scopeMatrix).reduce((s, n) => s + (Number(n) || 0), 0)}
                      />
                    )}
                    {blueprint.modules.schedulePlanner && (
                      <MobileSchedulePlanner
                        mode={blueprint.scheduleMode}
                        value={(values.schedule as Record<string, unknown> | undefined) ?? {}}
                        onChange={(schedule) => setField("schedule", schedule)}
                      />
                    )}
                    <MobileServiceOverlay
                      overlay={blueprint.overlay}
                      value={values}
                      onChange={(next) => onChange(next)}
                    />
                  </View>
                )}
              </View>
            ) : (
              <>
                {blueprint.modules.routeAccess && (
                  <MobileRouteAccess
                    config={blueprint.routeConfig}
                    value={(values.route as Record<string, unknown> | undefined) ?? {}}
                    onChange={(route) => setField("route", route)}
                    itemCount={Object.values(scopeMatrix).reduce((s, n) => s + (Number(n) || 0), 0)}
                  />
                )}
                {blueprint.modules.schedulePlanner && (
                  <MobileSchedulePlanner
                    mode={blueprint.scheduleMode}
                    value={(values.schedule as Record<string, unknown> | undefined) ?? {}}
                    onChange={(schedule) => setField("schedule", schedule)}
                  />
                )}
                <MobileServiceOverlay
                  overlay={blueprint.overlay}
                  value={values}
                  onChange={(next) => onChange(next)}
                />
              </>
            )
          )}
          {blueprint.modules.responsibilityChecklist && (
            categorized ? (
              <View style={styles.drawer}>
                <TouchableOpacity style={styles.drawerBtn} onPress={() => toggleDrawer("prep")}>
                  <Text style={styles.drawerTitle}>📋 What Pro Brings &amp; Prep Checklist</Text>
                  <Text style={styles.drawerMeta}>{openDrawer.prep ? "▲" : "▼"}</Text>
                </TouchableOpacity>
                {openDrawer.prep && (
                  <View style={styles.drawerBody}>
                    <MobileResponsibilityChecklist
                      providerBrings={blueprint.providerBrings}
                      customerArranges={blueprint.customerArranges}
                    />
                  </View>
                )}
              </View>
            ) : (
              <MobileResponsibilityChecklist
                providerBrings={blueprint.providerBrings}
                customerArranges={blueprint.customerArranges}
              />
            )
          )}
        </View>
      )}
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
  drawer: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    overflow: "hidden",
  },
  drawerBtn: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  drawerTitle: { fontSize: 12.5, fontWeight: "700", color: COLORS.ink, flex: 1 },
  drawerMeta: { fontSize: 11.5, fontWeight: "700", color: COLORS.primary, marginLeft: 8 },
  drawerBody: { paddingHorizontal: 10, paddingBottom: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
});
