import { useCallback, useEffect, useState } from "react";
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
import { api, District, getTokenSync, ProviderSummary } from "../api";
import { SUPER_CATEGORIES, resolveSuperCategoryId } from "@mydistrict/shared-types";
import {
  getCached,
  getPreferredDistrictId,
  getPreferredLocation,
  setCached,
  setPreferredDistrictId,
  setPreferredLocation,
  type SavedPinLocation,
} from "../cache";
import { LocationPickerModal } from "../components/LocationPickerModal";
import { COLORS, TONES } from "../theme";

interface Props {
  onSelectProvider: (provider: ProviderSummary) => void;
}

interface CategoryChip {
  id: string;
  name: string;
  slug?: string;
  icon?: string | null;
}

interface PaginationMeta {
  page: number;
  hasMore: boolean;
}

export function BrowseScreen({ onSelectProvider }: Props) {
  const [providers, setProviders] = useState<ProviderSummary[]>([]);
  const [districts, setDistricts] = useState<(District & { slug?: string })[]>([]);
  const [categories, setCategories] = useState<CategoryChip[]>([]);
  const [catPage, setCatPage] = useState(1);
  const [catHasMore, setCatHasMore] = useState(false);
  const [catLoadingMore, setCatLoadingMore] = useState(false);
  const [districtId, setDistrictId] = useState<string>("");
  const [superCatId, setSuperCatId] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>("");
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [sortBy, setSortBy] = useState<"rating" | "price_asc" | "price_desc" | "reviews">("rating");
  const [savedOnly, setSavedOnly] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<Record<string, boolean>>({});
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [readyDistrict, setReadyDistrict] = useState(false);
  const [error, setError] = useState("");
  const [userLocation, setUserLocation] = useState<SavedPinLocation | null>(null);
  const [locModalOpen, setLocModalOpen] = useState(false);

  async function loadCatalog() {
    const cachedD = getCached<(District & { slug?: string })[]>("catalog:districts");
    if (cachedD) setDistricts(cachedD);
    const cachedC = getCached<{ categories: CategoryChip[]; pagination?: PaginationMeta }>("catalog:categories:p1");
    if (cachedC) {
      setCategories(cachedC.categories ?? []);
      setCatPage(cachedC.pagination?.page ?? 1);
      setCatHasMore(Boolean(cachedC.pagination?.hasMore));
    }

    try {
      const [dRes, cRes, savedId] = await Promise.all([
        api.get<{ districts: (District & { slug?: string })[] }>("/catalog/districts"),
        api.get<{ categories: CategoryChip[]; pagination?: PaginationMeta }>("/catalog/categories?page=1&limit=60"),
        getPreferredDistrictId(),
      ]);
      const dRows = dRes.districts ?? [];
      setDistricts(dRows);
      setCached("catalog:districts", dRows, 300_000);
      setCategories(cRes.categories ?? []);
      setCatPage(cRes.pagination?.page ?? 1);
      setCatHasMore(Boolean(cRes.pagination?.hasMore));
      setCached("catalog:categories:p1", cRes, 300_000);

      if (savedId && dRows.some((x) => x.id === savedId)) {
        setDistrictId(savedId);
      } else {
        const bareilly = dRows.find((x) => x.slug === "bareilly" || x.name.toLowerCase() === "bareilly");
        if (bareilly) {
          setDistrictId(bareilly.id);
          setPreferredDistrictId(bareilly.id);
        }
      }
    } catch {
      // ignore catalog load error
    } finally {
      setReadyDistrict(true);
    }
  }

  async function loadMoreCategories() {
    if (catLoadingMore || !catHasMore) return;
    setCatLoadingMore(true);
    try {
      const nextPage = catPage + 1;
      const cRes = await api.get<{ categories: CategoryChip[]; pagination?: PaginationMeta }>(
        `/catalog/categories?page=${nextPage}&limit=12`
      );
      const nextRows = cRes.categories ?? [];
      setCategories((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...nextRows.filter((x) => !seen.has(x.id))];
      });
      setCatPage(cRes.pagination?.page ?? nextPage);
      setCatHasMore(Boolean(cRes.pagination?.hasMore));
    } catch {
      // ignore transient category pagination error
    } finally {
      setCatLoadingMore(false);
    }
  }

  const buildQs = useCallback(
    (targetPage: number) => {
      const params = new URLSearchParams();
      if (districtId) params.set("districtId", districtId);
      if (categoryId) params.set("categoryId", categoryId);
      if (urgentOnly) params.set("urgent", "true");
      if (sortBy) params.set("sort", sortBy);
      if (query.trim()) params.set("q", query.trim());
      params.set("page", String(targetPage));
      params.set("limit", "12");
      return params.toString();
    },
    [districtId, categoryId, urgentOnly, sortBy, query]
  );

  async function loadProviders() {
    if (!readyDistrict) return;
    const qs = buildQs(1);
    const cached = getCached<{ providers: ProviderSummary[]; pagination?: PaginationMeta }>(`providers:${qs}`);
    if (cached) {
      setProviders(cached.providers ?? []);
      setHasMore(Boolean(cached.pagination?.hasMore));
      setPage(1);
    } else {
      setLoading(true);
    }
    setError("");
    try {
      const d = await api.get<{ providers: ProviderSummary[]; pagination?: PaginationMeta }>(`/providers?${qs}`);
      setProviders(d.providers ?? []);
      setHasMore(Boolean(d.pagination?.hasMore));
      setPage(1);
      setCached(`providers:${qs}`, d, 60_000);
    } catch (e) {
      if (!cached) setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const qs = buildQs(nextPage);
      const d = await api.get<{ providers: ProviderSummary[]; pagination?: PaginationMeta }>(`/providers?${qs}`);
      setProviders((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...(d.providers ?? []).filter((x) => !seen.has(x.id))];
      });
      setPage(nextPage);
      setHasMore(Boolean(d.pagination?.hasMore));
    } catch {
      // ignore
    } finally {
      setLoadingMore(false);
    }
  }

  useEffect(() => {
    loadCatalog();
    void getPreferredLocation().then((loc) => {
      if (loc) setUserLocation(loc);
    });
    if (getTokenSync()) {
      api
        .get<{ favorites: { providerId: string }[] }>("/providers/favorites/mine")
        .then((res) => {
          const map: Record<string, boolean> = {};
          (res.favorites ?? []).forEach((f) => {
            map[f.providerId] = true;
          });
          setFavoriteIds(map);
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    loadProviders();
  }, [readyDistrict, districtId, categoryId, urgentOnly, sortBy]);

  async function toggleFavorite(providerId: string) {
    if (!getTokenSync()) return;
    const prev = Boolean(favoriteIds[providerId]);
    setFavoriteIds((m) => ({ ...m, [providerId]: !prev }));
    try {
      await api.post(`/providers/${providerId}/favorite`, {});
    } catch {
      setFavoriteIds((m) => ({ ...m, [providerId]: prev }));
    }
  }

  const headerContent = (
    <View>
      <View style={styles.heroCard}>
        <TouchableOpacity
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: "#ffffff",
            borderWidth: 1,
            borderColor: COLORS.primaryBorder,
            borderRadius: 12,
            paddingHorizontal: 12,
            paddingVertical: 9,
            marginBottom: 12,
          }}
          onPress={() => setLocModalOpen(true)}
        >
          <Text style={{ color: COLORS.ink, fontSize: 12.5, fontWeight: "700", flex: 1 }} numberOfLines={1}>
            📍 {userLocation ? userLocation.addressText : "Bareilly · Tap to set GPS / Map Pin"}
          </Text>
          <Text style={{ color: COLORS.primary, fontSize: 12, fontWeight: "800", marginLeft: 8 }}>Change</Text>
        </TouchableOpacity>
        <Text style={styles.heroTitle}>Find trusted pros nearby</Text>
        <Text style={styles.heroSub}>ID-verified technicians &amp; local shops with 7-day warranty</Text>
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
          style={[styles.chip, urgentOnly && styles.chipActive]}
          onPress={() => setUrgentOnly((v) => !v)}
        >
          <Text style={[styles.chipText, urgentOnly && styles.chipTextActive]}>🚨 24×7 Urgent</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.chip, districtId === "" && styles.chipActive]}
          onPress={() => {
            setDistrictId("");
            setPreferredDistrictId("");
          }}
        >
          <Text style={[styles.chipText, districtId === "" && styles.chipTextActive]}>All Districts</Text>
        </TouchableOpacity>
        {districts.map((d) => (
          <TouchableOpacity
            key={d.id}
            style={[styles.chip, districtId === d.id && styles.chipActive]}
            onPress={() => {
              setDistrictId(d.id);
              setPreferredDistrictId(d.id);
            }}
          >
            <Text style={[styles.chipText, districtId === d.id && styles.chipTextActive]}>{d.name}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {categories.length > 0 ? (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            <TouchableOpacity
              style={[styles.chip, superCatId === "" && categoryId === "" && styles.chipActive]}
              onPress={() => {
                setSuperCatId("");
                setCategoryId("");
              }}
            >
              <Text style={[styles.chipText, superCatId === "" && categoryId === "" && styles.chipTextActive]}>
                All Categories
              </Text>
            </TouchableOpacity>
            {SUPER_CATEGORIES.map((sc) => {
              const active = superCatId === sc.id;
              return (
                <TouchableOpacity
                  key={sc.id}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => {
                    const next = active ? "" : sc.id;
                    setSuperCatId(next);
                    setCategoryId("");
                  }}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {sc.icon} {sc.shortLabel}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {superCatId ? (
            <FlatList
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.chipRow}
              data={categories.filter((c) => resolveSuperCategoryId(c.slug, c.name) === superCatId)}
              keyExtractor={(c) => c.id}
              onEndReached={() => void loadMoreCategories()}
              onEndReachedThreshold={0.4}
              renderItem={({ item: c, index }) => {
                const tone = TONES[index % TONES.length];
                const active = categoryId === c.id;
                return (
                  <TouchableOpacity
                    style={[
                      styles.chip,
                      { backgroundColor: active ? COLORS.primary : tone.bg, borderColor: active ? COLORS.primary : tone.border, borderWidth: 1 },
                    ]}
                    onPress={() => setCategoryId(active ? "" : c.id)}
                  >
                    <Text style={[styles.chipText, { color: active ? "#ffffff" : tone.text }]}>
                      {c.icon ? `${c.icon} ` : ""}{c.name}
                    </Text>
                  </TouchableOpacity>
                );
              }}
            />
          ) : null}
        </>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
        {(
          [
            { key: "rating", label: "★ Top Rated" },
            { key: "price_asc", label: "₹ Low → High" },
            { key: "price_desc", label: "₹ High → Low" },
            { key: "reviews", label: "💬 Most Reviewed" },
          ] as const
        ).map((s) => (
          <TouchableOpacity
            key={s.key}
            style={[styles.chip, sortBy === s.key && styles.chipActive]}
            onPress={() => setSortBy(s.key)}
          >
            <Text style={[styles.chipText, sortBy === s.key && styles.chipTextActive]}>{s.label}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          style={[styles.chip, savedOnly && styles.chipActive]}
          onPress={() => setSavedOnly((v) => !v)}
        >
          <Text style={[styles.chipText, savedOnly && styles.chipTextActive]}>❤️ Saved</Text>
        </TouchableOpacity>
      </ScrollView>

      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );

  return (
    <View style={styles.container}>
      <LocationPickerModal
        visible={locModalOpen}
        initialLocation={userLocation}
        onClose={() => setLocModalOpen(false)}
        onConfirm={(loc) => {
          setUserLocation(loc);
          void setPreferredLocation(loc);
          setLocModalOpen(false);
        }}
      />

      <FlatList
        data={savedOnly ? providers.filter((p) => favoriteIds[p.id]) : providers}
        keyExtractor={(item) => item.id}
        refreshing={loading}
        onRefresh={loadProviders}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={headerContent}
        ListFooterComponent={
          loadingMore ? <ActivityIndicator size="small" color="#2563eb" style={{ marginVertical: 14 }} /> : undefined
        }
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator size="large" color="#2563eb" style={{ marginTop: 28 }} />
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.empty}>No approved providers found for this filter.</Text>
            </View>
          )
        }
        renderItem={({ item, index }) => {
            const avTone = TONES[index % TONES.length];
            return (
            <TouchableOpacity style={styles.card} onPress={() => onSelectProvider(item)} activeOpacity={0.85}>
              <View style={styles.cardTop}>
                <View style={[styles.avatar, { backgroundColor: avTone.bg, borderColor: avTone.border, borderWidth: 1 }]}>
                  <Text style={[styles.avatarText, { color: avTone.text }]}>{item.displayName.slice(0, 1).toUpperCase()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{item.displayName}</Text>
                  <Text style={styles.verifiedMeta}>
                    {item.skillTier === "CERTIFIED_PRO"
                      ? "★ Certified Pro"
                      : item.skillTier === "WORK_VERIFIED"
                        ? "✓ Work Verified"
                        : "✓ ID Verified"}
                    {item.district ? ` · ${item.district.name}` : ""}
                    {item.pincodeCode ? ` (${item.pincodeCode})` : ""}
                    {item.isEmergencyReady ? " · 🚨 24×7" : ""}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => void toggleFavorite(item.id)}
                  style={{ paddingHorizontal: 6, paddingVertical: 4 }}
                >
                  <Text style={{ fontSize: 18 }}>{favoriteIds[item.id] ? "❤️" : "🤍"}</Text>
                </TouchableOpacity>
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
                <Text style={styles.cta}>View Profile &amp; Book →</Text>
              </View>
            </TouchableOpacity>
            );
          }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 12 },
  heroCard: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
  },
  heroTitle: { color: COLORS.ink, fontSize: 19, fontWeight: "800", letterSpacing: -0.3 },
  heroSub: { color: COLORS.ink2, fontSize: 12.5, marginTop: 4, marginBottom: 12 },
  searchRow: { flexDirection: "row", gap: 8 },
  searchInput: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: COLORS.ink,
  },
  searchBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    borderRadius: 12,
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
