import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  TouchableOpacity,
  Modal,
  Image,
  ScrollView,
  StyleSheet,
} from "react-native";
import { api, API_FILES, District, getTokenSync, ProviderSummary } from "../api";
import { POPULAR_SERVICES, SUPER_CATEGORIES, resolveSuperCategoryId } from "@mydistrict/shared-types";
import { SERVICE_IMAGES } from "../assetsMap";
import { useLang } from "../i18n";
import { SkeletonList } from "../components/SkeletonCard";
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
  externalFilter?: { query?: string; categorySlug?: string; urgent?: boolean; nonce: number };
  onOpenVoice?: () => void;
  onOpenJobs?: () => void;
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

export function BrowseScreen({ onSelectProvider, externalFilter, onOpenVoice, onOpenJobs }: Props) {
  const { lang, t } = useLang();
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
  const [locationSheetOpen, setLocationSheetOpen] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [subcatModalSuperId, setSubcatModalSuperId] = useState<string>("");

  const activeDistrictName =
    districts.find((d) => d.id === districtId)?.name ?? (districtId ? "District" : t.allDistricts);
  const activeFilterCount = (urgentOnly ? 1 : 0) + (savedOnly ? 1 : 0) + (sortBy !== "rating" ? 1 : 0);

  function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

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

  useEffect(() => {
    if (!externalFilter) return;
    if (externalFilter.urgent !== undefined) setUrgentOnly(Boolean(externalFilter.urgent));
    if (externalFilter.categorySlug) {
      const found = categories.find((c) => c.slug === externalFilter.categorySlug);
      if (found) {
        setCategoryId(found.id);
        setSuperCatId(resolveSuperCategoryId(found.slug, found.name));
        setQuery("");
        return;
      }
    }
    if (externalFilter.query !== undefined) {
      setCategoryId("");
      setSuperCatId("");
      setQuery(externalFilter.query);
    }
  }, [externalFilter, categories]);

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
      {/* Slim Top Location + Filter Bar */}
      <View style={styles.slimTopRow}>
        <TouchableOpacity style={styles.slimLocPill} onPress={() => setLocationSheetOpen(true)}>
          <Text style={{ color: COLORS.ink, fontSize: 12.5, fontWeight: "700", flex: 1 }} numberOfLines={1}>
            📍 {activeDistrictName}{userLocation ? ` · ${userLocation.addressText}` : ""}
          </Text>
          <Text style={{ color: COLORS.primary, fontSize: 11.5, fontWeight: "800", marginLeft: 6 }}>Change</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.slimFilterBtn, activeFilterCount > 0 && { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary }]}
          onPress={() => setFilterSheetOpen(true)}
        >
          <Text style={{ fontSize: 12, fontWeight: "700", color: activeFilterCount > 0 ? COLORS.primary : COLORS.ink }}>
            ⚙️ {activeFilterCount > 0 ? `Filter (${activeFilterCount})` : "Filter"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Compact Search + Inline Mic */}
      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          placeholder={t.searchPlaceholder}
          placeholderTextColor="#94a3b8"
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={loadProviders}
          returnKeyType="search"
        />
        {onOpenVoice ? (
          <TouchableOpacity style={styles.inlineMicBtn} onPress={onOpenVoice} accessibilityLabel="Voice search">
            <Text style={{ fontSize: 16 }}>🎙️</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={styles.searchBtn} onPress={loadProviders}>
          <Text style={styles.searchBtnText}>{t.go}</Text>
        </TouchableOpacity>
      </View>

      {/* Horizontal "Most Booked" Realistic Photo Strip */}
      <View style={{ marginTop: 12, marginBottom: 10 }}>
        <Text style={styles.sectionMiniTitle}>
          {lang === "hi" ? "🔥 सबसे ज्यादा बुक होने वाली सेवाएं" : "🔥 Most Booked Nearby"}
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
          {POPULAR_SERVICES.map((item) => {
            const matchedCat = categories.find((c) => c.slug === item.categorySlug);
            const active = Boolean(matchedCat && categoryId === matchedCat.id);
            return (
              <TouchableOpacity
                key={item.id}
                style={[styles.popularCard, active && { borderColor: COLORS.primary, borderWidth: 2 }]}
                onPress={() => {
                  if (matchedCat) {
                    setCategoryId(active ? "" : matchedCat.id);
                    setSuperCatId(active ? "" : resolveSuperCategoryId(matchedCat.slug, matchedCat.name));
                  } else {
                    setQuery(item.titleEn);
                  }
                }}
              >
                <Image source={SERVICE_IMAGES[item.imageKey]} style={styles.popularImg} resizeMode="cover" />
                <View style={{ padding: 8 }}>
                  <Text style={styles.popularTitle} numberOfLines={1}>
                    {lang === "hi" ? item.titleHi : item.titleEn}
                  </Text>
                  <Text style={styles.popularPrice}>
                    ₹{item.startingPrice} · {item.durationLabel}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Tight 2x3 Visual Super-Category Grid (Option A opens Sub-Category Bottom Sheet) */}
      {categories.length > 0 ? (
        <View style={styles.gridWrap}>
          {SUPER_CATEGORIES.map((sc, idx) => {
            const active = superCatId === sc.id;
            const tone = TONES[idx % TONES.length];
            return (
              <TouchableOpacity
                key={sc.id}
                style={[
                  styles.gridTile,
                  { backgroundColor: active ? COLORS.primary : tone.bg, borderColor: active ? COLORS.primary : tone.border },
                ]}
                onPress={() => setSubcatModalSuperId(sc.id)}
              >
                <Text style={styles.gridIcon}>{sc.icon}</Text>
                <Text style={[styles.gridLabel, { color: active ? "#ffffff" : COLORS.ink }]} numberOfLines={1}>
                  {sc.shortLabel}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}

      {/* Compact Quick Action Strip */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
        <TouchableOpacity
          style={[styles.chip, urgentOnly && { backgroundColor: "#fee2e2", borderColor: "#ef4444" }]}
          onPress={() => setUrgentOnly(!urgentOnly)}
        >
          <Text style={[styles.chipText, urgentOnly && { color: "#991b1b" }]}>🚨 {t.urgent247}</Text>
        </TouchableOpacity>
        {onOpenJobs ? (
          <TouchableOpacity style={styles.chip} onPress={onOpenJobs}>
            <Text style={styles.chipText}>📢 Post Job</Text>
          </TouchableOpacity>
        ) : null}
        {(superCatId || categoryId || activeFilterCount > 0 || query.trim()) ? (
          <TouchableOpacity
            onPress={() => {
              setSuperCatId("");
              setCategoryId("");
              setUrgentOnly(false);
              setSavedOnly(false);
              setSortBy("rating");
              setQuery("");
            }}
          >
            <Text style={{ fontSize: 12.5, fontWeight: "700", color: COLORS.primary }}>{t.resetFilters}</Text>
          </TouchableOpacity>
        ) : null}
      </View>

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

      {/* Option A: Sub-Category Bottom Sheet Modal */}
      <Modal
        visible={Boolean(subcatModalSuperId)}
        transparent
        animationType="slide"
        onRequestClose={() => setSubcatModalSuperId("")}
      >
        <View style={styles.sheetBackdrop}>
          <View style={[styles.sheetCard, { maxHeight: "75%" }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
              <Text style={styles.sheetTitle}>
                {SUPER_CATEGORIES.find((s) => s.id === subcatModalSuperId)?.icon}{" "}
                {SUPER_CATEGORIES.find((s) => s.id === subcatModalSuperId)?.label}
              </Text>
              <TouchableOpacity onPress={() => setSubcatModalSuperId("")}>
                <Text style={{ fontWeight: "800", color: COLORS.muted, padding: 6 }}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ gap: 8 }}>
              <TouchableOpacity
                style={[styles.optionRow, superCatId === subcatModalSuperId && !categoryId && styles.optionRowActive]}
                onPress={() => {
                  setSuperCatId(subcatModalSuperId);
                  setCategoryId("");
                  setSubcatModalSuperId("");
                }}
              >
                <Text style={{ fontWeight: "700", color: COLORS.primary }}>
                  All {SUPER_CATEGORIES.find((s) => s.id === subcatModalSuperId)?.shortLabel} Pros
                </Text>
              </TouchableOpacity>
              {categories
                .filter((c) => resolveSuperCategoryId(c.slug, c.name) === subcatModalSuperId)
                .map((c) => {
                  const active = categoryId === c.id;
                  return (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.optionRow, active && styles.optionRowActive]}
                      onPress={() => {
                        setSuperCatId(subcatModalSuperId);
                        setCategoryId(c.id);
                        setSubcatModalSuperId("");
                      }}
                    >
                      <Text style={{ fontWeight: "700", color: active ? COLORS.primary : COLORS.ink }}>
                        {c.icon ? `${c.icon} ` : ""}{c.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* District & GPS Modal */}
      <Modal visible={locationSheetOpen} transparent animationType="slide" onRequestClose={() => setLocationSheetOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheetCard}>
            <Text style={styles.sheetTitle}>📍 Select District &amp; Location</Text>
            <TouchableOpacity
              style={[styles.optionRow, { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primaryBorder }]}
              onPress={() => {
                setLocationSheetOpen(false);
                setLocModalOpen(true);
              }}
            >
              <Text style={{ fontWeight: "700", color: COLORS.primary }}>🛰️ Pin Exact GPS Location on Map</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.optionRow, districtId === "" && styles.optionRowActive]}
              onPress={() => {
                setDistrictId("");
                setPreferredDistrictId("");
                setLocationSheetOpen(false);
              }}
            >
              <Text style={{ fontWeight: "700", color: COLORS.ink }}>{t.allDistricts}</Text>
            </TouchableOpacity>
            {districts.map((d) => (
              <TouchableOpacity
                key={d.id}
                style={[styles.optionRow, districtId === d.id && styles.optionRowActive]}
                onPress={() => {
                  setDistrictId(d.id);
                  setPreferredDistrictId(d.id);
                  setLocationSheetOpen(false);
                }}
              >
                <Text style={{ fontWeight: "700", color: districtId === d.id ? COLORS.primary : COLORS.ink }}>{d.name}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.sheetClose} onPress={() => setLocationSheetOpen(false)}>
              <Text style={{ fontWeight: "700", color: COLORS.muted }}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Filter & Sort Modal */}
      <Modal visible={filterSheetOpen} transparent animationType="slide" onRequestClose={() => setFilterSheetOpen(false)}>
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheetCard}>
            <Text style={styles.sheetTitle}>⚙️ {t.filterSort}</Text>
            {(
              [
                { key: "rating", label: "★ Top Rated" },
                { key: "price_asc", label: "₹ Price: Low → High" },
                { key: "price_desc", label: "₹ Price: High → Low" },
                { key: "reviews", label: "💬 Most Reviewed" },
              ] as const
            ).map((s) => (
              <TouchableOpacity
                key={s.key}
                style={[styles.optionRow, sortBy === s.key && styles.optionRowActive]}
                onPress={() => setSortBy(s.key)}
              >
                <Text style={{ fontWeight: "700", color: sortBy === s.key ? COLORS.primary : COLORS.ink }}>{s.label}</Text>
              </TouchableOpacity>
            ))}
            <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
              <TouchableOpacity
                style={[styles.optionRow, { flex: 1 }, urgentOnly && styles.optionRowActive]}
                onPress={() => setUrgentOnly((v) => !v)}
              >
                <Text style={{ fontWeight: "700", color: urgentOnly ? COLORS.primary : COLORS.ink }}>🚨 {t.urgent247}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.optionRow, { flex: 1 }, savedOnly && styles.optionRowActive]}
                onPress={() => setSavedOnly((v) => !v)}
              >
                <Text style={{ fontWeight: "700", color: savedOnly ? COLORS.primary : COLORS.ink }}>❤️ {t.savedOnly}</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={[styles.searchBtn, { paddingVertical: 12, alignItems: "center", marginTop: 8 }]} onPress={() => setFilterSheetOpen(false)}>
              <Text style={styles.searchBtnText}>Apply Filters</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <FlatList
        data={savedOnly ? providers.filter((p) => favoriteIds[p.id]) : providers}
        keyExtractor={(item) => item.id}
        refreshing={loading}
        onRefresh={loadProviders}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={headerContent}
        ListFooterComponent={
          loadingMore ? <SkeletonList count={1} /> : undefined
        }
        contentContainerStyle={{ paddingBottom: 24 }}
        ListEmptyComponent={
          loading ? (
            <SkeletonList count={4} />
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.empty}>No approved providers found for this filter.</Text>
              <TouchableOpacity
                style={[styles.searchBtn, { paddingVertical: 10, paddingHorizontal: 16, marginTop: 10, alignSelf: "center" }]}
                onPress={() => {
                  setSuperCatId("");
                  setCategoryId("");
                  setUrgentOnly(false);
                  setSavedOnly(false);
                  setDistrictId("");
                  setQuery("");
                }}
              >
                <Text style={styles.searchBtnText}>{t.resetFilters}</Text>
              </TouchableOpacity>
            </View>
          )
        }
        renderItem={({ item, index }) => {
            const avTone = TONES[index % TONES.length];
            const minPrice = item.services.length > 0 ? Math.min(...item.services.map((s) => s.price)) : null;
            const workPhoto = item.credentials?.find((c) => c.documentUrl)?.documentUrl;
            const distKm =
              userLocation && item.showLocation && item.lat != null && item.lng != null
                ? haversineKm(userLocation.lat, userLocation.lng, item.lat, item.lng)
                : null;
            return (
            <TouchableOpacity style={styles.card} onPress={() => onSelectProvider(item)} activeOpacity={0.85}>
              <View style={styles.cardTop}>
                {workPhoto ? (
                  <Image
                    source={{ uri: workPhoto.startsWith("http") ? workPhoto : `${API_FILES}${workPhoto}` }}
                    style={{ width: 46, height: 46, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border }}
                  />
                ) : (
                  <View style={[styles.avatar, { backgroundColor: avTone.bg, borderColor: avTone.border, borderWidth: 1 }]}>
                    <Text style={[styles.avatarText, { color: avTone.text }]}>{item.displayName.slice(0, 1).toUpperCase()}</Text>
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{item.displayName}</Text>
                  <Text style={styles.verifiedMeta}>
                    {item.skillTier === "CERTIFIED_PRO"
                      ? "★ Certified Pro"
                      : item.skillTier === "WORK_VERIFIED"
                        ? "✓ Work Verified"
                        : "✓ ID Verified"}
                    {` · ⭐ ${item.reliabilityScore ?? 100}%`}
                    {typeof item.completedJobsCount === "number" ? ` · ${item.completedJobsCount} ${t.jobsDone}` : ""}
                    {distKm !== null ? ` · ${distKm.toFixed(1)} km` : ""}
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

              <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                {minPrice !== null && (
                  <Text style={[styles.serviceTag, { backgroundColor: COLORS.primarySoft, color: COLORS.primary, fontWeight: "700" }]}>
                    {t.startsAt} ₹{minPrice}
                  </Text>
                )}
                {item.nextAvailableLabel ? (
                  <Text style={[styles.serviceTag, { backgroundColor: COLORS.successSoft, color: COLORS.success, fontWeight: "700" }]}>
                    {item.nextAvailableLabel}
                  </Text>
                ) : null}
              </View>

              {item.bio ? <Text style={styles.bio} numberOfLines={2}>{item.bio}</Text> : null}

              <View style={styles.servicesWrap}>
                {item.services.slice(0, 3).map((s) => (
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
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 10 },
  slimTopRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  slimLocPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  slimFilterBtn: {
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  inlineMicBtn: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    borderRadius: 12,
    paddingHorizontal: 11,
    justifyContent: "center",
    alignItems: "center",
  },
  sectionMiniTitle: { fontSize: 13.5, fontWeight: "800", color: COLORS.ink },
  popularCard: {
    width: 146,
    borderRadius: 14,
    backgroundColor: "#ffffff",
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: "hidden",
    marginRight: 10,
  },
  popularImg: { width: "100%", height: 92, backgroundColor: "#f5efe8" },
  popularTitle: { fontSize: 13, fontWeight: "700", color: COLORS.ink },
  popularPrice: { fontSize: 11.5, fontWeight: "700", color: COLORS.primary, marginTop: 2 },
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
  gridWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 },
  gridTile: {
    width: "31.5%",
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    gap: 3,
  },
  gridIcon: { fontSize: 18 },
  gridLabel: { fontSize: 11.5, fontWeight: "700" },
  sheetBackdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "flex-end" },
  sheetCard: { backgroundColor: "#ffffff", borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18, gap: 8 },
  sheetTitle: { fontSize: 16, fontWeight: "800", color: COLORS.ink, marginBottom: 4 },
  optionRow: { padding: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg },
  optionRowActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  sheetClose: { alignItems: "center", paddingVertical: 10, marginTop: 4 },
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
  chipActive: { backgroundColor: COLORS.primary },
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
