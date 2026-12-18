"use client";
import { useCallback, useEffect, useState } from "react";
import { api, API_FILES } from "../../lib/api";
import { useInfiniteScroll } from "../../lib/useInfiniteScroll";
import { MapView } from "../components/MapView";
import { ServiceDetailsBadges } from "../components/ServiceSpecificUI";
import { CompletionProofCard } from "../components/service-modules/CompletionProofCard";
import { InvoiceModal, type InvoiceData } from "../components/InvoiceModal";
import { useRealtime } from "../../lib/useRealtime";
import { useWebLang } from "../../lib/i18n";
import { VoiceNoteRecorder } from "../components/VoiceNoteRecorder";
import { MaskedCallModal } from "../components/MaskedCallModal";

interface BookingRow {
  id: string;
  status: string;
  paymentStatus: string;
  paymentMode: "ONLINE" | "OFFLINE";
  priceQuoted: number;
  priceFinal?: number | null;
  priceNote?: string | null;
  isUrgent?: boolean;
  recipientName?: string | null;
  recipientPhone?: string | null;
  issuePhotoUrls?: string[];
  completionPhotoUrls?: string[];
  completionProof?: Record<string, unknown> | null;
  quoteApprovalStatus?: string;
  quoteProposedPrice?: number | null;
  quoteNote?: string | null;
  quoteItems?: Array<{ label: string; qty: number; unitPrice: number }> | null;
  warrantyUntil?: string | null;
  warrantyClaimedAt?: string | null;
  warrantyIssue?: string | null;
  assignedStaffName?: string | null;
  acceptDeadlineAt?: string | null;
  reassignedCount?: number;
  serviceDetails?: Record<string, unknown> | null;
  scheduledAt: string;
  addressText?: string;
  landmark?: string | null;
  providerCheckedInAt?: string | null;
  tokenAmount?: number;
  providerLat?: number | null;
  providerLng?: number | null;
  locationUpdatedAt?: string | null;
  service: { name: string; category?: { slug: string; name: string; uiConfig?: Record<string, unknown> | null } | null };
  provider?: { id: string; name?: string | null };
  review?: { rating: number } | null;
}

interface ChatMsg {
  id: string;
  senderRole: string;
  kind?: string;
  body: string;
  audioUrl?: string | null;
  audioDurationSec?: number | null;
  createdAt: string;
}

export default function Bookings() {
  const { lang, ui } = useWebLang();
  const trackerSteps = lang === "hi"
    ? ["अनुरोध", "पुष्टि", "रास्ते में", "काम जारी", "पूर्ण"]
    : ["Requested", "Confirmed", "On The Way", "Working", "Done"];
  const [list, setList] = useState<BookingRow[]>([]);
  const [msg, setMsg] = useState("");
  const [moreId, setMoreId] = useState<string | null>(null);
  const [otpById, setOtpById] = useState<Record<string, string>>({});
  const [callTarget, setCallTarget] = useState<{ bookingId: string; peerLabel: string; offer?: RTCSessionDescriptionInit | null } | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleAt, setRescheduleAt] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [chatId, setChatId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [chatText, setChatText] = useState("");
  const [warrantyId, setWarrantyId] = useState<string | null>(null);
  const [warrantyIssue, setWarrantyIssue] = useState("");
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [invoiceModal, setInvoiceModal] = useState<InvoiceData | null>(null);
  const [disputeId, setDisputeId] = useState<string | null>(null);
  const [disputeSubject, setDisputeSubject] = useState("");
  const [disputeDesc, setDisputeDesc] = useState("");
  const [reviewFiles, setReviewFiles] = useState<FileList | null>(null);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(() => {
    api()
      .get<{ bookings: BookingRow[]; pagination?: { hasMore: boolean } }>("/bookings/mine?page=1&limit=15")
      .then((d) => {
        setList(d.bookings ?? []);
        setPage(1);
        setHasMore(Boolean(d.pagination?.hasMore));
      })
      .catch((e) => setMsg(String(e)));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtime((type) => {
    if (type === "booking_update" || type === "location_update") {
      load();
    } else if (type === "chat_message" && chatId) {
      api().get<{ messages: ChatMsg[] }>(`/bookings/${chatId}/messages`).then((r) => setChatMessages(r.messages ?? [])).catch(() => {});
    }
  });

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const d = await api().get<{ bookings: BookingRow[]; pagination?: { hasMore: boolean } }>(
        `/bookings/mine?page=${nextPage}&limit=15`
      );
      setList((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...(d.bookings ?? []).filter((x) => !seen.has(x.id))];
      });
      setPage(nextPage);
      setHasMore(Boolean(d.pagination?.hasMore));
    } catch (e) {
      setMsg(String(e));
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, page]);

  const sentinelRef = useInfiniteScroll({ hasMore, loadingMore, onLoadMore: loadMore });

  async function showCode(id: string) {
    try {
      const d = await api().get<{ code: string }>(`/bookings/${id}/completion-code`);
      setOtpById((prev) => ({ ...prev, [id]: d.code }));
      setMsg(`Share this OTP with provider at completion: ${d.code}`);
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function payOnline(bookingId: string) {
    try {
      const ord = await api().post<{ orderId: string; keyId?: string; amount: number; currency: string; mock?: boolean }>(
        "/payments/razorpay/order",
        { bookingId }
      );
      if (ord.mock || !(window as unknown as { Razorpay?: unknown }).Razorpay) {
        await api().post("/payments/razorpay/verify", {
          bookingId,
          razorpay_order_id: ord.orderId,
          razorpay_payment_id: `pay_web_${Date.now()}`,
          razorpay_signature: "mock_sig",
        });
        setMsg("Online payment completed!");
        load();
        return;
      }
      const Rzp = (window as unknown as { Razorpay: new (opts: Record<string, unknown>) => { open: () => void } }).Razorpay;
      new Rzp({
        key: ord.keyId,
        amount: ord.amount,
        currency: ord.currency,
        name: "MyDistrict Services",
        order_id: ord.orderId,
        handler: async (resp: { razorpay_payment_id: string; razorpay_signature: string }) => {
          await api().post("/payments/razorpay/verify", {
            bookingId,
            razorpay_order_id: ord.orderId,
            razorpay_payment_id: resp.razorpay_payment_id,
            razorpay_signature: resp.razorpay_signature,
          });
          setMsg("✓ Online payment verified & completed!");
          load();
        },
      }).open();
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function respondQuote(bookingId: string, action: "APPROVE" | "REJECT") {
    try {
      await api().post(`/bookings/${bookingId}/quote-respond`, { action });
      setMsg(`Estimate ${action === "APPROVE" ? "approved" : "declined"}.`);
      load();
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function uploadPhotos(bookingId: string, files: FileList | null) {
    if (!files || files.length === 0) return;
    try {
      const fd = new FormData();
      Array.from(files).slice(0, 4).forEach((f) => fd.append("photos", f));
      await api().postForm(`/bookings/${bookingId}/photos`, fd);
      setMsg("Problem photos uploaded!");
      load();
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function openChat(bookingId: string) {
    if (chatId === bookingId) {
      setChatId(null);
      return;
    }
    setChatId(bookingId);
    try {
      const res = await api().get<{ messages: ChatMsg[] }>(`/bookings/${bookingId}/messages`);
      setChatMessages(res.messages ?? []);
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function sendChat(bookingId: string, overrideText?: string) {
    const body = (overrideText ?? chatText).trim();
    if (!body) return;
    try {
      await api().post(`/bookings/${bookingId}/messages`, { body });
      if (!overrideText) setChatText("");
      const res = await api().get<{ messages: ChatMsg[] }>(`/bookings/${bookingId}/messages`);
      setChatMessages(res.messages ?? []);
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function submitWarranty(bookingId: string) {
    if (warrantyIssue.trim().length < 4) return;
    try {
      await api().post(`/bookings/${bookingId}/warranty-claim`, { issue: warrantyIssue.trim() });
      setWarrantyId(null);
      setWarrantyIssue("");
      setMsg("Warranty re-visit request sent to provider.");
      load();
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function confirmCancelBooking(id: string) {
    const reason = cancelReason.trim() || "Schedule changed";
    try {
      await api().patch(`/bookings/${id}/status`, { status: "CANCELLED", reason });
      setCancelId(null);
      setCancelReason("");
      setMsg("Booking cancelled.");
      load();
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function submitReschedule(id: string) {
    if (!rescheduleAt) return;
    try {
      await api().patch(`/bookings/${id}/reschedule`, {
        scheduledAt: new Date(rescheduleAt).toISOString(),
      });
      setMsg("Booking rescheduled.");
      setRescheduleId(null);
      setRescheduleAt("");
      load();
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function viewInvoice(bookingId: string) {
    try {
      const res = await api().get<{ invoice: InvoiceData }>(`/bookings/${bookingId}/invoice`);
      setInvoiceModal(res.invoice);
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function reassignBooking(bookingId: string) {
    setMsg("");
    try {
      const res = await api().post<{ reassigned: boolean; newProviderName?: string }>(`/bookings/${bookingId}/reassign`, {});
      setMsg(
        res.reassigned
          ? `✓ Reassigned to ${res.newProviderName || "another verified pro"}!`
          : "No other provider is free for this exact slot right now."
      );
      load();
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function submitDispute(bookingId: string) {
    if (disputeSubject.trim().length < 4 || disputeDesc.trim().length < 10) {
      setMsg("Please enter a subject (min 4 chars) and description (min 10 chars).");
      return;
    }
    try {
      await api().post("/disputes", {
        bookingId,
        subject: disputeSubject.trim(),
        description: disputeDesc.trim(),
      });
      setDisputeId(null);
      setDisputeSubject("");
      setDisputeDesc("");
      setMsg("✓ Support dispute submitted! Track it anytime on the Help page.");
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function submitReview(id: string) {
    try {
      await api().post(`/bookings/${id}/review`, { rating, comment });
      if (reviewFiles && reviewFiles.length > 0) {
        const fd = new FormData();
        Array.from(reviewFiles).slice(0, 4).forEach((f) => fd.append("photos", f));
        await api().postForm(`/bookings/${id}/review/photos`, fd).catch(() => {});
      }
      setMsg("Thanks for rating!");
      setReviewingId(null);
      setComment("");
      setReviewFiles(null);
      load();
    } catch (e) {
      setMsg(String(e));
    }
  }

  return (
    <div>
      <h1 className="section-title" style={{ fontSize: 24 }}>My Bookings</h1>
      {msg && <div className="alert" style={{ marginBottom: 16 }}>{msg}</div>}
      <div style={{ display: "grid", gap: 14 }}>
        {list.map((b) => {
          const total = b.priceFinal ?? b.priceQuoted;
          return (
            <div key={b.id} className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <div>
                  <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                    <h3 style={{ margin: 0, fontSize: 17 }}>{b.service.name}</h3>
                    {b.isUrgent && <span className="pill pill-red" style={{ fontSize: 11 }}>🚨 Urgent</span>}
                    {b.recipientName && <span className="pill pill-blue" style={{ fontSize: 11 }}>👪 For: {b.recipientName}</span>}
                    {b.assignedStaffName && <span className="pill pill-green" style={{ fontSize: 11 }}>👤 Tech: {b.assignedStaffName}</span>}
                    {b.providerCheckedInAt && <span className="pill pill-green" style={{ fontSize: 11 }}>🚗 Pro is On The Way!</span>}
                    {(b.tokenAmount ?? 0) > 0 && <span className="pill pill-blue" style={{ fontSize: 11 }}>🔒 ₹{b.tokenAmount} Refundable Token</span>}
                  </div>
                  <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: 13 }}>
                    {b.paymentMode} / {b.paymentStatus} · ₹{total}
                    {b.priceNote ? ` (${b.priceNote})` : ""} · {new Date(b.scheduledAt).toLocaleString()}
                  </p>
                  {b.addressText && (
                    <p style={{ margin: "2px 0 0", color: "#64748b", fontSize: 12.5 }}>
                      📍 {b.addressText}{b.landmark ? ` (Landmark: ${b.landmark})` : ""}
                    </p>
                  )}
                  <ServiceDetailsBadges details={b.serviceDetails} />
                  {["CONFIRMED", "IN_PROGRESS"].includes(b.status) && b.providerLat != null && b.providerLng != null && (
                    <div style={{ margin: "8px 0 0", display: "grid", gap: 6 }}>
                      <div style={{ fontSize: 12.5 }}>
                        <a
                          href={`https://maps.google.com/?q=${b.providerLat},${b.providerLng}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: "#2f5bd3", fontWeight: 700 }}
                        >
                          🛰️ Track Live Provider Location
                        </a>
                        {b.locationUpdatedAt ? ` (updated ${new Date(b.locationUpdatedAt).toLocaleTimeString()})` : ""}
                      </div>
                      <MapView
                        markers={[
                          {
                            id: b.id,
                            lat: b.providerLat,
                            lng: b.providerLng,
                            title: b.assignedStaffName || b.provider?.name || "Technician",
                            subtitle: `Updated ${b.locationUpdatedAt ? new Date(b.locationUpdatedAt).toLocaleTimeString() : "recently"}`,
                          },
                        ]}
                        zoom={15}
                        height={180}
                      />
                    </div>
                  )}
                </div>
                <span className={`pill ${b.status === "COMPLETED" ? "pill-green" : b.status === "CANCELLED" ? "pill-red" : "pill-blue"}`}>
                  {b.status}
                </span>
              </div>

              {b.status !== "CANCELLED" && (
                (() => {
                  const stageIdx =
                    b.status === "COMPLETED" ? 4
                    : b.status === "IN_PROGRESS" ? 3
                    : b.status === "CONFIRMED" && b.providerCheckedInAt ? 2
                    : b.status === "CONFIRMED" ? 1
                    : 0;
                  return (
                    <div style={{ marginTop: 12, padding: "12px 10px", background: "var(--bg)", borderRadius: 10, border: "1px solid var(--border)" }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4 }}>
                        {trackerSteps.map((st, idx) => {
                          const done = idx <= stageIdx;
                          const current = idx === stageIdx;
                          return (
                            <div key={st} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center" }}>
                              <div style={{ display: "flex", alignItems: "center", width: "100%" }}>
                                <div style={{ flex: 1, height: 3, background: idx === 0 ? "transparent" : done ? "var(--success)" : "#e2e8f0" }} />
                                <div style={{
                                  width: current ? 24 : 20, height: current ? 24 : 20, borderRadius: 999,
                                  background: done ? "var(--success)" : "#e2e8f0",
                                  color: done ? "#fff" : "#64748b",
                                  display: "flex", alignItems: "center", justifyContent: "center",
                                  fontSize: 11, fontWeight: 700,
                                  boxShadow: current ? "0 0 0 3px rgba(42,157,143,0.22)" : "none",
                                }}>
                                  {done ? "✓" : idx + 1}
                                </div>
                                <div style={{ flex: 1, height: 3, background: idx === trackerSteps.length - 1 ? "transparent" : idx < stageIdx ? "var(--success)" : "#e2e8f0" }} />
                              </div>
                              <span style={{ marginTop: 5, fontSize: 11, fontWeight: current ? 700 : 500, color: done ? "var(--text)" : "var(--text-muted)", textAlign: "center" }}>
                                {st}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      {(b.status === "REQUESTED" && b.acceptDeadlineAt) || (b.reassignedCount ?? 0) > 0 ? (
                        <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                          {b.status === "REQUESTED" && b.acceptDeadlineAt && (
                            <span className="pill pill-amber" style={{ fontSize: 11 }}>
                              ⏱ Auto-switches if no reply by {new Date(b.acceptDeadlineAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </span>
                          )}
                          {(b.reassignedCount ?? 0) > 0 && (
                            <span className="pill pill-blue" style={{ fontSize: 11 }}>
                              🔄 Matched to backup pro
                            </span>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })()
              )}

              {b.status === "IN_PROGRESS" && (
                <div style={{ marginTop: 12, padding: "12px 14px", borderRadius: 10, background: "linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)", border: "1px solid #fcd34d", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "#92400e", textTransform: "uppercase", letterSpacing: 0.4 }}>🔐 Completion OTP</div>
                    <div style={{ fontSize: 12.5, color: "#78350f", marginTop: 2 }}>{ui.otpBannerTitle}</div>
                  </div>
                  {otpById[b.id] ? (
                    <div style={{ background: "#fff", border: "1.5px dashed #d97706", borderRadius: 8, padding: "6px 14px", fontSize: 20, fontWeight: 800, letterSpacing: 4, color: "#92400e" }}>
                      {otpById[b.id]}
                    </div>
                  ) : (
                    <button type="button" className="btn btn-sm" style={{ background: "#d97706" }} onClick={() => showCode(b.id)}>
                      Show OTP
                    </button>
                  )}
                </div>
              )}

              {b.quoteApprovalStatus === "PENDING" && b.quoteProposedPrice != null && (
                <div className="alert" style={{ marginTop: 10, display: "grid", gap: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                    <span>
                      🧾 <strong>Updated Estimate: ₹{b.quoteProposedPrice}</strong>
                      {b.quoteNote ? ` — ${b.quoteNote}` : ""}
                    </span>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button type="button" className="btn btn-sm" onClick={() => respondQuote(b.id, "APPROVE")}>
                        ✓ Approve ₹{b.quoteProposedPrice}
                      </button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => respondQuote(b.id, "REJECT")}>
                        Decline
                      </button>
                    </div>
                  </div>
                  {Array.isArray(b.quoteItems) && b.quoteItems.length > 0 && (
                    <div style={{ fontSize: 12.5, background: "#fff", padding: 8, borderRadius: 6, display: "grid", gap: 2 }}>
                      {b.quoteItems.map((qi, idx) => (
                        <div key={idx} style={{ display: "flex", justifyContent: "space-between" }}>
                          <span>{qi.qty}× {qi.label}</span>
                          <strong>₹{qi.qty * qi.unitPrice}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(b.issuePhotoUrls ?? []).length > 0 && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                  {(b.issuePhotoUrls ?? []).map((u, idx) => (
                    <a key={idx} href={`${API_FILES}${u}`} target="_blank" rel="noopener noreferrer">
                      <img src={`${API_FILES}${u}`} alt="Issue" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 8, border: "1px solid var(--border)" }} />
                    </a>
                  ))}
                </div>
              )}

              <CompletionProofCard
                mode="consumer"
                bookingId={b.id}
                existingPhotos={b.completionPhotoUrls ?? []}
                existingProof={b.completionProof ?? null}
              />

              <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap", alignItems: "center" }}>
                <button type="button" className="btn btn-sm" onClick={() => openChat(b.id)}>
                  💬 {chatId === b.id ? "Close Chat" : ui.chatWithPro}
                </button>
                {["CONFIRMED", "IN_PROGRESS"].includes(b.status) && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setCallTarget({ bookingId: b.id, peerLabel: b.provider?.name || "Service Pro" })}
                  >
                    📞 Safe Call
                  </button>
                )}
                {b.status === "REQUESTED" && (
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => void reassignBooking(b.id)}>
                    🔄 Try Another Pro
                  </button>
                )}
                {b.paymentMode === "ONLINE" && b.paymentStatus === "PENDING" && b.status !== "CANCELLED" && (
                  <button type="button" className="btn btn-sm" style={{ background: "var(--success)" }} onClick={() => payOnline(b.id)}>
                    💳 Pay ₹{total} Online
                  </button>
                )}
                {b.status === "COMPLETED" && !b.review && (
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setReviewingId(reviewingId === b.id ? null : b.id)}>
                    ⭐ Rate Service
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setMoreId(moreId === b.id ? null : b.id)}
                >
                  ⋯ {ui.moreActions}
                </button>
              </div>

              {moreId === b.id && (
                <div style={{ display: "flex", gap: 8, marginTop: 10, padding: "10px 12px", background: "var(--bg)", borderRadius: 8, border: "1px solid var(--border)", flexWrap: "wrap", alignItems: "center" }}>
                  {b.status !== "COMPLETED" && b.status !== "CANCELLED" && (
                    <>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => showCode(b.id)}>
                        Show Completion OTP
                      </button>
                      <label className="btn btn-outline btn-sm" style={{ cursor: "pointer" }}>
                        📷 Add Issue Photos
                        <input type="file" accept="image/*" multiple hidden onChange={(e) => uploadPhotos(b.id, e.target.files)} />
                      </label>
                    </>
                  )}
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setDisputeId(disputeId === b.id ? null : b.id)}
                  >
                    🛡️ Report Issue
                  </button>
                  {b.status === "COMPLETED" && (
                    <>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => viewInvoice(b.id)}>
                        🧾 Invoice / Receipt
                      </button>
                      {b.provider?.id && (
                        <a href={`/providers/${b.provider.id}`} className="btn btn-outline btn-sm">
                          🔁 Book Again
                        </a>
                      )}
                      {!b.warrantyClaimedAt && (
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => setWarrantyId(warrantyId === b.id ? null : b.id)}>
                          🛡️ 7-Day Warranty Issue
                        </button>
                      )}
                    </>
                  )}
                  {["REQUESTED", "CONFIRMED"].includes(b.status) && (
                    <>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setRescheduleId(rescheduleId === b.id ? null : b.id)}
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ color: "#991b1b" }}
                        onClick={() => {
                          setCancelId(cancelId === b.id ? null : b.id);
                          setCancelReason("");
                        }}
                      >
                        Cancel Booking
                      </button>
                    </>
                  )}
                </div>
              )}

              {b.warrantyClaimedAt && (
                <div className="alert" style={{ marginTop: 10 }}>
                  🛡️ Warranty re-visit requested: {b.warrantyIssue}
                </div>
              )}

              {warrantyId === b.id && (
                <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 12, borderTop: "1px solid #e2e8f0" }}>
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 220 }}
                    placeholder="Describe the recurring issue..."
                    value={warrantyIssue}
                    onChange={(e) => setWarrantyIssue(e.target.value)}
                  />
                  <button className="btn btn-sm" onClick={() => submitWarranty(b.id)}>Request Free Re-visit</button>
                </div>
              )}

              {chatId === b.id && (
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid #e2e8f0", display: "grid", gap: 8 }}>
                  <div style={{ maxHeight: 160, overflowY: "auto", display: "grid", gap: 6 }}>
                    {chatMessages.length === 0 ? (
                      <span style={{ fontSize: 12.5, color: "#64748b" }}>No messages yet. Phone numbers stay private.</span>
                    ) : (
                      chatMessages.map((m) => (
                        <div
                          key={m.id}
                          style={{
                            padding: "6px 10px",
                            borderRadius: 8,
                            background: m.senderRole === "CONSUMER" ? "var(--primary-soft)" : "#f1f5f9",
                            fontSize: 13,
                          }}
                        >
                          <strong>{m.senderRole === "CONSUMER" ? "You" : "Provider"}:</strong> {m.body}
                          {m.kind === "VOICE" && m.audioUrl && (
                            <audio controls src={`${API_FILES}${m.audioUrl}`} style={{ display: "block", width: "100%", height: 32, marginTop: 6 }} />
                          )}
                        </div>
                      ))
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                    {ui.quickReplies.map((qr) => (
                      <button
                        key={qr}
                        type="button"
                        className="pill"
                        style={{ cursor: "pointer", background: "var(--primary-soft)", color: "var(--primary-dark)", border: "1px solid var(--border)", fontSize: 12, fontWeight: 600 }}
                        onClick={() => sendChat(b.id, qr)}
                      >
                        {qr}
                      </button>
                    ))}
                  </div>
                  <div style={{ fontSize: 11.5, color: "#475569", marginBottom: 6 }}>
                    🔒 <strong>Platform Chat Only:</strong> Sharing phone numbers or WhatsApp links is blocked for your safety.
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <input
                      className="input"
                      style={{ flex: 1, minWidth: 160 }}
                      placeholder="Send message..."
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value)}
                    />
                    <VoiceNoteRecorder
                      bookingId={b.id}
                      onUploaded={async () => {
                        const res = await api().get<{ messages: ChatMsg[] }>(`/bookings/${b.id}/messages`);
                        setChatMessages(res.messages ?? []);
                      }}
                      onError={(e) => setMsg(e)}
                    />
                    <button type="button" className="btn btn-sm" onClick={() => sendChat(b.id)}>Send</button>
                  </div>
                </div>
              )}

              {cancelId === b.id && (
                <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 12, borderTop: "1px solid #e2e8f0" }}>
                  <input
                    className="input"
                    style={{ flex: 1, minWidth: 220 }}
                    placeholder="Reason for cancellation (optional)"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                  />
                  <button type="button" className="btn btn-sm" onClick={() => confirmCancelBooking(b.id)}>
                    Confirm Cancel
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setCancelId(null)}>
                    Keep Booking
                  </button>
                </div>
              )}

              {rescheduleId === b.id && (
                <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 12, borderTop: "1px solid #e2e8f0" }}>
                  <input
                    className="input"
                    type="datetime-local"
                    style={{ maxWidth: 240 }}
                    value={rescheduleAt}
                    onChange={(e) => setRescheduleAt(e.target.value)}
                  />
                  <button className="btn btn-sm" onClick={() => submitReschedule(b.id)}>
                    Save New Time
                  </button>
                </div>
              )}

              {disputeId === b.id && (
                <div style={{ marginTop: 12, display: "grid", gap: 8, paddingTop: 12, borderTop: "1px solid #e2e8f0" }}>
                  <input
                    className="input"
                    placeholder="Issue subject (e.g. Service incomplete / Billing issue)"
                    value={disputeSubject}
                    onChange={(e) => setDisputeSubject(e.target.value)}
                  />
                  <textarea
                    className="input"
                    rows={2}
                    placeholder="Describe what happened (min 10 chars)..."
                    value={disputeDesc}
                    onChange={(e) => setDisputeDesc(e.target.value)}
                  />
                  <div style={{ display: "flex", gap: 8 }}>
                    <button type="button" className="btn btn-sm" onClick={() => submitDispute(b.id)}>Submit Dispute</button>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => setDisputeId(null)}>Cancel</button>
                  </div>
                </div>
              )}

              {reviewingId === b.id && (
                <div style={{ marginTop: 12, display: "grid", gap: 8, paddingTop: 12, borderTop: "1px solid #e2e8f0" }}>
                  <select className="select" value={rating} onChange={(e) => setRating(Number(e.target.value))}>
                    {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>★ {n} Stars</option>)}
                  </select>
                  <input className="input" placeholder="Write a short review..." value={comment} onChange={(e) => setComment(e.target.value)} />
                  <label style={{ fontSize: 12.5, color: "#475569" }}>
                    Attach job photos (optional):{" "}
                    <input type="file" accept="image/*" multiple onChange={(e) => setReviewFiles(e.target.files)} />
                  </label>
                  <button className="btn" onClick={() => submitReview(b.id)}>Submit Review</button>
                </div>
              )}
            </div>
          );
        })}
        {list.length === 0 && (
          <div className="card" style={{ textAlign: "center", color: "#64748b", padding: 36 }}>
            No bookings yet. <a href="/providers" style={{ color: "var(--primary)", fontWeight: 600 }}>Browse services →</a>
          </div>
        )}
      </div>

      <div ref={sentinelRef} style={{ padding: "18px 0", textAlign: "center", color: "#64748b", fontSize: 13 }}>
        {loadingMore ? "Loading more bookings…" : ""}
      </div>

      <InvoiceModal invoice={invoiceModal} onClose={() => setInvoiceModal(null)} />
      {callTarget && (
        <MaskedCallModal
          bookingId={callTarget.bookingId}
          peerLabel={callTarget.peerLabel}
          incomingOffer={callTarget.offer}
          onClose={() => setCallTarget(null)}
        />
      )}
    </div>
  );
}
