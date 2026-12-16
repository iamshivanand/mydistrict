"use client";
import { useEffect, useState } from "react";
import { api, getStoredToken } from "../../lib/api";

interface DisputeRow {
  id: string;
  bookingId?: string | null;
  eventBookingId?: string | null;
  subject: string;
  description: string;
  status: string;
  resolutionNote?: string | null;
  createdAt: string;
}

const FAQS = [
  {
    q: "How do I sign in to MyDistrict?",
    a: "Click Sign In and enter your 10-digit Indian mobile number. You will receive a 6-digit OTP to verify your identity—no password required.",
  },
  {
    q: "What is the 6-digit Completion OTP?",
    a: "Each booking generates a private 6-digit completion code visible in My Bookings. Share it with your provider at your doorstep only after the job is finished.",
  },
  {
    q: "Can I pay in cash after the service?",
    a: "Yes. You can choose either Cash on Completion (Offline) or Online Payment (Razorpay) when creating a booking.",
  },
  {
    q: "How does the 7-Day Workmanship Warranty work?",
    a: "Every completed service booking includes a 7-day warranty. If the issue recurs, open My Bookings and click 7-Day Warranty Issue or raise a support dispute below.",
  },
  {
    q: "How do professionals join MyDistrict?",
    a: "Sign in with your mobile number, visit Become Provider, submit your ID & address proof along with your service categories (or create your own custom service), and wait for KYC approval.",
  },
];

export default function HelpPage() {
  const [disputes, setDisputes] = useState<DisputeRow[]>([]);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [bookingId, setBookingId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<{ text: string; kind: "ok" | "err" } | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);

  async function loadDisputes() {
    if (!getStoredToken()) return;
    setLoggedIn(true);
    try {
      const res = await api().get<{ disputes: DisputeRow[] }>("/disputes/mine");
      setDisputes(res.disputes ?? []);
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    void loadDisputes();
  }, []);

  async function submitDispute(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!getStoredToken()) {
      setMsg({ text: "Please sign in first to submit a support ticket.", kind: "err" });
      return;
    }
    setSubmitting(true);
    try {
      await api().post("/disputes", {
        subject: subject.trim(),
        description: description.trim(),
        ...(bookingId.trim() ? { bookingId: bookingId.trim() } : {}),
      });
      setSubject("");
      setDescription("");
      setBookingId("");
      setMsg({ text: "✓ Support ticket submitted! Our team will review it shortly.", kind: "ok" });
      await loadDisputes();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 22, maxWidth: 820, margin: "0 auto" }}>
      <div className="card">
        <span className="pill pill-blue" style={{ marginBottom: 10 }}>Help &amp; Support Center</span>
        <h1 style={{ margin: "0 0 8px", fontSize: 26 }}>FAQs &amp; Support Tickets</h1>
        <p style={{ margin: 0, color: "#64748b", fontSize: 14 }}>
          Answers on bookings, OTP safety, payments, or raise a support dispute directly with our district team.
        </p>
      </div>

      {/* Raise a Support Ticket */}
      <div className="card" style={{ display: "grid", gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>🛡️ Raise a Support Ticket / Dispute</h2>
        {msg && <div className={`alert ${msg.kind === "err" ? "alert-err" : "alert-ok"}`}>{msg.text}</div>}
        <form onSubmit={submitDispute} style={{ display: "grid", gap: 10 }}>
          <div className="grid-2">
            <input
              className="input"
              required
              placeholder="Subject (e.g. Overcharged / Provider late)"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
            <input
              className="input"
              placeholder="Booking ID (optional)"
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
            />
          </div>
          <textarea
            className="input"
            rows={3}
            required
            placeholder="Describe your issue in detail (min 10 characters)..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div>
            <button type="submit" className="btn btn-sm" disabled={submitting}>
              {submitting ? "Submitting…" : "Submit Support Ticket"}
            </button>
          </div>
        </form>

        {loggedIn && disputes.length > 0 && (
          <div style={{ display: "grid", gap: 8, marginTop: 8, paddingTop: 12, borderTop: "1px solid var(--border)" }}>
            <strong style={{ fontSize: 14 }}>My Support Tickets ({disputes.length})</strong>
            {disputes.map((d) => (
              <div key={d.id} style={{ padding: 10, borderRadius: 10, border: "1px solid var(--border)", background: "#f8fafc" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <strong>{d.subject}</strong>
                  <span className={`pill ${d.status === "RESOLVED" ? "pill-green" : d.status === "DISMISSED" ? "pill-red" : "pill-amber"}`}>
                    {d.status}
                  </span>
                </div>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "#475569" }}>{d.description}</p>
                {d.resolutionNote && (
                  <div style={{ marginTop: 6, fontSize: 12.5, color: "#15803d", fontWeight: 600 }}>
                    Resolution: {d.resolutionNote}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        {FAQS.map((item) => (
          <details className="faq-item" key={item.q} open>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
