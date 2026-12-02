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
import { api, District } from "../api";

interface ServiceItem {
  id: string;
  name: string;
  basePrice: number;
}

export function BecomeProviderScreen({ onBack, onSubmitted }: { onBack: () => void; onSubmitted: () => void }) {
  const [districts, setDistricts] = useState<District[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [pincode, setPincode] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    Promise.all([
      api.get<{ districts: District[] }>("/catalog/districts"),
      api.get<{ services: ServiceItem[] }>("/catalog/services"),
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
      fd.append("displayName", displayName.trim());
      if (bio.trim()) fd.append("bio", bio.trim());
      fd.append("addressLine", addressLine.trim());
      fd.append("pincode", pincode.trim());
      fd.append("districtId", districtId);
      fd.append("idType", "AADHAAR");
      fd.append("consentAccepted", "true");
      selectedServices.forEach((id) => fd.append("serviceIds", id));
      await api.postForm("/providers/onboard", fd);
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
        <Text style={{ color: "#2563eb", fontWeight: "700" }}>← Back</Text>
      </TouchableOpacity>
      <View style={styles.card}>
        <Text style={styles.title}>Become a Verified Provider</Text>
        <Text style={styles.sub}>Submit your business details for admin KYC approval.</Text>

        <TextInput style={styles.input} placeholder="Business / Display Name" value={displayName} onChangeText={setDisplayName} />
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

        <Text style={styles.label}>Services You Offer</Text>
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

        {msg ? <Text style={{ color: "#dc2626", fontWeight: "600" }}>{msg}</Text> : null}

        <TouchableOpacity style={styles.btn} onPress={submit} disabled={submitting}>
          {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Submit for Approval</Text>}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 14 },
  card: { backgroundColor: "#fff", padding: 16, borderRadius: 12, borderWidth: 1, borderColor: "#e2e8f0", gap: 10 },
  title: { fontSize: 19, fontWeight: "800", color: "#0f172a" },
  sub: { fontSize: 13, color: "#64748b" },
  label: { fontSize: 13, fontWeight: "700", color: "#334155", marginTop: 4 },
  input: { borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8, padding: 10, backgroundColor: "#f8fafc" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: "#cbd5e1", backgroundColor: "#f8fafc" },
  chipActive: { backgroundColor: "#2563eb", borderColor: "#2563eb" },
  chipText: { fontSize: 12, color: "#334155", fontWeight: "600" },
  chipTextActive: { color: "#fff" },
  btn: { backgroundColor: "#2563eb", paddingVertical: 13, borderRadius: 10, alignItems: "center", marginTop: 6 },
  btnText: { color: "#fff", fontWeight: "700" },
});
