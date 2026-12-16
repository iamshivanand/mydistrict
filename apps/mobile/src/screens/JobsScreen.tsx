import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { api, District, getTokenSync } from "../api";
import { COLORS } from "../theme";

interface JobBid {
  id: string;
  price: number;
  etaNote?: string | null;
  status: string;
  provider: {
    name?: string | null;
    providerProfile?: { displayName: string; avgRating: number } | null;
  };
}

interface JobRow {
  id: string;
  title: string;
  description: string;
  addressText: string;
  budgetMax?: number | null;
  status: string;
  district?: { name: string };
  bids: JobBid[];
}

export function JobsScreen({ onRequireLogin }: { onRequireLogin: () => void }) {
  const [tab, setTab] = useState<"mine" | "open">("mine");
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [districts, setDistricts] = useState<District[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [addressText, setAddressText] = useState("");
  const [budgetMax, setBudgetMax] = useState("");
  const [bidPrice, setBidPrice] = useState<Record<string, string>>({});
  const [bidEta, setBidEta] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!getTokenSync()) return;
    setLoading(true);
    try {
      const [dRes, jRes] = await Promise.all([
        api.get<{ districts: District[] }>("/catalog/districts"),
        api.get<{ jobs: JobRow[] }>(tab === "mine" ? "/jobs?mine=true" : "/jobs"),
      ]);
      setDistricts(dRes.districts ?? []);
      setJobs(jRes.jobs ?? []);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!getTokenSync()) {
    return (
      <View style={styles.center}>
        <Text style={styles.empty}>Login to post custom jobs or submit bids.</Text>
        <TouchableOpacity style={styles.btn} onPress={onRequireLogin}>
          <Text style={styles.btnText}>Login</Text>
        </TouchableOpacity>
      </View>
    );
  }

  async function postJob() {
    if (!title.trim() || !description.trim() || !addressText.trim() || !districts[0]) return;
    setMsg("");
    try {
      await api.post("/jobs", {
        districtId: districts[0].id,
        title: title.trim(),
        description: description.trim(),
        addressText: addressText.trim(),
        ...(budgetMax ? { budgetMax: Number(budgetMax) } : {}),
      });
      setTitle("");
      setDescription("");
      setAddressText("");
      setBudgetMax("");
      setMsg("✓ Job posted for bids!");
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function acceptBid(jobId: string, bidId: string) {
    try {
      await api.post(`/jobs/${jobId}/accept-bid`, { bidId });
      setMsg("✓ Bid accepted and booking created!");
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function placeBid(jobId: string) {
    const price = Number(bidPrice[jobId]);
    if (!price) return;
    try {
      await api.post(`/jobs/${jobId}/bid`, {
        price,
        etaNote: bidEta[jobId] || "Available today",
      });
      setMsg("✓ Bid submitted!");
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.tabRow}>
        <TouchableOpacity
          style={[styles.tabBtn, tab === "mine" && styles.tabBtnActive]}
          onPress={() => setTab("mine")}
        >
          <Text style={[styles.tabText, tab === "mine" && styles.tabTextActive]}>My Jobs</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === "open" && styles.tabBtnActive]}
          onPress={() => setTab("open")}
        >
          <Text style={[styles.tabText, tab === "open" && styles.tabTextActive]}>Open Bid Board</Text>
        </TouchableOpacity>
      </View>

      {Boolean(msg) && <Text style={styles.msg}>{msg}</Text>}

      {loading ? (
        <ActivityIndicator color={COLORS.primary} style={{ marginTop: 20 }} />
      ) : (
        <FlatList
          data={jobs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 24, gap: 10 }}
          ListHeaderComponent={
            tab === "mine" ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>+ Post a Custom Job</Text>
                <TextInput style={styles.input} placeholder="Job title (e.g. Bathroom pipe repair)" value={title} onChangeText={setTitle} />
                <TextInput style={styles.input} placeholder="Address" value={addressText} onChangeText={setAddressText} />
                <TextInput style={styles.input} placeholder="Max budget ₹ (optional)" keyboardType="numeric" value={budgetMax} onChangeText={setBudgetMax} />
                <TextInput style={styles.input} placeholder="Describe the issue..." value={description} onChangeText={setDescription} multiline />
                <TouchableOpacity style={styles.btn} onPress={() => void postJob()}>
                  <Text style={styles.btnText}>Post Job</Text>
                </TouchableOpacity>
              </View>
            ) : undefined
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.badge}>{item.status}</Text>
              </View>
              <Text style={styles.desc}>{item.description}</Text>
              <Text style={styles.meta}>📍 {item.addressText}{item.budgetMax ? ` · Budget ₹${item.budgetMax}` : ""}</Text>

              {tab === "mine" && item.bids.map((b) => (
                <View key={b.id} style={styles.bidBox}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bidName}>{b.provider.providerProfile?.displayName || b.provider.name || "Provider"}</Text>
                    <Text style={styles.meta}>₹{b.price} · {b.etaNote || "Available"}</Text>
                  </View>
                  {item.status === "OPEN" && (
                    <TouchableOpacity style={styles.smallBtn} onPress={() => void acceptBid(item.id, b.id)}>
                      <Text style={styles.smallBtnText}>Accept</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))}

              {tab === "open" && item.status === "OPEN" && (
                <View style={styles.bidInputRow}>
                  <TextInput
                    style={[styles.input, { width: 90 }]}
                    placeholder="Bid ₹"
                    keyboardType="numeric"
                    value={bidPrice[item.id] ?? ""}
                    onChangeText={(t) => setBidPrice((m) => ({ ...m, [item.id]: t }))}
                  />
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder="ETA"
                    value={bidEta[item.id] ?? ""}
                    onChangeText={(t) => setBidEta((m) => ({ ...m, [item.id]: t }))}
                  />
                  <TouchableOpacity style={styles.smallBtn} onPress={() => void placeBid(item.id)}>
                    <Text style={styles.smallBtnText}>Bid</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 14, gap: 10 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 20, gap: 12 },
  empty: { fontSize: 14, color: COLORS.muted, textAlign: "center" },
  tabRow: { flexDirection: "row", gap: 8 },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: "#e2e8f0", alignItems: "center" },
  tabBtnActive: { backgroundColor: COLORS.primary },
  tabText: { fontWeight: "700", color: COLORS.ink, fontSize: 13 },
  tabTextActive: { color: "#fff" },
  msg: { fontSize: 13, color: COLORS.primary, fontWeight: "600" },
  card: { backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, padding: 12, gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: "700", color: COLORS.ink },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  badge: { fontSize: 11, fontWeight: "700", color: COLORS.primary, backgroundColor: "#eff6ff", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  desc: { fontSize: 13, color: COLORS.ink },
  meta: { fontSize: 12, color: COLORS.muted },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, fontSize: 13, backgroundColor: "#fff" },
  btn: { backgroundColor: COLORS.primary, paddingVertical: 10, borderRadius: 8, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  bidBox: { flexDirection: "row", alignItems: "center", backgroundColor: "#f8fafc", padding: 8, borderRadius: 8, gap: 8 },
  bidName: { fontSize: 13, fontWeight: "700", color: COLORS.ink },
  bidInputRow: { flexDirection: "row", gap: 6, alignItems: "center" },
  smallBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  smallBtnText: { color: "#fff", fontWeight: "700", fontSize: 12 },
});
