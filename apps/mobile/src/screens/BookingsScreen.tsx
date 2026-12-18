import { useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Linking,
  Image,
  Modal,
  StyleSheet,
} from "react-native";
import { WebView } from "react-native-webview";
import { api, API_FILES, BookingItem, getTokenSync, WEB_BASE_URL } from "../api";
import { loadOfflineSnapshot, saveOfflineSnapshot } from "../cache";
import { MobileCompletionProof } from "../components/service-modules/MobileProviderTools";
import { SkeletonList } from "../components/SkeletonCard";
import { useLang } from "../i18n";
import { COLORS } from "../theme";

interface Props {
  onRequireLogin: () => void;
}

export function BookingsScreen({ onRequireLogin }: Props) {
  const { t } = useLang();
  const [callBookingId, setCallBookingId] = useState<string | null>(null);
  const [bookings, setBookings] = useState<Array<BookingItem & {
    priceFinal?: number | null;
    priceNote?: string | null;
    isUrgent?: boolean;
    recipientName?: string | null;
    quoteApprovalStatus?: string;
    quoteProposedPrice?: number | null;
    quoteNote?: string | null;
    warrantyClaimedAt?: string | null;
    providerLat?: number | null;
    providerLng?: number | null;
    locationUpdatedAt?: string | null;
  }>>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [ratingText, setRatingText] = useState("5");
  const [commentText, setCommentText] = useState("");
  const [warrantyId, setWarrantyId] = useState<string | null>(null);
  const [warrantyText, setWarrantyText] = useState("");
  const [disputeId, setDisputeId] = useState<string | null>(null);
  const [disputeText, setDisputeText] = useState("");
  const [moreId, setMoreId] = useState<string | null>(null);
  const [otpMap, setOtpMap] = useState<Record<string, string>>({});
  const [chatId, setChatId] = useState<string | null>(null);
  const [chatMsgs, setChatMsgs] = useState<Array<{ id: string; senderRole: string; body: string }>>([]);
  const [chatText, setChatText] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [subscriptions, setSubscriptions] = useState<Array<{
    id: string;
    status: string;
    addressText: string;
    plan: { title: string; cadence: string; price: number };
    provider?: { providerProfile?: { displayName: string } | null };
  }>>([]);

  async function loadBookings() {
    if (!getTokenSync()) {
      setBookings([]);
      return;
    }
    setLoading(true);
    setMsg("");
    try {
      const [d, sRes] = await Promise.all([
        api.get<{ bookings: typeof bookings; pagination?: { hasMore: boolean } }>("/bookings/mine?page=1&limit=15"),
        api.get<{ subscriptions: typeof subscriptions }>("/subscriptions/mine").catch(() => ({ subscriptions: [] })),
      ]);
      const rows = d.bookings ?? [];
      setBookings(rows);
      setSubscriptions(sRes.subscriptions ?? []);
      setPage(1);
      setHasMore(Boolean(d.pagination?.hasMore));
      void saveOfflineSnapshot("consumer_bookings", rows.slice(0, 5).map((b) => ({
        id: b.id,
        status: b.status,
        paymentStatus: b.paymentStatus,
        paymentMode: b.paymentMode,
        priceQuoted: b.priceQuoted,
        scheduledAt: b.scheduledAt,
        addressText: b.addressText,
        landmark: b.landmark,
        service: { name: b.service?.name ?? "Service" },
      })));
    } catch (e) {
      const cached = await loadOfflineSnapshot<typeof bookings>("consumer_bookings");
      if (cached && cached.length > 0) {
        setBookings(cached);
        setMsg("📶 Offline Mode — Showing cached booking address & details");
      } else {
        setMsg((e as Error).message);
      }
    } finally {
      setLoading(false);
    }
  }

  async function loadMore() {
    if (loadingMore || !hasMore || !getTokenSync()) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const d = await api.get<{ bookings: typeof bookings; pagination?: { hasMore: boolean } }>(
        `/bookings/mine?page=${nextPage}&limit=15`
      );
      setBookings((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...(d.bookings ?? []).filter((x) => !seen.has(x.id))];
      });
      setPage(nextPage);
      setHasMore(Boolean(d.pagination?.hasMore));
    } catch {
      // ignore
    } finally {
      setLoadingMore(false);
    }
  }

  async function respondQuote(bookingId: string, action: "APPROVE" | "REJECT") {
    try {
      await api.post(`/bookings/${bookingId}/quote-respond`, { action });
      setMsg(`Estimate ${action === "APPROVE" ? "approved" : "declined"}.`);
      loadBookings();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function submitWarranty(bookingId: string) {
    if (warrantyText.trim().length < 4) return;
    try {
      await api.post(`/bookings/${bookingId}/warranty-claim`, { issue: warrantyText.trim() });
      setWarrantyId(null);
      setWarrantyText("");
      setMsg("Warranty re-visit requested.");
      loadBookings();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function submitDispute(bookingId: string) {
    if (disputeText.trim().length < 5) return;
    try {
      await api.post("/support/disputes", {
        bookingId,
        category: "SERVICE_QUALITY",
        description: disputeText.trim(),
      });
      setDisputeId(null);
      setDisputeText("");
      setMsg("✓ Support dispute submitted. Our team will review it shortly.");
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function reassignBooking(bookingId: string) {
    try {
      const res = await api.post<{ reassigned: boolean; newProviderName?: string }>(`/bookings/${bookingId}/reassign`, {});
      setMsg(
        res.reassigned
          ? `✓ Matched with ${res.newProviderName || "another verified pro"}!`
          : "No backup pro is free for this slot right now."
      );
      loadBookings();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  useEffect(() => {
    loadBookings();
  }, []);

  async function showCompletionOtp(id: string) {
    try {
      const d = await api.get<{ code: string }>(`/bookings/${id}/completion-code`);
      setOtpMap((m) => ({ ...m, [id]: d.code }));
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function openChat(id: string) {
    if (chatId === id) {
      setChatId(null);
      return;
    }
    setChatId(id);
    try {
      const res = await api.get<{ messages: typeof chatMsgs }>(`/bookings/${id}/messages`);
      setChatMsgs(res.messages ?? []);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function sendChat(id: string, overrideText?: string) {
    const body = (overrideText ?? chatText).trim();
    if (!body) return;
    try {
      await api.post(`/bookings/${id}/messages`, { body });
      if (!overrideText) setChatText("");
      const res = await api.get<{ messages: typeof chatMsgs }>(`/bookings/${id}/messages`);
      setChatMsgs(res.messages ?? []);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function payOnline(bookingId: string) {
    try {
      const ord = await api.post<{ orderId: string }>("/payments/razorpay/order", { bookingId });
      await api.post("/payments/razorpay/verify", {
        bookingId,
        razorpay_order_id: ord.orderId,
        razorpay_payment_id: `pay_mob_${Date.now()}`,
        razorpay_signature: "mock_sig",
      });
      setMsg("Online payment completed!");
      loadBookings();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function cancelBooking(id: string) {
    try {
      await api.patch(`/bookings/${id}/status`, { status: "CANCELLED", reason: "Cancelled by user" });
      setMsg("Booking cancelled.");
      loadBookings();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function submitReview(id: string) {
    const rating = Math.min(5, Math.max(1, Number(ratingText) || 5));
    try {
      await api.post(`/bookings/${id}/review`, { rating, comment: commentText.trim() });
      setMsg("Thanks for rating!");
      setReviewingId(null);
      setCommentText("");
      loadBookings();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  if (!getTokenSync()) {
    return (
      <View style={styles.center}>
        <Text style={styles.empty}>Login to view your bookings.</Text>
        <TouchableOpacity style={styles.btn} onPress={onRequireLogin}>
          <Text style={styles.btnText}>Go to Login</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {msg ? <Text style={styles.banner}>{msg}</Text> : null}
      {loading ? (
        <SkeletonList count={3} />
      ) : (
        <FlatList
          data={bookings}
          keyExtractor={(b) => b.id}
          refreshing={loading}
          onRefresh={loadBookings}
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          ListHeaderComponent={
            subscriptions.length > 0 ? (
              <View style={[styles.card, { marginBottom: 10 }]}>
                <Text style={[styles.title, { marginBottom: 6 }]}>🔁 My Subscriptions ({subscriptions.length})</Text>
                {subscriptions.map((s) => (
                  <View key={s.id} style={{ borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8 }}>
                    <View style={styles.rowBetween}>
                      <Text style={{ fontWeight: "700", color: COLORS.ink }}>{s.plan.title}</Text>
                      <Text style={styles.status}>{s.status}</Text>
                    </View>
                    <Text style={styles.meta}>
                      {s.provider?.providerProfile?.displayName ?? "Provider"} · ₹{s.plan.price}/{s.plan.cadence}
                    </Text>
                    {s.status !== "CANCELLED" ? (
                      <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
                        <TouchableOpacity
                          onPress={async () => {
                            const next = s.status === "ACTIVE" ? "PAUSED" : "ACTIVE";
                            await api.patch(`/subscriptions/${s.id}/status`, { status: next });
                            void loadBookings();
                          }}
                        >
                          <Text style={{ color: COLORS.primary, fontWeight: "700", fontSize: 12 }}>
                            {s.status === "ACTIVE" ? "Pause" : "Resume"}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={async () => {
                            await api.patch(`/subscriptions/${s.id}/status`, { status: "CANCELLED" });
                            void loadBookings();
                          }}
                        >
                          <Text style={{ color: "#dc2626", fontWeight: "700", fontSize: 12 }}>Cancel</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : undefined
          }
          ListFooterComponent={
            loadingMore ? <ActivityIndicator size="small" color={COLORS.primary} style={{ marginVertical: 14 }} /> : undefined
          }
          ListEmptyComponent={<Text style={styles.empty}>No bookings yet. Browse providers to book!</Text>}
          renderItem={({ item }) => {
            const total = item.priceFinal ?? item.priceQuoted;
            const stageIdx =
              item.status === "COMPLETED"
                ? 4
                : item.status === "IN_PROGRESS"
                  ? 3
                  : item.providerCheckedInAt
                    ? 2
                    : item.status === "CONFIRMED"
                      ? 1
                      : 0;
            const trackSteps = ["Req", "Conf", "Way", "Work", "Done"];
            return (
              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.title}>{item.service?.name ?? "Service"}</Text>
                  <Text style={styles.status}>{item.status}</Text>
                </View>

                {item.status !== "CANCELLED" ? (
                  <View style={{ flexDirection: "row", alignItems: "center", marginTop: 8, marginBottom: 4 }}>
                    {trackSteps.map((lbl, idx) => (
                      <View key={lbl} style={{ flex: 1, flexDirection: "row", alignItems: "center" }}>
                        <View style={{ alignItems: "center", flex: 1 }}>
                          <View style={[styles.dot, idx <= stageIdx && styles.dotActive]}>
                            <Text style={{ fontSize: 9, fontWeight: "800", color: idx <= stageIdx ? "#fff" : COLORS.muted }}>
                              {idx <= stageIdx ? "✓" : idx + 1}
                            </Text>
                          </View>
                          <Text style={{ fontSize: 10, fontWeight: "700", color: idx <= stageIdx ? COLORS.ink : COLORS.muted, marginTop: 2 }}>
                            {lbl}
                          </Text>
                        </View>
                        {idx < trackSteps.length - 1 ? (
                          <View style={{ height: 2, width: 10, backgroundColor: idx < stageIdx ? COLORS.success : COLORS.border, marginBottom: 12 }} />
                        ) : null}
                      </View>
                    ))}
                  </View>
                ) : null}

                {item.status === "IN_PROGRESS" ? (
                  <View style={styles.otpBanner}>
                    <Text style={{ fontSize: 11.5, fontWeight: "700", color: COLORS.ink }}>{t.otpBannerTitle}</Text>
                    {otpMap[item.id] ? (
                      <Text style={{ fontSize: 18, fontWeight: "800", color: COLORS.primary, letterSpacing: 3, marginTop: 2 }}>
                        {otpMap[item.id]}
                      </Text>
                    ) : (
                      <TouchableOpacity onPress={() => void showCompletionOtp(item.id)} style={{ marginTop: 4 }}>
                        <Text style={{ fontSize: 12.5, fontWeight: "800", color: COLORS.primary }}>Tap to reveal 6-digit OTP →</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ) : null}
                <Text style={styles.meta}>
                  {item.paymentMode} / {item.paymentStatus} · ₹{total}
                  {item.priceNote ? ` (${item.priceNote})` : ""}
                  {item.isUrgent ? " · 🚨 Urgent" : ""}
                  {item.recipientName ? ` · For: ${item.recipientName}` : ""}
                </Text>
                <Text style={styles.meta}>
                  📍 {item.addressText}{item.landmark ? ` (Landmark: ${item.landmark})` : ""}
                </Text>
                {item.providerCheckedInAt ? (
                  <Text style={{ fontSize: 12, color: "#15803d", fontWeight: "700", marginTop: 2 }}>
                    🚗 Pro is On The Way!
                  </Text>
                ) : null}
                {item.serviceDetails && Object.keys(item.serviceDetails).length > 0 ? (
                  <Text style={styles.meta}>
                    ⚙️{" "}
                    {Object.entries(item.serviceDetails)
                      .filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== false)
                      .map(([k, v]) => {
                        if (Array.isArray(v)) return `${k}: ${v.join(", ")}`;
                        if (typeof v === "object") return `${k}: ${JSON.stringify(v)}`;
                        return `${k}: ${String(v)}`;
                      })
                      .join(" · ")}
                  </Text>
                ) : null}

                {(item.issuePhotoUrls ?? []).length > 0 ? (
                  <View style={{ flexDirection: "row", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                    {(item.issuePhotoUrls ?? []).map((u, idx) => (
                      <Image
                        key={idx}
                        source={{ uri: u.startsWith("http") ? u : `${API_FILES}${u}` }}
                        style={{ width: 52, height: 52, borderRadius: 8 }}
                      />
                    ))}
                  </View>
                ) : null}

                <MobileCompletionProof
                  mode="consumer"
                  bookingId={item.id}
                  existingPhotos={item.completionPhotoUrls ?? []}
                  existingProof={item.completionProof ?? null}
                />

                {["CONFIRMED", "IN_PROGRESS"].includes(item.status) &&
                item.providerLat != null &&
                item.providerLng != null ? (
                  <TouchableOpacity
                    onPress={() =>
                      void Linking.openURL(`https://maps.google.com/?q=${item.providerLat},${item.providerLng}`)
                    }
                    style={{ marginTop: 4 }}
                  >
                    <Text style={{ color: COLORS.primary, fontWeight: "700", fontSize: 12.5 }}>
                      🛰️ Track Live Provider Location
                      {item.locationUpdatedAt
                        ? ` (${new Date(item.locationUpdatedAt).toLocaleTimeString()})`
                        : ""}
                    </Text>
                  </TouchableOpacity>
                ) : null}

                {item.quoteApprovalStatus === "PENDING" && item.quoteProposedPrice != null ? (
                  <View style={styles.reviewBox}>
                    <Text style={styles.meta}>
                      Estimate: ₹{item.quoteProposedPrice}{item.quoteNote ? ` (${item.quoteNote})` : ""}
                    </Text>
                    {Array.isArray(item.quoteItems) && item.quoteItems.length > 0 ? (
                      <View style={{ gap: 2, marginTop: 4 }}>
                        {item.quoteItems.map((qi, idx) => (
                          <Text key={idx} style={{ fontSize: 12, color: COLORS.ink }}>
                            • {qi.qty}× {qi.label}: ₹{qi.qty * qi.unitPrice}
                          </Text>
                        ))}
                      </View>
                    ) : null}
                    <View style={styles.actions}>
                      <TouchableOpacity style={styles.btnSmall} onPress={() => respondQuote(item.id, "APPROVE")}>
                        <Text style={styles.btnText}>Approve ₹{item.quoteProposedPrice}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.cancelBtn} onPress={() => respondQuote(item.id, "REJECT")}>
                        <Text style={styles.cancelText}>Decline</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : null}

                <View style={styles.actions}>
                  <TouchableOpacity style={styles.secondaryBtn} onPress={() => void openChat(item.id)}>
                    <Text style={styles.secondaryText}>💬 {t.chatWithPro}</Text>
                  </TouchableOpacity>
                  {["CONFIRMED", "IN_PROGRESS"].includes(item.status) ? (
                    <TouchableOpacity style={styles.secondaryBtn} onPress={() => setCallBookingId(item.id)}>
                      <Text style={styles.secondaryText}>📞 Safe Call</Text>
                    </TouchableOpacity>
                  ) : null}
                  {item.status === "REQUESTED" ? (
                    <TouchableOpacity style={styles.secondaryBtn} onPress={() => void reassignBooking(item.id)}>
                      <Text style={styles.secondaryText}>🔄 Switch Pro</Text>
                    </TouchableOpacity>
                  ) : null}
                  {item.paymentMode === "ONLINE" && item.paymentStatus === "PENDING" && item.status !== "CANCELLED" ? (
                    <TouchableOpacity style={styles.btnSmall} onPress={() => payOnline(item.id)}>
                      <Text style={styles.btnText}>Pay ₹{total}</Text>
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity
                    style={styles.secondaryBtn}
                    onPress={() => setMoreId(moreId === item.id ? null : item.id)}
                  >
                    <Text style={styles.secondaryText}>⋯ {t.moreActions}</Text>
                  </TouchableOpacity>
                </View>

                {moreId === item.id ? (
                  <View style={[styles.actions, { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: COLORS.border }]}>
                    {item.status !== "COMPLETED" && item.status !== "CANCELLED" ? (
                      <TouchableOpacity style={styles.secondaryBtn} onPress={() => void showCompletionOtp(item.id)}>
                        <Text style={styles.secondaryText}>Completion OTP</Text>
                      </TouchableOpacity>
                    ) : null}
                    {["REQUESTED", "CONFIRMED"].includes(item.status) ? (
                      <TouchableOpacity style={styles.cancelBtn} onPress={() => cancelBooking(item.id)}>
                        <Text style={styles.cancelText}>Cancel</Text>
                      </TouchableOpacity>
                    ) : null}
                    {item.status === "COMPLETED" ? (
                      <>
                        <TouchableOpacity
                          style={styles.secondaryBtn}
                          onPress={() => setReviewingId(reviewingId === item.id ? null : item.id)}
                        >
                          <Text style={styles.secondaryText}>Rate</Text>
                        </TouchableOpacity>
                        {!item.warrantyClaimedAt ? (
                          <TouchableOpacity
                            style={styles.secondaryBtn}
                            onPress={() => setWarrantyId(warrantyId === item.id ? null : item.id)}
                          >
                            <Text style={styles.secondaryText}>🛡️ Warranty</Text>
                          </TouchableOpacity>
                        ) : null}
                      </>
                    ) : null}
                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      onPress={() => setDisputeId(disputeId === item.id ? null : item.id)}
                    >
                      <Text style={styles.secondaryText}>⚠️ Raise Dispute</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                {chatId === item.id ? (
                  <View style={styles.reviewBox}>
                    <Text style={{ fontSize: 11, color: COLORS.muted }}>
                      🔒 Platform Chat Only — sharing phone numbers or WhatsApp links is blocked.
                    </Text>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                      {t.quickReplies.map((qr) => (
                        <TouchableOpacity
                          key={qr}
                          style={[styles.secondaryBtn, { paddingHorizontal: 9, paddingVertical: 5 }]}
                          onPress={() => void sendChat(item.id, qr)}
                        >
                          <Text style={{ fontSize: 11, fontWeight: "700", color: COLORS.primary }}>{qr}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    {chatMsgs.map((m) => (
                      <View
                        key={m.id}
                        style={{
                          padding: 8,
                          borderRadius: 8,
                          backgroundColor: m.senderRole === "CONSUMER" ? COLORS.primarySoft : COLORS.bg,
                        }}
                      >
                        <Text style={{ fontSize: 12.5, color: COLORS.ink }}>
                          <Text style={{ fontWeight: "700" }}>{m.senderRole === "CONSUMER" ? "You" : "Pro"}: </Text>
                          {m.body}
                        </Text>
                      </View>
                    ))}
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        value={chatText}
                        onChangeText={setChatText}
                        placeholder="Message provider..."
                      />
                      <TouchableOpacity style={styles.btnSmall} onPress={() => void sendChat(item.id)}>
                        <Text style={styles.btnText}>Send</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : null}

                {disputeId === item.id ? (
                  <View style={styles.reviewBox}>
                    <TextInput
                      style={styles.input}
                      value={disputeText}
                      onChangeText={setDisputeText}
                      placeholder="Describe the issue for support review..."
                    />
                    <TouchableOpacity style={styles.btn} onPress={() => void submitDispute(item.id)}>
                      <Text style={styles.btnText}>Submit Dispute</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                {warrantyId === item.id ? (
                  <View style={styles.reviewBox}>
                    <TextInput
                      style={styles.input}
                      value={warrantyText}
                      onChangeText={setWarrantyText}
                      placeholder="Describe recurring issue (7-day warranty)"
                    />
                    <TouchableOpacity style={styles.btn} onPress={() => submitWarranty(item.id)}>
                      <Text style={styles.btnText}>Request Free Re-visit</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                {reviewingId === item.id ? (
                  <View style={styles.reviewBox}>
                    <TextInput
                      style={styles.input}
                      value={ratingText}
                      onChangeText={setRatingText}
                      keyboardType="number-pad"
                      placeholder="Rating 1-5"
                    />
                    <TextInput
                      style={styles.input}
                      value={commentText}
                      onChangeText={setCommentText}
                      placeholder="Write a review..."
                    />
                    <TouchableOpacity style={styles.btn} onPress={() => submitReview(item.id)}>
                      <Text style={styles.btnText}>Submit Review</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            );
          }}
        />
      )}
      <Modal visible={Boolean(callBookingId)} animationType="slide" onRequestClose={() => setCallBookingId(null)}>
        <View style={{ flex: 1, backgroundColor: COLORS.bg, paddingTop: 36 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 14, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
            <Text style={{ fontWeight: "800", color: COLORS.ink }}>🔒 Masked In-App Call</Text>
            <TouchableOpacity onPress={() => setCallBookingId(null)} style={styles.secondaryBtn}>
              <Text style={styles.secondaryText}>Close</Text>
            </TouchableOpacity>
          </View>
          {callBookingId ? (
            <WebView
              source={{ uri: `${WEB_BASE_URL}/call/${callBookingId}?token=${encodeURIComponent(getTokenSync() ?? "")}` }}
              mediaPlaybackRequiresUserAction={false}
              allowsInlineMediaPlayback
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 12 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20, gap: 12 },
  banner: {
    backgroundColor: COLORS.primarySoft,
    color: COLORS.primary,
    padding: 10,
    borderRadius: 8,
    marginBottom: 8,
    fontWeight: "600",
  },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
  dotActive: { backgroundColor: COLORS.success },
  otpBanner: {
    marginTop: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  card: {
    backgroundColor: COLORS.surface,
    padding: 15,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
  },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 16, fontWeight: "700", color: COLORS.ink },
  status: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  meta: { color: COLORS.ink2, marginTop: 4, fontSize: 13 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    backgroundColor: COLORS.primarySoft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  secondaryText: { color: COLORS.primary, fontWeight: "600", fontSize: 12.5 },
  cancelBtn: {
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    backgroundColor: COLORS.dangerSoft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  cancelText: { color: COLORS.danger, fontWeight: "600", fontSize: 12.5 },
  btnSmall: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: "center",
  },
  reviewBox: { marginTop: 10, gap: 8 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 9,
    backgroundColor: COLORS.bg,
  },
  btn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: "center",
  },
  btnText: { color: "#fff", fontWeight: "700" },
  empty: { textAlign: "center", color: COLORS.muted, marginTop: 24 },
});
