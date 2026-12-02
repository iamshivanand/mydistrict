import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { api, District, ProviderSummary } from "../api";

interface Props {
  onSelectProvider: (provider: ProviderSummary) => void;
}

export function BrowseScreen({ onSelectProvider }: Props) {
  const [providers, setProviders] = useState<ProviderSummary[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [districtId, setDistrictId] = useState<string>("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadDistricts() {
    try {
      const d = await api.get<{ districts: District[] }>("/catalog/districts");
      setDistricts(d.districts ?? []);
    } catch {
      // Ignore catalog load error
    }
  }

  async function loadProviders() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (districtId) params.set("districtId", districtId);
      if (query.trim()) params.set("q", query.trim());
      const qs = params.toString();
      const d = await api.get<{ providers: ProviderSummary[] }>(`/providers${qs ? `?${qs}` : ""}`);
      setProviders(d.providers ?? []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDistricts();
  }, []);

  useEffect(() => {
    loadProviders();
  }, [districtId]);

  return (
    <View style={styles.container}>
      <View style={styles.heroCard}>
        <Text style={styles.heroTitle}>Find trusted pros nearby</Text>
        <Text style={styles.heroSub}>KYC-verified plumbers, electricians & home services</Text>
        <View style={styles.searchRow}>
          <TextInput
            style={styles.searchInput}
            placeholder="Search by provider name..."
            placeholderTextColor="#94a3b8"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={loadProviders}
            returnKeyType="search"
          />
          <TouchableOpacity style={styles.searchBtn} onPress={loadProviders}>
            <Text style={styles.searchBtnText}>Go</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
        <TouchableOpacity
          style={[styles.chip, districtId === "" && styles.chipActive]}
          onPress={() => setDistrictId("")}
        >
          <Text style={[styles.chipText, districtId === "" && styles.chipTextActive]}>All Districts</Text>
        </TouchableOpacity>
        {districts.map((d) => (
          <TouchableOpacity
            key={d.id}
            style={[styles.chip, districtId === d.id && styles.chipActive]}
            onPress={() => setDistrictId(d.id)}
          >
            <Text style={[styles.chipText, districtId === d.id && styles.chipTextActive]}>{d.name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading ? (
        <ActivityIndicator size="large" color="#2563eb" style={{ marginTop: 28 }} />
      ) : (
        <FlatList
          data={providers}
          keyExtractor={(item) => item.id}
          refreshing={loading}
          onRefresh={loadProviders}
          contentContainerStyle={{ paddingBottom: 20 }}
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Text style={styles.empty}>No approved providers found for this filter.</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.card} onPress={() => onSelectProvider(item)} activeOpacity={0.85}>
              <View style={styles.cardTop}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{item.displayName.slice(0, 1).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{item.displayName}</Text>
                  <Text style={styles.verifiedMeta}>
                    ✓ Verified{item.district ? ` · ${item.district.name}` : ""}
                  </Text>
                </View>
                <View style={styles.ratingPill}>
                  <Text style={styles.ratingText}>
                    ★ {item.avgRating?.toFixed?.(1) ?? "0.0"} ({item.totalReviews ?? 0})
                  </Text>
                </View>
              </View>

              {item.bio ? <Text style={styles.bio} numberOfLines={2}>{item.bio}</Text> : null}

              <View style={styles.servicesWrap}>
                {item.services.map((s) => (
                  <Text key={s.service.id} style={styles.serviceTag}>
                    {s.service.name} · ₹{s.price}
                  </Text>
                ))}
              </View>

              <View style={styles.cardFooter}>
                <Text style={styles.cta}>View Profile & Book →</Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 12 },
  heroCard: {
    backgroundColor: "#0f172a",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  heroTitle: { color: "#ffffff", fontSize: 19, fontWeight: "800", letterSpacing: -0.3 },
  heroSub: { color: "#cbd5e1", fontSize: 12, marginTop: 4, marginBottom: 12 },
  searchRow: { flexDirection: "row", gap: 8 },
  searchInput: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: "#0f172a",
  },
  searchBtn: {
    backgroundColor: "#2563eb",
    paddingHorizontal: 16,
    borderRadius: 10,
    justifyContent: "center",
  },
  searchBtnText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  chipRow: { maxHeight: 42, marginBottom: 10 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: "#e2e8f0",
    marginRight: 8,
    height: 36,
    justifyContent: "center",
  },
  chipActive: { backgroundColor: "#2563eb" },
  chipText: { fontSize: 13, color: "#334155", fontWeight: "600" },
  chipTextActive: { color: "#ffffff" },
  error: { color: "#dc2626", marginBottom: 8 },
  emptyCard: {
    backgroundColor: "#fff",
    padding: 28,
    borderRadius: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  empty: { textAlign: "center", color: "#64748b" },
  card: {
    backgroundColor: "#ffffff",
    padding: 15,
    borderRadius: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    elevation: 1,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#eff6ff",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: "#2563eb", fontWeight: "800", fontSize: 16 },
  cardTitle: { fontSize: 16, fontWeight: "700", color: "#0f172a" },
  verifiedMeta: { fontSize: 12, color: "#059669", fontWeight: "600", marginTop: 2 },
  ratingPill: {
    backgroundColor: "#fffbeb",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  ratingText: { fontSize: 12, fontWeight: "700", color: "#d97706" },
  bio: { fontSize: 13, color: "#475569", marginTop: 10, lineHeight: 18 },
  servicesWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  serviceTag: {
    fontSize: 12,
    fontWeight: "600",
    backgroundColor: "#eff6ff",
    color: "#1d4ed8",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  cardFooter: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#f1f5f9",
  },
  cta: { color: "#2563eb", fontWeight: "700", fontSize: 13 },
});
