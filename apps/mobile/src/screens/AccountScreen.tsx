import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Share,
  StyleSheet,
} from "react-native";
import { api, saveToken } from "../api";
import { COLORS } from "../theme";

interface Props {
  loggedIn: boolean;
  onAuthChange: (loggedIn: boolean) => void;
  onOpenBecomeProvider?: () => void;
  onOpenProviderHub?: () => void;
  onOpenJobs?: () => void;
  onOpenSubscriptions?: () => void;
  onBrowseAsGuest?: () => void;
}

interface MeUser {
  id: string;
  phone: string;
  name?: string | null;
  role: string;
  providerProfile?: {
    displayName: string;
    verificationStatus: string;
  } | null;
}

export function AccountScreen({
  loggedIn,
  onAuthChange,
  onOpenBecomeProvider,
  onOpenProviderHub,
  onOpenJobs,
  onOpenSubscriptions,
  onBrowseAsGuest,
}: Props) {
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [accountType, setAccountType] = useState<"CONSUMER" | "PROVIDER">("CONSUMER");
  const [phone, setPhone] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [isErr, setIsErr] = useState(false);
  const [me, setMe] = useState<MeUser | null>(null);
  const [editName, setEditName] = useState("");
  const [walletBalance, setWalletBalance] = useState<number>(0);
  const [referralCode, setReferralCode] = useState<string | null>(null);
  const [rewardAmt, setRewardAmt] = useState<number>(100);
  const [carePassPlans, setCarePassPlans] = useState<Array<{ id: string; name: string; price: number; durationDays: number; prioritySlaMinutes: number; warrantyDays: number }>>([]);
  const [activePassName, setActivePassName] = useState<string | null>(null);
  const [pools, setPools] = useState<Array<{ id: string; pincode: string; targetDate: string; joinedCount: number; minHomes: number; discountPct: number; status: string }>>([]);
  const [logbook, setLogbook] = useState<Array<{ bookingId: string; serviceName: string; daysUntilDue: number; urgency: string }>>([]);

  async function loadAccount() {
    if (!loggedIn) {
      setMe(null);
      return;
    }
    try {
      const [res, wRes, pubRes, cpPlanRes, cpMeRes, poolRes, logRes] = await Promise.all([
        api.get<{ user: MeUser }>("/auth/me"),
        api.get<{ walletBalance: number; referralCode?: string | null }>("/coupons/wallet").catch(() => ({ walletBalance: 0, referralCode: null })),
        api.get<{ config?: { referralRewardAmount?: number } }>("/platform/public").catch(() => null),
        api.get<{ plans?: Array<{ id: string; name: string; price: number; durationDays: number; prioritySlaMinutes: number; warrantyDays: number }> }>("/care-pass/plans").catch(() => null),
        api.get<{ activePass?: { planSnapshot?: { name?: string } } | null }>("/care-pass/me").catch(() => null),
        api.get<{ pools?: Array<{ id: string; pincode: string; targetDate: string; joinedCount: number; minHomes: number; discountPct: number; status: string }> }>("/group-pools").catch(() => null),
        api.get<{ items?: Array<{ bookingId: string; serviceName: string; daysUntilDue: number; urgency: string }> }>("/bookings/maintenance-logbook").catch(() => null),
      ]);
      setMe(res.user);
      setEditName(res.user?.name ?? "");
      setWalletBalance(wRes.walletBalance ?? 0);
      setReferralCode(wRes.referralCode ?? null);
      if (pubRes?.config?.referralRewardAmount != null) setRewardAmt(pubRes.config.referralRewardAmount);
      if (cpPlanRes?.plans) setCarePassPlans(cpPlanRes.plans);
      setActivePassName(cpMeRes?.activePass?.planSnapshot?.name ?? null);
      if (poolRes?.pools) setPools(poolRes.pools);
      if (logRes?.items) setLogbook(logRes.items);
    } catch {
      setMe(null);
    }
  }

  useEffect(() => {
    loadAccount();
  }, [loggedIn]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  function cleanDigits(val: string, max: number) {
    return val.replace(/\D/g, "").slice(0, max);
  }

  async function handleSendOtp() {
    const cleanPhone = cleanDigits(phone, 10);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setIsErr(true);
      setMsg("Enter a valid 10-digit Indian mobile number.");
      return;
    }
    if (authMode === "signup" && nameInput.trim().length < 2) {
      setIsErr(true);
      setMsg("Please enter your full name (at least 2 characters).");
      return;
    }
    setLoading(true);
    setMsg("");
    setIsErr(false);
    try {
      const res = await api.post<{ ok: boolean; mockHint?: string }>("/auth/send-otp", {
        phone: cleanPhone,
        mode: authMode,
      });
      setPhone(cleanPhone);
      setStep("otp");
      setCooldown(30);
      setMsg(res.mockHint ? `OTP sent! (${res.mockHint})` : "OTP sent!");
    } catch (e) {
      const err = e as Error & { status?: number; code?: string };
      setIsErr(true);
      if (authMode === "signin" && (err.status === 404 || err.code === "ACCOUNT_NOT_FOUND")) {
        setAuthMode("signup");
        setStep("phone");
        setMsg("You need to create the account first.");
        return;
      }
      setMsg(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp() {
    const cleanOtp = cleanDigits(otp, 6);
    if (cleanOtp.length !== 6) {
      setIsErr(true);
      setMsg("Please enter the 6-digit OTP.");
      return;
    }
    setLoading(true);
    setMsg("");
    setIsErr(false);
    try {
      const d = await api.post<{ accessToken: string; refreshToken?: string }>("/auth/verify-otp", {
        phone,
        otp: cleanOtp,
        mode: authMode,
        ...(nameInput.trim().length >= 2 ? { name: nameInput.trim() } : {}),
      });
      await saveToken(d.accessToken, d.refreshToken);
      setOtp("");
      setStep("phone");
      setMsg(authMode === "signup" ? "Account created!" : "Logged in!");
      onAuthChange(true);
      if (authMode === "signup" && accountType === "PROVIDER") {
        onOpenBecomeProvider?.();
      }
    } catch (e) {
      setIsErr(true);
      setMsg((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveName() {
    if (editName.trim().length < 2) {
      setIsErr(true);
      setMsg("Name must be at least 2 characters.");
      return;
    }
    setLoading(true);
    setMsg("");
    setIsErr(false);
    try {
      const res = await api.patch<{ user: MeUser }>("/auth/me", { name: editName.trim() });
      setMe((prev) => (prev ? { ...prev, name: res.user.name } : prev));
      setMsg("Profile updated!");
    } catch (e) {
      setIsErr(true);
      setMsg((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    await saveToken(null);
    setMe(null);
    setMsg("Logged out.");
    setIsErr(false);
    onAuthChange(false);
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 24 }}>
      {!loggedIn ? (
        <View style={styles.card}>
          <View style={[styles.rowBtns, { marginBottom: 14, marginTop: 0 }]}>
            <TouchableOpacity
              style={[styles.secondaryBtn, { flex: 1 }, authMode === "signin" && { backgroundColor: "#2563eb" }]}
              onPress={() => {
                setAuthMode("signin");
                setStep("phone");
                setMsg("");
              }}
            >
              <Text style={[styles.secondaryText, authMode === "signin" && { color: "#fff" }]}>Sign In</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.secondaryBtn, { flex: 1 }, authMode === "signup" && { backgroundColor: "#2563eb" }]}
              onPress={() => {
                setAuthMode("signup");
                setStep("phone");
                setMsg("");
              }}
            >
              <Text style={[styles.secondaryText, authMode === "signup" && { color: "#fff" }]}>Sign Up</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.stepPill}>
            {step === "phone" ? "Step 1 of 2 · Mobile" : "Step 2 of 2 · Verify OTP"}
          </Text>
          <Text style={styles.title}>
            {step === "otp"
              ? "Enter Verification Code"
              : authMode === "signup"
                ? "Create MyDistrict Account"
                : "Sign in to MyDistrict"}
          </Text>
          <Text style={styles.subtitle}>
            {step === "otp"
              ? `Enter the 6-digit code sent to +91 ${phone}.`
              : authMode === "signup"
                ? "Join as a Consumer or Service Provider with your mobile number."
                : "Enter your 10-digit mobile number to receive a 6-digit OTP."}
          </Text>

          {step === "phone" ? (
            <>
              {authMode === "signup" && (
                <>
                  <TextInput
                    style={styles.input}
                    placeholder="Full Name *"
                    value={nameInput}
                    onChangeText={setNameInput}
                  />
                  <View style={[styles.rowBtns, { marginBottom: 10, marginTop: 0 }]}>
                    <TouchableOpacity
                      style={[styles.secondaryBtn, { flex: 1 }, accountType === "CONSUMER" && { backgroundColor: "#dbeafe" }]}
                      onPress={() => setAccountType("CONSUMER")}
                    >
                      <Text style={styles.secondaryText}>🏠 Consumer</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.secondaryBtn, { flex: 1 }, accountType === "PROVIDER" && { backgroundColor: "#dbeafe" }]}
                      onPress={() => setAccountType("PROVIDER")}
                    >
                      <Text style={styles.secondaryText}>🛠️ Provider</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
              <TextInput
                style={styles.input}
                placeholder="10-digit mobile number"
                value={phone}
                onChangeText={(v) => setPhone(cleanDigits(v, 10))}
                keyboardType="phone-pad"
                maxLength={10}
              />
              <TouchableOpacity style={styles.btn} onPress={handleSendOtp} disabled={loading}>
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnText}>
                    {authMode === "signup" ? "Continue & Send OTP →" : "Send OTP →"}
                  </Text>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TextInput
                style={styles.input}
                placeholder="6-digit OTP (dev: 123456)"
                value={otp}
                onChangeText={(v) => setOtp(cleanDigits(v, 6))}
                keyboardType="number-pad"
                maxLength={6}
              />
              <TouchableOpacity style={styles.btn} onPress={handleVerifyOtp} disabled={loading}>
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnText}>Verify & Login</Text>
                )}
              </TouchableOpacity>
              <View style={styles.rowBtns}>
                <TouchableOpacity
                  style={[styles.secondaryBtn, { flex: 1, opacity: cooldown > 0 ? 0.5 : 1 }]}
                  onPress={handleSendOtp}
                  disabled={loading || cooldown > 0}
                >
                  <Text style={styles.secondaryText}>
                    {cooldown > 0 ? `Resend (${cooldown}s)` : "Resend OTP"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.secondaryBtn, { flex: 1 }]}
                  onPress={() => {
                    setStep("phone");
                    setOtp("");
                    setMsg("");
                  }}
                  disabled={loading}
                >
                  <Text style={styles.secondaryText}>Change Number</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
          {msg ? <Text style={[styles.msg, isErr && styles.msgErr]}>{msg}</Text> : null}
          {onBrowseAsGuest ? (
            <TouchableOpacity
              style={[styles.secondaryBtn, { marginTop: 14, borderStyle: "dashed" }]}
              onPress={onBrowseAsGuest}
            >
              <Text style={styles.secondaryText}>Explore Services Nearby First (Guest) →</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.stepPill}>{me?.role ?? "USER"}</Text>
          <Text style={styles.title}>{me?.name || "MyDistrict Member"}</Text>
          <Text style={styles.subtitle}>+91 {me?.phone ?? "—"}</Text>

          <Text style={styles.fieldLabel}>Display Name</Text>
          <View style={styles.rowBtns}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="Your full name"
              value={editName}
              onChangeText={setEditName}
            />
            <TouchableOpacity style={styles.saveBtn} onPress={handleSaveName} disabled={loading}>
              <Text style={styles.btnText}>Save</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.statusBox}>
            <Text style={styles.statusLabel}>Wallet &amp; Referrals</Text>
            <Text style={styles.statusVal}>
              💰 Wallet Balance: ₹{walletBalance}{referralCode ? ` · Code: ${referralCode}` : ""}
            </Text>
            {referralCode ? (
              <TouchableOpacity
                style={[styles.secondaryBtn, { marginTop: 8 }]}
                onPress={() =>
                  void Share.share({
                    message: `Join MyDistrict for verified local pros! Use my referral code ${referralCode} to earn ₹${rewardAmt} credit on your first completed booking.`,
                  })
                }
              >
                <Text style={styles.secondaryText}>🎁 Share Referral &amp; Earn ₹{rewardAmt}</Text>
              </TouchableOpacity>
            ) : null}
            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              {onOpenJobs ? (
                <TouchableOpacity style={[styles.secondaryBtn, { flex: 1 }]} onPress={onOpenJobs}>
                  <Text style={styles.secondaryText}>📢 Job Bidding</Text>
                </TouchableOpacity>
              ) : null}
              {onOpenSubscriptions ? (
                <TouchableOpacity style={[styles.secondaryBtn, { flex: 1 }]} onPress={onOpenSubscriptions}>
                  <Text style={styles.secondaryText}>📅 Subscriptions</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {logbook.length > 0 ? (
            <View style={styles.statusBox}>
              <Text style={styles.statusLabel}>🛠️ Home Maintenance Logbook</Text>
              {logbook.slice(0, 3).map((item) => (
                <Text key={item.bookingId} style={{ fontSize: 12.5, color: item.urgency === "OVERDUE" ? COLORS.danger : COLORS.ink, marginTop: 4 }}>
                  • {item.serviceName}: {item.urgency === "OVERDUE" ? `Overdue (${Math.abs(item.daysUntilDue)}d)` : `Due in ${item.daysUntilDue}d`}
                </Text>
              ))}
            </View>
          ) : null}

          <View style={styles.statusBox}>
            <Text style={styles.statusLabel}>👑 Family Care Pass</Text>
            <Text style={styles.statusVal}>
              {activePassName
                ? `✅ Active: ${activePassName}`
                : "Get 15-min priority SLA & 15-day extended warranty for your home & parents."}
            </Text>
            {!activePassName && carePassPlans.length > 0 ? (
              <View style={{ gap: 6, marginTop: 8 }}>
                {carePassPlans.slice(0, 2).map((pl) => (
                  <TouchableOpacity
                    key={pl.id}
                    style={styles.secondaryBtn}
                    onPress={async () => {
                      try {
                        await api.post("/care-pass/subscribe", { planId: pl.id });
                        setMsg(`👑 ${pl.name} activated!`);
                        setIsErr(false);
                        await loadAccount();
                      } catch (e) {
                        setIsErr(true);
                        setMsg((e as Error).message);
                      }
                    }}
                  >
                    <Text style={styles.secondaryText}>Activate {pl.name} · ₹{pl.price}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          </View>

          {pools.length > 0 ? (
            <View style={styles.statusBox}>
              <Text style={styles.statusLabel}>🏘️ Mohalla Group Pools ({pools.length})</Text>
              {pools.slice(0, 3).map((pl) => (
                <View key={pl.id} style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
                  <Text style={{ fontSize: 12.5, color: COLORS.ink, flex: 1 }}>
                    📍 {pl.pincode} · {pl.joinedCount}/{pl.minHomes} homes ({pl.discountPct}% OFF)
                  </Text>
                  <TouchableOpacity
                    style={[styles.secondaryBtn, { paddingHorizontal: 10, paddingVertical: 5 }]}
                    onPress={async () => {
                      try {
                        await api.post(`/group-pools/${pl.id}/join`, {});
                        setMsg("Joined Mohalla Group Pool!");
                        setIsErr(false);
                        await loadAccount();
                      } catch (e) {
                        setIsErr(true);
                        setMsg((e as Error).message);
                      }
                    }}
                  >
                    <Text style={styles.secondaryText}>Join</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.statusBox}>
            <Text style={styles.statusLabel}>Provider Status</Text>
            <Text style={styles.statusVal}>
              {me?.providerProfile
                ? `${me.providerProfile.displayName} — ${me.providerProfile.verificationStatus}`
                : "Not registered as a provider yet."}
            </Text>
            {me?.providerProfile && onOpenProviderHub ? (
              <TouchableOpacity style={[styles.btn, { marginTop: 8 }]} onPress={onOpenProviderHub}>
                <Text style={styles.btnText}>Open Provider Hub →</Text>
              </TouchableOpacity>
            ) : !me?.providerProfile && onOpenBecomeProvider ? (
              <TouchableOpacity style={[styles.secondaryBtn, { marginTop: 8 }]} onPress={onOpenBecomeProvider}>
                <Text style={styles.secondaryText}>Become a Verified Provider →</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
            <Text style={styles.logoutText}>Sign Out</Text>
          </TouchableOpacity>
          {msg ? <Text style={[styles.msg, isErr && styles.msgErr]}>{msg}</Text> : null}
          {onBrowseAsGuest ? (
            <TouchableOpacity
              style={[styles.secondaryBtn, { marginTop: 14, borderStyle: "dashed" }]}
              onPress={onBrowseAsGuest}
            >
              <Text style={styles.secondaryText}>Explore Services Nearby First (Guest) →</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  card: {
    backgroundColor: "#fff",
    padding: 18,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    gap: 10,
  },
  stepPill: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.primarySoft,
    color: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    fontSize: 11,
    fontWeight: "700",
  },
  title: { fontSize: 20, fontWeight: "800", color: COLORS.ink },
  subtitle: { fontSize: 13, color: COLORS.muted, marginBottom: 4 },
  fieldLabel: { fontSize: 12, fontWeight: "600", color: COLORS.ink2, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 11,
    backgroundColor: COLORS.bg,
    color: COLORS.ink,
  },
  rowBtns: { flexDirection: "row", gap: 8, alignItems: "center" },
  btn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: "center",
  },
  saveBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  btnText: { color: "#fff", fontWeight: "700" },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: COLORS.surface,
  },
  secondaryText: { color: COLORS.ink2, fontWeight: "600", fontSize: 13 },
  logoutBtn: {
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 6,
  },
  logoutText: { color: COLORS.danger, fontWeight: "700" },
  statusBox: { backgroundColor: COLORS.bg, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border },
  statusLabel: { fontSize: 11, color: COLORS.muted, fontWeight: "700", textTransform: "uppercase" },
  statusVal: { fontSize: 14, color: COLORS.ink, marginTop: 3, fontWeight: "600" },
  msg: { color: COLORS.success, fontWeight: "600", marginTop: 4 },
  msgErr: { color: COLORS.danger },
});
