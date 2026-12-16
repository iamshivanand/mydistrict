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
import { COLORS } from "../theme";
import { api, District } from "../api";

interface ServiceItem {
  id: string;
  name: string;
  basePrice: number;
}

export function BecomeProviderScreen({ onBack, onSubmitted }: { onBack: () => void; onSubmitted: () => void }) {
  const [districts, setDistricts] = useState<District[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [providerType, setProviderType] = useState<"INDIVIDUAL" | "SHOP">("INDIVIDUAL");
  const [shopName, setShopName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [pincode, setPincode] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [initialStaffName, setInitialStaffName] = useState("");
  const [initialStaffPhone, setInitialStaffPhone] = useState("");
  const [initialStaffRole, setInitialStaffRole] = useState("");
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("299");
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState("");

  async function createCustomService() {
    if (!customName.trim()) return;
    setMsg("");
    try {
      const res = await api.post<{ service: ServiceItem }>("/catalog/custom-service", {
        name: customName.trim(),
        basePrice: Number(customPrice) || 299,
      });
      if (res.service) {
        setServices((prev) => [res.service, ...prev]);
        setSelectedServices((prev) => [...prev, res.service.id]);
        setCustomName("");
        setShowCustomForm(false);
        setMsg(`✓ Custom service "${res.service.name}" added!`);
      }
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  useEffect(() => {
    Promise.all([
      api.get<{ districts: District[] }>("/catalog/districts"),
      api.get<{ services: ServiceItem[] }>("/catalog/services?page=1&limit=100"),
    ])
      .then(([d, s]) => {
        setDistricts(d.districts ?? []);
        setServices(s.services ?? []);
        if (d.districts?.[0]?.id) setDistrictId(d.districts[0].id);
      })
      .catch(() => {});
  }, []);

  function toggleService(id: string) {
    setSelectedServices((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function submit() {
    if (!displayName.trim() || !addressLine.trim() || !/^\d{6}$/.test(pincode) || !districtId || selectedServices.length === 0) {
      setMsg("Please fill business name, address, 6-digit pincode, district, and at least one service.");
      return;
    }
    setSubmitting(true);
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("providerType", providerType);
      if (providerType === "SHOP" && shopName.trim()) fd.append("shopName", shopName.trim());
      fd.append("displayName", displayName.trim());
      if (bio.trim()) fd.append("bio", bio.trim());
      fd.append("addressLine", addressLine.trim());
      fd.append("pincode", pincode.trim());
      fd.append("districtId", districtId);
      fd.append("idType", "AADHAAR");
      fd.append("consentAccepted", "true");
      selectedServices.forEach((id) => fd.append("serviceIds", id));
      await api.postForm("/providers/onboard", fd);
      if (providerType === "SHOP" && initialStaffName.trim()) {
        await api
          .post("/providers/me/staff", {
            name: initialStaffName.trim(),
            ...(initialStaffPhone.trim() ? { phone: initialStaffPhone.trim() } : {}),
            ...(initialStaffRole.trim() ? { roleTitle: initialStaffRole.trim() } : {}),
          })
          .catch(() => {});
      }
      onSubmitted();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 32 }}>
      <TouchableOpacity onPress={onBack} style={{ marginBottom: 10 }}>
        <Text style={{ color: COLORS.primary, fontWeight: "700" }}>← Back</Text>
      </TouchableOpacity>
      <View style={styles.card}>
        <Text style={styles.title}>Register as Service Provider</Text>
        <Text style={styles.sub}>
          Choose Solo Multi-Service Pro or Shop / Agency with employees. Admin approval is required for skill &amp; KYC verification.
        </Text>

        <Text style={styles.label}>Account Type</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchableOpacity
            style={[styles.chip, { flex: 1, alignItems: "center" }, providerType === "INDIVIDUAL" && styles.chipActive]}
            onPress={() => setProviderType("INDIVIDUAL")}
          >
            <Text style={[styles.chipText, providerType === "INDIVIDUAL" && styles.chipTextActive]}>
              👤 Solo Pro (Multi-Service)
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.chip, { flex: 1, alignItems: "center" }, providerType === "SHOP" && styles.chipActive]}
            onPress={() => setProviderType("SHOP")}
          >
            <Text style={[styles.chipText, providerType === "SHOP" && styles.chipTextActive]}>
              🏪 Shop / Agency (Team)
            </Text>
          </TouchableOpacity>
        </View>

        {providerType === "SHOP" ? (
          <TextInput
            style={styles.input}
            placeholder="Shop / Agency Name (e.g. Sharma Electricals & Plumbing)"
            value={shopName}
            onChangeText={setShopName}
          />
        ) : null}

        <TextInput
          style={styles.input}
          placeholder={providerType === "SHOP" ? "Owner / Display Name *" : "Your Display Name *"}
          value={displayName}
          onChangeText={setDisplayName}
        />
        <TextInput style={styles.input} placeholder="Short Bio (optional)" value={bio} onChangeText={setBio} />
        <TextInput style={styles.input} placeholder="Address Line" value={addressLine} onChangeText={setAddressLine} />
        <TextInput style={styles.input} placeholder="6-digit Pincode" value={pincode} onChangeText={setPincode} keyboardType="number-pad" maxLength={6} />

        <Text style={styles.label}>District</Text>
        <View style={styles.wrap}>
          {districts.map((d) => (
            <TouchableOpacity
              key={d.id}
              style={[styles.chip, districtId === d.id && styles.chipActive]}
              onPress={() => setDistrictId(d.id)}
            >
              <Text style={[styles.chipText, districtId === d.id && styles.chipTextActive]}>{d.name}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Services You Offer (select all that apply)</Text>
        <TouchableOpacity
          onPress={() => setShowCustomForm((v) => !v)}
          style={{ marginBottom: 6 }}
        >
          <Text style={{ color: COLORS.primary, fontWeight: "700", fontSize: 12.5 }}>
            {showCustomForm ? "✕ Close Custom Service" : "+ Create Custom Service (if not listed)"}
          </Text>
        </TouchableOpacity>
        {showCustomForm ? (
          <View style={{ gap: 6, padding: 10, backgroundColor: "#f8fafc", borderRadius: 10, marginBottom: 8 }}>
            <TextInput
              style={styles.input}
              placeholder="Custom service name (e.g. Solar Inverter Setup)"
              value={customName}
              onChangeText={setCustomName}
            />
            <TextInput
              style={styles.input}
              placeholder="Base Price ₹"
              keyboardType="numeric"
              value={customPrice}
              onChangeText={setCustomPrice}
            />
            <TouchableOpacity style={[styles.chip, styles.chipActive, { alignSelf: "flex-start" }]} onPress={() => void createCustomService()}>
              <Text style={styles.chipTextActive}>Save Custom Service</Text>
            </TouchableOpacity>
          </View>
        ) : null}
        <View style={styles.wrap}>
          {services.map((s) => {
            const active = selectedServices.includes(s.id);
            return (
              <TouchableOpacity
                key={s.id}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => toggleService(s.id)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {s.name} (₹{s.basePrice})
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {providerType === "SHOP" ? (
          <View style={{ gap: 8, marginTop: 4 }}>
            <Text style={styles.label}>Add First Employee / Technician (optional — add more later)</Text>
            <TextInput
              style={styles.input}
              placeholder="Employee Name (e.g. Raju Kumar)"
              value={initialStaffName}
              onChangeText={setInitialStaffName}
            />
            <TextInput
              style={styles.input}
              placeholder="Employee Phone (optional)"
              value={initialStaffPhone}
              onChangeText={setInitialStaffPhone}
              keyboardType="phone-pad"
            />
            <TextInput
              style={styles.input}
              placeholder="Role (e.g. Electrician / Plumber)"
              value={initialStaffRole}
              onChangeText={setInitialStaffRole}
            />
          </View>
        ) : null}

        {msg ? <Text style={{ color: COLORS.danger, fontWeight: "600" }}>{msg}</Text> : null}

        <TouchableOpacity style={styles.btn} onPress={submit} disabled={submitting}>
          {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Submit for Approval</Text>}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 14, backgroundColor: COLORS.bg },
  card: { backgroundColor: COLORS.surface, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, gap: 10 },
  title: { fontSize: 19, fontWeight: "800", color: COLORS.ink },
  sub: { fontSize: 13, color: COLORS.muted },
  label: { fontSize: 13, fontWeight: "700", color: COLORS.ink2, marginTop: 4 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 10, backgroundColor: COLORS.bg, color: COLORS.ink },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12, color: COLORS.ink2, fontWeight: "600" },
  chipTextActive: { color: "#fff" },
  btn: { backgroundColor: COLORS.primary, paddingVertical: 13, borderRadius: 10, alignItems: "center", marginTop: 6 },
  btnText: { color: "#fff", fontWeight: "700" },
});
