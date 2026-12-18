import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Linking,
  ActivityIndicator,
  Share,
  Image,
  StyleSheet,
} from "react-native";
import { api, API_FILES, getTokenSync, ProviderSummary, ReviewItem } from "../api";
import { BookingStepper } from "../components/BookingStepper";
import {
  getDefaultProfileValues,
  resolveServiceProfile,
  resolveServiceBlueprint,
  computeEstimatedTotal,
  computeMatrixSubtotal,
} from "@mydistrict/shared-types";
import { getPreferredLocation, setPreferredLocation } from "../cache";
import { LocationPickerModal } from "../components/LocationPickerModal";
import { COLORS } from "../theme";

interface Props {
  provider: ProviderSummary;
  onBack: () => void;
  onBooked: () => void;
  onRequireLogin: () => void;
}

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
}

function getUpcomingDates() {
  const out: Array<{ label: string; date: string }> = [];
  for (let i = 0; i < 4; i++) {
    const d = new Date(Date.now() + i * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    const label = i === 0 ? "Today" : i === 1 ? "Tomorrow" : iso.slice(5);
    out.push({ label, date: iso });
  }
  return out;
}

export function ProviderDetailScreen({ provider, onBack, onBooked, onRequireLogin }: Props) {
  const dates = getUpcomingDates();
  const [activeTab, setActiveTab] = useState<"book" | "profile" | "reviews">("book");
  const [detail, setDetail] = useState<ProviderSummary>(provider);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [reviewsPage, setReviewsPage] = useState(1);
  const [reviewsHasMore, setReviewsHasMore] = useState(false);
  const [reviewsTotal, setReviewsTotal] = useState(0);
  const [loadingMoreReviews, setLoadingMoreReviews] = useState(false);
  const [serviceId, setServiceId] = useState<string>(provider.services[0]?.serviceId ?? "");
  const [cartQtyMap, setCartQtyMap] = useState<Record<string, number>>({});
  const [selectedDate, setSelectedDate] = useState<string>(dates[1].date);
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [slotUnavailableReason, setSlotUnavailableReason] = useState<string | null>(null);
  const [selectedSlotIso, setSelectedSlotIso] = useState<string>("");
  const [savedAddrs, setSavedAddrs] = useState<SavedAddr[]>([]);
  const [addressText, setAddressText] = useState<string>("");
  const [landmark, setLandmark] = useState<string>("");
  const [pinLat, setPinLat] = useState<number | null>(null);
  const [pinLng, setPinLng] = useState<number | null>(null);
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [paymentMode, setPaymentMode] = useState<"OFFLINE" | "ONLINE">("OFFLINE");
  const [isUrgent, setIsUrgent] = useState(false);
  const [forFamily, setForFamily] = useState(false);
  const [recipientName, setRecipientName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState("");
  const [serviceDetails, setServiceDetails] = useState<Record<string, unknown>>({});
  const [selectedAddOns, setSelectedAddOns] = useState<Record<string, boolean>>({});
  const [couponCode, setCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponMsg, setCouponMsg] = useState("");
  const [plans, setPlans] = useState<Array<{ id: string; title: string; cadence: string; price: number; description?: string | null }>>([]);
  const [flyers, setFlyers] = useState<Array<{ id: string; title: string; subtitle?: string | null; items: Array<{ name: string; price: string }> }>>([]);
  const [subMsg, setSubMsg] = useState("");

  useEffect(() => {
    api
      .get<{
        provider: ProviderSummary;
        reviews: ReviewItem[];
        reviewsPagination?: { page: number; hasMore: boolean; total: number };
      }>(`/providers/${provider.id}`)
      .then((res) => {
        setDetail(res.provider);
        setReviews(res.reviews ?? []);
        setReviewsPage(res.reviewsPagination?.page ?? 1);
        setReviewsHasMore(res.reviewsPagination?.hasMore ?? false);
        setReviewsTotal(res.reviewsPagination?.total ?? (res.reviews?.length ?? 0));
        if (!serviceId && res.provider.services.length > 0) {
          setServiceId(res.provider.services[0].serviceId);
        }
      })
      .catch((e) => setMsg((e as Error).message));
    api.get<{ plans: typeof plans }>(`/subscriptions/plans?providerId=${encodeURIComponent(provider.id)}`).then((d) => setPlans(d.plans ?? [])).catch(() => {});
    api.get<{ flyers: typeof flyers }>(`/flyers?providerId=${encodeURIComponent(provider.id)}`).then((d) => setFlyers(d.flyers ?? [])).catch(() => {});

    void getPreferredLocation().then((loc) => {
      if (loc) {
        setPinLat(loc.lat);
        setPinLng(loc.lng);
        setAddressText((prev) => prev || loc.addressText);
      }
    });

    if (getTokenSync()) {
      api
        .get<{ addresses: SavedAddr[] }>("/auth/addresses")
        .then((r) => {
          setSavedAddrs(r.addresses ?? []);
          if (!addressText && r.addresses?.[0]?.addressText) {
            setAddressText(r.addresses[0].addressText);
          }
        })
        .catch(() => {});
    }
  }, [provider.id]);

  useEffect(() => {
    api
      .get<{ available: boolean; onLeave: boolean; reason?: string; slots: SlotItem[] }>(
        `/providers/${provider.id}/slots?date=${selectedDate}`
      )
      .then((r) => {
        if (!r.available) {
          setSlotUnavailableReason(
            r.onLeave
              ? `Provider is on leave on ${selectedDate}${r.reason ? ` (${r.reason})` : ""}.`
              : r.reason || "Provider is currently unavailable."
          );
          setSlots([]);
          setSelectedSlotIso("");
        } else {
          setSlotUnavailableReason(null);
          setSlots(r.slots ?? []);
          const firstFree = (r.slots ?? []).find((s) => !s.booked);
          setSelectedSlotIso(firstFree ? firstFree.iso : "");
        }
      })
      .catch(() => {});
  }, [provider.id, selectedDate]);

  async function loadMoreReviews() {
    if (loadingMoreReviews || !reviewsHasMore) return;
    setLoadingMoreReviews(true);
    try {
      const nextPage = reviewsPage + 1;
      const res = await api.get<{
        reviews: ReviewItem[];
        pagination?: { page: number; hasMore: boolean; total: number };
      }>(`/providers/${provider.id}/reviews?page=${nextPage}&limit=10`);
      setReviews((prev) => [...prev, ...(res.reviews ?? [])]);
      setReviewsPage(res.pagination?.page ?? nextPage);
      setReviewsHasMore(res.pagination?.hasMore ?? false);
      if (typeof res.pagination?.total === "number") setReviewsTotal(res.pagination.total);
    } catch {
      // ignore transient pagination error
    } finally {
      setLoadingMoreReviews(false);
    }
  }

  const activeService = detail.services.find((s) => s.serviceId === serviceId) ?? detail.services[0];
  const activeProfile = activeService
    ? resolveServiceProfile(activeService.service.category?.slug, activeService.service.category?.name)
    : null;
  const activeBlueprint = activeService
    ? resolveServiceBlueprint(
        activeService.service.category?.slug,
        activeService.service.category?.name,
        activeService.service.category?.uiConfig ?? null
      )
    : null;

  useEffect(() => {
    if (activeProfile) {
      setServiceDetails(getDefaultProfileValues(activeProfile));
    }
    setSelectedAddOns({});
    setCouponDiscount(0);
    setCouponMsg("");
  }, [serviceId]);

  const addOnsTotal = (activeService?.subServices ?? [])
    .filter((sub) => selectedAddOns[sub.name])
    .reduce((sum, sub) => sum + sub.price, 0);
  const scalarDetails: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(serviceDetails)) {
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") scalarDetails[k] = v;
  }
  const matrixSub =
    activeBlueprint && serviceDetails.scopeMatrix && typeof serviceDetails.scopeMatrix === "object"
      ? computeMatrixSubtotal(activeBlueprint, serviceDetails.scopeMatrix as Record<string, number>)
      : 0;
  const baseEst =
    activeService && activeProfile
      ? computeEstimatedTotal(activeService.price, activeProfile, scalarDetails) + matrixSub
      : activeService?.price ?? 0;
  const finalEstimate = Math.max(0, baseEst + addOnsTotal - couponDiscount);

  async function applyCoupon() {
    if (!couponCode.trim()) return;
    setCouponMsg("");
    try {
      const res = await api.post<{ coupon: { discountAmount: number } }>("/coupons/validate", {
        code: couponCode.trim(),
        orderAmount: baseEst + addOnsTotal,
      });
      setCouponDiscount(res.coupon?.discountAmount ?? 0);
      setCouponMsg(`✓ Saved ₹${res.coupon?.discountAmount ?? 0}`);
    } catch (e) {
      setCouponDiscount(0);
      setCouponMsg(`✕ ${(e as Error).message}`);
    }
  }

  async function handleBook() {
    if (!getTokenSync()) {
      onRequireLogin();
      return;
    }
    if (!serviceId) {
      setMsg("Please select a service.");
      return;
    }
    if (!selectedSlotIso) {
      setMsg("Please pick an available time slot.");
      return;
    }
    if (!addressText.trim() || !landmark.trim()) {
      setMsg("Please enter both your address and nearest landmark.");
      return;
    }

    setSubmitting(true);
    setMsg("");
    try {
      const addOnList = (activeService?.subServices ?? [])
        .filter((sub) => selectedAddOns[sub.name])
        .map((sub) => `${sub.name} (+₹${sub.price})`);
      const mergedDetails = {
        ...serviceDetails,
        ...(addOnList.length > 0 ? { addOns: addOnList } : {}),
      };
      const items = Object.entries(cartQtyMap)
        .filter(([, q]) => q > 0)
        .map(([sid, qty]) => ({ serviceId: sid, qty }));
      const res = await api.post<{ booking: { id: string } }>("/bookings", {
        providerId: detail.userId,
        serviceId,
        ...(items.length > 0 ? { items } : {}),
        scheduledAt: selectedSlotIso,
        addressText: addressText.trim(),
        landmark: landmark.trim(),
        ...(pinLat != null && pinLng != null ? { lat: pinLat, lng: pinLng } : {}),
        paymentMode,
        isUrgent,
        serviceDetails: mergedDetails,
        ...(couponCode.trim() ? { couponCode: couponCode.trim() } : {}),
        ...(forFamily && recipientName.trim() ? { recipientName: recipientName.trim() } : {}),
      });
      setMsg(`Booked! ID: ${res.booking.id}`);
      onBooked();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <TouchableOpacity onPress={onBack} style={styles.backBtn}>
        <Text style={styles.backText}>← Back to Providers</Text>
      </TouchableOpacity>

      <View style={styles.card}>
        <Text style={styles.title}>{detail.displayName}</Text>
        <Text style={styles.rating}>
          ★ {detail.avgRating?.toFixed?.(1) ?? "0.0"} ({detail.totalReviews ?? 0} reviews) · ⭐ {detail.reliabilityScore ?? 100}% Reliability
        </Text>
        {detail.bio ? <Text style={styles.bio}>{detail.bio}</Text> : null}
      </View>

      {/* 3-Tab Segmented Switch */}
      <View style={styles.tabRow}>
        {(
          [
            { key: "book", label: "Book Service" },
            { key: "profile", label: "Profile & Plans" },
            { key: "reviews", label: `Reviews (${reviewsTotal || reviews.length})` },
          ] as const
        ).map((t) => {
          const active = activeTab === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={[styles.tabPill, active && styles.tabPillActive]}
              onPress={() => setActiveTab(t.key)}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {activeTab === "book" && (
        <BookingStepper
          services={detail.services}
          serviceId={serviceId}
          onSelectService={setServiceId}
          cartQtyMap={cartQtyMap}
          onSetCartQty={(sid, qty) => {
            setCartQtyMap((prev) => {
              const next = { ...prev, [sid]: Math.max(0, Math.min(10, qty)) };
              if (qty > 0) setServiceId(sid);
              return next;
            });
          }}
          comboDiscountPct={detail.comboDiscountEnabled !== false ? (detail.comboDiscountPct ?? 10) : 0}
          activeService={activeService}
          serviceDetails={serviceDetails}
          onChangeServiceDetails={setServiceDetails}
          selectedAddOns={selectedAddOns}
          onToggleAddOn={(name) => setSelectedAddOns((m) => ({ ...m, [name]: !m[name] }))}
          dates={dates}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          slots={slots}
          slotUnavailableReason={slotUnavailableReason}
          selectedSlotIso={selectedSlotIso}
          onSelectSlot={setSelectedSlotIso}
          savedAddrs={savedAddrs}
          addressText={addressText}
          onChangeAddressText={setAddressText}
          landmark={landmark}
          onChangeLandmark={setLandmark}
          pinLat={pinLat}
          pinLng={pinLng}
          onOpenLocationPicker={() => setLocModalOpen(true)}
          isUrgent={isUrgent}
          onToggleUrgent={() => setIsUrgent((v) => !v)}
          forFamily={forFamily}
          onToggleFamily={() => setForFamily((v) => !v)}
          recipientName={recipientName}
          onChangeRecipientName={setRecipientName}
          paymentMode={paymentMode}
          onChangePaymentMode={setPaymentMode}
          couponCode={couponCode}
          onChangeCouponCode={(t) => {
            setCouponCode(t.toUpperCase());
            setCouponDiscount(0);
            setCouponMsg("");
          }}
          onApplyCoupon={() => void applyCoupon()}
          couponDiscount={couponDiscount}
          couponMsg={couponMsg}
          finalEstimate={finalEstimate}
          submitting={submitting}
          msg={msg}
          onSubmit={handleBook}
        />
      )}

      {activeTab === "profile" && (
        <>
          <View style={[styles.card, { borderColor: COLORS.primaryBorder, backgroundColor: COLORS.primarySoft }]}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <Text style={styles.sectionTitle}>🪪 Verified Skill Card</Text>
              <Text style={{ fontSize: 12, fontWeight: "700", color: COLORS.primary }}>
                {detail.skillTier === "CERTIFIED_PRO"
                  ? "★ Certified Pro"
                  : detail.skillTier === "WORK_VERIFIED"
                    ? "✓ Work Verified"
                    : "ID Verified"}
              </Text>
            </View>
            <Text style={{ fontSize: 12, color: COLORS.ink2, marginTop: 2 }}>
              Card ID: {detail.skillCardNumber || `MD-PRO-${detail.id.slice(-6).toUpperCase()}`} · {detail.experienceYears ?? 0}+ yrs exp
            </Text>
            {detail.skillHeadline ? (
              <Text style={{ fontSize: 13.5, fontWeight: "600", color: COLORS.ink, marginTop: 4 }}>
                {detail.skillHeadline}
              </Text>
            ) : null}
            {(detail.credentials ?? []).length > 0 ? (
              <View style={{ marginTop: 8, gap: 6 }}>
                {(detail.credentials ?? []).map((c) => (
                  <View key={c.id} style={{ padding: 8, borderRadius: 8, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border }}>
                    <Text style={{ fontWeight: "700", fontSize: 13, color: COLORS.ink }}>
                      {c.type === "PRIOR_WORK" ? "🛠️" : "🎓"} {c.title} ({c.type.replace("_", " ")})
                    </Text>
                    {(c.issuer || c.year) ? (
                      <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 2 }}>
                        {[c.issuer, c.year].filter(Boolean).join(" · ")}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : (
              <Text style={{ fontSize: 12.5, color: COLORS.muted, marginTop: 6 }}>
                Government ID &amp; KYC verified by MyDistrict.
              </Text>
            )}
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              <TouchableOpacity
                style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border }}
                onPress={() => {
                  const cardCode = detail.skillCardNumber || `MD-PRO-${detail.id.slice(-6).toUpperCase()}`;
                  void Share.share({
                    message: `Check out ${detail.displayName}'s Verified Skill Card on MyDistrict: https://mydistrict.in/card/${cardCode}`,
                  });
                }}
              >
                <Text style={{ fontWeight: "700", fontSize: 12.5, color: COLORS.primary }}>
                  🔗 Share Skill Card
                </Text>
              </TouchableOpacity>
              {detail.showLocation && detail.lat != null && detail.lng != null ? (
                <TouchableOpacity
                  onPress={() => Linking.openURL(`https://maps.google.com/?q=${detail.lat},${detail.lng}`)}
                  style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border }}
                >
                  <Text style={{ fontWeight: "700", fontSize: 12.5, color: COLORS.primary }}>📍 Shop Map</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {flyers.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>📋 Menus &amp; Rate Cards</Text>
              {flyers.map((f) => (
                <View key={f.id} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: COLORS.border }}>
                  <Text style={{ fontWeight: "700", color: COLORS.ink }}>{f.title}</Text>
                  {f.subtitle ? <Text style={{ fontSize: 12, color: COLORS.muted }}>{f.subtitle}</Text> : null}
                  {(Array.isArray(f.items) ? f.items : []).map((it, idx) => (
                    <View key={idx} style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4 }}>
                      <Text style={{ fontSize: 13, color: COLORS.ink2 }}>{it.name}</Text>
                      <Text style={{ fontSize: 13, fontWeight: "700", color: COLORS.ink }}>{it.price}</Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          ) : null}

          {plans.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>🔁 Recurring Subscriptions</Text>
              {subMsg ? <Text style={{ color: COLORS.primary, fontWeight: "600", marginBottom: 8 }}>{subMsg}</Text> : null}
              {plans.map((p) => (
                <View key={p.id} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 8, borderTopWidth: 1, borderTopColor: COLORS.border }}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={{ fontWeight: "700", color: COLORS.ink }}>{p.title}</Text>
                    <Text style={{ fontSize: 12, color: COLORS.muted }}>{p.cadence} · ₹{p.price}</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.chip, styles.chipActive, { marginRight: 0 }]}
                    onPress={async () => {
                      if (!getTokenSync()) {
                        onRequireLogin();
                        return;
                      }
                      const addr = addressText.trim() || "Local District Address";
                      try {
                        await api.post("/subscriptions", { planId: p.id, addressText: addr, whatsappOptIn: true });
                        setSubMsg(`Subscribed to ${p.title}!`);
                      } catch (e) {
                        setSubMsg((e as Error).message);
                      }
                    }}
                  >
                    <Text style={styles.chipTextActive}>Subscribe</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : null}
        </>
      )}

      {activeTab === "reviews" && (
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Customer Reviews ({reviewsTotal || reviews.length})</Text>
        {reviews.length === 0 ? (
          <Text style={styles.empty}>No reviews yet.</Text>
        ) : (
          <>
            {reviews.map((r, idx) => (
              <View key={idx} style={styles.reviewRow}>
                <Text style={styles.reviewRating}>★ {r.rating}</Text>
                {r.comment ? <Text style={styles.reviewComment}>{r.comment}</Text> : null}
                {(r.photoUrls ?? []).length > 0 ? (
                  <View style={{ flexDirection: "row", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                    {(r.photoUrls ?? []).map((u, i) => (
                      <Image
                        key={i}
                        source={{ uri: u.startsWith("http") ? u : `${API_FILES}${u}` }}
                        style={{ width: 56, height: 56, borderRadius: 8 }}
                      />
                    ))}
                  </View>
                ) : null}
                {r.providerReply ? (
                  <View style={{ marginTop: 6, padding: 8, backgroundColor: "#f8fafc", borderRadius: 8, borderLeftWidth: 3, borderLeftColor: COLORS.primary }}>
                    <Text style={{ fontSize: 12, fontWeight: "700", color: COLORS.ink }}>Provider Reply:</Text>
                    <Text style={{ fontSize: 12, color: COLORS.ink2 }}>{r.providerReply}</Text>
                  </View>
                ) : null}
              </View>
            ))}
            {reviewsHasMore ? (
              <TouchableOpacity
                style={[styles.slotChip, { marginTop: 10, alignSelf: "center" }]}
                onPress={() => void loadMoreReviews()}
                disabled={loadingMoreReviews}
              >
                {loadingMoreReviews ? (
                  <ActivityIndicator size="small" color={COLORS.primary} />
                ) : (
                  <Text style={{ color: COLORS.primary, fontWeight: "700", fontSize: 13 }}>Load more reviews</Text>
                )}
              </TouchableOpacity>
            ) : null}
          </>
        )}
      </View>
      )}
      <LocationPickerModal
        visible={locModalOpen}
        initialLocation={
          pinLat != null && pinLng != null ? { lat: pinLat, lng: pinLng, addressText } : null
        }
        onClose={() => setLocModalOpen(false)}
        onConfirm={(loc) => {
          setPinLat(loc.lat);
          setPinLng(loc.lng);
          setAddressText(loc.addressText);
          void setPreferredLocation(loc);
          setLocModalOpen(false);
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 12, backgroundColor: COLORS.bg },
  tabRow: { flexDirection: "row", gap: 6, marginBottom: 12 },
  tabPill: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: "center",
  },
  tabPillActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabText: { fontSize: 12.5, fontWeight: "700", color: COLORS.ink2 },
  tabTextActive: { color: "#fff" },
  backBtn: { marginBottom: 8 },
  backText: { color: COLORS.primary, fontWeight: "600", fontSize: 15 },
  card: {
    backgroundColor: COLORS.surface,
    padding: 15,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  title: { fontSize: 20, fontWeight: "700", color: COLORS.ink },
  rating: { color: COLORS.amber, fontWeight: "600", marginTop: 4 },
  bio: { color: COLORS.ink2, marginTop: 8, fontSize: 14 },
  mapBtn: { marginTop: 10 },
  mapBtnText: { color: COLORS.primary, fontWeight: "600" },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: COLORS.ink, marginBottom: 10 },
  label: { fontSize: 13, fontWeight: "600", color: COLORS.ink2, marginTop: 10, marginBottom: 6 },
  option: {
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 6,
  },
  optionActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  optionText: { color: COLORS.ink },
  optionTextActive: { color: COLORS.primary, fontWeight: "600" },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
    backgroundColor: COLORS.bg,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12.5, fontWeight: "600", color: COLORS.ink2 },
  chipTextActive: { color: "#fff" },
  slotGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  slotChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
  },
  slotDisabled: { opacity: 0.35 },
  unavailableBox: {
    backgroundColor: COLORS.dangerSoft,
    color: COLORS.danger,
    padding: 10,
    borderRadius: 10,
    fontSize: 13,
    fontWeight: "600",
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 10,
    backgroundColor: COLORS.bg,
  },
  payRow: { flexDirection: "row", gap: 8 },
  payChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
  },
  payChipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  payText: { color: COLORS.ink2, fontWeight: "600" },
  payTextActive: { color: COLORS.primary },
  msg: { color: COLORS.danger, marginTop: 10, fontWeight: "500" },
  bookBtn: {
    marginTop: 14,
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: "center",
  },
  bookBtnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  empty: { color: COLORS.muted },
  reviewRow: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: COLORS.border },
  reviewRating: { fontWeight: "700", color: COLORS.amber },
  reviewComment: { color: COLORS.ink2, marginTop: 2 },
});
