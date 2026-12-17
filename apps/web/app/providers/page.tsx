"use client";
import { use, useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api, API_FILES, getStoredToken } from "../../lib/api";
import { useWebLang } from "../../lib/i18n";
import { getCached, getPreferredDistrictId, setCached, setPreferredDistrictId } from "../../lib/cache";
import { useInfiniteScroll } from "../../lib/useInfiniteScroll";
import { SKILL_TIER_META } from "../components/SkillCard";
import { MapView } from "../components/MapView";
import { VoiceSearchBar } from "../components/VoiceSearchBar";
import { SkeletonCards } from "../components/SkeletonCards";
import { ServiceDiscoveryHelper } from "../components/ServiceSpecificUI";
import { SUPER_CATEGORIES, resolveSuperCategoryId } from "@mydistrict/shared-types";

interface CategoryItem {
  id: string;
  name: string;
  slug?: string;
  icon?: string | null;
  services: { id: string; name: string; basePrice: number; unit?: string; isCustom?: boolean }[];
}

interface ProviderRow {
  id: string;
  providerType?: "INDIVIDUAL" | "SHOP" | string;
  shopName?: string | null;
  displayName: string;
  bio?: string;
  avgRating: number;
  totalReviews: number;
  reliabilityScore?: number;
  completedJobsCount?: number;
  nextAvailableLabel?: string;
  skillTier?: string;
  skillCardNumber?: string | null;
  experienceYears?: number;
  isEmergencyReady?: boolean;
  pincodeCode?: string | null;
  lat?: number | null;
  lng?: number | null;
  showLocation?: boolean;
  district?: { name: string };
  staff?: { id: string }[];
  credentials?: { documentUrl?: string | null }[];
  services: { service: { id: string; name: string; isCustom?: boolean }; price: number }[];
}

const AVATAR_TONES = [
  { bg: "#edf3ff", border: "#cfe0ff", text: "#2347b0" },
  { bg: "#eefaf3", border: "#ccebd8", text: "#15803d" },
  { bg: "#fff8eb", border: "#fde6b8", text: "#b45309" },
  { bg: "#f5f2ff", border: "#dfd6fe", text: "#6d28d9" },
  { bg: "#effcfb", border: "#c5f0ec", text: "#0f766e" },
];

interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  hasMore: boolean;
  nextPage: number | null;
}

export default function ProvidersPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { ui } = useWebLang();
  const initialParams = use(searchParams);
  const [list, setList] = useState<ProviderRow[]>([]);
  const [districts, setDistricts] = useState<{ id: string; name: string; slug?: string }[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [superCatId, setSuperCatId] = useState<string>("");
  const [estimatorOpen, setEstimatorOpen] = useState(false);
  const [categoryId, setCategoryId] = useState(initialParams.categoryId ?? "");
  const [serviceId, setServiceId] = useState(initialParams.serviceId ?? "");
  const [districtId, setDistrictId] = useState(initialParams.districtId ?? "");
  const [skillTier, setSkillTier] = useState(initialParams.skillTier ?? "");
  const [sortBy, setSortBy] = useState(initialParams.sort ?? "rating");
  const [urgentOnly, setUrgentOnly] = useState(initialParams.urgent === "true");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [q, setQ] = useState(initialParams.q ?? "");
  const [debouncedQ, setDebouncedQ] = useState(initialParams.q ?? "");
  const [pincode, setPincode] = useState(initialParams.pincode ?? "");

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [readyDistrict, setReadyDistrict] = useState(Boolean(initialParams.districtId));

  useEffect(() => {
    setCategoryId(initialParams.categoryId ?? "");
    setServiceId(initialParams.serviceId ?? "");
    setSkillTier(initialParams.skillTier ?? "");
    setUrgentOnly(initialParams.urgent === "true");
    setQ(initialParams.q ?? "");
    if (initialParams.districtId) {
      setDistrictId(initialParams.districtId);
      setReadyDistrict(true);
    }
  }, [
    initialParams.categoryId,
    initialParams.serviceId,
    initialParams.districtId,
    initialParams.skillTier,
    initialParams.urgent,
    initialParams.q,
  ]);

  useEffect(() => {
    const cachedDist = getCached<{ id: string; name: string; slug?: string }[]>("catalog:districts");
    if (cachedDist) {
      setDistricts(cachedDist);
      if (!initialParams.districtId) {
        const saved = getPreferredDistrictId();
        if (saved && cachedDist.some((x) => x.id === saved)) {
          setDistrictId(saved);
          setReadyDistrict(true);
        } else {
          const bareilly = cachedDist.find((x) => x.slug === "bareilly" || x.name.toLowerCase() === "bareilly");
          if (bareilly) {
            setDistrictId(bareilly.id);
            setPreferredDistrictId(bareilly.id);
            setReadyDistrict(true);
          }
        }
      }
    }
    const cachedCats = getCached<CategoryItem[]>("catalog:categories:all");
    if (cachedCats) setCategories(cachedCats);

    api()
      .get<{ districts: { id: string; name: string; slug?: string }[] }>("/catalog/districts")
      .then((d) => {
        const rows = d.districts ?? [];
        setDistricts(rows);
        setCached("catalog:districts", rows, 300_000);
        if (!initialParams.districtId) {
          const saved = getPreferredDistrictId();
          if (saved && rows.some((x) => x.id === saved)) {
            setDistrictId(saved);
          } else {
            const bareilly = rows.find((x) => x.slug === "bareilly" || x.name.toLowerCase() === "bareilly");
            if (bareilly) {
              setDistrictId(bareilly.id);
              setPreferredDistrictId(bareilly.id);
            }
          }
        }
        setReadyDistrict(true);
      })
      .catch(() => setReadyDistrict(true));

    api()
      .get<{ categories: CategoryItem[] }>("/catalog/categories?page=1&limit=100")
      .then((d) => {
        setCategories(d.categories ?? []);
        setCached("catalog:categories:all", d.categories ?? [], 300_000);
      })
      .catch(() => {});
  }, [initialParams.districtId]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q), 220);
    return () => clearTimeout(timer);
  }, [q]);

  const activeCategory =
    categories.find((c) => c.id === categoryId) ??
    (serviceId ? categories.find((c) => c.services.some((s) => s.id === serviceId)) : undefined);

  const selectedService = activeCategory?.services.find((s) => s.id === serviceId) ?? null;

  useEffect(() => {
    if (!getStoredToken()) return;
    api()
      .get<{ favoriteIds: string[] }>("/providers/favorites")
      .then((r) => setFavoriteIds(new Set(r.favoriteIds ?? [])))
      .catch(() => {});
  }, []);

  async function toggleFavorite(id: string) {
    if (!getStoredToken()) {
      window.location.href = "/login?next=/providers";
      return;
    }
    const isFav = favoriteIds.has(id);
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (isFav) next.delete(id);
      else next.add(id);
      return next;
    });
    try {
      if (isFav) await api().del(`/providers/${id}/favorite`);
      else await api().post(`/providers/${id}/favorite`, {});
    } catch {
      // revert on failure
    }
  }

  function toggleCompare(id: string) {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev
    );
  }

  const buildQueryString = useCallback(
    (targetPage: number) => {
      const params = new URLSearchParams();
      if (categoryId) params.set("categoryId", categoryId);
      if (serviceId) params.set("serviceId", serviceId);
      if (districtId) params.set("districtId", districtId);
      if (pincode.trim().length === 6) params.set("pincode", pincode.trim());
      if (skillTier) params.set("skillTier", skillTier);
      if (sortBy && sortBy !== "rating") params.set("sort", sortBy);
      if (urgentOnly) params.set("urgent", "true");
      if (favoritesOnly) params.set("favoritesOnly", "true");
      if (debouncedQ.trim()) params.set("q", debouncedQ.trim());
      params.set("page", String(targetPage));
      params.set("limit", "12");
      return params.toString();
    },
    [categoryId, serviceId, districtId, pincode, skillTier, sortBy, urgentOnly, favoritesOnly, debouncedQ]
  );

  useEffect(() => {
    if (!readyDistrict) return;
    let cancelled = false;
    setLoadError("");
    const qs = buildQueryString(1);
    const cacheKey = `providers:${qs}`;
    const cached = getCached<{ providers: ProviderRow[]; pagination?: PaginationMeta }>(cacheKey);
    if (cached) {
      setList(cached.providers ?? []);
      setHasMore(Boolean(cached.pagination?.hasMore));
      setTotal(cached.pagination?.total ?? cached.providers.length);
      setPage(1);
      setLoading(false);
    } else {
      setLoading(true);
    }

    api()
      .get<{ providers: ProviderRow[]; pagination?: PaginationMeta }>(`/providers?${qs}`)
      .then((d) => {
        if (cancelled) return;
        setList(d.providers ?? []);
        setHasMore(Boolean(d.pagination?.hasMore));
        setTotal(d.pagination?.total ?? d.providers?.length ?? 0);
        setPage(1);
        setLoadError("");
        setCached(cacheKey, d, 60_000);
      })
      .catch((e) => {
        if (!cancelled && !cached) {
          setLoadError((e as Error).message || "Unable to load services from API");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [readyDistrict, buildQueryString, reloadNonce]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const qs = buildQueryString(nextPage);
      const d = await api().get<{ providers: ProviderRow[]; pagination?: PaginationMeta }>(`/providers?${qs}`);
      setList((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        const merged = [...prev];
        for (const item of d.providers ?? []) {
          if (!seen.has(item.id)) merged.push(item);
        }
        return merged;
      });
      setPage(nextPage);
      setHasMore(Boolean(d.pagination?.hasMore));
      setTotal(d.pagination?.total ?? total);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page, buildQueryString, total]);

  const sentinelRef = useInfiniteScroll({ hasMore, loadingMore, onLoadMore: loadMore });

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 18 }}>
        <div>
          <h1 className="section-title" style={{ margin: 0, fontSize: 24 }}>
            {activeCategory ? `${activeCategory.icon ?? "🛠️"} ${activeCategory.name}` : "Verified Local Providers"}
          </h1>
          <span style={{ fontSize: 13, color: "#64748b" }}>
            Showing {list.length}{total > 0 ? ` of ${total}` : ""} verified providers
          </span>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ minWidth: 260 }}>
            <VoiceSearchBar value={q} onChange={setQ} placeholder="Search or speak service..." />
          </div>
          <select
            className="select"
            style={{ width: 185 }}
            value={categoryId || activeCategory?.id || ""}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setServiceId("");
            }}
          >
            <option value="">All Categories</option>
            {(superCatId ? categories.filter((c) => resolveSuperCategoryId(c.slug, c.name) === superCatId) : categories).map((c) => (
              <option key={c.id} value={c.id}>{c.icon ?? ""} {c.name}</option>
            ))}
          </select>
          <select
            className="select"
            style={{ width: 165 }}
            value={districtId}
            onChange={(e) => {
              setDistrictId(e.target.value);
              setPreferredDistrictId(e.target.value);
            }}
          >
            <option value="">All Districts</option>
            {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select className="select" style={{ width: 155 }} value={skillTier} onChange={(e) => setSkillTier(e.target.value)}>
            <option value="">All Skill Tiers</option>
            <option value="CERTIFIED_PRO">★ Certified Pro</option>
            <option value="WORK_VERIFIED">✓ Work Verified</option>
            <option value="BASIC">ID Verified</option>
          </select>
          <select className="select" style={{ width: 145 }} value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="Sort providers">
            <option value="rating">Sort: Top Rated</option>
            <option value="price_asc">Lowest Price</option>
            <option value="price_desc">Highest Price</option>
            <option value="reviews">Most Reviews</option>
          </select>
          <input
            className="input"
            style={{ width: 110 }}
            placeholder="Pincode"
            maxLength={6}
            value={pincode}
            onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
          <button
            type="button"
            className={`btn btn-sm ${favoritesOnly ? "" : "btn-outline"}`}
            onClick={() => setFavoritesOnly((v) => !v)}
          >
            ❤️ Saved
          </button>
          <button
            type="button"
            className={`btn btn-sm ${urgentOnly ? "" : "btn-outline"}`}
            onClick={() => setUrgentOnly((v) => !v)}
          >
            🚨 24×7 Urgent
          </button>
          <button
            type="button"
            className={`btn btn-sm ${showMap ? "" : "btn-outline"}`}
            onClick={() => setShowMap((v) => !v)}
          >
            {showMap ? "📋 Hide Map" : "🗺️ Map View"}
          </button>
        </div>
      </div>

      {/* 6-Tile Visual Super-Category Grid */}
      {categories.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
            gap: 10,
            marginBottom: 14,
          }}
        >
          {SUPER_CATEGORIES.map((sc, idx) => {
            const active = superCatId === sc.id;
            const tone = AVATAR_TONES[idx % AVATAR_TONES.length];
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  const next = active ? "" : sc.id;
                  setSuperCatId(next);
                  setCategoryId("");
                  setServiceId("");
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "11px 14px",
                  borderRadius: 14,
                  cursor: "pointer",
                  textAlign: "left",
                  border: active ? "1.5px solid var(--primary)" : `1px solid ${tone.border}`,
                  background: active ? "var(--primary)" : tone.bg,
                  color: active ? "#ffffff" : "var(--ink)",
                  fontWeight: 700,
                  fontSize: 13.5,
                  boxShadow: "var(--shadow-sm)",
                }}
              >
                <span style={{ fontSize: 20 }}>{sc.icon}</span>
                <span>{sc.shortLabel}</span>
              </button>
            );
          })}
        </div>
      )}

      {superCatId && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
          {categories
            .filter((c) => resolveSuperCategoryId(c.slug, c.name) === superCatId)
            .map((c) => {
              const active = categoryId === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  className={`btn btn-sm ${active ? "" : "btn-outline"}`}
                  onClick={() => {
                    setCategoryId(active ? "" : c.id);
                    setServiceId("");
                  }}
                >
                  {c.icon ? `${c.icon} ` : ""}{c.name}
                </button>
              );
            })}
        </div>
      )}

      {showMap && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
            <strong>Providers on Map</strong>
            <span style={{ fontSize: 12.5, color: "#64748b" }}>
              Showing {list.filter((p) => p.showLocation && p.lat != null && p.lng != null).length} providers with public shop/service pins
            </span>
          </div>
          <MapView
            markers={list
              .filter((p) => p.showLocation && p.lat != null && p.lng != null)
              .map((p) => ({
                id: p.id,
                lat: p.lat!,
                lng: p.lng!,
                title: p.displayName,
                subtitle: `★ ${p.avgRating.toFixed(1)} · ${p.services.slice(0, 2).map((s) => s.service.name).join(", ")}`,
                href: `/providers/${p.id}`,
              }))}
            height={320}
          />
        </div>
      )}

      {activeCategory && (
        <div style={{ marginBottom: 14 }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setEstimatorOpen((v) => !v)}
          >
            {estimatorOpen ? "▲ Hide Quick Rate Estimator" : `🧮 Open Quick Rate Estimator for ${activeCategory.name}`}
          </button>
          {estimatorOpen && (
            <div style={{ marginTop: 10 }}>
              <ServiceDiscoveryHelper
                category={activeCategory}
                selectedService={selectedService}
                onFilterUrgent={() => setUrgentOnly((v) => !v)}
                onFilterCertified={() => setSkillTier((t) => (t === "CERTIFIED_PRO" ? "" : "CERTIFIED_PRO"))}
              />
            </div>
          )}
        </div>
      )}

      {activeCategory && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
            <strong style={{ fontSize: 15 }}>Services in {activeCategory.name}</strong>
            <button
              type="button"
              className={`btn btn-sm ${!serviceId ? "" : "btn-outline"}`}
              onClick={() => {
                setCategoryId(activeCategory.id);
                setServiceId("");
              }}
            >
              All Services ({activeCategory.services.length})
            </button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 10 }}>
            {activeCategory.services.map((s) => {
              const selected = serviceId === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setCategoryId(activeCategory.id);
                    setServiceId(selected ? "" : s.id);
                  }}
                  style={{
                    textAlign: "left",
                    padding: "10px 12px",
                    borderRadius: 12,
                    border: selected ? "1.5px solid #2563eb" : "1px solid var(--border)",
                    background: selected ? "#eff6ff" : "#f8fafc",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 13.5, color: "#0f172a" }}>
                    {s.name}
                    {s.isCustom && (
                      <span className="pill pill-blue" style={{ marginLeft: 6, fontSize: 10, padding: "1px 6px" }}>
                        ✨ Custom
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--primary)", fontWeight: 600, marginTop: 2 }}>
                    Standard Rate: ₹{s.basePrice}{s.unit ? ` / ${s.unit}` : ""}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {loading && list.length === 0 ? (
        <SkeletonCards count={4} />
      ) : (
        <div className="grid-2">
          {list.map((p, idx) => {
            const tier = SKILL_TIER_META[p.skillTier ?? "BASIC"] ?? SKILL_TIER_META.BASIC;
            const avTone = AVATAR_TONES[idx % AVATAR_TONES.length];
            const minPrice = p.services.length > 0 ? Math.min(...p.services.map((s) => s.price)) : null;
            const workPhoto = p.credentials?.find((c) => c.documentUrl)?.documentUrl;
            return (
              <div key={p.id} className="card card-interactive" style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 12 }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: 10 }}>
                    <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                      {workPhoto ? (
                        <img
                          src={workPhoto.startsWith("http") ? workPhoto : `${API_FILES}${workPhoto}`}
                          alt={p.displayName}
                          style={{ width: 44, height: 44, borderRadius: 12, objectFit: "cover", border: "1px solid var(--border)", flexShrink: 0 }}
                        />
                      ) : (
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 12,
                            background: avTone.bg,
                            border: `1px solid ${avTone.border}`,
                            color: avTone.text,
                            fontWeight: 800,
                            fontSize: 16,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                          }}
                        >
                          {p.displayName.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <h3 style={{ margin: 0, fontSize: 17 }}>{p.displayName}</h3>
                        <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                          📍 {p.district?.name ?? "Bareilly"}
                          {p.pincodeCode ? ` · ${p.pincodeCode}` : ""}
                          {` · ⭐ ${p.reliabilityScore ?? 100}%`}
                          {typeof p.completedJobsCount === "number" ? ` · ${p.completedJobsCount} ${ui.jobsDone}` : ""}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <button
                        type="button"
                        aria-label={`Favorite ${p.displayName}`}
                        onClick={() => toggleFavorite(p.id)}
                        style={{
                          border: "1px solid var(--border)",
                          background: favoriteIds.has(p.id) ? "#fef2f2" : "#ffffff",
                          borderRadius: 999,
                          padding: "4px 8px",
                          cursor: "pointer",
                          fontSize: 13,
                        }}
                      >
                        {favoriteIds.has(p.id) ? "❤️" : "🤍"}
                      </button>
                      <span className="pill pill-amber">★ {p.avgRating.toFixed(1)} ({p.totalReviews})</span>
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                    {minPrice !== null && (
                      <span className="pill" style={{ background: "var(--primary-soft)", color: "var(--primary)", fontSize: 11 }}>
                        {ui.startsAt} ₹{minPrice}
                      </span>
                    )}
                    {p.nextAvailableLabel && (
                      <span className="pill pill-green" style={{ fontSize: 11 }}>
                        {p.nextAvailableLabel}
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        padding: "3px 9px",
                        borderRadius: 999,
                        background: tier.bg,
                        color: tier.color,
                        border: `1px solid ${tier.border}`,
                      }}
                    >
                      🪪 {tier.label}
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        padding: "3px 9px",
                        borderRadius: 999,
                        background: p.providerType === "SHOP" ? "#f5f2ff" : "#effcfb",
                        color: p.providerType === "SHOP" ? "#6d28d9" : "#0f766e",
                        border: `1px solid ${p.providerType === "SHOP" ? "#dfd6fe" : "#c5f0ec"}`,
                      }}
                    >
                      {p.providerType === "SHOP"
                        ? `🏪 Shop${p.staff?.length ? ` · ${p.staff.length} staff` : ""}`
                        : "👤 Solo Pro"}
                    </span>
                    {p.isEmergencyReady && (
                      <span className="pill pill-red" style={{ fontSize: 11, padding: "3px 8px" }}>🚨 24×7 Urgent</span>
                    )}
                  </div>

                  {p.bio && <p style={{ color: "#475569", fontSize: 13.5, margin: "10px 0 0" }}>{p.bio}</p>}

                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                    {p.services.slice(0, 4).map((s) => (
                      <span key={s.service.id} className="pill pill-blue">
                        {s.service.isCustom ? "✨ " : ""}{s.service.name} · ₹{s.price}
                      </span>
                    ))}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <a href={`/providers/${p.id}`} className="btn" style={{ flex: 1 }}>View Skill Card &amp; Book →</a>
                  <button
                    type="button"
                    className={`btn btn-sm ${compareIds.includes(p.id) ? "" : "btn-outline"}`}
                    onClick={() => toggleCompare(p.id)}
                    title="Compare up to 3 providers"
                  >
                    {compareIds.includes(p.id) ? "✓ Compare" : "⚖️"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {loadError && (
        <div className="alert alert-err" style={{ marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <span>Could not load services: {loadError}</span>
          <button type="button" className="btn btn-sm" onClick={() => setReloadNonce((n) => n + 1)}>
            Retry
          </button>
        </div>
      )}

      {!loading && !loadError && readyDistrict && list.length === 0 && (
        <div className="card" style={{ textAlign: "center", color: "#64748b", padding: 36 }}>
          No approved providers found for this filter.
        </div>
      )}

      {/* Infinite Scroll Sentinel */}
      <div ref={sentinelRef} style={{ padding: "18px 0", textAlign: "center", color: "#64748b", fontSize: 13 }}>
        {loadingMore ? "Loading more providers…" : ""}
      </div>

      {/* Compare Bar */}
      {compareIds.length > 0 && (
        <div
          className="card"
          style={{
            position: "sticky",
            bottom: 16,
            zIndex: 50,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            border: "2px solid #2563eb",
            boxShadow: "0 12px 30px rgba(15,23,42,0.18)",
          }}
        >
          <div style={{ fontSize: 13.5, fontWeight: 700 }}>
            ⚖️ Comparing {compareIds.length} provider{compareIds.length > 1 ? "s" : ""} (max 3)
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setCompareIds([])}>
              Clear
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={compareIds.length < 2}
              onClick={() => setCompareOpen(true)}
            >
              Compare Side-by-Side →
            </button>
          </div>
        </div>
      )}

      {compareOpen && typeof document !== "undefined" && createPortal(
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(15,23,42,0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
          onClick={() => setCompareOpen(false)}
        >
          <div
            className="card"
            style={{ width: "100%", maxWidth: 820, maxHeight: "88vh", overflowY: "auto", padding: 20, background: "#fff" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>⚖️ Side-by-Side Provider Comparison</h3>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setCompareOpen(false)}>✕ Close</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${compareIds.length}, minmax(200px, 1fr))`, gap: 12 }}>
              {list
                .filter((p) => compareIds.includes(p.id))
                .map((p) => {
                  const minPrice = p.services.length ? Math.min(...p.services.map((s) => s.price)) : 0;
                  return (
                    <div key={p.id} style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 12, display: "grid", gap: 8 }}>
                      <strong style={{ fontSize: 15 }}>{p.displayName}</strong>
                      <div style={{ fontSize: 13 }}>★ {p.avgRating.toFixed(1)} ({p.totalReviews} reviews)</div>
                      <div style={{ fontSize: 13 }}>Starting Rate: <strong>₹{minPrice}</strong></div>
                      <div style={{ fontSize: 12.5, color: "#475569" }}>
                        Tier: {SKILL_TIER_META[p.skillTier ?? "BASIC"]?.label ?? p.skillTier}
                      </div>
                      <div style={{ fontSize: 12.5, color: "#475569" }}>
                        Experience: {p.experienceYears ?? 0}+ yrs · {p.isEmergencyReady ? "24×7 Urgent" : "Standard Hours"}
                      </div>
                      <a href={`/providers/${p.id}`} className="btn btn-sm" style={{ marginTop: 4 }}>Book Now →</a>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
