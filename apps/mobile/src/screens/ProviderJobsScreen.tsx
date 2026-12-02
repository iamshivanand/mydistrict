import { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { api, type SkillCredential } from "../api";

interface ProviderLeave {
  id: string;
  date: string;
  reason?: string | null;
}

interface ProviderProfile {
  id: string;
  displayName: string;
  verificationStatus: string;
  isAvailable?: boolean;
  avgRating?: number;
  skillCardNumber?: string | null;
  skillTier?: string;
  skillHeadline?: string | null;
  experienceYears?: number;
  leaves?: ProviderLeave[];
  credentials?: SkillCredential[];
}

interface ProviderJob {
  id: string;
  status: string;
  paymentMode: string;
  paymentStatus: string;
  priceQuoted: number;
  priceFinal?: number | null;
  scheduledAt: string;
  addressText: string;
  service: { name: string };
  consumer?: { name?: string | null; phone: string };
}

export function ProviderJobsScreen({ onBecomeProvider }: { onBecomeProvider: () => void }) {
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [jobs, setJobs] = useState<ProviderJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [leaveDate, setLeaveDate] = useState(new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState("");
  const [otpMap, setOtpMap] = useState<Record<string, string>>({});
  const [finalMap, setFinalMap] = useState<Record<string, string>>({});
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [credType, setCredType] = useState<"PRIOR_WORK" | "CERTIFICATE" | "DIPLOMA">("PRIOR_WORK");
  const [credTitle, setCredTitle] = useState("");
  const [credIssuer, setCredIssuer] = useState("");

  async function loadAll() {
    setLoading(true);
    try {
      const [pRes, bRes] = await Promise.all([
        api.get<{ profile: ProviderProfile | null }>("/providers/me/status"),
        api.get<{ bookings: ProviderJob[] }>("/bookings/mine?as=provider"),
      ]);
      setProfile(pRes.profile);
      setJobs(bRes.bookings ?? []);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function toggleAvailability() {
    if (!profile) return;
    try {
      await api.put("/providers/me/availability", { isAvailable: profile.isAvailable === false });
      setMsg(profile.isAvailable === false ? "Bookings resumed." : "Bookings paused.");
      loadAll();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function addLeave() {
    try {
      await api.post("/providers/me/leaves", { date: leaveDate.trim(), reason: leaveReason.trim() });
      setLeaveReason("");
      setMsg(`Leave marked for ${leaveDate}.`);
      loadAll();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function removeLeave(id: string) {
    try {
      await api.request(`/providers/me/leaves/${id}`, "DELETE");
      loadAll();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function updateStatus(id: string, status: "CONFIRMED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED") {
    try {
      const finalAmt = finalMap[id]?.trim();
      await api.patch(`/bookings/${id}/status`, {
        status,
        ...(status === "COMPLETED"
          ? {
              otp: (otpMap[id] ?? "").trim(),
              ...(finalAmt ? { priceFinal: Number(finalAmt) } : {}),
              ...(noteMap[id]?.trim() ? { priceNote: noteMap[id].trim() } : {}),
            }
          : {}),
      });
      setMsg(`Job updated to ${status}.`);
      loadAll();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function addCredential() {
    if (!credTitle.trim()) return;
    try {
      await api.post("/providers/me/credentials", {
        type: credType,
        title: credTitle.trim(),
        ...(credIssuer.trim() ? { issuer: credIssuer.trim() } : {}),
      });
      setCredTitle("");
      setCredIssuer("");
      setMsg("Credential submitted for admin verification.");
      loadAll();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  if (loading) {
    return <ActivityIndicator size="large" color="#2563eb" style={{ marginTop: 36 }} />;
  }

  if (!profile) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Become a Provider</Text>
        <Text style={styles.sub}>Apply with your ID and service details to receive jobs on Mobile.</Text>
        <TouchableOpacity style={styles.btn} onPress={onBecomeProvider}>
          <Text style={styles.btnText}>Apply as Provider →</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const completed = jobs.filter((j) => j.status === "COMPLETED");
  const earnings = completed.reduce((s, j) => s + (j.priceFinal ?? j.priceQuoted), 0);

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 28 }}>
      {msg ? <Text style={styles.banner}>{msg}</Text> : null}

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.title}>{profile.displayName}</Text>
            <Text style={styles.sub}>KYC: {profile.verificationStatus} · ★ {(profile.avgRating ?? 0).toFixed(1)}</Text>
          </View>
          <TouchableOpacity style={styles.secondaryBtn} onPress={toggleAvailability}>
            <Text style={styles.secondaryText}>
              {profile.isAvailable === false ? "Resume" : "Pause"}
            </Text>
          </TouchableOpacity>
        </View>
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>₹{earnings}</Text>
            <Text style={styles.statLbl}>Earnings</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{completed.length}</Text>
            <Text style={styles.statLbl}>Completed</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{jobs.length}</Text>
            <Text style={styles.statLbl}>Total Jobs</Text>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          🪪 My Skill Card ({profile.skillTier === "CERTIFIED_PRO" ? "Certified Pro" : profile.skillTier === "WORK_VERIFIED" ? "Work Verified" : "ID Verified"})
        </Text>
        <Text style={styles.sub}>
          Card ID: {profile.skillCardNumber || `MD-PRO-${profile.id.slice(-6).toUpperCase()}`}
        </Text>
        <View style={{ flexDirection: "row", gap: 6, marginTop: 8, marginBottom: 8 }}>
          {(["PRIOR_WORK", "CERTIFICATE", "DIPLOMA"] as const).map((t) => (
            <TouchableOpacity
              key={t}
              onPress={() => setCredType(t)}
              style={[styles.secondaryBtn, credType === t && { backgroundColor: "#2563eb" }]}
            >
              <Text style={[styles.secondaryText, credType === t && { color: "#fff" }]}>
                {t.replace("_", " ")}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextInput
          style={styles.input}
          value={credTitle}
          onChangeText={setCredTitle}
          placeholder="Title (e.g. ITI Diploma / Split AC Install)"
        />
        <TextInput
          style={styles.input}
          value={credIssuer}
          onChangeText={setCredIssuer}
          placeholder="Issuer / Client (optional)"
        />
        <TouchableOpacity style={styles.btn} onPress={addCredential}>
          <Text style={styles.btnText}>+ Submit Skill Proof</Text>
        </TouchableOpacity>
        {(profile.credentials ?? []).map((c) => (
          <Text key={c.id} style={{ fontSize: 12.5, color: "#334155", marginTop: 6 }}>
            • {c.title} ({c.type}) — {c.status}
          </Text>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Leave / Time-Off</Text>
        <TextInput
          style={styles.input}
          value={leaveDate}
          onChangeText={setLeaveDate}
          placeholder="YYYY-MM-DD"
        />
        <TextInput
          style={styles.input}
          value={leaveReason}
          onChangeText={setLeaveReason}
          placeholder="Reason (optional)"
        />
        <TouchableOpacity style={styles.btn} onPress={addLeave}>
          <Text style={styles.btnText}>+ Apply Leave</Text>
        </TouchableOpacity>
        {(profile.leaves ?? []).map((l) => (
          <View key={l.id} style={styles.leaveRow}>
            <Text style={styles.sub}>{l.date}{l.reason ? ` · ${l.reason}` : ""}</Text>
            <TouchableOpacity onPress={() => removeLeave(l.id)}>
              <Text style={{ color: "#dc2626", fontWeight: "700" }}>Remove</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>

      <Text style={[styles.sectionTitle, { marginLeft: 4, marginBottom: 8 }]}>Assigned Jobs ({jobs.length})</Text>
      {jobs.map((j) => (
        <View key={j.id} style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.jobTitle}>{j.service?.name} · ₹{j.priceFinal ?? j.priceQuoted}</Text>
            <Text style={styles.pill}>{j.status}</Text>
          </View>
          <Text style={styles.sub}>
            {j.consumer?.name || "Customer"} ({j.consumer?.phone ?? "—"})
          </Text>
          <Text style={styles.sub}>{j.addressText}</Text>

          {j.status === "REQUESTED" ? (
            <View style={styles.actionRow}>
              <TouchableOpacity style={[styles.btn, { flex: 1 }]} onPress={() => updateStatus(j.id, "CONFIRMED")}>
                <Text style={styles.btnText}>Accept</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.cancelBtn, { flex: 1 }]} onPress={() => updateStatus(j.id, "CANCELLED")}>
                <Text style={{ color: "#dc2626", fontWeight: "700" }}>Decline</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {j.status === "CONFIRMED" ? (
            <TouchableOpacity style={[styles.btn, { marginTop: 10 }]} onPress={() => updateStatus(j.id, "IN_PROGRESS")}>
              <Text style={styles.btnText}>Start Job</Text>
            </TouchableOpacity>
          ) : null}

          {j.status === "IN_PROGRESS" ? (
            <View style={{ gap: 8, marginTop: 10 }}>
              <TextInput
                style={styles.input}
                placeholder="Customer 6-digit OTP"
                keyboardType="number-pad"
                value={otpMap[j.id] ?? ""}
                onChangeText={(v) => setOtpMap({ ...otpMap, [j.id]: v })}
              />
              <TextInput
                style={styles.input}
                placeholder={`Final ₹ (quoted ₹${j.priceQuoted})`}
                keyboardType="number-pad"
                value={finalMap[j.id] ?? ""}
                onChangeText={(v) => setFinalMap({ ...finalMap, [j.id]: v })}
              />
              <TextInput
                style={styles.input}
                placeholder="Billing note (optional)"
                value={noteMap[j.id] ?? ""}
                onChangeText={(v) => setNoteMap({ ...noteMap, [j.id]: v })}
              />
              <TouchableOpacity style={styles.btn} onPress={() => updateStatus(j.id, "COMPLETED")}>
                <Text style={styles.btnText}>Complete Job</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 14 },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, gap: 12 },
  banner: { backgroundColor: "#eff6ff", color: "#1d4ed8", padding: 10, borderRadius: 8, marginBottom: 10, fontWeight: "600" },
  card: { backgroundColor: "#fff", padding: 14, borderRadius: 12, borderWidth: 1, borderColor: "#e2e8f0", marginBottom: 12, gap: 8 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 18, fontWeight: "800", color: "#0f172a" },
  jobTitle: { fontSize: 15, fontWeight: "700", color: "#0f172a" },
  sub: { fontSize: 13, color: "#64748b" },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: "#0f172a" },
  statsRow: { flexDirection: "row", gap: 8, marginTop: 6 },
  statBox: { flex: 1, backgroundColor: "#f8fafc", padding: 10, borderRadius: 10, alignItems: "center" },
  statVal: { fontSize: 17, fontWeight: "800", color: "#0f172a" },
  statLbl: { fontSize: 11, color: "#64748b" },
  input: { borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8, padding: 9, backgroundColor: "#f8fafc" },
  btn: { backgroundColor: "#2563eb", paddingVertical: 11, paddingHorizontal: 14, borderRadius: 8, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700" },
  secondaryBtn: { borderWidth: 1, borderColor: "#2563eb", paddingVertical: 7, paddingHorizontal: 12, borderRadius: 8 },
  secondaryText: { color: "#2563eb", fontWeight: "700", fontSize: 12.5 },
  cancelBtn: { borderWidth: 1, borderColor: "#fca5a5", backgroundColor: "#fef2f2", paddingVertical: 11, borderRadius: 8, alignItems: "center" },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  pill: { fontSize: 11, fontWeight: "700", color: "#1d4ed8", backgroundColor: "#eff6ff", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  leaveRow: { flexDirection: "row", justifyContent: "space-between", paddingTop: 6, borderTopWidth: 1, borderTopColor: "#f1f5f9" },
});
