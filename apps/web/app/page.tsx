"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  POPULAR_SERVICES,
  SUPER_CATEGORIES,
  groupCategoriesBySuper,
  resolveVoiceIntent,
  type SuperCategoryId,
} from "@mydistrict/shared-types";
import { api } from "../lib/api";
import { getCached, setCached } from "../lib/cache";
import { useWebLang } from "../lib/i18n";
import { VoiceSearchBar } from "./components/VoiceSearchBar";

interface HomeCategory {
  id: string;
  name: string;
  slug?: string;
  icon?: string | null;
  services: { id: string; name: string; basePrice: number; unit?: string }[];
}

const COLLAGE_PHOTOS = [
  { src: "/images/services/ac-service.jpg", alt: "Split AC Servicing in Bareilly" },
  { src: "/images/services/home-cleaning.jpg", alt: "Home Deep Cleaning Pro" },
  { src: "/images/services/salon-home.jpg", alt: "Salon & Grooming at Home" },
  { src: "/images/services/plumbing-fix.jpg", alt: "Verified Local Plumber" },
];

export default function Home() {
  const router = useRouter();
  const { lang, t, ui } = useWebLang();
  const [cats, setCats] = useState<HomeCategory[]>([]);
  const [heroQuery, setHeroQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [modalSuperId, setModalSuperId] = useState<SuperCategoryId | null>(null);
  const [dirSuperId, setDirSuperId] = useState<SuperCategoryId>("home-repairs");
  const [apiErr, setApiErr] = useState("");

  useEffect(() => {
    let cancelled = false;
    const cacheKey = "catalog:categories:home-v2";
    const cached = getCached<{ categories: HomeCategory[] }>(cacheKey);
    if (cached?.categories?.length) {
      setCats(cached.categories);
    }

    api()
      .get<{ categories: HomeCategory[] }>("/catalog/categories?page=1&limit=60")
      .then((d) => {
        if (cancelled) return;
        const rows = d.categories ?? [];
        setCats(rows);
        setCached(cacheKey, { categories: rows }, 300_000);
        setApiErr("");
      })
      .catch((e) => {
        if (!cancelled && !cached) setApiErr((e as Error).message || "Unable to reach API");
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const groupedCats = useMemo(() => groupCategoriesBySuper(cats), [cats]);

  const slugToCategoryId = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of cats) {
      if (c.slug) map.set(c.slug, c.id);
    }
    return map;
  }, [cats]);

  const modalGroup = useMemo(
    () => groupedCats.find((g) => g.group.id === modalSuperId) ?? null,
    [groupedCats, modalSuperId]
  );

  const dirGroup = useMemo(
    () => groupedCats.find((g) => g.group.id === dirSuperId) ?? groupedCats[0] ?? null,
    [groupedCats, dirSuperId]
  );

  const voiceIntent = useMemo(() => resolveVoiceIntent(heroQuery), [heroQuery]);

  const autocompleteMatches = useMemo(() => {
    const q = heroQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ label: string; sub: string; href: string }> = [];
    if (voiceIntent.categorySlug) {
      const catId = slugToCategoryId.get(voiceIntent.categorySlug);
      results.push({
        label: voiceIntent.matchedLabel ?? voiceIntent.searchQuery,
        sub: voiceIntent.urgent ? "🚨 24×7 Urgent Match" : "✨ Smart Voice Match",
        href: catId
          ? `/providers?categoryId=${catId}${voiceIntent.urgent ? "&urgent=true" : ""}`
          : `/providers?q=${encodeURIComponent(voiceIntent.searchQuery)}${voiceIntent.urgent ? "&urgent=true" : ""}`,
      });
    }
    for (const c of cats) {
      if (c.name.toLowerCase().includes(q)) {
        const minP = c.services.length ? Math.min(...c.services.map((s) => s.basePrice)) : 0;
        results.push({
          label: `${c.icon || "🛠️"} ${c.name}`,
          sub: minP > 0 ? `Starts ₹${minP}` : `${c.services.length} services`,
          href: `/providers?categoryId=${c.id}`,
        });
      }
      for (const s of c.services) {
        if (s.name.toLowerCase().includes(q)) {
          results.push({
            label: s.name,
            sub: `${c.name} · ₹${s.basePrice}`,
            href: `/providers?categoryId=${c.id}&serviceId=${s.id}`,
          });
        }
      }
      if (results.length >= 7) break;
    }
    return results.slice(0, 6);
  }, [heroQuery, cats, voiceIntent, slugToCategoryId]);

  function handleSmartSubmit(raw: string) {
    const intent = resolveVoiceIntent(raw);
    if (intent.categorySlug && slugToCategoryId.has(intent.categorySlug)) {
      const catId = slugToCategoryId.get(intent.categorySlug)!;
      router.push(`/providers?categoryId=${catId}${intent.urgent ? "&urgent=true" : ""}`);
      return;
    }
    const q = intent.searchQuery || raw.trim();
    router.push(`/providers${q ? `?q=${encodeURIComponent(q)}` : ""}${intent.urgent ? `${q ? "&" : "?"}urgent=true` : ""}`);
  }

  return (
    <div style={{ display: "grid", gap: 28 }}>
      {/* 1. Editorial Split Hero */}
      <section className="home-hero-split">
        <div>
          <span className="pill pill-green" style={{ marginBottom: 10 }}>
            📍 {lang === "hi" ? "बरेली के सत्यापित कारीगर · 7-दिन वारंटी" : "Bareilly’s ID-Verified Pros · 7-Day Warranty"}
          </span>
          <h1 style={{ margin: "0 0 10px", fontSize: "clamp(26px, 3.6vw, 38px)", fontWeight: 800, lineHeight: 1.15, letterSpacing: "-0.025em" }}>
            {t.heroTitle}
          </h1>
          <p style={{ margin: "0 0 18px", color: "var(--muted)", fontSize: 15.5, lineHeight: 1.5 }}>
            {t.heroSub}
          </p>

          {/* Single Smart Voice + Live Autocomplete Search */}
          <div style={{ position: "relative" }}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSmartSubmit(heroQuery);
              }}
              className="hero-search"
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            >
              <VoiceSearchBar
                value={heroQuery}
                onChange={setHeroQuery}
                onSubmit={(spoken) => handleSmartSubmit(spoken)}
                placeholder={ui.searchPlaceholder}
              />
              <button type="submit" className="btn">{t.searchBtn}</button>
            </form>

            {searchFocused && autocompleteMatches.length > 0 && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 6px)",
                  left: 0,
                  right: 0,
                  zIndex: 40,
                  background: "#fff",
                  border: "1px solid var(--border)",
                  borderRadius: 14,
                  boxShadow: "0 14px 32px rgba(15, 23, 42, 0.14)",
                  overflow: "hidden",
                }}
              >
                {autocompleteMatches.map((m, i) => (
                  <a
                    key={`${m.href}-${i}`}
                    href={m.href}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "10px 14px",
                      borderBottom: i === autocompleteMatches.length - 1 ? "none" : "1px solid var(--border)",
                      fontSize: 13.5,
                      color: "var(--ink)",
                    }}
                  >
                    <strong>{m.label}</strong>
                    <span style={{ color: "var(--primary-dark)", fontWeight: 600, fontSize: 12.5 }}>{m.sub}</span>
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* 3x2 Super-Category Bento Box (Option A opens Sub-Category Modal) */}
          <div className="home-bento-grid">
            {SUPER_CATEGORIES.map((sc) => (
              <button
                key={sc.id}
                type="button"
                className="home-bento-tile"
                onClick={() => setModalSuperId(sc.id)}
              >
                <span style={{ fontSize: 24 }}>{sc.icon}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)", textAlign: "center" }}>
                  {sc.shortLabel}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Realistic 2x2 Local Photography Collage */}
        <div className="home-collage-wrap">
          <div className="home-collage-grid">
            {COLLAGE_PHOTOS.map((photo) => (
              <div key={photo.src} className="home-collage-item">
                <img src={photo.src} alt={photo.alt} />
              </div>
            ))}
          </div>
          <div className="home-trust-float">
            <span className="pill" style={{ background: "#ffffff", border: "1px solid var(--border)", color: "var(--ink)", boxShadow: "var(--shadow-sm)" }}>
              ⭐ 4.8 Rated · 🪪 ID-Verified Pros · 🛡️ 7-Day Warranty
            </span>
          </div>
        </div>
      </section>

      {apiErr && (
        <div className="alert alert-err">Could not load services: {apiErr}</div>
      )}

      {/* 2. Most Booked in Bareilly (3 Data Points Max: Photo + Title + Price/Duration) */}
      <section>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
          <h2 className="section-title" style={{ margin: 0 }}>
            {lang === "hi" ? "🔥 सबसे ज्यादा बुक होने वाली सेवाएं" : "🔥 Most Booked in Bareilly"}
          </h2>
          <a href="/providers" style={{ fontSize: 13.5, fontWeight: 700, color: "var(--primary-dark)" }}>
            {lang === "hi" ? "सभी प्रो देखें →" : "View All Pros →"}
          </a>
        </div>
        <div className="home-popular-strip">
          {POPULAR_SERVICES.map((item) => {
            const catId = slugToCategoryId.get(item.categorySlug);
            const href = catId ? `/providers?categoryId=${catId}` : `/providers?q=${encodeURIComponent(item.titleEn)}`;
            return (
              <a key={item.id} href={href} className="home-popular-card">
                <img
                  src={`/images/services/${item.imageKey}.jpg`}
                  alt={item.titleEn}
                  className="home-popular-img"
                />
                <div style={{ padding: "12px 14px", display: "grid", gap: 4 }}>
                  <strong style={{ fontSize: 15, color: "var(--ink)" }}>
                    {lang === "hi" ? item.titleHi : item.titleEn}
                  </strong>
                  <span style={{ fontSize: 13, fontWeight: 700, color: "var(--primary-dark)" }}>
                    ₹{item.startingPrice} · {item.durationLabel}
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      </section>

      {/* 3. 3-Card Utility Strip */}
      <section className="grid-3">
        <a href="/providers?urgent=true" className="card card-interactive" style={{ display: "grid", gap: 6, background: "#fff5f5", borderColor: "#fecaca" }}>
          <strong style={{ fontSize: 16, color: "#991b1b" }}>🚨 24×7 Urgent Dispatch</strong>
          <span style={{ fontSize: 13.5, color: "var(--muted)" }}>
            Power trip, burst pipe, or AC breakdown? Find express pros ready right now.
          </span>
        </a>
        <a href="/jobs" className="card card-interactive" style={{ display: "grid", gap: 6, background: "var(--primary-soft)" }}>
          <strong style={{ fontSize: 16, color: "var(--ink)" }}>📢 Post a Job &amp; Get Bids</strong>
          <span style={{ fontSize: 13.5, color: "var(--muted)" }}>
            Painting, carpentry, or event setup? Describe your work and compare local quotes.
          </span>
        </a>
        <a href="/subscriptions" className="card card-interactive" style={{ display: "grid", gap: 6, background: "var(--success-soft)" }}>
          <strong style={{ fontSize: 16, color: "var(--ink)" }}>🔁 Daily &amp; Monthly Plans</strong>
          <span style={{ fontSize: 13.5, color: "var(--muted)" }}>
            Tiffin, maid, tutor, or daily car wash on a fixed schedule with easy pause.
          </span>
        </a>
      </section>

      {/* 4. 3-Step Safety Promise */}
      <section className="card" style={{ background: "#ffffff" }}>
        <h2 className="section-title" style={{ marginBottom: 16 }}>
          {lang === "hi" ? "🛡️ MyDistrict कैसे काम करता है" : "🛡️ How MyDistrict Keeps You Safe"}
        </h2>
        <div className="grid-3">
          <div style={{ display: "grid", gap: 4 }}>
            <span className="pill pill-blue" style={{ width: "fit-content" }}>1. Fixed Upfront Rate</span>
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--muted)" }}>
              See itemized rates &amp; optional add-ons before booking. Extra site quotes require your approval.
            </p>
          </div>
          <div style={{ display: "grid", gap: 4 }}>
            <span className="pill pill-green" style={{ width: "fit-content" }}>2. Live Track &amp; Safe Chat</span>
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--muted)" }}>
              Chat inside the app with quick-reply chips. Your personal phone number is never shared.
            </p>
          </div>
          <div style={{ display: "grid", gap: 4 }}>
            <span className="pill pill-amber" style={{ width: "fit-content" }}>3. Pay After 6-Digit OTP</span>
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--muted)" }}>
              Share the completion OTP only after work is verified, backed by our 7-day re-visit warranty.
            </p>
          </div>
        </div>
      </section>

      {/* 5. Quiet Tabbed "All Categories" Directory */}
      <section className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
          <h2 className="section-title" style={{ margin: 0 }}>
            {lang === "hi" ? "सभी सेवा श्रेणियां" : `All Service Categories (${cats.length})`}
          </h2>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {SUPER_CATEGORIES.map((sc) => {
              const active = dirSuperId === sc.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  className={`btn btn-sm ${active ? "" : "btn-outline"}`}
                  style={{ borderRadius: 999 }}
                  onClick={() => setDirSuperId(sc.id)}
                >
                  {sc.icon} {sc.shortLabel}
                </button>
              );
            })}
          </div>
        </div>
        {dirGroup && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {dirGroup.items.map((c) => {
              const minP = c.services.length > 0 ? Math.min(...c.services.map((s) => s.basePrice)) : 0;
              return (
                <a key={c.id} href={`/providers?categoryId=${c.id}`} className="service-chip">
                  <span>{c.icon || "🛠️"} {c.name}</span>
                  {minP > 0 && <span style={{ color: "var(--primary-dark)" }}>₹{minP}+</span>}
                </a>
              );
            })}
          </div>
        )}
      </section>

      {/* 6. Partner CTA Banner */}
      <section
        className="card"
        style={{
          background: "linear-gradient(135deg, #e07a5f 0%, #c8644a 100%)",
          color: "#ffffff",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 14,
        }}
      >
        <div>
          <h2 style={{ margin: "0 0 4px", fontSize: 20 }}>
            {lang === "hi" ? "क्या आप कुशल कारीगर या स्थानीय दुकानदार हैं?" : "Are you a skilled technician or local shop?"}
          </h2>
          <p style={{ margin: 0, fontSize: 14, opacity: 0.94 }}>
            Get your Verified Skill Card, receive direct local bookings, and grow your district business.
          </p>
        </div>
        <a href="/become-provider" className="btn" style={{ background: "#ffffff", color: "#c8644a" }}>
          Become a Provider →
        </a>
      </section>

      {/* Option A: Sub-Category Quick-Pick Modal */}
      {modalGroup && (
        <div className="home-modal-backdrop" onClick={() => setModalSuperId(null)}>
          <div className="home-modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 28 }}>{modalGroup.group.icon}</span>
                <div>
                  <h2 style={{ margin: 0, fontSize: 19 }}>{modalGroup.group.label}</h2>
                  <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>
                    Choose a service to see verified pros nearby
                  </p>
                </div>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setModalSuperId(null)}>
                ✕ Close
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(175px, 1fr))", gap: 10 }}>
              {modalGroup.items.map((cat) => {
                const minP = cat.services.length > 0 ? Math.min(...cat.services.map((s) => s.basePrice)) : 0;
                return (
                  <a
                    key={cat.id}
                    href={`/providers?categoryId=${cat.id}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: "12px",
                      borderRadius: 12,
                      border: "1px solid var(--border)",
                      background: "var(--bg)",
                      color: "var(--ink)",
                    }}
                  >
                    <span style={{ fontSize: 22 }}>{cat.icon || modalGroup.group.icon}</span>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.25 }}>{cat.name}</div>
                      {minP > 0 && (
                        <div style={{ fontSize: 12, color: "var(--primary-dark)", fontWeight: 600, marginTop: 2 }}>
                          Starts ₹{minP}
                        </div>
                      )}
                    </div>
                  </a>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
