import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Linking,
  StyleSheet,
} from "react-native";
import { api, getTokenSync } from "../api";
import { COLORS, TONES } from "../theme";

interface EventTier {
  id: string;
  name: string;
  price: number;
  totalSeats: number;
  soldSeats: number;
}

interface CityEvent {
  id: string;
  title: string;
  category: string;
  description: string;
  venueName: string;
  addressText: string;
  lat?: number | null;
  lng?: number | null;
  startsAt: string;
  tiers: EventTier[];
}

interface MyTicket {
  id: string;
  quantity: number;
  checkedInCount?: number;
  totalAmount: number;
  paymentMode?: string;
  paymentStatus?: string;
  status?: string;
  passCode: string;
  checkedInAt?: string | null;
  event: { title: string; venueName: string; startsAt: string };
  tier: { name: string };
}

const CATS = ["ALL", "MELA", "CONCERT", "EXHIBITION", "WORKSHOP", "SPORTS"];

export function EventsScreen({ onRequireLogin }: { onRequireLogin: () => void }) {
  const [events, setEvents] = useState<CityEvent[]>([]);
  const [myTickets, setMyTickets] = useState<MyTicket[]>([]);
  const [category, setCategory] = useState("ALL");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedTier, setSelectedTier] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");

  const [showSubmit, setShowSubmit] = useState(false);
  const [evTitle, setEvTitle] = useState("");
  const [evVenue, setEvVenue] = useState("");
  const [evAddress, setEvAddress] = useState("");
  const [evDesc, setEvDesc] = useState("");
  const [evPrice, setEvPrice] = useState("99");

  const loadTickets = useCallback(async () => {
    if (!getTokenSync()) return;
    try {
      const d = await api.get<{ tickets: MyTicket[] }>("/events/mine/tickets");
      setMyTickets(d.tickets ?? []);
    } catch {
      // ignore
    }
  }, []);

  const fetchEvents = useCallback(async (pageNum: number, append: boolean, cat: string, query: string) => {
    const qs = new URLSearchParams({ page: String(pageNum), limit: "12" });
    if (cat !== "ALL") qs.set("category", cat);
    if (query.trim()) qs.set("q", query.trim());
    const d = await api.get<{
      events: CityEvent[];
      pagination?: { page: number; hasMore: boolean };
    }>(`/events?${qs.toString()}`);
    setEvents((prev) => (append ? [...prev, ...(d.events ?? [])] : d.events ?? []));
    setPage(d.pagination?.page ?? pageNum);
    setHasMore(Boolean(d.pagination?.hasMore));
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchEvents(1, false, category, q), loadTickets()])
      .catch((e) => setMsg((e as Error).message))
      .finally(() => setLoading(false));
  }, [category, q, fetchEvents, loadTickets]);

  async function loadMore() {
    if (!hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      await fetchEvents(page + 1, true, category, q);
    } finally {
      setLoadingMore(false);
    }
  }

  async function bookTicket(ev: CityEvent) {
    if (!getTokenSync()) {
      onRequireLogin();
      return;
    }
    const tierId = selectedTier[ev.id] || ev.tiers[0]?.id;
    if (!tierId) return;
    setMsg("");
    try {
      const res = await api.post<{ booking: { id: string; passCode: string; status?: string; totalAmount?: number } }>(
        `/events/${ev.id}/book`,
        { tierId, quantity: 1, paymentMode: "ONLINE" }
      );
      if (res.booking.status === "HOLD" && (res.booking.totalAmount ?? 0) > 0) {
        const order = await api.post<{ orderId: string; mock?: boolean }>("/payments/razorpay/event-order", {
          eventBookingId: res.booking.id,
        });
        await api.post("/payments/razorpay/event-verify", {
          eventBookingId: res.booking.id,
          razorpay_payment_id: `pay_mob_${Date.now()}`,
          razorpay_signature: order.mock ? "mock" : "mob_test",
        });
      }
      setMsg(`Ticket confirmed! Pass Code: ${res.booking.passCode}`);
      await Promise.all([fetchEvents(1, false, category, q), loadTickets()]);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function cancelTicket(ticketId: string) {
    try {
      await api.post(`/events/tickets/${ticketId}/cancel`, {});
      setMsg("Ticket cancelled and seats released.");
      await Promise.all([fetchEvents(1, false, category, q), loadTickets()]);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function submitEvent() {
    if (!getTokenSync()) {
      onRequireLogin();
      return;
    }
    try {
      const d = await api.get<{ districts: Array<{ id: string }> }>("/catalog/districts");
      const districtId = d.districts?.[0]?.id;
      if (!districtId) return;
      await api.post("/events", {
        districtId,
        title: evTitle.trim(),
        category: "MELA",
        venueName: evVenue.trim(),
        addressText: evAddress.trim(),
        description: evDesc.trim(),
        startsAt: new Date(Date.now() + 3 * 86400_000).toISOString(),
        tiers: [{ name: "General Entry", price: Number(evPrice) || 0, totalSeats: 200 }],
      });
      setMsg("Event submitted! It will go live once approved by Admin.");
      setShowSubmit(false);
      setEvTitle("");
      setEvVenue("");
      setEvAddress("");
      setEvDesc("");
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <FlatList
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 28 }}
      data={events}
      keyExtractor={(ev) => ev.id}
      refreshing={loading}
      onRefresh={() => fetchEvents(1, false, category, q)}
      onEndReached={loadMore}
      onEndReachedThreshold={0.4}
      ListHeaderComponent={
        <View style={{ gap: 10, marginBottom: 12 }}>
          <View style={styles.hero}>
            <Text style={styles.heroTitle}>🎟️ City Events &amp; Passes</Text>
            <Text style={styles.heroSub}>Melas, concerts, exhibitions &amp; workshops in your district.</Text>
            <TouchableOpacity style={styles.outlineBtn} onPress={() => setShowSubmit((s) => !s)}>
              <Text style={styles.outlineBtnText}>
                {showSubmit ? "Close Event Form" : "+ Host / Submit Event"}
              </Text>
            </TouchableOpacity>
          </View>

          {msg ? <Text style={styles.banner}>{msg}</Text> : null}

          {showSubmit ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Submit Event (Admin Approval)</Text>
              <TextInput style={styles.input} placeholder="Event Title *" value={evTitle} onChangeText={setEvTitle} />
              <TextInput style={styles.input} placeholder="Venue Name *" value={evVenue} onChangeText={setEvVenue} />
              <TextInput style={styles.input} placeholder="Full Address *" value={evAddress} onChangeText={setEvAddress} />
              <TextInput style={styles.input} placeholder="Description (10+ chars) *" value={evDesc} onChangeText={setEvDesc} multiline />
              <TextInput style={styles.input} placeholder="Ticket Price ₹" keyboardType="number-pad" value={evPrice} onChangeText={setEvPrice} />
              <TouchableOpacity style={styles.btn} onPress={() => void submitEvent()}>
                <Text style={styles.btnText}>Submit for Approval</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {myTickets.length > 0 ? (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>🎫 My Event Passes ({myTickets.length})</Text>
              {myTickets.map((t) => (
                <View key={t.id} style={styles.passRow}>
                  <Text style={styles.passTitle}>
                    {t.event.title} ({t.quantity}x {t.tier.name}) · {t.status ?? "CONFIRMED"}
                  </Text>
                  <Text style={styles.passCode}>
                    PASS: {t.passCode} · Admitted {t.checkedInCount ?? 0}/{t.quantity}
                  </Text>
                  {t.status !== "CANCELLED" && (t.checkedInCount ?? 0) === 0 ? (
                    <TouchableOpacity onPress={() => void cancelTicket(t.id)} style={{ marginTop: 4 }}>
                      <Text style={{ color: "#dc2626", fontWeight: "700", fontSize: 12 }}>Cancel Ticket</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}

          <TextInput
            style={styles.input}
            placeholder="Search events or venue..."
            value={q}
            onChangeText={setQ}
          />
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            data={CATS}
            keyExtractor={(c) => c}
            renderItem={({ item: c }) => (
              <TouchableOpacity
                style={[styles.chip, category === c && styles.chipActive]}
                onPress={() => setCategory(c)}
              >
                <Text style={[styles.chipText, category === c && styles.chipTextActive]}>{c}</Text>
              </TouchableOpacity>
            )}
          />
        </View>
      }
      ListEmptyComponent={
        loading ? <ActivityIndicator color={COLORS.primary} style={{ marginTop: 24 }} /> : <Text style={styles.empty}>No approved events right now.</Text>
      }
      renderItem={({ item: ev, index }) => {
        const tone = TONES[index % TONES.length];
        const activeTierId = selectedTier[ev.id] || ev.tiers[0]?.id;
        const activeTier = ev.tiers.find((t) => t.id === activeTierId) ?? ev.tiers[0];
        return (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={[styles.catBadge, { backgroundColor: tone.bg, borderColor: tone.border, color: tone.text }]}>
                {ev.category}
              </Text>
              <Text style={styles.meta}>
                {new Date(ev.startsAt).toLocaleDateString()}
              </Text>
            </View>
            <Text style={styles.evTitle}>{ev.title}</Text>
            <Text style={styles.meta}>{ev.description}</Text>
            <Text style={styles.venue}>📍 {ev.venueName} — {ev.addressText}</Text>
            {ev.lat != null && ev.lng != null ? (
              <TouchableOpacity onPress={() => void Linking.openURL(`https://maps.google.com/?q=${ev.lat},${ev.lng}`)}>
                <Text style={styles.mapLink}>Open Venue in Maps ↗</Text>
              </TouchableOpacity>
            ) : null}

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
              {ev.tiers.map((t) => (
                <TouchableOpacity
                  key={t.id}
                  onPress={() => setSelectedTier((m) => ({ ...m, [ev.id]: t.id }))}
                  style={[styles.chip, activeTier?.id === t.id && styles.chipActive]}
                >
                  <Text style={[styles.chipText, activeTier?.id === t.id && styles.chipTextActive]}>
                    {t.name} · {t.price === 0 ? "Free" : `₹${t.price}`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity style={styles.btn} onPress={() => void bookTicket(ev)}>
              <Text style={styles.btnText}>
                Book Ticket {activeTier ? `· ₹${activeTier.price}` : ""}
              </Text>
            </TouchableOpacity>
          </View>
        );
      }}
      ListFooterComponent={loadingMore ? <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 14 }} /> : undefined}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg, padding: 14 },
  hero: {
    backgroundColor: COLORS.lavenderSoft,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.lavenderBorder,
    gap: 6,
  },
  heroTitle: { fontSize: 19, fontWeight: "800", color: COLORS.ink },
  heroSub: { fontSize: 13, color: COLORS.ink2 },
  outlineBtn: {
    alignSelf: "flex-start",
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.lavenderBorder,
    backgroundColor: COLORS.surface,
  },
  outlineBtnText: { fontSize: 12.5, fontWeight: "700", color: COLORS.lavender },
  banner: {
    backgroundColor: COLORS.successSoft,
    color: COLORS.success,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    padding: 10,
    borderRadius: 10,
    fontWeight: "600",
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
    gap: 8,
  },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: COLORS.ink },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  catBadge: {
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  evTitle: { fontSize: 16, fontWeight: "800", color: COLORS.ink },
  meta: { fontSize: 13, color: COLORS.ink2 },
  venue: { fontSize: 12.5, fontWeight: "600", color: COLORS.ink },
  mapLink: { fontSize: 12.5, fontWeight: "700", color: COLORS.primary },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 10,
    backgroundColor: COLORS.surface,
    color: COLORS.ink,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    marginRight: 6,
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, fontWeight: "600", color: COLORS.ink2 },
  chipTextActive: { color: "#fff" },
  btn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 4,
  },
  btnText: { color: "#fff", fontWeight: "700" },
  passRow: { paddingTop: 8, borderTopWidth: 1, borderTopColor: COLORS.border },
  passTitle: { fontSize: 13.5, fontWeight: "700", color: COLORS.ink },
  passCode: { fontSize: 13, fontWeight: "800", color: COLORS.primary, marginTop: 2 },
  empty: { textAlign: "center", color: COLORS.muted, marginTop: 24 },
});
