"use client";
import { use, useCallback, useEffect, useState } from "react";
import { api, getStoredToken } from "../../../lib/api";
import { SkillCard, type SkillCredentialItem } from "../../components/SkillCard";
import { ProviderSubscriptions } from "../../components/ProviderSubscriptions";
import { MapView } from "../../components/MapView";
import { SkeletonCards } from "../../components/SkeletonCards";
import { ServiceBookingCustomizer, type ServiceSpecs } from "../../components/ServiceSpecificUI";
import { useInfiniteScroll } from "../../../lib/useInfiniteScroll";

interface SlotItem {
  hour: number;
  label: string;
  iso: string;
  booked: boolean;
}

interface SavedAddr {
  id: string;
  label: string;
  addressText: string;
  pincode?: string | null;
}

function tomorrowDateStr() {
  return new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
}

export default function ProviderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<{
    provider: {
      id: string;
      userId?: string;
      displayName: string;
      bio?: string;
      avgRating: number;
      totalReviews?: number;
      isAvailable?: boolean;
      isEmergencyReady?: boolean;
      skillCardNumber?: string | null;
      skillTier?: string;
      skillHeadline?: string | null;
      experienceYears?: number;
      district?: { name: string } | null;
      credentials?: SkillCredentialItem[];
      showLocation: boolean;
      lat?: number;
      lng?: number;
      subServices?: { id: string; name: string; price: number; unit: string; description?: string | null }[];
      staff?: { id: string; name: string; roleTitle?: string | null; onLeave: boolean }[];
      reliabilityScore?: number;
      services: {
        serviceId: string;
        service: {
          id: string;
          name: string;
          isCustom?: boolean;
          category?: { id: string; name: string; slug: string; uiConfig?: Record<string, unknown> | null } | null;
        };
        price: number;
      }[];
    };
    areaAvailableProsCount?: number;
    reviews: {
      id?: string;
      rating: number;
      comment?: string;
      photoUrls?: string[];
      providerReply?: string | null;
      createdAt?: string;
      consumer?: { name?: string | null };
    }[];
    reviewsPagination?: { page: number; hasMore: boolean; total: number };
  } | null>(null);
  const [reviewsPage, setReviewsPage] = useState(1);
  const [reviewsHasMore, setReviewsHasMore] = useState(false);
  const [reviewsTotal, setReviewsTotal] = useState(0);
  const [loadingMoreReviews, setLoadingMoreReviews] = useState(false);

  const [dateStr, setDateStr] = useState(tomorrowDateStr());
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [slotInfo, setSlotInfo] = useState<{ available: boolean; onLeave: boolean; reason?: string }>({
    available: true,
    onLeave: false,
  });
  const [savedAddrs, setSavedAddrs] = useState<SavedAddr[]>([]);
  const [forFamily, setForFamily] = useState(false);
  const [form, setForm] = useState({
    serviceId: "",
    scheduledAt: "",
    addressText: "",
    landmark: "",
    lat: undefined as number | undefined,
    lng: undefined as number | undefined,
    paymentMode: "OFFLINE" as "ONLINE" | "OFFLINE",
    isUrgent: false,
    recipientName: "",
  });
  const [serviceDetails, setServiceDetails] = useState<ServiceSpecs>({});
  const [bookingPhotos, setBookingPhotos] = useState<File[]>([]);
  const [savedMeasurements, setSavedMeasurements] = useState<Record<string, string | number> | null>(null);
  const [selectedAddOnIds, setSelectedAddOnIds] = useState<string[]>([]);
  const [couponCode, setCouponCode] = useState("");
  const [couponInfo, setCouponInfo] = useState<{ code: string; discountAmount: number } | null>(null);
  const [couponErr, setCouponErr] = useState("");
  const [walletBalance, setWalletBalance] = useState(0);
  const [useWallet, setUseWallet] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    api()
      .get(`/providers/${id}`)
      .then((res: unknown) => {
        const typed = res as typeof data;
        setData(typed);
        setReviewsPage(typed?.reviewsPagination?.page ?? 1);
        setReviewsHasMore(typed?.reviewsPagination?.hasMore ?? false);
        setReviewsTotal(typed?.reviewsPagination?.total ?? typed?.reviews?.length ?? 0);
        if (typed?.provider?.services?.[0]?.serviceId) {
          setForm((f) => ({ ...f, serviceId: f.serviceId || typed.provider.services[0].serviceId }));
        }
      })
      .catch((e) => setMsg(String(e)));

    if (getStoredToken()) {
      api()
        .get<{ addresses: SavedAddr[] }>("/auth/addresses")
        .then((r) => {
          setSavedAddrs(r.addresses ?? []);
          if (r.addresses?.[0]?.addressText) {
            setForm((f) => ({ ...f, addressText: f.addressText || r.addresses[0].addressText }));
          }
        })
        .catch(() => {});
      api()
        .get<{ walletBalance: number }>("/coupons/wallet")
        .then((w) => setWalletBalance(w.walletBalance ?? 0))
        .catch(() => {});
      api()
        .get<{ user?: { savedMeasurements?: Record<string, string | number> | null } }>("/auth/me")
        .then((m) => {
          if (m.user?.savedMeasurements) setSavedMeasurements(m.user.savedMeasurements);
        })
        .catch(() => {});
    }
  }, [id]);

  useEffect(() => {
    api()
      .get<{ available: boolean; onLeave: boolean; reason?: string; slots: SlotItem[] }>(
        `/providers/${id}/slots?date=${dateStr}`
      )
      .then((r) => {
        setSlotInfo({ available: r.available, onLeave: r.onLeave, reason: r.reason });
        setSlots(r.slots ?? []);
        const firstFree = (r.slots ?? []).find((s) => !s.booked);
        setForm((f) => ({ ...f, scheduledAt: firstFree ? firstFree.iso : "" }));
      })
      .catch(() => {});
  }, [id, dateStr]);

  const loadMoreReviews = useCallback(async () => {
    if (loadingMoreReviews || !reviewsHasMore) return;
    setLoadingMoreReviews(true);
    try {
      const nextPage = reviewsPage + 1;
      const res = await api().get<{
        reviews: {
      id?: string;
      rating: number;
      comment?: string;
      photoUrls?: string[];
      providerReply?: string | null;
      createdAt?: string;
      consumer?: { name?: string | null };
    }[];
        pagination?: { page: number; hasMore: boolean; total: number };
      }>(`/providers/${id}/reviews?page=${nextPage}&limit=10`);
      setData((prev) =>
        prev
          ? {
              ...prev,
              reviews: [...prev.reviews, ...(res.reviews ?? [])],
            }
          : prev
      );
      setReviewsPage(res.pagination?.page ?? nextPage);
      setReviewsHasMore(res.pagination?.hasMore ?? false);
      if (typeof res.pagination?.total === "number") setReviewsTotal(res.pagination.total);
    } catch {
      // ignore transient pagination error
    } finally {
      setLoadingMoreReviews(false);
    }
  }, [id, loadingMoreReviews, reviewsHasMore, reviewsPage]);

  const reviewsSentinelRef = useInfiniteScroll({
    hasMore: reviewsHasMore,
    loadingMore: loadingMoreReviews,
    onLoadMore: loadMoreReviews,
  });

  async function applyCoupon() {
    setCouponErr("");
    setCouponInfo(null);
    if (!couponCode.trim()) return;
    if (!getStoredToken()) {
      setCouponErr("Sign in first to apply a coupon.");
      return;
    }
    const chosen = data?.provider.services.find((s) => s.serviceId === form.serviceId);
    let orderAmount = chosen?.price ?? 0;
    if (chosen) {
      const { resolveServiceProfile, computeEstimatedTotal, resolveServiceBlueprint, computeMatrixSubtotal } = await import("@mydistrict/shared-types");
      const scalar: Record<string, string | number | boolean> = {};
      for (const [k, v] of Object.entries(serviceDetails)) {
        if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") scalar[k] = v;
      }
      orderAmount = computeEstimatedTotal(
        chosen.price,
        resolveServiceProfile(chosen.service.category?.slug, chosen.service.category?.name),
        scalar
      );
      const bp = resolveServiceBlueprint(
        chosen.service.category?.slug,
        chosen.service.category?.name,
        chosen.service.category?.uiConfig ?? null
      );
      if (serviceDetails.scopeMatrix && typeof serviceDetails.scopeMatrix === "object") {
        orderAmount += computeMatrixSubtotal(bp, serviceDetails.scopeMatrix as Record<string, number>);
      }
      const addOnsTotal = (data?.provider.subServices ?? [])
        .filter((sub) => selectedAddOnIds.includes(sub.id))
        .reduce((sum, sub) => sum + sub.price, 0);
      orderAmount += addOnsTotal;
    }
    try {
      const res = await api().post<{ coupon: { code: string; discountAmount: number } }>("/coupons/validate", {
        code: couponCode.trim(),
        orderAmount,
      });
      setCouponInfo(res.coupon);
    } catch (e) {
      setCouponErr((e as Error).message);
    }
  }

  async function book(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      if (!getStoredToken()) {
        setMsg("Please sign in first from the top-right Sign In button.");
        return;
      }
      if (!form.scheduledAt) {
        setMsg("Please select an available time slot.");
        return;
      }
      const addOns = (data?.provider.subServices ?? [])
        .filter((sub) => selectedAddOnIds.includes(sub.id))
        .map((sub) => `${sub.name} (₹${sub.price})`);
      const mergedDetails = {
        ...serviceDetails,
        ...(addOns.length > 0 ? { selectedAddOns: addOns.join(", ") } : {}),
      };
      const res = await api().post<{ booking: { id: string } }>("/bookings", {
        providerId: data?.provider.userId ?? "",
        serviceId: form.serviceId,
        scheduledAt: form.scheduledAt,
        addressText: form.addressText,
        ...(form.landmark.trim() ? { landmark: form.landmark.trim() } : {}),
        ...(typeof form.lat === "number" && typeof form.lng === "number" ? { lat: form.lat, lng: form.lng } : {}),
        paymentMode: form.paymentMode,
        isUrgent: form.isUrgent,
        serviceDetails: mergedDetails,
        ...(couponInfo ? { couponCode: couponInfo.code } : {}),
        ...(useWallet ? { useWallet: true } : {}),
        ...(forFamily && form.recipientName.trim() ? { recipientName: form.recipientName.trim() } : {}),
      });
      if (bookingPhotos.length > 0 && res.booking?.id) {
        const fd = new FormData();
        bookingPhotos.slice(0, 4).forEach((f) => fd.append("photos", f));
        await api().postForm(`/bookings/${res.booking.id}/photos`, fd).catch(() => {});
        setBookingPhotos([]);
      }
      setMsg(
        `Booked! ID ${res.booking.id}. ${
          form.paymentMode === "ONLINE"
            ? "Pay online from My Bookings."
            : "Pay cash/UPI after completion."
        }`
      );
    } catch (err) {
      setMsg(String((err as Error).message));
    }
  }

  if (!data) return msg ? <div className="card">{msg}</div> : <SkeletonCards count={2} />;

  return (
    <div>
      <a href="/providers" style={{ display: "inline-block", marginBottom: 14, color: "#2563eb", fontWeight: 600, fontSize: 14 }}>
        ← Back to Providers
      </a>
      <div className="detail-layout">
        <div style={{ display: "grid", gap: 16 }}>
          <div className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <h1 style={{ margin: 0, fontSize: 24 }}>{data.provider.displayName}</h1>
              <span className="pill pill-amber">★ {data.provider.avgRating.toFixed(1)}</span>
            </div>
            <p style={{ color: "#475569", marginTop: 10 }}>{data.provider.bio}</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
              <span className="pill pill-green">✓ KYC Verified</span>
              <span className="pill pill-blue">⭐ {data.provider.reliabilityScore ?? 100}% Reliability</span>
              {typeof data.areaAvailableProsCount === "number" && (
                <span className="pill pill-green">✓ {data.areaAvailableProsCount} verified pros available in district</span>
              )}
              <span className={`pill ${data.provider.isAvailable === false ? "pill-yellow" : "pill-blue"}`}>
                {data.provider.isAvailable === false ? "Bookings Paused" : "Accepting Bookings"}
              </span>
              {data.provider.isEmergencyReady && (
                <span className="pill pill-red">🚨 24×7 Emergency Ready</span>
              )}
              {data.provider.showLocation && data.provider.lat ? (
                <a href={`https://maps.google.com/?q=${data.provider.lat},${data.provider.lng}`} target="_blank" className="pill pill-blue">
                  📍 Get Directions
                </a>
              ) : null}
            </div>
          </div>

          <SkillCard provider={data.provider} />

          {(data.provider.subServices ?? []).length > 0 && (
            <div className="card">
              <h3 style={{ margin: "0 0 6px" }}>🧾 Add-On &amp; Sub-Service Rate Card</h3>
              <p style={{ margin: "0 0 10px", fontSize: 12.5, color: "#64748b" }}>
                Check any add-ons below to include them in your booking request.
              </p>
              <div style={{ display: "grid", gap: 8 }}>
                {(data.provider.subServices ?? []).map((sub) => {
                  const checked = selectedAddOnIds.includes(sub.id);
                  return (
                    <label
                      key={sub.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "8px 12px",
                        borderRadius: 10,
                        background: checked ? "#eff6ff" : "#f8fafc",
                        border: checked ? "1.5px solid #2563eb" : "1px solid var(--border)",
                        cursor: "pointer",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedAddOnIds((prev) =>
                              prev.includes(sub.id) ? prev.filter((x) => x !== sub.id) : [...prev, sub.id]
                            )
                          }
                        />
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13.5 }}>{sub.name}</div>
                          {sub.description && <div style={{ fontSize: 12, color: "#64748b" }}>{sub.description}</div>}
                        </div>
                      </div>
                      <strong style={{ color: "#2563eb", whiteSpace: "nowrap" }}>
                        ₹{sub.price} / {sub.unit}
                      </strong>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {(data.provider.staff ?? []).length > 0 && (
            <div className="card">
              <h3 style={{ margin: "0 0 10px" }}>👥 Verified Team Technicians</h3>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {(data.provider.staff ?? []).map((st) => (
                  <span key={st.id} className="pill pill-blue">
                    👤 {st.name}{st.roleTitle ? ` · ${st.roleTitle}` : ""}{st.onLeave ? " (On Leave)" : ""}
                  </span>
                ))}
              </div>
            </div>
          )}

          {data.provider.showLocation && data.provider.lat != null && data.provider.lng != null && (
            <div className="card" style={{ display: "grid", gap: 10 }}>
              <h3 style={{ margin: 0 }}>📍 Provider Location</h3>
              <MapView
                markers={[
                  {
                    id: data.provider.id,
                    lat: data.provider.lat,
                    lng: data.provider.lng,
                    title: data.provider.displayName,
                    subtitle: data.provider.bio?.slice(0, 60),
                  },
                ]}
                zoom={14}
                height={240}
              />
            </div>
          )}

          <ProviderSubscriptions providerId={data.provider.id} />

          <div className="card">
            <h3 style={{ margin: "0 0 12px" }}>Customer Reviews ({reviewsTotal || data.reviews.length})</h3>
            {data.reviews.length === 0 ? (
              <p style={{ color: "#64748b", margin: 0 }}>No reviews yet.</p>
            ) : (
              <>
                {data.reviews.map((r, i) => (
                  <div key={r.id ?? i} style={{ padding: "10px 0", borderBottom: "1px solid #f1f5f9" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span className="pill pill-amber">★ {r.rating}</span>
                      {r.consumer?.name && <span style={{ fontSize: 12, color: "#64748b" }}>{r.consumer.name}</span>}
                    </div>
                    {r.comment && <p style={{ margin: "6px 0 0", color: "#334155", fontSize: 14 }}>{r.comment}</p>}
                    {(r.photoUrls ?? []).length > 0 && (
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                        {(r.photoUrls ?? []).map((u, idx) => (
                          <img key={idx} src={u.startsWith("http") ? u : `${process.env.NEXT_PUBLIC_API_URL?.replace(/\/api\/v1\/?$/, "") ?? "http://localhost:4000"}${u}`} alt="Work" style={{ width: 54, height: 54, objectFit: "cover", borderRadius: 8, border: "1px solid var(--border)" }} />
                        ))}
                      </div>
                    )}
                    {r.providerReply && (
                      <div style={{ marginTop: 8, padding: "6px 10px", borderRadius: 8, background: "#f8fafc", fontSize: 12.5, color: "#475569" }}>
                        <strong>Provider Reply:</strong> {r.providerReply}
                      </div>
                    )}
                  </div>
                ))}
                {(reviewsHasMore || loadingMoreReviews) && (
                  <div ref={reviewsSentinelRef} style={{ textAlign: "center", paddingTop: 12, color: "#64748b", fontSize: 13 }}>
                    {loadingMoreReviews ? "Loading more reviews…" : ""}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="card" style={{ position: "sticky", top: 84 }}>
          <h3 style={{ margin: "0 0 14px" }}>Book a Service</h3>
          <form onSubmit={book} style={{ display: "grid", gap: 12 }}>
            <div>
              <label className="field-label">Service</label>
              <select className="select" required value={form.serviceId} onChange={(e) => setForm({ ...form, serviceId: e.target.value })}>
                <option value="">Choose service</option>
                {data.provider.services.map((s) => (
                  <option key={s.serviceId} value={s.serviceId}>
                    {s.service.isCustom ? "✨ " : ""}{s.service.name} — ₹{s.price}
                  </option>
                ))}
              </select>
            </div>

            {(() => {
              const chosen = data.provider.services.find((s) => s.serviceId === form.serviceId);
              if (!chosen) return null;
              return (
                <ServiceBookingCustomizer
                  categorySlug={chosen.service.category?.slug}
                  categoryName={chosen.service.category?.name}
                  categoryUiConfig={chosen.service.category?.uiConfig ?? null}
                  serviceName={chosen.service.name}
                  basePrice={chosen.price}
                  value={serviceDetails}
                  onChange={setServiceDetails}
                  photos={bookingPhotos}
                  onPhotosChange={setBookingPhotos}
                  savedMeasurements={savedMeasurements}
                />
              );
            })()}

            <div>
              <label className="field-label">Select Date</label>
              <input
                className="input"
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="field-label">Available Time Slots</label>
              {!slotInfo.available ? (
                <div className="alert alert-err" style={{ marginTop: 4 }}>
                  {slotInfo.onLeave
                    ? `Provider is on leave on ${dateStr}${slotInfo.reason ? ` (${slotInfo.reason})` : ""}.`
                    : slotInfo.reason || "Provider is unavailable on this date."}
                </div>
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {slots.map((s) => {
                    const selected = form.scheduledAt === s.iso;
                    return (
                      <button
                        key={s.hour}
                        type="button"
                        disabled={s.booked}
                        onClick={() => setForm({ ...form, scheduledAt: s.iso })}
                        className={`btn btn-sm ${selected ? "" : "btn-outline"}`}
                        style={{ opacity: s.booked ? 0.4 : 1 }}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="field-label">Service Address</label>
              {savedAddrs.length > 0 && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                  {savedAddrs.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setForm({ ...form, addressText: a.addressText })}
                    >
                      📍 {a.label}
                    </button>
                  ))}
                </div>
              )}
              <input
                className="input"
                required
                placeholder="House no, street, mohalla"
                value={form.addressText}
                onChange={(e) => setForm({ ...form, addressText: e.target.value })}
              />
            </div>

            <div>
              <label className="field-label">Nearest Landmark (Required for Mohalla Accuracy)</label>
              <input
                className="input"
                required
                placeholder="e.g. Near Hanuman Mandir / Sector 4 Water Tank"
                value={form.landmark}
                onChange={(e) => setForm({ ...form, landmark: e.target.value })}
              />
            </div>

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <label className="field-label" style={{ margin: 0 }}>Pin Exact Location (Optional)</label>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ fontSize: 11.5, padding: "4px 8px" }}
                  onClick={() => {
                    if (typeof navigator !== "undefined" && navigator.geolocation) {
                      navigator.geolocation.getCurrentPosition(
                        (pos) => setForm((f) => ({ ...f, lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) })),
                        () => setMsg("Could not read GPS location. Tap the map below to drop a pin.")
                      );
                    }
                  }}
                >
                  📍 Use My GPS
                </button>
              </div>
              <MapView
                height={150}
                zoom={13}
                center={form.lat && form.lng ? [form.lat, form.lng] : data.provider.lat && data.provider.lng ? [data.provider.lat, data.provider.lng] : [28.367, 79.4304]}
                markers={form.lat && form.lng ? [{ id: "pin", lat: form.lat, lng: form.lng, title: "Booking Pin" }] : []}
                onPickLocation={(lat, lng) => setForm((f) => ({ ...f, lat, lng }))}
              />
              {form.lat && form.lng && (
                <div style={{ fontSize: 11.5, color: "#15803d", marginTop: 4 }}>
                  ✓ Pinned: {form.lat.toFixed(4)}, {form.lng.toFixed(4)}
                </div>
              )}
            </div>

            <div>
              <label className="field-label">Payment Mode</label>
              <select className="select" value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value as never })}>
                <option value="OFFLINE">Cash / UPI to provider</option>
                <option value="ONLINE">Pay online (Razorpay)</option>
              </select>
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={form.isUrgent}
                onChange={(e) => setForm({ ...form, isUrgent: e.target.checked })}
              />
              <span>🚨 Urgent / 2-Hour Express Dispatch</span>
            </label>

            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={forFamily}
                onChange={(e) => setForFamily(e.target.checked)}
              />
              <span>👪 Book for Parents / Family Member</span>
            </label>

            {forFamily && (
              <div style={{ display: "grid", gap: 8, padding: 10, borderRadius: 10, background: "#f8fafc", border: "1px solid var(--border)" }}>
                <input
                  className="input"
                  placeholder="Family member name (e.g. Father / Mrs. Verma)"
                  value={form.recipientName}
                  onChange={(e) => setForm({ ...form, recipientName: e.target.value })}
                />
                <div style={{ fontSize: 11.5, color: "#64748b" }}>
                  🔒 Phone numbers are kept private — updates &amp; chat stay inside MyDistrict.
                </div>
              </div>
            )}

            <div>
              <label className="field-label">Coupon Code (try WELCOME100)</label>
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  className="input"
                  placeholder="Enter coupon code"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                />
                <button type="button" className="btn btn-outline btn-sm" onClick={applyCoupon}>
                  Apply
                </button>
              </div>
              {couponInfo && (
                <div style={{ fontSize: 12, color: "#15803d", fontWeight: 700, marginTop: 4 }}>
                  ✓ {couponInfo.code} applied (-₹{couponInfo.discountAmount})
                </div>
              )}
              {couponErr && (
                <div style={{ fontSize: 12, color: "#dc2626", marginTop: 4 }}>{couponErr}</div>
              )}
            </div>

            {walletBalance > 0 && (
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, cursor: "pointer" }}>
                <input type="checkbox" checked={useWallet} onChange={(e) => setUseWallet(e.target.checked)} />
                <span>💰 Use Wallet Balance (₹{walletBalance} available, up to 50% off)</span>
              </label>
            )}

            <div style={{ fontSize: 12, color: "#64748b", background: "#f8fafc", padding: "8px 10px", borderRadius: 8 }}>
              🛡️ Includes <strong>7-Day Workmanship Warranty</strong> &amp; pre-work estimate approval.<br />
              🔒 <strong>Privacy First:</strong> All conversations happen inside MyDistrict chat — phone numbers are never shared.
            </div>
            <button type="submit" className="btn" style={{ width: "100%" }} disabled={!slotInfo.available}>
              Confirm Booking
            </button>
          </form>
          {msg && <div className="alert">{msg}</div>}
        </div>
      </div>
    </div>
  );
}
