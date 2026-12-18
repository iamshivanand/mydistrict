"use client";
import { use, useCallback, useEffect, useState } from "react";
import { api, getStoredToken } from "../../../lib/api";
import { SkillCard, type SkillCredentialItem } from "../../components/SkillCard";
import { ProviderSubscriptions } from "../../components/ProviderSubscriptions";
import { MapView } from "../../components/MapView";
import { SkeletonCards } from "../../components/SkeletonCards";
import { type ServiceSpecs } from "../../components/ServiceSpecificUI";
import { BookingWizard, type WizardFormState } from "../../components/BookingWizard";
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
      comboDiscountEnabled?: boolean;
      comboDiscountPct?: number;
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
  const [profileTab, setProfileTab] = useState<"overview" | "plans" | "reviews">("overview");

  const [dateStr, setDateStr] = useState(tomorrowDateStr());
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [slotInfo, setSlotInfo] = useState<{ available: boolean; onLeave: boolean; reason?: string }>({
    available: true,
    onLeave: false,
  });
  const [savedAddrs, setSavedAddrs] = useState<SavedAddr[]>([]);
  const [forFamily, setForFamily] = useState(false);
  const [cartQtyMap, setCartQtyMap] = useState<Record<string, number>>({});
  const [form, setForm] = useState<WizardFormState>({
    serviceId: "",
    scheduledAt: "",
    addressText: "",
    landmark: "",
    lat: undefined,
    lng: undefined,
    paymentMode: "OFFLINE",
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
      const items = Object.entries(cartQtyMap)
        .filter(([, q]) => q > 0)
        .map(([serviceId, qty]) => ({ serviceId, qty }));
      const res = await api().post<{ booking: { id: string } }>("/bookings", {
        providerId: data?.provider.userId ?? "",
        serviceId: form.serviceId,
        ...(items.length > 0 ? { items } : {}),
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

          {/* 3-Tab Profile Switch */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {(
              [
                { key: "overview", label: "🪪 Overview & Skill Card" },
                { key: "plans", label: "👥 Team & Plans" },
                { key: "reviews", label: `⭐ Reviews (${reviewsTotal || data.reviews.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                className={`btn btn-sm ${profileTab === t.key ? "" : "btn-outline"}`}
                onClick={() => setProfileTab(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {profileTab === "overview" && (
            <>
              <SkillCard provider={data.provider} />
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
            </>
          )}

          {profileTab === "plans" && (
            <>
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
              <ProviderSubscriptions providerId={data.provider.id} />
              {(data.provider.staff ?? []).length === 0 && (
                <div className="card" style={{ color: "#64748b", fontSize: 13.5 }}>
                  Active subscription plans (if any) are shown above.
                </div>
              )}
            </>
          )}

          {profileTab === "reviews" && (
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
          )}
        </div>

        <BookingWizard
          services={data.provider.services}
          subServices={data.provider.subServices ?? []}
          selectedAddOnIds={selectedAddOnIds}
          onToggleAddOn={(subId) =>
            setSelectedAddOnIds((prev) => (prev.includes(subId) ? prev.filter((x) => x !== subId) : [...prev, subId]))
          }
          cartQtyMap={cartQtyMap}
          onSetCartQty={(svcId, qty) => {
            setCartQtyMap((prev) => {
              const next = { ...prev, [svcId]: Math.max(0, Math.min(10, qty)) };
              if (qty > 0) setForm((f) => ({ ...f, serviceId: svcId }));
              return next;
            });
          }}
          comboDiscountPct={data.provider.comboDiscountEnabled !== false ? (data.provider.comboDiscountPct ?? 10) : 0}
          form={form}
          onChangeForm={setForm}
          serviceDetails={serviceDetails}
          onChangeServiceDetails={setServiceDetails}
          bookingPhotos={bookingPhotos}
          onPhotosChange={setBookingPhotos}
          savedMeasurements={savedMeasurements}
          dateStr={dateStr}
          onChangeDateStr={setDateStr}
          slots={slots}
          slotInfo={slotInfo}
          savedAddrs={savedAddrs}
          providerLat={data.provider.lat}
          providerLng={data.provider.lng}
          forFamily={forFamily}
          onToggleForFamily={setForFamily}
          couponCode={couponCode}
          onChangeCouponCode={setCouponCode}
          onApplyCoupon={() => void applyCoupon()}
          couponInfo={couponInfo}
          couponErr={couponErr}
          walletBalance={walletBalance}
          useWallet={useWallet}
          onToggleUseWallet={setUseWallet}
          msg={msg}
          onSubmit={book}
        />
      </div>
    </div>
  );
}
