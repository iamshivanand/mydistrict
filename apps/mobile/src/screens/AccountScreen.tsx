import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { api, saveToken } from "../api";

interface Props {
  loggedIn: boolean;
  onAuthChange: (loggedIn: boolean) => void;
  onOpenBecomeProvider?: () => void;
  onOpenProviderHub?: () => void;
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

export function AccountScreen({ loggedIn, onAuthChange, onOpenBecomeProvider, onOpenProviderHub }: Props) {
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

  async function loadAccount() {
    if (!loggedIn) {
      setMe(null);
      return;
    }
    try {
      const res = await api.get<{ user: MeUser }>("/auth/me");
      setMe(res.user);
      setEditName(res.user?.name ?? "");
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
    setLoading(true);
    setMsg("");
    setIsErr(false);
    try {
      const res = await api.post<{ ok: boolean; mockHint?: string }>("/auth/send-otp", {
        phone: cleanPhone,
      });
      setPhone(cleanPhone);
      setStep("otp");
      setCooldown(30);
      setMsg(res.mockHint ? `OTP sent! (${res.mockHint})` : "OTP sent!");
    } catch (e) {
      setIsErr(true);
      setMsg((e as Error).message);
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
        ...(nameInput.trim().length >= 2 ? { name: nameInput.trim() } : {}),
      });
      await saveToken(d.accessToken, d.refreshToken);
      setOtp("");
      setStep("phone");
      setMsg("Logged in!");
      onAuthChange(true);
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
          <Text style={styles.stepPill}>
            {step === "phone" ? "Step 1 of 2 · Mobile" : "Step 2 of 2 · Verify OTP"}
          </Text>
          <Text style={styles.title}>
            {step === "phone" ? "Sign in to MyDistrict" : "Enter Verification Code"}
          </Text>
          <Text style={styles.subtitle}>
            {step === "phone"
              ? "Enter your 10-digit mobile number to receive a 6-digit OTP."
              : `Enter the 6-digit code sent to +91 ${phone}.`}
          </Text>

          {step === "phone" ? (
            <>
              <TextInput
                style={styles.input}
                placeholder="10-digit mobile number"
                value={phone}
                onChangeText={(v) => setPhone(cleanDigits(v, 10))}
                keyboardType="phone-pad"
                maxLength={10}
              />
              <TextInput
                style={styles.input}
                placeholder="Your name (optional for new users)"
                value={nameInput}
                onChangeText={setNameInput}
              />
              <TouchableOpacity style={styles.btn} onPress={handleSendOtp} disabled={loading}>
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnText}>Send OTP →</Text>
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
    backgroundColor: "#eff6ff",
    color: "#1d4ed8",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    fontSize: 11,
    fontWeight: "700",
  },
  title: { fontSize: 20, fontWeight: "800", color: "#0f172a" },
  subtitle: { fontSize: 13, color: "#64748b", marginBottom: 4 },
  fieldLabel: { fontSize: 12, fontWeight: "600", color: "#475569", marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    borderRadius: 10,
    padding: 11,
    backgroundColor: "#f8fafc",
    color: "#0f172a",
  },
  rowBtns: { flexDirection: "row", gap: 8, alignItems: "center" },
  btn: {
    backgroundColor: "#2563eb",
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: "center",
  },
  saveBtn: {
    backgroundColor: "#2563eb",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  btnText: { color: "#fff", fontWeight: "700" },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: "#cbd5e1",
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  secondaryText: { color: "#334155", fontWeight: "600", fontSize: 13 },
  logoutBtn: {
    backgroundColor: "#fee2e2",
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 6,
  },
  logoutText: { color: "#dc2626", fontWeight: "700" },
  statusBox: { backgroundColor: "#f8fafc", padding: 12, borderRadius: 10, borderWidth: 1, borderColor: "#e2e8f0" },
  statusLabel: { fontSize: 11, color: "#64748b", fontWeight: "700", textTransform: "uppercase" },
  statusVal: { fontSize: 14, color: "#0f172a", marginTop: 3, fontWeight: "600" },
  msg: { color: "#059669", fontWeight: "600", marginTop: 4 },
  msgErr: { color: "#dc2626" },
});
