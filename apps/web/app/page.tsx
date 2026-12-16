"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "../lib/api";
import { getCached, setCached } from "../lib/cache";
import { getStoredLang, STRINGS, type Lang } from "../lib/i18n";
import { useInfiniteScroll } from "../lib/useInfiniteScroll";
import { VoiceSearchBar } from "./components/VoiceSearchBar";
import { SkeletonCards } from "./components/SkeletonCards";

interface HomeCategory {
  id: string;
  name: string;
  icon?: string | null;
  services: { id: string; name: string; basePrice: number; unit?: string }[];
}

const CARD_TONES = [
  { bg: "#edf3ff", border: "#cfe0ff", text: "#2347b0" },
  { bg: "#eefaf3", border: "#ccebd8", text: "#15803d" },
  { bg: "#fff8eb", border: "#fde6b8", text: "#b45309" },
  { bg: "#f5f2ff", border: "#dfd6fe", text: "#6d28d9" },
  { bg: "#effcfb", border: "#c5f0ec", text: "#0f766e" },
  { bg: "#fff1f2", border: "#fecdd3", text: "#be123c" },
];

export default function Home() {
  const router = useRouter();
  const [cats, setCats] = useState<HomeCategory[]>([]);
  const [catFilter, setCatFilter] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [apiErr, setApiErr] = useState("");
  const [lang, setLang] = useState<Lang>("en");

  useEffect(() => {
    setLang(getStoredLang());
    const onLang = () => setLang(getStoredLang());
    window.addEventListener("md-lang-change", onLang);
    return () => window.removeEventListener("md-lang-change", onLang);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const trimmed = catFilter.trim();
    const qs = `page=1&limit=12${trimmed ? `&q=${encodeURIComponent(trimmed)}` : ""}`;
    const cacheKey = `catalog:categories:${qs}`;
    const cached = getCached<{ categories: HomeCategory[]; pagination?: { page: number; hasMore: boolean; total: number } }>(cacheKey);
    if (cached && cached.categories?.length > 0) {
      setCats(cached.categories);
      setPage(cached.pagination?.page ?? 1);
      setHasMore(Boolean(cached.pagination?.hasMore));
      setTotal(cached.pagination?.total ?? cached.categories.length);
    } else {
      setLoading(true);
    }

    const timer = setTimeout(() => {
      api()
        .get<{ categories: HomeCategory[]; pagination?: { page: number; hasMore: boolean; total: number } }>(
          `/catalog/categories?${qs}`
        )
        .then((d) => {
          if (cancelled) return;
          const list = d.categories ?? [];
          setCats(list);
          setPage(d.pagination?.page ?? 1);
          setHasMore(Boolean(d.pagination?.hasMore));
          setTotal(d.pagination?.total ?? list.length);
          setCached(cacheKey, d, 300_000);
          setApiErr("");
        })
        .catch((e) => {
          if (!cancelled && !cached) setApiErr((e as Error).message || "Unable to reach API");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, trimmed ? 220 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [catFilter]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const trimmed = catFilter.trim();
      const qs = `page=${nextPage}&limit=12${trimmed ? `&q=${encodeURIComponent(trimmed)}` : ""}`;
      const d = await api().get<{ categories: HomeCategory[]; pagination?: { page: number; hasMore: boolean; total: number } }>(
        `/catalog/categories?${qs}`
      );
      const nextRows = d.categories ?? [];
      setCats((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...nextRows.filter((x) => !seen.has(x.id))];
      });
      setPage(d.pagination?.page ?? nextPage);
      setHasMore(Boolean(d.pagination?.hasMore));
      if (typeof d.pagination?.total === "number") setTotal(d.pagination.total);
    } catch {
      // ignore transient pagination error
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page, catFilter]);

  const sentinelRef = useInfiniteScroll({ hasMore, loadingMore, onLoadMore: loadMore });

  const t = STRINGS[lang];
  const visibleCats = cats;
  const [heroQuery, setHeroQuery] = useState("");

  return (
    <div>
      <section className="hero">
        <h1>{t.heroTitle}</h1>
        <p>{t.heroSub}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            window.location.href = `/providers${heroQuery.trim() ? `?q=${encodeURIComponent(heroQuery.trim())}` : ""}`;
          }}
          className="hero-search"
        >
          <VoiceSearchBar
            value={heroQuery}
            onChange={setHeroQuery}
            onSubmit={(val) => {
              window.location.href = `/providers?q=${encodeURIComponent(val)}`;
            }}
            placeholder={t.searchPlaceholder}
          />
          <button type="submit" className="btn">{t.searchBtn}</button>
        </form>
        <div className="trust-row">
          <span className="trust-pill">📍 Default City: Bareilly</span>
          <span className="trust-pill">✓ 7-Day Service Warranty</span>
          <a href="/providers?urgent=true" className="trust-pill">🚨 24×7 Urgent Dispatch</a>
          <a href="/jobs" className="trust-pill">📢 Post Job &amp; Get Bids</a>
          <a href="/community" className="trust-pill">🗣️ District Noticeboard</a>
        </div>
      </section>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
        <div>
          <h2 className="section-title" style={{ margin: 0 }}>
            {t.browseCategory} ({total || visibleCats.length})
          </h2>
          <p style={{ margin: "2px 0 0", fontSize: 13, color: "#64748b" }}>
            Click any category card to explore services &amp; verified providers
          </p>
        </div>
        <input
          className="input"
          style={{ width: 240 }}
          placeholder="Filter categories or services..."
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
        />
      </div>

      {apiErr && (
        <div className="alert alert-err" style={{ marginBottom: 16 }}>
          Could not load categories from API: {apiErr}
        </div>
      )}

      {loading && visibleCats.length === 0 ? (
        <SkeletonCards count={4} />
      ) : (
        <div className="grid-2">
        {visibleCats.map((c, idx) => {
          const minPrice = c.services.length > 0 ? Math.min(...c.services.map((s) => s.basePrice)) : 0;
          const preview = c.services.slice(0, 3);
          const extraCount = Math.max(0, c.services.length - preview.length);
          const tone = CARD_TONES[idx % CARD_TONES.length];
          return (
            <section
              key={c.id}
              className="card card-interactive"
              role="link"
              tabIndex={0}
              style={{
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                gap: 12,
                borderTop: `3px solid ${tone.border}`,
              }}
              onClick={() => router.push(`/providers?categoryId=${c.id}`)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  router.push(`/providers?categoryId=${c.id}`);
                }
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    background: tone.bg,
                    border: `1px solid ${tone.border}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 22,
                    flexShrink: 0,
                  }}
                >
                  {c.icon || "🛠️"}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <a
                    href={`/providers?categoryId=${c.id}`}
                    onClick={(e) => e.stopPropagation()}
                    style={{ fontSize: 16.5, fontWeight: 700, color: "#162032", display: "block" }}
                  >
                    {c.name}
                  </a>
                  <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 2 }}>
                    {c.services.length} services{minPrice > 0 ? ` · Starting ₹${minPrice}` : ""}
                  </div>
                </div>
                <span style={{ fontSize: 13, fontWeight: 700, color: tone.text, whiteSpace: "nowrap" }}>
                  Explore →
                </span>
              </div>

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {preview.map((s) => (
                  <a
                    key={s.id}
                    href={`/providers?categoryId=${c.id}&serviceId=${s.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="service-chip"
                  >
                    <span>{s.name}</span>
                    <span style={{ color: "#2563eb" }}>₹{s.basePrice}</span>
                  </a>
                ))}
                {extraCount > 0 && (
                  <span className="pill pill-blue" style={{ fontSize: 11.5 }}>+{extraCount} more</span>
                )}
              </div>
            </section>
          );
        })}
        </div>
      )}

      {loading && visibleCats.length === 0 && (
        <div className="card" style={{ textAlign: "center", color: "#64748b", padding: 28, marginTop: 14 }}>
          Loading categories…
        </div>
      )}

      {(hasMore || loadingMore) && (
        <div ref={sentinelRef} style={{ textAlign: "center", padding: "18px 0", color: "#64748b", fontSize: 13 }}>
          {loadingMore ? "Loading more categories…" : ""}
        </div>
      )}
    </div>
  );
}
