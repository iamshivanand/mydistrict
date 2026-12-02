import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Linking,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { api, getTokenSync, ProviderSummary, ReviewItem } from "../api";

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
  const [serviceId, setServiceId] = useState<string>(provider.services[0]?.serviceId ?? "");
  const [selectedDate, setSelectedDate] = useState<string>(dates[1].date);
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [slotUnavailableReason, setSlotUnavailableReason] = useState<string | null>(null);
  const [selectedSlotIso, setSelectedSlotIso] = useState<string>("");
  const [savedAddrs, setSavedAddrs] = useState<SavedAddr[]>([]);
  const [addressText, setAddressText] = useState<string>("");
  const [paymentMode, setPaymentMode] = useState<"OFFLINE" | "ONLINE">("OFFLINE");
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    api
      .get<{ provider: ProviderSummary; reviews: ReviewItem[] }>(`/providers/${provider.id}`)
      .then((res) => {
        setDetail(res.provider);
        setReviews(res.reviews ?? []);
        if (!serviceId && res.provider.services.length > 0) {
          setServiceId(res.provider.services[0].serviceId);
        }
      })
      .catch((e) => setMsg((e as Error).message));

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
    if (!addressText.trim()) {
      setMsg("Please enter your address.");
      return;
    }

    setSubmitting(true);
    setMsg("");
    try {
      const res = await api.post<{ booking: { id: string } }>("/bookings", {
        providerId: detail.userId,
        serviceId,
        scheduledAt: selectedSlotIso,
        addressText: addressText.trim(),
        paymentMode,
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

      <View style={[styles.card, { borderColor: "#93c5fd", backgroundColor: "#f8fafc" }]}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={styles.sectionTitle}>🪪 Verified Skill Card</Text>
          <Text style={{ fontSize: 12, fontWeight: "700", color: "#1d4ed8" }}>
            {detail.skillTier === "CERTIFIED_PRO"
              ? "★ Certified Pro"
              : detail.skillTier === "WORK_VERIFIED"
                ? "✓ Work Verified"
                : "ID Verified"}
          </Text>
        </View>
        <Text style={{ fontSize: 12, color: "#475569", marginTop: 2 }}>
          Card ID: {detail.skillCardNumber || `MD-PRO-${detail.id.slice(-6).toUpperCase()}`} · {detail.experienceYears ?? 0}+ yrs exp
        </Text>
        {detail.skillHeadline ? (
          <Text style={{ fontSize: 13.5, fontWeight: "600", color: "#0f172a", marginTop: 4 }}>
            {detail.skillHeadline}
          </Text>
        ) : null}
        {(detail.credentials ?? []).length > 0 ? (
          <View style={{ marginTop: 8, gap: 6 }}>
            {(detail.credentials ?? []).map((c) => (
              <View key={c.id} style={{ padding: 8, borderRadius: 8, backgroundColor: "#fff", borderWidth: 1, borderColor: "#e2e8f0" }}>
                <Text style={{ fontWeight: "700", fontSize: 13, color: "#0f172a" }}>
                  {c.type === "PRIOR_WORK" ? "🛠️" : "🎓"} {c.title} ({c.type.replace("_", " ")})
                </Text>
                {(c.issuer || c.year) ? (
                  <Text style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                    {[c.issuer, c.year].filter(Boolean).join(" · ")}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : (
          <Text style={{ fontSize: 12.5, color: "#64748b", marginTop: 6 }}>
            Government ID &amp; KYC verified by MyDistrict.
          </Text>
        )}
      </View>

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

        <Text style={styles.label}>Service Address</Text>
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

        {msg ? <Text style={styles.msg}>{msg}</Text> : null}

        <TouchableOpacity
          style={[styles.bookBtn, Boolean(slotUnavailableReason) && { opacity: 0.5 }]}
          onPress={handleBook}
          disabled={submitting || Boolean(slotUnavailableReason)}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.bookBtnText}>Confirm Booking</Text>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Customer Reviews ({reviews.length})</Text>
        {reviews.length === 0 ? (
          <Text style={styles.empty}>No reviews yet.</Text>
        ) : (
          reviews.map((r, idx) => (
            <View key={idx} style={styles.reviewRow}>
              <Text style={styles.reviewRating}>★ {r.rating}</Text>
              {r.comment ? <Text style={styles.reviewComment}>{r.comment}</Text> : null}
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 12 },
  backBtn: { marginBottom: 8 },
  backText: { color: "#2563eb", fontWeight: "600", fontSize: 15 },
  card: {
    backgroundColor: "#fff",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    marginBottom: 12,
  },
  title: { fontSize: 20, fontWeight: "700", color: "#111827" },
  rating: { color: "#d97706", fontWeight: "600", marginTop: 4 },
  bio: { color: "#4b5563", marginTop: 8, fontSize: 14 },
  mapBtn: { marginTop: 10 },
  mapBtnText: { color: "#2563eb", fontWeight: "600" },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: "#111827", marginBottom: 10 },
  label: { fontSize: 13, fontWeight: "600", color: "#374151", marginTop: 10, marginBottom: 6 },
  option: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#d1d5db",
    marginBottom: 6,
  },
  optionActive: { borderColor: "#2563eb", backgroundColor: "#eff6ff" },
  optionText: { color: "#111827" },
  optionTextActive: { color: "#1d4ed8", fontWeight: "600" },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    marginRight: 8,
    backgroundColor: "#f8fafc",
  },
  chipActive: { backgroundColor: "#2563eb", borderColor: "#2563eb" },
  chipText: { fontSize: 12.5, fontWeight: "600", color: "#334155" },
  chipTextActive: { color: "#fff" },
  slotGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  slotChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#cbd5e1",
    backgroundColor: "#f8fafc",
  },
  slotDisabled: { opacity: 0.35 },
  unavailableBox: {
    backgroundColor: "#fef2f2",
    color: "#b91c1c",
    padding: 10,
    borderRadius: 8,
    fontSize: 13,
    fontWeight: "600",
  },
  input: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 10,
    backgroundColor: "#f9fafb",
  },
  payRow: { flexDirection: "row", gap: 8 },
  payChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#d1d5db",
    alignItems: "center",
  },
  payChipActive: { borderColor: "#2563eb", backgroundColor: "#eff6ff" },
  payText: { color: "#374151", fontWeight: "600" },
  payTextActive: { color: "#1d4ed8" },
  msg: { color: "#b91c1c", marginTop: 10, fontWeight: "500" },
  bookBtn: {
    marginTop: 14,
    backgroundColor: "#2563eb",
    paddingVertical: 13,
    borderRadius: 8,
    alignItems: "center",
  },
  bookBtnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  empty: { color: "#6b7280" },
  reviewRow: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: "#f3f4f6" },
  reviewRating: { fontWeight: "700", color: "#d97706" },
  reviewComment: { color: "#374151", marginTop: 2 },
});
