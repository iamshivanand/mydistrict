import { useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { api, BookingItem, getTokenSync } from "../api";

interface Props {
  onRequireLogin: () => void;
}

export function BookingsScreen({ onRequireLogin }: Props) {
  const [bookings, setBookings] = useState<Array<BookingItem & { priceFinal?: number | null; priceNote?: string | null }>>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [ratingText, setRatingText] = useState("5");
  const [commentText, setCommentText] = useState("");

  async function loadBookings() {
    if (!getTokenSync()) {
      setBookings([]);
      return;
    }
    setLoading(true);
    setMsg("");
    try {
      const d = await api.get<{ bookings: typeof bookings }>("/bookings/mine");
      setBookings(d.bookings ?? []);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBookings();
  }, []);

  async function showCompletionOtp(id: string) {
    try {
      const d = await api.get<{ code: string }>(`/bookings/${id}/completion-code`);
      setMsg(`Share this OTP with provider at completion: ${d.code}`);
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
        <ActivityIndicator size="large" color="#2563eb" style={{ marginTop: 24 }} />
      ) : (
        <FlatList
          data={bookings}
          keyExtractor={(b) => b.id}
          refreshing={loading}
          onRefresh={loadBookings}
          ListEmptyComponent={<Text style={styles.empty}>No bookings yet. Browse providers to book!</Text>}
          renderItem={({ item }) => {
            const total = item.priceFinal ?? item.priceQuoted;
            return (
              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.title}>{item.service?.name ?? "Service"}</Text>
                  <Text style={styles.status}>{item.status}</Text>
                </View>
                <Text style={styles.meta}>
                  {item.paymentMode} / {item.paymentStatus} · ₹{total}
                  {item.priceNote ? ` (${item.priceNote})` : ""}
                </Text>
                <Text style={styles.meta}>{item.addressText}</Text>

                <View style={styles.actions}>
                  {item.status !== "COMPLETED" && item.status !== "CANCELLED" ? (
                    <TouchableOpacity style={styles.secondaryBtn} onPress={() => showCompletionOtp(item.id)}>
                      <Text style={styles.secondaryText}>Completion OTP</Text>
                    </TouchableOpacity>
                  ) : null}
                  {item.paymentMode === "ONLINE" && item.paymentStatus === "PENDING" && item.status !== "CANCELLED" ? (
                    <TouchableOpacity style={styles.btnSmall} onPress={() => payOnline(item.id)}>
                      <Text style={styles.btnText}>Pay ₹{total}</Text>
                    </TouchableOpacity>
                  ) : null}
                  {["REQUESTED", "CONFIRMED"].includes(item.status) ? (
                    <TouchableOpacity style={styles.cancelBtn} onPress={() => cancelBooking(item.id)}>
                      <Text style={styles.cancelText}>Cancel</Text>
                    </TouchableOpacity>
                  ) : null}
                  {item.status === "COMPLETED" ? (
                    <TouchableOpacity
                      style={styles.secondaryBtn}
                      onPress={() => setReviewingId(reviewingId === item.id ? null : item.id)}
                    >
                      <Text style={styles.secondaryText}>Rate</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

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
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 12 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20, gap: 12 },
  banner: {
    backgroundColor: "#eff6ff",
    color: "#1d4ed8",
    padding: 10,
    borderRadius: 8,
    marginBottom: 8,
    fontWeight: "600",
  },
  card: {
    backgroundColor: "#fff",
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    marginBottom: 10,
  },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 16, fontWeight: "700", color: "#111827" },
  status: {
    fontSize: 12,
    fontWeight: "700",
    color: "#2563eb",
    backgroundColor: "#eff6ff",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  meta: { color: "#4b5563", marginTop: 4, fontSize: 13 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: "#2563eb",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  secondaryText: { color: "#2563eb", fontWeight: "600", fontSize: 12.5 },
  cancelBtn: {
    borderWidth: 1,
    borderColor: "#fca5a5",
    backgroundColor: "#fef2f2",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  cancelText: { color: "#dc2626", fontWeight: "600", fontSize: 12.5 },
  btnSmall: {
    backgroundColor: "#2563eb",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: "center",
  },
  reviewBox: { marginTop: 10, gap: 8 },
  input: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 9,
    backgroundColor: "#f9fafb",
  },
  btn: {
    backgroundColor: "#2563eb",
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: "center",
  },
  btnText: { color: "#fff", fontWeight: "700" },
  empty: { textAlign: "center", color: "#6b7280", marginTop: 24 },
});
