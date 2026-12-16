"use client";
import { useCallback, useEffect, useState } from "react";
import { api, getStoredToken } from "../../lib/api";
import { useInfiniteScroll } from "../../lib/useInfiniteScroll";

interface Notice {
  id: string;
  category: string;
  title: string;
  body: string;
  contactInfo?: string | null;
  createdAt: string;
  district?: { name: string } | null;
  author?: { name?: string | null } | null;
}

interface Helpline {
  name: string;
  number: string;
  tag: string;
}

const CAT_BADGE: Record<string, string> = {
  ALERT: "pill-amber",
  BLOOD_HELP: "pill-red",
  LOST_FOUND: "pill-blue",
  POWER_WATER: "pill-yellow",
  CIVIC: "pill-green",
};

export default function CommunityPage() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [helplines, setHelplines] = useState<Helpline[]>([]);
  const [districts, setDistricts] = useState<{ id: string; name: string }[]>([]);
  const [districtId, setDistrictId] = useState("");
  const [category, setCategory] = useState("");
  const [form, setForm] = useState({
    category: "ALERT",
    districtId: "",
    title: "",
    body: "",
    contactInfo: "",
  });
  const [msg, setMsg] = useState<{ text: string; kind: "ok" | "err" } | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadNotices = useCallback(async () => {
    const params = new URLSearchParams({ page: "1", limit: "15" });
    if (districtId) params.set("districtId", districtId);
    if (category) params.set("category", category);
    const res = await api().get<{ notices: Notice[]; helplines: Helpline[]; pagination?: { hasMore: boolean } }>(
      `/notices?${params.toString()}`
    );
    setNotices(res.notices ?? []);
    setHelplines(res.helplines ?? []);
    setPage(1);
    setHasMore(Boolean(res.pagination?.hasMore));
  }, [districtId, category]);

  useEffect(() => {
    api().get<{ districts: typeof districts }>("/catalog/districts").then((d) => setDistricts(d.districts ?? [])).catch(() => {});
  }, []);

  useEffect(() => {
    loadNotices().catch(() => {});
  }, [loadNotices]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({ page: String(nextPage), limit: "15" });
      if (districtId) params.set("districtId", districtId);
      if (category) params.set("category", category);
      const res = await api().get<{ notices: Notice[]; pagination?: { hasMore: boolean } }>(
        `/notices?${params.toString()}`
      );
      setNotices((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...(res.notices ?? []).filter((x) => !seen.has(x.id))];
      });
      setPage(nextPage);
      setHasMore(Boolean(res.pagination?.hasMore));
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page, districtId, category]);

  const sentinelRef = useInfiniteScroll({ hasMore, loadingMore, onLoadMore: loadMore });

  async function submitNotice(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!getStoredToken()) {
      setMsg({ text: "Please sign in first to post a community notice.", kind: "err" });
      return;
    }
    try {
      await api().post("/notices", form);
      setForm({ category: "ALERT", districtId: "", title: "", body: "", contactInfo: "" });
      setMsg({ text: "Submitted! Notices go live once approved by an admin.", kind: "ok" });
      loadNotices();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <div className="hero" style={{ padding: "28px 28px", marginBottom: 0 }}>
        <h1 style={{ fontSize: 28, marginBottom: 8 }}>District Community &amp; Civic Noticeboard</h1>
        <p style={{ margin: 0 }}>
          Verified local alerts, power/water updates, blood donor requests, lost &amp; found, and 24×7 emergency helplines.
        </p>
      </div>

      {/* Civic Helplines */}
      <section className="card">
        <h2 style={{ margin: "0 0 12px", fontSize: 18 }}>24×7 District &amp; Civic Helplines</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 10 }}>
          {helplines.map((h) => (
            <div key={h.number} style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 12, background: "#f8fafc" }}>
              <span className="pill pill-blue" style={{ fontSize: 11 }}>{h.tag}</span>
              <div style={{ fontWeight: 700, marginTop: 6 }}>{h.name}</div>
              <a href={`tel:${h.number}`} style={{ fontSize: 18, fontWeight: 800, color: "#2563eb" }}>
                📞 {h.number}
              </a>
            </div>
          ))}
        </div>
      </section>

      <div className="detail-layout">
        {/* Notice Feed */}
        <div style={{ display: "grid", gap: 14 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <h2 style={{ margin: 0, fontSize: 18, flex: 1 }}>Verified Local Notices ({notices.length})</h2>
            <select className="select" style={{ width: 170 }} value={districtId} onChange={(e) => setDistrictId(e.target.value)}>
              <option value="">All Districts</option>
              {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <select className="select" style={{ width: 170 }} value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All Categories</option>
              <option value="ALERT">Local Alert</option>
              <option value="BLOOD_HELP">Blood / Medical Help</option>
              <option value="POWER_WATER">Power / Water</option>
              <option value="LOST_FOUND">Lost &amp; Found</option>
              <option value="CIVIC">Civic Update</option>
            </select>
          </div>

          {notices.length === 0 ? (
            <div className="card" style={{ color: "#64748b" }}>No approved community notices yet for this filter.</div>
          ) : (
            notices.map((n) => (
              <div key={n.id} className="card">
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <span className={`pill ${CAT_BADGE[n.category] ?? "pill-blue"}`}>{n.category.replace("_", " ")}</span>
                  <span style={{ fontSize: 12, color: "#64748b" }}>
                    {n.district?.name ? `${n.district.name} · ` : ""}
                    {new Date(n.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <h3 style={{ margin: "8px 0 4px", fontSize: 16.5 }}>{n.title}</h3>
                <p style={{ margin: 0, color: "#475569", fontSize: 14, lineHeight: 1.55 }}>{n.body}</p>
                {n.contactInfo && (
                  <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600, color: "#2563eb" }}>
                    Contact: {n.contactInfo}
                  </div>
                )}
              </div>
            ))
          )}
          <div ref={sentinelRef} style={{ padding: "12px 0", textAlign: "center", color: "#64748b", fontSize: 13 }}>
            {loadingMore ? "Loading more notices…" : ""}
          </div>
        </div>

        {/* Post Form */}
        <div className="card" style={{ position: "sticky", top: 84 }}>
          <h3 style={{ margin: "0 0 12px" }}>Post a Community Notice</h3>
          <form onSubmit={submitNotice} style={{ display: "grid", gap: 10 }}>
            <select className="select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="ALERT">Local Alert</option>
              <option value="BLOOD_HELP">Blood / Medical Help</option>
              <option value="POWER_WATER">Power / Water Schedule</option>
              <option value="LOST_FOUND">Lost &amp; Found</option>
              <option value="CIVIC">Civic Update</option>
            </select>
            <select className="select" value={form.districtId} onChange={(e) => setForm({ ...form, districtId: e.target.value })}>
              <option value="">All Districts (General)</option>
              {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <input
              className="input"
              required
              placeholder="Title (e.g. O+ Blood Needed at District Hospital)"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
            <textarea
              className="input"
              rows={3}
              required
              placeholder="Details..."
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
            />
            <input
              className="input"
              placeholder="Contact phone / location (optional)"
              value={form.contactInfo}
              onChange={(e) => setForm({ ...form, contactInfo: e.target.value })}
            />
            <button type="submit" className="btn">Submit for Review</button>
          </form>
          {msg && <div className={`alert ${msg.kind === "err" ? "alert-err" : "alert-ok"}`}>{msg.text}</div>}
        </div>
      </div>
    </div>
  );
}
