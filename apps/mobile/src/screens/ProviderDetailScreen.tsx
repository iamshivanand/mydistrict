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
import { ServiceCustomizer } from "../components/ServiceCustomizer";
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
  const [detail, setDetail] = useState<ProviderSummary>(provider);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [reviewsPage, setReviewsPage] = useState(1);
  const [reviewsHasMore, setReviewsHasMore] = useState(false);
  const [reviewsTotal, setReviewsTotal] = useState(0);
  const [loadingMoreReviews, setLoadingMoreReviews] = useState(false);
  const [serviceId, setServiceId] = useState<string>(provider.services[0]?.serviceId ?? "");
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
      const res = await api.post<{ booking: { id: string } }>("/bookings", {
        providerId: detail.userId,
        serviceId,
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
          ★ {detail.avgRating?.toFixed?.(1) ?? "0.0"} ({detail.totalReviews ?? 0} reviews)
        </Text>
        {detail.bio ? <Text style={styles.bio}>{detail.bio}</Text> : null}
        {detail.showLocation && detail.lat != null && detail.lng != null ? (
          <TouchableOpacity
            onPress={() => Linking.openURL(`https://maps.google.com/?q=${detail.lat},${detail.lng}`)}
            style={styles.mapBtn}
          >
            <Text style={styles.mapBtnText}>📍 Open Shop Location in Maps</Text>
          </TouchableOpacity>
        ) : null}
      </View>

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
        <TouchableOpacity
          style={{ marginTop: 10, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, alignSelf: "flex-start" }}
          onPress={() => {
            const cardCode = detail.skillCardNumber || `MD-PRO-${detail.id.slice(-6).toUpperCase()}`;
            void Share.share({
              message: `Check out ${detail.displayName}'s Verified Skill Card on MyDistrict: https://mydistrict.in/card/${cardCode}`,
            });
          }}
        >
          <Text style={{ fontWeight: "700", fontSize: 12.5, color: COLORS.primary }}>
            🔗 Share Verified Skill Card
          </Text>
        </TouchableOpacity>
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

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Book a Service</Text>
        <Text style={styles.label}>Select Service</Text>
        {detail.services.map((s) => (
          <TouchableOpacity
            key={s.serviceId}
            style={[styles.option, serviceId === s.serviceId && styles.optionActive]}
            onPress={() => setServiceId(s.serviceId)}
          >
            <Text style={[styles.optionText, serviceId === s.serviceId && styles.optionTextActive]}>
              {s.service.name} — ₹{s.price}
            </Text>
          </TouchableOpacity>
        ))}

        {activeService ? (
          <View style={{ marginTop: 8 }}>
            <ServiceCustomizer
              categorySlug={activeService.service.category?.slug}
              categoryName={activeService.service.category?.name}
              categoryUiConfig={activeService.service.category?.uiConfig ?? null}
              basePrice={activeService.price}
              values={serviceDetails}
              onChange={setServiceDetails}
            />
          </View>
        ) : null}

        {(activeService?.subServices ?? []).length > 0 ? (
          <View style={{ marginTop: 10 }}>
            <Text style={styles.label}>Optional Add-Ons</Text>
            {(activeService?.subServices ?? []).map((sub) => {
              const checked = Boolean(selectedAddOns[sub.name]);
              return (
                <TouchableOpacity
                  key={sub.name}
                  style={[styles.option, checked && styles.optionActive, { flexDirection: "row", justifyContent: "space-between" }]}
                  onPress={() => setSelectedAddOns((m) => ({ ...m, [sub.name]: !checked }))}
                >
                  <Text style={[styles.optionText, checked && styles.optionTextActive]}>
                    {checked ? "☑" : "☐"} {sub.name}
                  </Text>
                  <Text style={{ fontWeight: "700", color: COLORS.primary }}>+₹{sub.price}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}

        <Text style={styles.label}>Select Date</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 4 }}>
          {dates.map((d) => (
            <TouchableOpacity
              key={d.date}
              style={[styles.chip, selectedDate === d.date && styles.chipActive]}
              onPress={() => setSelectedDate(d.date)}
            >
              <Text style={[styles.chipText, selectedDate === d.date && styles.chipTextActive]}>
                {d.label}
              </Text>
            </TouchableOpacity>
          ))}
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

        <Text style={styles.label}>Available Time Slots</Text>
        {slotUnavailableReason ? (
          <Text style={styles.unavailableBox}>{slotUnavailableReason}</Text>
        ) : (
          <View style={styles.slotGrid}>
            {slots.map((s) => {
              const active = selectedSlotIso === s.iso;
              return (
                <TouchableOpacity
                  key={s.hour}
                  disabled={s.booked}
                  onPress={() => setSelectedSlotIso(s.iso)}
                  style={[
                    styles.slotChip,
                    active && styles.chipActive,
                    s.booked && styles.slotDisabled,
                  ]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {s.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        <Text style={styles.label}>Service Address &amp; Map Pin</Text>
        <TouchableOpacity
          style={[styles.chip, { alignSelf: "flex-start", marginBottom: 8, backgroundColor: COLORS.primarySoft, borderColor: COLORS.primaryBorder }]}
          onPress={() => setLocModalOpen(true)}
        >
          <Text style={[styles.chipText, { color: COLORS.primary, fontWeight: "700" }]}>
            {pinLat != null && pinLng != null
              ? `📍 Pinned (${pinLat.toFixed(4)}, ${pinLng.toFixed(4)}) · Change`
              : "📍 Use Current GPS / Pin on Map"}
          </Text>
        </TouchableOpacity>
        {savedAddrs.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
            {savedAddrs.map((a) => (
              <TouchableOpacity
                key={a.id}
                style={styles.chip}
                onPress={() => setAddressText(a.addressText)}
              >
                <Text style={styles.chipText}>📍 {a.label}</Text>
              </TouchableOpacity>
            ))}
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
        ) : null}
        <TextInput
          style={styles.input}
          value={addressText}
          onChangeText={setAddressText}
          placeholder="House no, street, landmark"
          multiline
        />

        <Text style={styles.label}>Payment Mode</Text>
        <View style={styles.payRow}>
          {(["OFFLINE", "ONLINE"] as const).map((m) => (
            <TouchableOpacity
              key={m}
              style={[styles.payChip, paymentMode === m && styles.payChipActive]}
              onPress={() => setPaymentMode(m)}
            >
              <Text style={[styles.payText, paymentMode === m && styles.payTextActive]}>
                {m === "OFFLINE" ? "Cash / UPI" : "Pay Online"}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.payRow}>
          <TouchableOpacity
            style={[styles.payChip, isUrgent && styles.payChipActive]}
            onPress={() => setIsUrgent((v) => !v)}
          >
            <Text style={[styles.payText, isUrgent && styles.payTextActive]}>🚨 Urgent (2h)</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.payChip, forFamily && styles.payChipActive]}
            onPress={() => setForFamily((v) => !v)}
          >
            <Text style={[styles.payText, forFamily && styles.payTextActive]}>👪 For Family</Text>
          </TouchableOpacity>
        </View>

        {forFamily ? (
          <View style={{ marginBottom: 8 }}>
            <TextInput
              style={styles.input}
              value={recipientName}
              onChangeText={setRecipientName}
              placeholder="Family member name"
            />
            <Text style={{ fontSize: 11.5, color: "#64748b" }}>
              🔒 Phone numbers stay private — updates &amp; chat stay inside MyDistrict.
            </Text>
          </View>
        ) : null}

        <Text style={styles.label}>Nearest Landmark (Required)</Text>
        <TextInput
          style={styles.input}
          value={landmark}
          onChangeText={setLandmark}
          placeholder="e.g. Near Hanuman Mandir / Sector 4 Tank"
        />

        <Text style={styles.label}>Promo Coupon</Text>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <TextInput
            style={[styles.input, { flex: 1, marginBottom: 0 }]}
            value={couponCode}
            onChangeText={(t) => {
              setCouponCode(t.toUpperCase());
              setCouponDiscount(0);
              setCouponMsg("");
            }}
            placeholder="WELCOME100 / BAREILLY15"
          />
          <TouchableOpacity style={[styles.chip, styles.chipActive, { marginRight: 0 }]} onPress={() => void applyCoupon()}>
            <Text style={styles.chipTextActive}>Apply</Text>
          </TouchableOpacity>
        </View>
        {couponMsg ? (
          <Text style={{ fontSize: 12, color: couponMsg.startsWith("✓") ? "#15803d" : "#b91c1c", marginTop: 4 }}>
            {couponMsg}
          </Text>
        ) : null}

        {msg ? <Text style={styles.msg}>{msg}</Text> : null}

        <TouchableOpacity
          style={[styles.bookBtn, Boolean(slotUnavailableReason) && { opacity: 0.5 }]}
          onPress={handleBook}
          disabled={submitting || Boolean(slotUnavailableReason)}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.bookBtnText}>Confirm Booking · Est. ₹{finalEstimate}</Text>
          )}
        </TouchableOpacity>
      </View>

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
