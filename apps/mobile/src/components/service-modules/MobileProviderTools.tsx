import { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, Image, StyleSheet } from "react-native";
import type { PartsRateItem, SopReadingField } from "@mydistrict/shared-types";
import { api, API_FILES } from "../../api";
import { COLORS } from "../../theme";

export function MobileItemizedQuoteBuilder({
  bookingId,
  partsPresets = [],
  baseQuoted,
  onSubmitted,
}: {
  bookingId: string;
  partsPresets?: PartsRateItem[];
  baseQuoted: number;
  onSubmitted: () => void;
}) {
  const [items, setItems] = useState<Array<{ label: string; qty: number; unitPrice: number }>>([
    { label: "Service & Labor", qty: 1, unitPrice: baseQuoted },
  ]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const total = items.reduce((s, it) => s + Math.max(1, it.qty) * Math.max(0, it.unitPrice), 0);

  async function submit() {
    const valid = items.filter((it) => it.label.trim());
    if (valid.length === 0) return;
    setBusy(true);
    try {
      await api.post(`/bookings/${bookingId}/quote`, { items: valid, note: note.trim() || undefined });
      onSubmitted();
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={s.box}>
      <View style={s.rowBetween}>
        <Text style={s.title}>🧾 Itemized Quote Builder</Text>
        <Text style={s.total}>₹{total}</Text>
      </View>
      {partsPresets.length > 0 && (
        <View style={s.wrap}>
          {partsPresets.map((p) => (
            <TouchableOpacity
              key={p.name}
              style={s.presetBtn}
              onPress={() =>
                setItems((prev) => [
                  ...prev,
                  { label: p.name, qty: 1, unitPrice: Math.round((p.minPrice + p.maxPrice) / 2) },
                ])
              }
            >
              <Text style={s.presetText}>+ {p.name}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {items.map((it, idx) => (
        <View key={idx} style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <TextInput
            style={[s.input, { flex: 2 }]}
            placeholder="Item"
            value={it.label}
            onChangeText={(t) => {
              const next = [...items];
              next[idx] = { ...next[idx], label: t };
              setItems(next);
            }}
          />
          <TextInput
            style={[s.input, { width: 64 }]}
            keyboardType="numeric"
            placeholder="₹"
            value={String(it.unitPrice)}
            onChangeText={(t) => {
              const next = [...items];
              next[idx] = { ...next[idx], unitPrice: Math.max(0, Number(t) || 0) };
              setItems(next);
            }}
          />
        </View>
      ))}
      <TextInput style={s.input} placeholder="Note for customer" value={note} onChangeText={setNote} />
      <TouchableOpacity style={s.btn} disabled={busy} onPress={() => void submit()}>
        <Text style={s.btnText}>{busy ? "Sending..." : `Send ₹${total} Quote`}</Text>
      </TouchableOpacity>
    </View>
  );
}

export function MobileCompletionProof({
  mode,
  bookingId,
  sopReadings = [],
  existingPhotos = [],
  existingProof = null,
  onSaved,
}: {
  mode: "provider" | "consumer";
  bookingId: string;
  sopReadings?: SopReadingField[];
  existingPhotos?: string[];
  existingProof?: Record<string, unknown> | null;
  onSaved?: () => void;
}) {
  const [readings, setReadings] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const proofEntries =
    existingProof && typeof existingProof === "object"
      ? Object.entries(existingProof).filter(([, v]) => v !== undefined && v !== null && v !== "")
      : [];

  if (mode === "consumer") {
    if (existingPhotos.length === 0 && proofEntries.length === 0) return null;
    return (
      <View style={[s.box, { backgroundColor: "#f0fdf4", borderColor: "#bbf7d0" }]}>
        <Text style={[s.title, { color: "#166534" }]}>✅ Verified Work &amp; SOP Proof</Text>
        {proofEntries.map(([k, v]) => (
          <Text key={k} style={{ fontSize: 12, color: "#14532d" }}>
            • {k}: {String(v)}
          </Text>
        ))}
        {existingPhotos.length > 0 && (
          <View style={s.wrap}>
            {existingPhotos.map((u, i) => (
              <Image
                key={i}
                source={{ uri: u.startsWith("http") ? u : `${API_FILES}${u}` }}
                style={{ width: 52, height: 52, borderRadius: 8 }}
              />
            ))}
          </View>
        )}
      </View>
    );
  }

  async function saveReadings() {
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(readings)) {
      if (v.trim()) clean[k] = v.trim();
    }
    if (Object.keys(clean).length === 0) return;
    setBusy(true);
    try {
      await api.post(`/bookings/${bookingId}/completion-proof`, { readings: clean });
      onSaved?.();
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[s.box, { backgroundColor: "#f0fdf4", borderColor: "#bbf7d0" }]}>
      <Text style={[s.title, { color: "#166534" }]}>📸 SOP Completion Readings</Text>
      {sopReadings.map((f) => (
        <TextInput
          key={f.key}
          style={s.input}
          placeholder={`${f.label} (${f.placeholder})`}
          value={readings[f.key] ?? ""}
          onChangeText={(t) => setReadings((m) => ({ ...m, [f.key]: t }))}
        />
      ))}
      <TouchableOpacity style={s.btn} disabled={busy} onPress={() => void saveReadings()}>
        <Text style={s.btnText}>{busy ? "Saving..." : "Save SOP Proof"}</Text>
      </TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  box: { backgroundColor: "#f8fafc", borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, padding: 10, gap: 6, marginTop: 8 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 12.5, fontWeight: "700", color: COLORS.ink },
  total: { fontSize: 13, fontWeight: "800", color: COLORS.primary },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  presetBtn: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, borderWidth: 1, borderColor: COLORS.primary, backgroundColor: "#fff" },
  presetText: { fontSize: 11, fontWeight: "700", color: COLORS.primary },
  input: { backgroundColor: "#fff", borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, fontSize: 12.5 },
  btn: { backgroundColor: COLORS.primary, paddingVertical: 8, borderRadius: 8, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 12.5 },
});
