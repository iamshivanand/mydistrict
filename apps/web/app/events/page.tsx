"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, API_FILES } from "../../lib/api";
import { useInfiniteScroll } from "../../lib/useInfiniteScroll";
import { SkeletonCards } from "../components/SkeletonCards";

interface EventTier {
  id: string;
  name: string;
  price: number;
  totalSeats: number;
  soldSeats: number;
}

interface CityEvent {
  id: string;
  title: string;
  category: string;
  description: string;
  venueName: string;
  addressText: string;
  posterUrl?: string | null;
  startsAt: string;
  district?: { id: string; name: string };
  tiers: EventTier[];
}

interface Pagination {
  page: number;
  hasMore: boolean;
  nextPage: number | null;
  total: number;
}

const CATS = ["ALL", "MELA", "CONCERT", "EXHIBITION", "WORKSHOP", "SPORTS"];

export default function EventsDiscoverPage() {
  const [events, setEvents] = useState<CityEvent[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [category, setCategory] = useState("ALL");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [msg, setMsg] = useState("");

  const loadEvents = useCallback(async (pageNum: number, append: boolean, cat: string, query: string) => {
    const qs = new URLSearchParams({ page: String(pageNum), limit: "12" });
    if (cat !== "ALL") qs.set("category", cat);
    if (query.trim()) qs.set("q", query.trim());
    const d = await api().get<{ events: CityEvent[]; pagination: Pagination }>(`/events?${qs.toString()}`);
    setEvents((prev) => (append ? [...prev, ...(d.events ?? [])] : d.events ?? []));
    setPagination(d.pagination ?? null);
  }, []);

  useEffect(() => {
    setLoading(true);
    loadEvents(1, false, category, q)
      .catch((e) => setMsg((e as Error).message))
      .finally(() => setLoading(false));
  }, [category, q, loadEvents]);

  const loadMore = useCallback(async () => {
    if (!pagination?.hasMore || !pagination.nextPage || loadingMore) return;
    setLoadingMore(true);
    try {
      await loadEvents(pagination.nextPage, true, category, q);
    } finally {
      setLoadingMore(false);
    }
  }, [pagination, loadingMore, loadEvents, category, q]);

  const sentinelRef = useInfiniteScroll({
    hasMore: Boolean(pagination?.hasMore),
    loadingMore,
    onLoadMore: loadMore,
  });

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <section className="hero" style={{ padding: "24px 28px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 26 }}>🎟️ City Events, Melas &amp; Workshops</h1>
            <p style={{ margin: "6px 0 0", color: "var(--muted)" }}>
              Discover verified district events, reserve seats with 10-min checkout hold, and get instant QR Passes.
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link href="/events/passes" className="btn btn-outline btn-sm">🎫 My Passes</Link>
            <Link href="/events/manage" className="btn btn-sm">+ Host / Organizer Hub</Link>
          </div>
        </div>
      </section>

      {msg ? <div className="alert">{msg}</div> : null}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {CATS.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            className={`btn btn-sm ${category === c ? "" : "btn-outline"}`}
          >
            {c}
          </button>
        ))}
        <input
          className="input"
          placeholder="Search events or venue..."
          style={{ maxWidth: 260, marginLeft: "auto" }}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {loading ? (
        <SkeletonCards count={4} />
      ) : events.length === 0 ? (
        <div className="card">No approved events match your filter right now.</div>
      ) : (
        <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
          {events.map((ev) => {
            const minPrice = ev.tiers.length ? Math.min(...ev.tiers.map((t) => t.price)) : 0;
            const totalLeft = ev.tiers.reduce((acc, t) => acc + Math.max(0, t.totalSeats - t.soldSeats), 0);
            return (
              <div key={ev.id} className="card" style={{ display: "grid", gap: 10 }}>
                {ev.posterUrl && (
                  <img
                    src={ev.posterUrl.startsWith("http") ? ev.posterUrl : `${API_FILES}${ev.posterUrl}`}
                    alt={ev.title}
                    style={{ width: "100%", height: 150, objectFit: "cover", borderRadius: 10, border: "1px solid var(--border)" }}
                  />
                )}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="pill pill-blue">{ev.category}</span>
                  <span style={{ fontSize: 12, color: "var(--muted)" }}>
                    {new Date(ev.startsAt).toLocaleDateString()} · {new Date(ev.startsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>
                <h3 style={{ margin: 0 }}>{ev.title}</h3>
                <p style={{ margin: 0, fontSize: 13.5, color: "var(--muted)" }}>{ev.description}</p>
                <div style={{ fontSize: 13 }}>
                  📍 <strong>{ev.venueName}</strong> — {ev.addressText}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                  <span style={{ fontWeight: 700, fontSize: 14 }}>
                    {minPrice === 0 ? "Free Entry" : `From ₹${minPrice}`} · {totalLeft} seats left
                  </span>
                  <Link href={`/events/${ev.id}`} className="btn btn-sm">
                    View &amp; Book →
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div ref={sentinelRef} style={{ textAlign: "center", padding: 10, color: "var(--muted)", fontSize: 12.5 }}>
        {loadingMore ? "Loading more events…" : ""}
      </div>
    </div>
  );
}
