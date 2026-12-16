import { useCallback, useEffect, useState } from "react";
import { View, Text, FlatList, TouchableOpacity, ActivityIndicator, StyleSheet } from "react-native";
import { api, getTokenSync } from "../api";
import { COLORS } from "../theme";

interface SubscriptionItem {
  id: string;
  status: string;
  addressText: string;
  plan: { title: string; cadence: string; price: number };
  provider?: { providerProfile?: { displayName: string } | null };
}

export function SubscriptionsScreen({ onRequireLogin }: { onRequireLogin: () => void }) {
  const [subs, setSubs] = useState<SubscriptionItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    if (!getTokenSync()) return;
    setLoading(true);
    try {
      const res = await api.get<{ subscriptions: SubscriptionItem[] }>("/bookings/subscriptions");
      setSubs(res.subscriptions ?? []);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!getTokenSync()) {
    return (
      <View style={styles.center}>
        <Text style={styles.empty}>Login to manage your recurring subscriptions.</Text>
        <TouchableOpacity style={styles.btn} onPress={onRequireLogin}>
          <Text style={styles.btnText}>Login</Text>
        </TouchableOpacity>
      </View>
    );
  }

  async function updateStatus(id: string, status: "ACTIVE" | "PAUSED" | "CANCELLED") {
    setMsg("");
    try {
      await api.post(`/bookings/subscriptions/${id}/status`, { status });
      setMsg(`✓ Subscription ${status.toLowerCase()}.`);
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>📅 My Subscriptions</Text>
      {Boolean(msg) && <Text style={styles.msg}>{msg}</Text>}
      {loading ? (
        <ActivityIndicator color={COLORS.primary} style={{ marginTop: 20 }} />
      ) : subs.length === 0 ? (
        <Text style={styles.empty}>No active subscriptions yet. Subscribe from any provider profile.</Text>
      ) : (
        <FlatList
          data={subs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ gap: 10, paddingBottom: 24 }}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.title}>{item.plan.title}</Text>
                <Text style={styles.badge}>{item.status}</Text>
              </View>
              <Text style={styles.meta}>
                {item.provider?.providerProfile?.displayName ?? "Provider"} · ₹{item.plan.price} / {item.plan.cadence}
              </Text>
              <Text style={styles.meta}>📍 {item.addressText}</Text>
              {item.status !== "CANCELLED" && (
                <View style={styles.actions}>
                  {item.status === "ACTIVE" ? (
                    <TouchableOpacity style={styles.outlineBtn} onPress={() => void updateStatus(item.id, "PAUSED")}>
                      <Text style={styles.outlineText}>⏸ Pause</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity style={styles.btnSmall} onPress={() => void updateStatus(item.id, "ACTIVE")}>
                      <Text style={styles.btnText}>▶ Resume</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={styles.dangerBtn} onPress={() => void updateStatus(item.id, "CANCELLED")}>
                    <Text style={styles.dangerText}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 14, gap: 10 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20, gap: 12 },
  heading: { fontSize: 18, fontWeight: "800", color: COLORS.ink },
  empty: { fontSize: 14, color: COLORS.muted, textAlign: "center" },
  msg: { fontSize: 13, color: COLORS.primary, fontWeight: "600" },
  card: { backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, padding: 12, gap: 6 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 15, fontWeight: "700", color: COLORS.ink },
  badge: { fontSize: 11, fontWeight: "700", color: COLORS.primary, backgroundColor: "#eff6ff", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  meta: { fontSize: 12.5, color: COLORS.muted },
  actions: { flexDirection: "row", gap: 8, marginTop: 4 },
  btn: { backgroundColor: COLORS.primary, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  btnSmall: { backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 12.5 },
  outlineBtn: { borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  outlineText: { color: COLORS.ink, fontWeight: "600", fontSize: 12.5 },
  dangerBtn: { borderWidth: 1, borderColor: "#fecaca", backgroundColor: "#fef2f2", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  dangerText: { color: "#b91c1c", fontWeight: "600", fontSize: 12.5 },
});
