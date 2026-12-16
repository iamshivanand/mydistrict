"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api, API_FILES, getStoredToken } from "../../lib/api";

interface District {
  id: string;
  name: string;
}

interface CategoryItem {
  id: string;
  name: string;
}

interface JobBid {
  id: string;
  price: number;
  etaNote?: string | null;
  message?: string | null;
  status: string;
  provider: {
    id: string;
    name?: string | null;
    providerProfile?: { id: string; displayName: string; avgRating: number; skillCardNumber?: string | null } | null;
  };
}

interface JobRow {
  id: string;
  title: string;
  description: string;
  addressText: string;
  pincode?: string | null;
  budgetMax?: number | null;
  status: string;
  bookingId?: string | null;
  district?: { name: string };
  category?: { id: string; name: string } | null;
  photoUrls?: string[];
  bids: JobBid[];
}

export default function JobsBiddingPage() {
  const [tab, setTab] = useState<"mine" | "open">("mine");
  const [districts, setDistricts] = useState<District[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [msg, setMsg] = useState("");

  // Post job form
  const [districtId, setDistrictId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [addressText, setAddressText] = useState("");
  const [pincode, setPincode] = useState("");
  const [budgetMax, setBudgetMax] = useState("");
  const [jobPhotos, setJobPhotos] = useState<File[]>([]);

  // Provider bid state
  const [bidPrice, setBidPrice] = useState<Record<string, string>>({});
  const [bidEta, setBidEta] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!getStoredToken()) {
      window.location.href = "/login?next=/jobs";
      return;
    }
    try {
      const [dRes, cRes, jRes] = await Promise.all([
        api().get<{ districts: District[] }>("/catalog/districts"),
        api().get<{ categories: CategoryItem[] }>("/catalog/categories"),
        api().get<{ jobs: JobRow[] }>(tab === "mine" ? "/jobs?mine=true" : "/jobs"),
      ]);
      const dists = dRes.districts ?? [];
      setDistricts(dists);
      setCategories(cRes.categories ?? []);
      if (!districtId && dists[0]) setDistrictId(dists[0].id);
      setJobs(jRes.jobs ?? []);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }, [tab, districtId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function postJob(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      const res = await api().post<{ job: { id: string } }>("/jobs", {
        districtId: districtId || districts[0]?.id,
        ...(categoryId ? { categoryId } : {}),
        title,
        description,
        addressText,
        pincode,
        ...(budgetMax ? { budgetMax: Number(budgetMax) } : {}),
      });
      if (jobPhotos.length > 0 && res.job?.id) {
        const fd = new FormData();
        jobPhotos.slice(0, 4).forEach((f) => fd.append("photos", f));
        await api().postForm(`/jobs/${res.job.id}/photos`, fd);
      }
      setTitle("");
      setDescription("");
      setAddressText("");
      setPincode("");
      setBudgetMax("");
      setJobPhotos([]);
      setMsg("✓ Job posted! Nearby verified providers can now send bids.");
      await load();
    } catch (err) {
      setMsg(`Error: ${(err as Error).message}`);
    }
  }

  async function acceptBid(jobId: string, bidId: string) {
    setMsg("");
    try {
      const res = await api().post<{ booking: { id: string } }>(`/jobs/${jobId}/accept-bid`, { bidId });
      setMsg(`✓ Bid accepted! Booking #${res.booking.id.slice(-6)} confirmed.`);
      await load();
    } catch (err) {
      setMsg(`Error: ${(err as Error).message}`);
    }
  }

  async function placeBid(jobId: string) {
    const price = Number(bidPrice[jobId]);
    if (!price) return;
    setMsg("");
    try {
      await api().post(`/jobs/${jobId}/bid`, {
        price,
        etaNote: bidEta[jobId] || "Can visit today",
      });
      setMsg("✓ Bid sent to customer!");
      await load();
    } catch (err) {
      setMsg(`Error: ${(err as Error).message}`);
    }
  }

  return (
    <div style={{ maxWidth: 920, margin: "20px auto", display: "grid", gap: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <h1 style={{ margin: 0 }}>📢 Post a Job &amp; Compare Bids</h1>
          <p style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: 13.5 }}>
            Describe your work once and get competitive quotes from verified providers in your district.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className={`btn btn-sm ${tab === "mine" ? "" : "btn-outline"}`} onClick={() => setTab("mine")}>
            My Posted Jobs
          </button>
          <button type="button" className={`btn btn-sm ${tab === "open" ? "" : "btn-outline"}`} onClick={() => setTab("open")}>
            Provider Bid Board
          </button>
        </div>
      </div>

      {msg && (
        <div className="card" style={{ background: msg.startsWith("Error") ? "#fef2f2" : "#f0fdf4" }}>{msg}</div>
      )}

      {tab === "mine" && (
        <form onSubmit={postJob} className="card" style={{ display: "grid", gap: 10 }}>
          <h3 style={{ margin: 0 }}>+ Post a New Custom Job</h3>
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
            <select className="input" value={districtId} onChange={(e) => setDistrictId(e.target.value)}>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Any Category (General)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input className="input" placeholder="Job Title (e.g. Bathroom pipe & tile repair)" value={title} onChange={(e) => setTitle(e.target.value)} required />
            <input className="input" placeholder="Address *" value={addressText} onChange={(e) => setAddressText(e.target.value)} required />
            <input className="input" placeholder="Pincode" maxLength={6} value={pincode} onChange={(e) => setPincode(e.target.value)} />
            <input className="input" type="number" min={0} placeholder="Max Budget ₹ (optional)" value={budgetMax} onChange={(e) => setBudgetMax(e.target.value)} />
          </div>
          <textarea className="input" rows={2} placeholder="Describe the problem..." value={description} onChange={(e) => setDescription(e.target.value)} required />
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <label className="btn btn-outline btn-sm" style={{ cursor: "pointer" }}>
              📷 Attach Photos ({jobPhotos.length}/4)
              <input
                type="file"
                accept="image/*"
                multiple
                style={{ display: "none" }}
                onChange={(e) => setJobPhotos(Array.from(e.target.files ?? []).slice(0, 4))}
              />
            </label>
            <button className="btn" type="submit" style={{ width: "fit-content" }}>Post Job for Bids</button>
          </div>
        </form>
      )}

      <div style={{ display: "grid", gap: 12 }}>
        {jobs.length === 0 ? (
          <div className="card">No jobs found in this view.</div>
        ) : (
          jobs.map((j) => (
            <div key={j.id} className="card" style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                <strong>{j.title}</strong>
                <span className={`pill ${j.status === "BOOKED" ? "pill-green" : "pill-blue"}`}>
                  {j.status} {j.budgetMax ? `· Budget ₹${j.budgetMax}` : ""}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 13.5, color: "#475569" }}>{j.description}</p>
              {j.photoUrls && j.photoUrls.length > 0 && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {j.photoUrls.map((url, idx) => {
                    const src = url.startsWith("http") ? url : `${API_FILES}${url}`;
                    return (
                      <a key={idx} href={src} target="_blank" rel="noopener noreferrer">
                        <img src={src} alt={`Job photo ${idx + 1}`} style={{ width: 84, height: 64, objectFit: "cover", borderRadius: 8, border: "1px solid var(--border)" }} />
                      </a>
                    );
                  })}
                </div>
              )}
              <div style={{ fontSize: 12.5, color: "#64748b" }}>
                📍 {j.addressText} {j.pincode ? `(${j.pincode})` : ""} · {j.district?.name} {j.category ? `· 🏷️ ${j.category.name}` : ""}
              </div>

              {tab === "mine" && j.bids.length > 0 && (
                <div style={{ display: "grid", gap: 6, borderTop: "1px solid var(--border)", paddingTop: 10 }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>Bids Received ({j.bids.length})</div>
                  {(() => {
                    const minPrice = Math.min(...j.bids.map((b) => b.price));
                    const maxRating = Math.max(...j.bids.map((b) => b.provider.providerProfile?.avgRating ?? 0));
                    return j.bids.map((b) => (
                      <div key={b.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 10px", background: "#f8fafc", borderRadius: 8, flexWrap: "wrap", gap: 8 }}>
                        <div>
                          <strong>{b.provider.providerProfile?.displayName || b.provider.name || "Provider"}</strong>{" "}
                          {b.provider.providerProfile?.avgRating ? `★ ${b.provider.providerProfile.avgRating.toFixed(1)}` : ""}{" "}
                          {b.price === minPrice && j.bids.length > 1 && <span className="pill pill-green" style={{ fontSize: 10.5 }}>Lowest Quote</span>}{" "}
                          {(b.provider.providerProfile?.avgRating ?? 0) === maxRating && maxRating > 0 && j.bids.length > 1 && (
                            <span className="pill pill-blue" style={{ fontSize: 10.5 }}>Top Rated</span>
                          )}
                          <div style={{ fontSize: 12, color: "#64748b" }}>
                            ₹{b.price} · {b.etaNote || "Available"}
                          </div>
                        </div>
                        {j.status === "OPEN" ? (
                          <button type="button" className="btn btn-sm" onClick={() => void acceptBid(j.id, b.id)}>
                            Accept ₹{b.price} &amp; Book
                          </button>
                        ) : b.status === "ACCEPTED" ? (
                          <Link href="/bookings" className="pill pill-green">Accepted — View Booking →</Link>
                        ) : null}
                      </div>
                    ));
                  })()}
                </div>
              )}

              {tab === "open" && j.status === "OPEN" && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", borderTop: "1px solid var(--border)", paddingTop: 10 }}>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    placeholder="Your Bid ₹"
                    style={{ width: 130 }}
                    value={bidPrice[j.id] ?? ""}
                    onChange={(e) => setBidPrice((m) => ({ ...m, [j.id]: e.target.value }))}
                  />
                  <input
                    className="input"
                    placeholder="ETA / Note (e.g. Today 4 PM)"
                    style={{ flex: 1 }}
                    value={bidEta[j.id] ?? ""}
                    onChange={(e) => setBidEta((m) => ({ ...m, [j.id]: e.target.value }))}
                  />
                  <button type="button" className="btn btn-sm" onClick={() => void placeBid(j.id)}>
                    Submit Bid
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
