"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, API_FILES, getStoredToken } from "../../lib/api";
import { SkillCard, type SkillCredentialItem } from "../components/SkillCard";

interface ProviderService {
  serviceId: string;
  price: number;
  active: boolean;
  service: { id: string; name: string; basePrice: number };
}

interface ProviderLeave {
  id: string;
  date: string;
  reason?: string | null;
}

interface ProviderProfile {
  id: string;
  displayName: string;
  verificationStatus: string;
  rejectionReason?: string | null;
  avgRating?: number;
  isAvailable?: boolean;
  workStartHour?: number;
  workEndHour?: number;
  skillCardNumber?: string | null;
  skillTier?: string;
  skillHeadline?: string | null;
  experienceYears?: number;
  district?: { name: string };
  services: ProviderService[];
  leaves?: ProviderLeave[];
  credentials?: SkillCredentialItem[];
}

interface ProviderBooking {
  id: string;
  status: string;
  paymentMode: string;
  paymentStatus: string;
  priceQuoted: number;
  priceFinal?: number | null;
  priceNote?: string | null;
  scheduledAt: string;
  addressText: string;
  service: { name: string };
  consumer?: { name?: string | null; phone: string };
}

export default function ProviderDashboardPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [bookings, setBookings] = useState<ProviderBooking[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [otpByBooking, setOtpByBooking] = useState<Record<string, string>>({});
  const [finalByBooking, setFinalByBooking] = useState<Record<string, string>>({});
  const [noteByBooking, setNoteByBooking] = useState<Record<string, string>>({});
  const [leaveDate, setLeaveDate] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [workStart, setWorkStart] = useState(9);
  const [workEnd, setWorkEnd] = useState(19);
  const [skillHeadline, setSkillHeadline] = useState("");
  const [experienceYears, setExperienceYears] = useState(0);
  const [credType, setCredType] = useState<"PRIOR_WORK" | "CERTIFICATE" | "DIPLOMA" | "DEGREE" | "LICENSE">("PRIOR_WORK");
  const [credTitle, setCredTitle] = useState("");
  const [credIssuer, setCredIssuer] = useState("");
  const [credYear, setCredYear] = useState("");
  const [credDesc, setCredDesc] = useState("");
  const [credFile, setCredFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ text: string; kind: "ok" | "err" } | null>(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [statusRes, bookingsRes] = await Promise.all([
        api().get<{ profile: ProviderProfile | null }>("/providers/me/status"),
        api().get<{ bookings: ProviderBooking[] }>("/bookings/mine?as=provider"),
      ]);
      setProfile(statusRes.profile);
      setBookings(bookingsRes.bookings ?? []);
      if (statusRes.profile) {
        setWorkStart(statusRes.profile.workStartHour ?? 9);
        setWorkEnd(statusRes.profile.workEndHour ?? 19);
        setSkillHeadline(statusRes.profile.skillHeadline ?? "");
        setExperienceYears(statusRes.profile.experienceYears ?? 0);
      }
      const map: Record<string, string> = {};
      for (const s of statusRes.profile?.services ?? []) {
        map[s.serviceId] = String(s.price);
      }
      setPrices(map);
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/login?next=/provider-dashboard");
      return;
    }
    loadAll();
  }, [router]);

  async function updateBooking(id: string, status: "CONFIRMED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED") {
    setMsg(null);
    try {
      const finalVal = finalByBooking[id]?.trim();
      await api().patch(`/bookings/${id}/status`, {
        status,
        ...(status === "COMPLETED"
          ? {
              otp: (otpByBooking[id] ?? "").trim(),
              ...(finalVal ? { priceFinal: Number(finalVal) } : {}),
              ...(noteByBooking[id]?.trim() ? { priceNote: noteByBooking[id].trim() } : {}),
            }
          : {}),
      });
      setMsg({ text: `Booking updated to ${status}.`, kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }


  async function saveSkillCard(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      await api().put("/providers/me/skill-card", {
        skillHeadline: skillHeadline.trim() || undefined,
        experienceYears: Number(experienceYears) || 0,
      });
      setMsg({ text: "Skill Card profile updated.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function submitCredential(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append("type", credType);
      fd.append("title", credTitle.trim());
      if (credIssuer.trim()) fd.append("issuer", credIssuer.trim());
      if (credYear.trim()) fd.append("year", credYear.trim());
      if (credDesc.trim()) fd.append("description", credDesc.trim());
      if (credFile) fd.append("document", credFile);
      await api().postForm("/providers/me/credentials", fd);
      setCredTitle("");
      setCredIssuer("");
      setCredYear("");
      setCredDesc("");
      setCredFile(null);
      setMsg({ text: "Credential submitted for admin verification.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function deleteCredential(id: string) {
    setMsg(null);
    try {
      await api().request(`/providers/me/credentials/${id}`, "DELETE");
      setMsg({ text: "Credential removed.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function toggleAvailability(nextVal: boolean) {
    setMsg(null);
    try {
      await api().put("/providers/me/availability", {
        isAvailable: nextVal,
        workStartHour: workStart,
        workEndHour: workEnd,
      });
      setMsg({ text: nextVal ? "Bookings enabled." : "New bookings paused.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }


  async function saveHours(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      await api().put("/providers/me/availability", {
        workStartHour: workStart,
        workEndHour: workEnd,
      });
      setMsg({ text: "Working hours saved.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }


  async function addLeave(e: React.FormEvent) {
    e.preventDefault();
    if (!leaveDate) return;
    setMsg(null);
    try {
      await api().post("/providers/me/leaves", { date: leaveDate, reason: leaveReason });
      setLeaveDate("");
      setLeaveReason("");
      setMsg({ text: "Leave date added.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }


  async function removeLeave(id: string) {
    try {
      await api().request(`/providers/me/leaves/${id}`, "DELETE");
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }


  async function savePricing(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setMsg(null);
    try {
      const items = profile.services.map((s) => ({
        serviceId: s.serviceId,
        price: Math.max(0, Number(prices[s.serviceId] ?? s.price)),
      }));
      await api().put("/providers/me/pricing", { items });
      setMsg({ text: "Service pricing updated!", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }


  if (loading) return <div className="card">Loading Provider Hub…</div>;

  if (!profile) {
    return (
      <div className="card" style={{ maxWidth: 540, margin: "24px auto", textAlign: "center" }}>
        <h2>Not registered as a provider yet</h2>
        <p style={{ color: "#64748b", marginBottom: 18 }}>
          Submit your KYC documents and choose your services to start receiving local bookings.
        </p>
        <a href="/become-provider" className="btn">Complete Provider Onboarding →</a>
      </div>
    );
  }

  const completed = bookings.filter((b) => b.status === "COMPLETED");
  const totalEarnings = completed.reduce((s, b) => s + (b.priceFinal ?? b.priceQuoted), 0);
  const cashEarnings = completed
    .filter((b) => b.paymentStatus === "CASH_COLLECTED")
    .reduce((s, b) => s + (b.priceFinal ?? b.priceQuoted), 0);

  return (
    <div style={{ display: "grid", gap: 22 }}>
      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <span className={`pill ${profile.verificationStatus === "APPROVED" ? "pill-green" : "pill-yellow"}`}>
            KYC: {profile.verificationStatus}
          </span>
          <h1 style={{ margin: "8px 0 4px", fontSize: 24 }}>{profile.displayName}</h1>
          <p style={{ margin: 0, color: "#64748b", fontSize: 14 }}>
            {profile.district?.name ?? "District"} · Manage availability, leaves, jobs, and pricing
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className={`btn ${profile.isAvailable === false ? "" : "btn-outline"}`}
            onClick={() => toggleAvailability(profile.isAvailable === false)}
          >
            {profile.isAvailable === false ? "Resume New Bookings" : "Pause New Bookings"}
          </button>
          <a href="/become-provider" className="btn btn-outline">Update KYC</a>
        </div>
      </div>

      {/* Earnings & Stats */}
      <div className="grid-3">
        <div className="card">
          <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700 }}>TOTAL EARNINGS</div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>₹{totalEarnings.toLocaleString("en-IN")}</div>
          <div style={{ fontSize: 12.5, color: "#64748b" }}>Cash: ₹{cashEarnings} · Online: ₹{totalEarnings - cashEarnings}</div>
        </div>
        <div className="card">
          <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700 }}>COMPLETED JOBS</div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>{completed.length}</div>
          <div style={{ fontSize: 12.5, color: "#64748b" }}>{bookings.length} total bookings</div>
        </div>
        <div className="card">
          <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700 }}>AVERAGE RATING</div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>★ {(profile.avgRating ?? 0).toFixed(1)}</div>
          <div style={{ fontSize: 12.5, color: "#64748b" }}>{profile.isAvailable === false ? "Paused" : "Active & Visible"}</div>
        </div>
      </div>

      {msg && (
        <div className={`alert ${msg.kind === "err" ? "alert-err" : "alert-ok"}`}>{msg.text}</div>
      )}

      {/* Availability & Leave / Time-Off */}
      <section className="card">
        <h2 style={{ margin: "0 0 12px", fontSize: 18 }}>Working Hours & Leave / Time-Off</h2>
        <form onSubmit={saveHours} style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 18 }}>
          <div>
            <label className="field-label">Start Hour (0-22)</label>
            <input className="input" type="number" min={0} max={22} style={{ width: 110 }} value={workStart} onChange={(e) => setWorkStart(Number(e.target.value))} />
          </div>
          <div>
            <label className="field-label">End Hour (1-23)</label>
            <input className="input" type="number" min={1} max={23} style={{ width: 110 }} value={workEnd} onChange={(e) => setWorkEnd(Number(e.target.value))} />
          </div>
          <button type="submit" className="btn btn-outline btn-sm">Save Hours</button>
        </form>

        <form onSubmit={addLeave} style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 12 }}>
          <div>
            <label className="field-label">Mark Leave Date</label>
            <input className="input" type="date" min={new Date().toISOString().slice(0, 10)} value={leaveDate} onChange={(e) => setLeaveDate(e.target.value)} required />
          </div>
          <div style={{ flex: 1, minWidth: 180 }}>
            <label className="field-label">Reason (optional)</label>
            <input className="input" placeholder="e.g. Family function / Out of town" value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-sm">+ Apply Leave</button>
        </form>

        {(profile.leaves ?? []).length > 0 && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {(profile.leaves ?? []).map((l) => (
              <span key={l.id} className="pill pill-yellow" style={{ gap: 8 }}>
                {l.date}{l.reason ? ` · ${l.reason}` : ""}
                <button
                  type="button"
                  onClick={() => removeLeave(l.id)}
                  style={{ border: "none", background: "transparent", cursor: "pointer", fontWeight: 800, color: "#92400e" }}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Incoming Jobs */}
      <section className="card">
        <h2 style={{ margin: "0 0 14px", fontSize: 18 }}>Incoming & Active Jobs ({bookings.length})</h2>
        {bookings.length === 0 ? (
          <p style={{ color: "#64748b", margin: 0 }}>No bookings assigned yet.</p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {bookings.map((b) => (
              <div key={b.id} style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <strong>{b.service?.name} · ₹{b.priceFinal ?? b.priceQuoted}</strong>
                  <span className="pill pill-blue">{b.status} · {b.paymentMode} ({b.paymentStatus})</span>
                </div>
                <p style={{ margin: "6px 0", fontSize: 13.5, color: "#475569" }}>
                  Customer: {b.consumer?.name || "Customer"} ({b.consumer?.phone ?? "—"}) · Scheduled: {new Date(b.scheduledAt).toLocaleString()}
                </p>
                <p style={{ margin: "0 0 10px", fontSize: 13.5, color: "#64748b" }}>
                  Address: {b.addressText}
                </p>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  {b.status === "REQUESTED" && (
                    <>
                      <button type="button" className="btn btn-sm" onClick={() => updateBooking(b.id, "CONFIRMED")}>Accept Booking</button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => updateBooking(b.id, "CANCELLED")}>Decline</button>
                    </>
                  )}
                  {b.status === "CONFIRMED" && (
                    <button type="button" className="btn btn-sm" onClick={() => updateBooking(b.id, "IN_PROGRESS")}>Start Job</button>
                  )}
                  {b.status === "IN_PROGRESS" && (
                    <>
                      <input
                        className="input"
                        style={{ maxWidth: 150 }}
                        placeholder="Customer 6-digit OTP"
                        value={otpByBooking[b.id] ?? ""}
                        onChange={(e) => setOtpByBooking({ ...otpByBooking, [b.id]: e.target.value })}
                      />
                      <input
                        className="input"
                        type="number"
                        style={{ maxWidth: 130 }}
                        placeholder={`Final ₹ (${b.priceQuoted})`}
                        value={finalByBooking[b.id] ?? ""}
                        onChange={(e) => setFinalByBooking({ ...finalByBooking, [b.id]: e.target.value })}
                      />
                      <input
                        className="input"
                        style={{ maxWidth: 200 }}
                        placeholder="Billing note (optional)"
                        value={noteByBooking[b.id] ?? ""}
                        onChange={(e) => setNoteByBooking({ ...noteByBooking, [b.id]: e.target.value })}
                      />
                      <button type="button" className="btn btn-sm" onClick={() => updateBooking(b.id, "COMPLETED")}>
                        Complete Job
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Pricing */}
      <section className="card">
        <h2 style={{ margin: "0 0 14px", fontSize: 18 }}>My Service Pricing</h2>
        <form onSubmit={savePricing} style={{ display: "grid", gap: 12, maxWidth: 520 }}>
          {profile.services.map((s) => (
            <div key={s.serviceId} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <span style={{ fontWeight: 600 }}>{s.service.name}</span>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span>₹</span>
                <input
                  className="input"
                  type="number"
                  min={0}
                  style={{ width: 120 }}
                  value={prices[s.serviceId] ?? String(s.price)}
                  onChange={(e) => setPrices({ ...prices, [s.serviceId]: e.target.value })}
                />
              </div>
            </div>
          ))}
          <button type="submit" className="btn" style={{ width: "fit-content" }}>Save Pricing</button>
        </form>
      </section>

      {/* Digital Skill Card & Credentials */}
      <section className="card" style={{ display: "grid", gap: 16 }}>
        <div>
          <h2 style={{ margin: "0 0 6px", fontSize: 18 }}>My Verified Skill Card</h2>
          <p style={{ margin: 0, fontSize: 13.5, color: "#64748b" }}>
            Upgrade your card tier by adding prior work photos or verified diplomas/certificates.
          </p>
        </div>

        <SkillCard provider={profile} showShare={profile.verificationStatus === "APPROVED"} />

        <form onSubmit={saveSkillCard} style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <label className="field-label">Skill Headline</label>
            <input
              className="input"
              placeholder="e.g. Certified Split AC & Inverter Technician"
              value={skillHeadline}
              onChange={(e) => setSkillHeadline(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Years of Experience</label>
            <input
              className="input"
              type="number"
              min={0}
              max={60}
              style={{ width: 130 }}
              value={experienceYears}
              onChange={(e) => setExperienceYears(Number(e.target.value))}
            />
          </div>
          <button type="submit" className="btn btn-outline btn-sm">Update Card Info</button>
        </form>

        <form onSubmit={submitCredential} style={{ borderTop: "1px solid var(--border)", paddingTop: 14, display: "grid", gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>Add Prior Work, Diploma or Certificate</h3>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <select className="select" style={{ width: 170 }} value={credType} onChange={(e) => setCredType(e.target.value as never)}>
              <option value="PRIOR_WORK">Prior Work Sample</option>
              <option value="CERTIFICATE">Certificate</option>
              <option value="DIPLOMA">Diploma / ITI</option>
              <option value="DEGREE">Degree</option>
              <option value="LICENSE">Trade License</option>
            </select>
            <input
              className="input"
              style={{ flex: 1, minWidth: 200 }}
              required
              placeholder="Title (e.g. ITI Electrician / Daikin AC Install)"
              value={credTitle}
              onChange={(e) => setCredTitle(e.target.value)}
            />
            <input
              className="input"
              style={{ width: 180 }}
              placeholder="Issuer / Client (optional)"
              value={credIssuer}
              onChange={(e) => setCredIssuer(e.target.value)}
            />
            <input
              className="input"
              type="number"
              style={{ width: 100 }}
              placeholder="Year"
              value={credYear}
              onChange={(e) => setCredYear(e.target.value)}
            />
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <input
              className="input"
              style={{ flex: 1, minWidth: 220 }}
              placeholder="Short description of work or credential (optional)"
              value={credDesc}
              onChange={(e) => setCredDesc(e.target.value)}
            />
            <input
              type="file"
              accept="image/*,application/pdf"
              onChange={(e) => setCredFile(e.target.files?.[0] ?? null)}
            />
            <button type="submit" className="btn btn-sm">+ Submit for Verification</button>
          </div>
        </form>

        {(profile.credentials ?? []).length > 0 && (
          <div style={{ display: "grid", gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>Submitted Credentials ({profile.credentials?.length})</h3>
            {(profile.credentials ?? []).map((c) => (
              <div
                key={c.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: "10px 12px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <strong>{c.title}</strong>{" "}
                  <span className="pill pill-blue" style={{ fontSize: 11 }}>{c.type.replace("_", " ")}</span>{" "}
                  <span className={`pill ${c.status === "APPROVED" ? "pill-green" : c.status === "REJECTED" ? "pill-red" : "pill-yellow"}`} style={{ fontSize: 11 }}>
                    {c.status}
                  </span>
                  {(c.issuer || c.year) && (
                    <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 2 }}>
                      {[c.issuer, c.year].filter(Boolean).join(" · ")}
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  {c.documentUrl && (
                    <a href={`${API_FILES}${c.documentUrl}`} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                      View Proof
                    </a>
                  )}
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => deleteCredential(c.id)}>
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
