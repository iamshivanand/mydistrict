import { useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Linking,
  Share,
  Modal,
  StyleSheet,
} from "react-native";
import { WebView } from "react-native-webview";
import { api, getTokenSync, WEB_BASE_URL, type SkillCredential } from "../api";
import { loadOfflineSnapshot, saveOfflineSnapshot } from "../cache";
import { resolveServiceBlueprint } from "@mydistrict/shared-types";
import { MobileItemizedQuoteBuilder, MobileCompletionProof } from "../components/service-modules/MobileProviderTools";
import { useLang } from "../i18n";
import * as Location from "expo-location";
import { COLORS } from "../theme";

interface ProviderLeave {
  id: string;
  date: string;
  reason?: string | null;
}

interface StaffMember {
  id: string;
  name: string;
  phone?: string | null;
  roleTitle?: string | null;
  onLeave: boolean;
}

interface ProviderProfile {
  id: string;
  providerType?: "INDIVIDUAL" | "SHOP" | string;
  shopName?: string | null;
  displayName: string;
  verificationStatus: string;
  isAvailable?: boolean;
  creditBalance?: number;
  reliabilityScore?: number;
  avgRating?: number;
  skillCardNumber?: string | null;
  skillTier?: string;
  skillHeadline?: string | null;
  experienceYears?: number;
  leaves?: ProviderLeave[];
  credentials?: SkillCredential[];
  staff?: StaffMember[];
}

interface ProviderJob {
  id: string;
  status: string;
  paymentMode: string;
  paymentStatus: string;
  priceQuoted: number;
  priceFinal?: number | null;
  assignedStaffName?: string | null;
  providerCheckedInAt?: string | null;
  scheduledAt: string;
  addressText: string;
  landmark?: string | null;
  lat?: number | null;
  lng?: number | null;
  completionPhotoUrls?: string[];
  completionProof?: Record<string, unknown> | null;
  service: { name: string; category?: { slug?: string; name?: string; uiConfig?: Record<string, unknown> | null } | null };
  consumer?: { name?: string | null };
}

export function ProviderJobsScreen({ onBecomeProvider }: { onBecomeProvider: () => void }) {
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [jobs, setJobs] = useState<ProviderJob[]>([]);
  const [jobsPage, setJobsPage] = useState(1);
  const [jobsHasMore, setJobsHasMore] = useState(false);
  const [jobsTotal, setJobsTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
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
  const [staffName, setStaffName] = useState("");
  const [staffPhone, setStaffPhone] = useState("");
  const [staffRole, setStaffRole] = useState("");
  const { t } = useLang();
  const [partnerTab, setPartnerTab] = useState<"jobs" | "wallet" | "services" | "growth">("jobs");
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("299");
  const [creditBalance, setCreditBalance] = useState(500);
  const [isTechMode, setIsTechMode] = useState(false);
  const [callJobId, setCallJobId] = useState<string | null>(null);
  const [comboPct, setComboPct] = useState("10");
  const [demandHints, setDemandHints] = useState<Array<{ term: string; searches: number; zeroResults: number }>>([]);

  async function createCustomService() {
    if (!customName.trim()) return;
    setMsg("");
    try {
      const res = await api.post<{ service: { id: string; name: string } }>("/catalog/custom-service", {
        name: customName.trim(),
        basePrice: Number(customPrice) || 299,
      });
      setCustomName("");
      setMsg(`✓ Custom service "${res.service?.name ?? customName}" created!`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function loadAll() {
    setLoading(true);
    try {
      const [pRes, bRes, cRes, meRes] = await Promise.all([
        api.get<{ profile: ProviderProfile | null }>("/providers/me/status").catch(() => ({ profile: null })),
        api.get<{ bookings: ProviderJob[]; pagination?: { page: number; hasMore: boolean; total: number } }>("/bookings/mine?as=provider&page=1&limit=15").catch(() => ({ bookings: [], pagination: undefined })),
        api.get<{ creditBalance: number }>("/providers/me/credits").catch(() => ({ creditBalance: 500 })),
        api.get<{ user?: { isTechnician?: boolean } }>("/auth/me").catch(() => ({ user: undefined })),
      ]);
      setProfile(pRes.profile);
      setCreditBalance(cRes.creditBalance ?? pRes.profile?.creditBalance ?? 500);
      api.get<{ hints: Array<{ term: string; searches: number; zeroResults: number }> }>("/providers/me/demand-hints")
        .then((h) => setDemandHints(h.hints ?? []))
        .catch(() => {});
      if (!pRes.profile && meRes.user?.isTechnician) {
        setIsTechMode(true);
        const tRes = await api.get<{ bookings: ProviderJob[] }>("/bookings/mine?as=technician&page=1&limit=15");
        setJobs(tRes.bookings ?? []);
        setJobsTotal((tRes.bookings ?? []).length);
      } else {
        setIsTechMode(false);
        const rows = bRes.bookings ?? [];
        setJobs(rows);
        setJobsPage(bRes.pagination?.page ?? 1);
        setJobsHasMore(bRes.pagination?.hasMore ?? false);
        setJobsTotal(bRes.pagination?.total ?? rows.length);
        void saveOfflineSnapshot("provider_jobs", rows.slice(0, 5).map((j) => ({
          id: j.id,
          status: j.status,
          priceQuoted: j.priceQuoted,
          scheduledAt: j.scheduledAt,
          addressText: j.addressText,
          landmark: j.landmark,
          service: { name: j.service?.name ?? "Service" },
          consumer: j.consumer ? { name: j.consumer.name } : undefined,
        })));
      }
    } catch (e) {
      const cached = await loadOfflineSnapshot<ProviderJob[]>("provider_jobs");
      if (cached && cached.length > 0) {
        setJobs(cached);
        setMsg("📶 Offline Mode — Showing cached job address & details");
      } else {
        setMsg((e as Error).message);
      }
    } finally {
      setLoading(false);
    }
  }

  async function topUpCredits() {
    try {
      const res = await api.post<{ creditBalance: number }>("/providers/me/credits/topup", { amount: 500 });
      setCreditBalance(res.creditBalance);
      setMsg("✓ Added ₹500 to your credit wallet!");
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function checkInJob(bookingId: string) {
    try {
      await api.post(`/bookings/${bookingId}/check-in`, {});
      setMsg("✓ Checked in! Customer notified.");
      loadAll();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function loadMoreJobs() {
    if (loadingMore || !jobsHasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = jobsPage + 1;
      const bRes = await api.get<{ bookings: ProviderJob[]; pagination?: { page: number; hasMore: boolean; total: number } }>(
        `/bookings/mine?as=provider&page=${nextPage}&limit=15`
      );
      const nextRows = bRes.bookings ?? [];
      setJobs((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...nextRows.filter((x) => !seen.has(x.id))];
      });
      setJobsPage(bRes.pagination?.page ?? nextPage);
      setJobsHasMore(bRes.pagination?.hasMore ?? false);
      if (typeof bRes.pagination?.total === "number") setJobsTotal(bRes.pagination.total);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setLoadingMore(false);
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

  async function addStaff() {
    if (!staffName.trim()) return;
    try {
      await api.post("/providers/me/staff", {
        name: staffName.trim(),
        ...(staffPhone.trim() ? { phone: staffPhone.trim() } : {}),
        ...(staffRole.trim() ? { roleTitle: staffRole.trim() } : {}),
      });
      setStaffName("");
      setStaffPhone("");
      setStaffRole("");
      setMsg("Team member added!");
      loadAll();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function removeStaff(staffId: string) {
    try {
      await api.request(`/providers/me/staff/${staffId}`, "DELETE");
      loadAll();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function assignStaff(bookingId: string, staffNameVal: string) {
    try {
      await api.post(`/bookings/${bookingId}/assign-staff`, { staffName: staffNameVal });
      setMsg(`Assigned job to ${staffNameVal}.`);
      loadAll();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  async function shareJob(j: ProviderJob) {
    const mapUrl =
      j.lat != null && j.lng != null ? `\nMap Pin: https://maps.google.com/?q=${j.lat},${j.lng}` : "";
    const text = [
      `MyDistrict Job Assignment`,
      `Service: ${j.service?.name ?? "Service"} (₹${j.priceFinal ?? j.priceQuoted})`,
      j.assignedStaffName ? `Assigned Technician: ${j.assignedStaffName}` : "",
      `Customer: ${j.consumer?.name || "Customer"}`,
      `Scheduled: ${new Date(j.scheduledAt).toLocaleString()}`,
      `Address: ${j.addressText}${j.landmark ? ` (${j.landmark})` : ""}${mapUrl}`,
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await Share.share({ message: text });
    } catch {
      // user cancelled
    }
  }

  async function shareLiveLocation(bookingId: string) {
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        setMsg("Please allow location permission to share live GPS.");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      await api.patch(`/bookings/${bookingId}/location`, {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      });
      setMsg("Live GPS location shared with customer.");
      loadAll();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  if (loading) {
    return <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 36 }} />;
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
    <FlatList
      style={styles.container}
      contentContainerStyle={{ paddingBottom: 28 }}
      data={jobs}
      keyExtractor={(j) => j.id}
      onEndReached={() => void loadMoreJobs()}
      onEndReachedThreshold={0.4}
      ListHeaderComponent={
        <>
          {msg ? <Text style={styles.banner}>{msg}</Text> : null}

          {!isTechMode ? (
            <View style={{ flexDirection: "row", gap: 6, marginBottom: 10 }}>
              {(
                [
                  { key: "jobs", label: `📋 ${t.tabJobs}` },
                  { key: "wallet", label: `💳 ${t.tabWallet}` },
                  { key: "services", label: `🛠️ ${t.tabServices}` },
                  { key: "growth", label: `🪪 ${t.tabGrowth}` },
                ] as const
              ).map((tb) => {
                const active = partnerTab === tb.key;
                return (
                  <TouchableOpacity
                    key={tb.key}
                    style={[
                      styles.secondaryBtn,
                      { flex: 1, paddingHorizontal: 6, alignItems: "center" },
                      active && { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
                    ]}
                    onPress={() => setPartnerTab(tb.key)}
                  >
                    <Text style={[styles.secondaryText, { fontSize: 11 }, active && { color: "#fff" }]} numberOfLines={1}>
                      {tb.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}

          {(!isTechMode && partnerTab === "wallet") ? (
          <>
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
                <Text style={styles.statVal}>{jobsTotal || jobs.length}</Text>
                <Text style={styles.statLbl}>Total Jobs</Text>
              </View>
            </View>
          </View>

          <View style={[styles.card, { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }]}>
            <View>
              <Text style={{ fontWeight: "700", fontSize: 13.5 }}>💳 {t.creditWallet}: ₹{creditBalance}</Text>
              <Text style={{ fontSize: 11.5, color: "#64748b" }}>⭐ {t.reliability}: {profile.reliabilityScore ?? 100}%</Text>
            </View>
            <TouchableOpacity style={styles.secondaryBtn} onPress={() => void topUpCredits()}>
              <Text style={styles.secondaryText}>{t.topUpCredits}</Text>
            </TouchableOpacity>
          </View>
          </>
          ) : null}

      {(!isTechMode && partnerTab === "growth") ? (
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
              style={[styles.secondaryBtn, credType === t && { backgroundColor: COLORS.primary }]}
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
          <Text key={c.id} style={{ fontSize: 12.5, color: COLORS.ink2, marginTop: 6 }}>
            • {c.title} ({c.type}) — {c.status}
          </Text>
        ))}
        <View style={{ borderTopWidth: 1, borderTopColor: COLORS.border, marginTop: 10, paddingTop: 10, gap: 6 }}>
          <Text style={styles.sectionTitle}>🎯 Multi-Service Combo Offer (%)</Text>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={comboPct}
              onChangeText={setComboPct}
              keyboardType="numeric"
              placeholder="Combo Discount %"
            />
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={async () => {
                try {
                  const res = await api.patch<{ settings: { comboDiscountPct: number } }>("/providers/me/growth-settings", {
                    comboDiscountEnabled: true,
                    comboDiscountPct: Number(comboPct) || 0,
                  });
                  setComboPct(String(res.settings.comboDiscountPct));
                  setMsg(`✓ Combo offer saved (${res.settings.comboDiscountPct}% OFF)!`);
                } catch (e) {
                  setMsg((e as Error).message);
                }
              }}
            >
              <Text style={styles.secondaryText}>Save</Text>
            </TouchableOpacity>
          </View>
          {demandHints.length > 0 ? (
            <Text style={{ fontSize: 12, color: COLORS.muted, marginTop: 4 }}>
              🔥 Local Demand: {demandHints.slice(0, 3).map((h) => `"${h.term}" (${h.searches})`).join(", ")}
            </Text>
          ) : null}
        </View>
      </View>
      ) : null}

      {(!isTechMode && partnerTab === "services") ? (
      <>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>➕ Create Custom Service</Text>
        <TextInput
          style={styles.input}
          value={customName}
          onChangeText={setCustomName}
          placeholder="Service name (e.g. Borewell Motor Repair)"
        />
        <TextInput
          style={styles.input}
          value={customPrice}
          onChangeText={setCustomPrice}
          keyboardType="numeric"
          placeholder="Base Price ₹"
        />
        <TouchableOpacity style={styles.btn} onPress={() => void createCustomService()}>
          <Text style={styles.btnText}>Add Custom Service</Text>
        </TouchableOpacity>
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
              <Text style={{ color: COLORS.danger, fontWeight: "700" }}>Remove</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {profile.providerType === "SHOP" ? "🏪 Shop Team & Technicians" : "👥 Team / Staff (For Shops)"}
        </Text>
        <TextInput
          style={styles.input}
          value={staffName}
          onChangeText={setStaffName}
          placeholder="Technician Name (e.g. Raju Kumar)"
        />
        <TextInput
          style={styles.input}
          value={staffPhone}
          onChangeText={setStaffPhone}
          placeholder="Phone (optional)"
          keyboardType="phone-pad"
        />
        <TextInput
          style={styles.input}
          value={staffRole}
          onChangeText={setStaffRole}
          placeholder="Trade / Role (e.g. Electrician)"
        />
        <TouchableOpacity style={styles.btn} onPress={() => void addStaff()}>
          <Text style={styles.btnText}>+ Add Employee</Text>
        </TouchableOpacity>
        {(profile.staff ?? []).map((st) => (
          <View key={st.id} style={styles.leaveRow}>
            <Text style={styles.sub}>
              👤 {st.name}{st.roleTitle ? ` (${st.roleTitle})` : ""}{st.phone ? ` · ${st.phone}` : ""}
            </Text>
            <TouchableOpacity onPress={() => void removeStaff(st.id)}>
              <Text style={{ color: COLORS.danger, fontWeight: "700" }}>Remove</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>
      </>
      ) : null}

      {(isTechMode || partnerTab === "jobs") ? (
      <Text style={[styles.sectionTitle, { marginLeft: 4, marginBottom: 8 }]}>
        {isTechMode ? "🔧 Technician Assigned Jobs" : `Assigned Jobs (${jobsTotal || jobs.length})`}
      </Text>
      ) : null}
        </>
      }
      renderItem={({ item: j }) => {
        if (!isTechMode && partnerTab !== "jobs") return null;
        return (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.jobTitle}>{j.service?.name} · ₹{j.priceFinal ?? j.priceQuoted}</Text>
            <Text style={styles.pill}>{j.status}</Text>
          </View>
          <Text style={styles.sub}>
            Customer: {j.consumer?.name || "Customer"} (🔒 Phone private)
          </Text>
          <Text style={styles.sub}>
            📍 {j.addressText}{j.landmark ? ` (Landmark: ${j.landmark})` : ""}
          </Text>
          {j.lat != null && j.lng != null ? (
            <TouchableOpacity
              onPress={() => void Linking.openURL(`https://maps.google.com/?q=${j.lat},${j.lng}`)}
              style={{ alignSelf: "flex-start", paddingVertical: 4 }}
            >
              <Text style={{ color: COLORS.primary, fontWeight: "700", fontSize: 12.5 }}>
                📍 Open Customer Map Pin ({j.lat.toFixed(4)}, {j.lng.toFixed(4)})
              </Text>
            </TouchableOpacity>
          ) : null}

          {j.assignedStaffName ? (
            <Text style={{ fontSize: 12.5, fontWeight: "700", color: COLORS.teal }}>
              👷 Assigned to: {j.assignedStaffName}
            </Text>
          ) : null}

          {j.status !== "COMPLETED" && j.status !== "CANCELLED" ? (
            <View style={{ gap: 6, marginTop: 4 }}>
              {(profile.staff ?? []).length > 0 ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {(profile.staff ?? []).map((st) => (
                    <TouchableOpacity
                      key={st.id}
                      style={[
                        styles.secondaryBtn,
                        j.assignedStaffName === st.name && { backgroundColor: COLORS.primarySoft },
                      ]}
                      onPress={() => void assignStaff(j.id, st.name)}
                    >
                      <Text style={styles.secondaryText}>Assign: {st.name}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              ) : null}
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                <TouchableOpacity
                  style={[styles.secondaryBtn, { alignSelf: "flex-start" }]}
                  onPress={() => void shareJob(j)}
                >
                  <Text style={styles.secondaryText}>📤 Share Job with Technician</Text>
                </TouchableOpacity>
                {j.status === "CONFIRMED" && !j.providerCheckedInAt ? (
                  <TouchableOpacity
                    style={[styles.secondaryBtn, { alignSelf: "flex-start" }]}
                    onPress={() => void checkInJob(j.id)}
                  >
                    <Text style={styles.secondaryText}>🚗 On My Way</Text>
                  </TouchableOpacity>
                ) : null}
                {["CONFIRMED", "IN_PROGRESS"].includes(j.status) ? (
                  <>
                    <TouchableOpacity
                      style={[styles.secondaryBtn, { alignSelf: "flex-start" }]}
                      onPress={() => void shareLiveLocation(j.id)}
                    >
                      <Text style={styles.secondaryText}>🛰️ Share Live Location</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.secondaryBtn, { alignSelf: "flex-start" }]}
                      onPress={() => setCallJobId(j.id)}
                    >
                      <Text style={styles.secondaryText}>📞 Safe Call</Text>
                    </TouchableOpacity>
                  </>
                ) : null}
              </View>
            </View>
          ) : null}

          {j.status === "REQUESTED" ? (
            <View style={styles.actionRow}>
              <TouchableOpacity style={[styles.btn, { flex: 1 }]} onPress={() => updateStatus(j.id, "CONFIRMED")}>
                <Text style={styles.btnText}>Accept</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.cancelBtn, { flex: 1 }]} onPress={() => updateStatus(j.id, "CANCELLED")}>
                <Text style={{ color: COLORS.danger, fontWeight: "700" }}>Decline</Text>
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

          {["CONFIRMED", "IN_PROGRESS"].includes(j.status) ? (() => {
            const bp = resolveServiceBlueprint(
              j.service?.category?.slug,
              j.service?.category?.name,
              j.service?.category?.uiConfig ?? null
            );
            return (
              <View>
                {bp.modules.itemizedQuote ? (
                  <MobileItemizedQuoteBuilder
                    bookingId={j.id}
                    partsPresets={bp.partsRates}
                    baseQuoted={j.priceQuoted}
                    onSubmitted={() => {
                      setMsg("✓ Itemized quote sent!");
                      loadAll();
                    }}
                  />
                ) : null}
                {j.status === "IN_PROGRESS" && bp.modules.completionProof ? (
                  <MobileCompletionProof
                    mode="provider"
                    bookingId={j.id}
                    sopReadings={bp.sopReadings}
                    existingPhotos={j.completionPhotoUrls ?? []}
                    existingProof={j.completionProof ?? null}
                    onSaved={() => {
                      setMsg("✓ SOP proof saved!");
                      loadAll();
                    }}
                  />
                ) : null}
              </View>
            );
          })() : null}
        </View>
        );
      }}
      ListFooterComponent={
        <>
          {loadingMore ? (
            <View style={{ paddingVertical: 14 }}>
              <ActivityIndicator color={COLORS.primary} />
            </View>
          ) : null}
          <Modal visible={Boolean(callJobId)} animationType="slide" onRequestClose={() => setCallJobId(null)}>
            <View style={{ flex: 1, backgroundColor: COLORS.bg, paddingTop: 36 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 14, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
                <Text style={{ fontWeight: "800", color: COLORS.ink }}>🔒 Masked In-App Call</Text>
                <TouchableOpacity onPress={() => setCallJobId(null)} style={styles.secondaryBtn}>
                  <Text style={styles.secondaryText}>Close</Text>
                </TouchableOpacity>
              </View>
              {callJobId ? (
                <WebView
                  source={{ uri: `${WEB_BASE_URL}/call/${callJobId}?token=${encodeURIComponent(getTokenSync() ?? "")}` }}
                  mediaPlaybackRequiresUserAction={false}
                  allowsInlineMediaPlayback
                />
              ) : null}
            </View>
          </Modal>
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 14, backgroundColor: COLORS.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, gap: 12 },
  banner: { backgroundColor: COLORS.primarySoft, color: COLORS.primary, padding: 10, borderRadius: 10, marginBottom: 10, fontWeight: "600", borderWidth: 1, borderColor: COLORS.primaryBorder },
  card: { backgroundColor: COLORS.surface, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, marginBottom: 12, gap: 8 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 18, fontWeight: "800", color: COLORS.ink },
  jobTitle: { fontSize: 15, fontWeight: "700", color: COLORS.ink },
  sub: { fontSize: 13, color: COLORS.muted },
  sectionTitle: { fontSize: 15, fontWeight: "700", color: COLORS.ink },
  statsRow: { flexDirection: "row", gap: 8, marginTop: 6 },
  statBox: { flex: 1, backgroundColor: COLORS.bg, padding: 10, borderRadius: 10, alignItems: "center", borderWidth: 1, borderColor: COLORS.border },
  statVal: { fontSize: 17, fontWeight: "800", color: COLORS.ink },
  statLbl: { fontSize: 11, color: COLORS.muted },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 9, backgroundColor: COLORS.bg, color: COLORS.ink },
  btn: { backgroundColor: COLORS.primary, paddingVertical: 11, paddingHorizontal: 14, borderRadius: 10, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700" },
  secondaryBtn: { borderWidth: 1, borderColor: COLORS.primaryBorder, backgroundColor: COLORS.primarySoft, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 8 },
  secondaryText: { color: COLORS.primary, fontWeight: "700", fontSize: 12.5 },
  cancelBtn: { borderWidth: 1, borderColor: COLORS.dangerBorder, backgroundColor: COLORS.dangerSoft, paddingVertical: 11, borderRadius: 10, alignItems: "center" },
  actionRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  pill: { fontSize: 11, fontWeight: "700", color: COLORS.primary, backgroundColor: COLORS.primarySoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  leaveRow: { flexDirection: "row", justifyContent: "space-between", paddingTop: 6, borderTopWidth: 1, borderTopColor: COLORS.border },
});
