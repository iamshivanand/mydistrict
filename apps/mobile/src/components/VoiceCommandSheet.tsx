import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  VOICE_EXAMPLES_EN,
  VOICE_EXAMPLES_HI,
  resolveVoiceIntent,
} from "@mydistrict/shared-types";
import { api, ProviderSummary } from "../api";
import { useLang } from "../i18n";
import { COLORS } from "../theme";

interface Props {
  visible: boolean;
  onClose: () => void;
  onApplyFilter: (filter: { query?: string; categorySlug?: string; urgent?: boolean }) => void;
  onSelectProvider: (provider: ProviderSummary) => void;
}

export function VoiceCommandSheet({ visible, onClose, onApplyFilter, onSelectProvider }: Props) {
  const { lang } = useLang();
  const [spoken, setSpoken] = useState("");
  const [loading, setLoading] = useState(false);
  const [matches, setMatches] = useState<ProviderSummary[]>([]);

  const examples = lang === "hi" ? VOICE_EXAMPLES_HI : VOICE_EXAMPLES_EN;
  const intent = useMemo(() => resolveVoiceIntent(spoken), [spoken]);

  useEffect(() => {
    if (!visible) return;
    const q = spoken.trim();
    if (!q) {
      setMatches([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (intent.searchQuery) params.set("q", intent.searchQuery);
        if (intent.urgent) params.set("urgent", "true");
        params.set("limit", "3");
        const res = await api.get<{ providers: ProviderSummary[] }>(`/providers?${params.toString()}`);
        if (!cancelled) setMatches(res.providers ?? []);
      } catch {
        if (!cancelled) setMatches([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [visible, spoken, intent.searchQuery, intent.urgent]);

  function applyCurrent() {
    onApplyFilter({
      query: intent.categorySlug ? "" : intent.searchQuery || spoken.trim(),
      categorySlug: intent.categorySlug,
      urgent: intent.urgent,
    });
    onClose();
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.topRow}>
            <View style={styles.micBadge}>
              <Text style={{ fontSize: 22 }}>🎙️</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>
                {lang === "hi" ? "बोलकर या लिखकर सेवा खोजें" : "Speak or Type What You Need"}
              </Text>
              <Text style={styles.sub}>
                {lang === "hi"
                  ? "कीबोर्ड माइक दबाएं या नीचे उदाहरण चुनें"
                  : "Tap your keyboard mic to speak Hindi/English, or tap an example"}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={{ fontWeight: "800", color: COLORS.muted }}>✕</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              autoFocus
              value={spoken}
              onChangeText={setSpoken}
              placeholder={lang === "hi" ? "जैसे: एसी सर्विस, नल लीक..." : "e.g. AC service chahiye, nal tapak raha hai..."}
              placeholderTextColor="#94a3b8"
              returnKeyType="search"
              onSubmitEditing={applyCurrent}
            />
            {spoken ? (
              <TouchableOpacity onPress={() => setSpoken("")} style={styles.clearBtn}>
                <Text style={{ color: COLORS.muted, fontWeight: "700", fontSize: 12 }}>Clear</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Spoken Quick Chips */}
          <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={{ maxHeight: 42, marginTop: 10 }}>
            {examples.map((ex) => (
              <TouchableOpacity
                key={ex}
                style={[styles.exampleChip, spoken === ex && styles.exampleChipActive]}
                onPress={() => setSpoken(ex)}
              >
                <Text style={[styles.exampleText, spoken === ex && { color: COLORS.primary }]}>
                  🎙️ {ex}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Detected Intent */}
          {spoken.trim() ? (
            <View style={styles.intentRow}>
              <Text style={styles.intentText}>
                ✨ {intent.matchedLabel ? `${intent.matchedLabel}` : `Searching "${intent.searchQuery}"`}
                {intent.urgent ? " · 🚨 Urgent" : ""}
              </Text>
              <TouchableOpacity onPress={applyCurrent} style={styles.goBtn}>
                <Text style={styles.goBtnText}>
                  {lang === "hi" ? "सभी प्रो देखें →" : "See All Pros →"}
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Instant Top 3 Matching Providers */}
          {loading ? (
            <ActivityIndicator color={COLORS.primary} style={{ marginVertical: 16 }} />
          ) : matches.length > 0 ? (
            <View style={{ marginTop: 10, gap: 8 }}>
              {matches.map((p) => {
                const startPrice = p.services.length ? Math.min(...p.services.map((s) => s.price)) : 0;
                return (
                  <TouchableOpacity
                    key={p.id}
                    style={styles.matchCard}
                    onPress={() => {
                      onClose();
                      onSelectProvider(p);
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.matchName} numberOfLines={1}>{p.displayName}</Text>
                      <Text style={styles.matchMeta}>
                        ★ {p.avgRating.toFixed(1)} · {startPrice > 0 ? `Starts ₹${startPrice}` : "Verified"}
                        {p.nextAvailableLabel ? ` · ${p.nextAvailableLabel}` : ""}
                      </Text>
                    </View>
                    <View style={styles.bookPill}>
                      <Text style={styles.bookPillText}>Book →</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : spoken.trim() ? (
            <Text style={{ color: COLORS.muted, fontSize: 12.5, marginTop: 12, textAlign: "center" }}>
              Tap &quot;See All Pros →&quot; to browse all matching providers.
            </Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.48)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 18,
    paddingBottom: 28,
    maxHeight: "82%",
  },
  topRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  micBadge: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 16.5, fontWeight: "800", color: COLORS.ink },
  sub: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  closeBtn: { padding: 8 },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 14,
    backgroundColor: COLORS.bg,
    borderWidth: 1.5,
    borderColor: COLORS.primaryBorder,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  input: { flex: 1, paddingVertical: 11, fontSize: 15, color: COLORS.ink },
  clearBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  exampleChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
    alignSelf: "center",
  },
  exampleChipActive: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primary },
  exampleText: { fontSize: 12.5, fontWeight: "600", color: COLORS.ink },
  intentRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    padding: 10,
    borderRadius: 12,
    backgroundColor: COLORS.primarySoft,
  },
  intentText: { fontSize: 12.5, fontWeight: "700", color: COLORS.primary, flex: 1 },
  goBtn: { backgroundColor: COLORS.primary, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 9 },
  goBtnText: { color: "#fff", fontWeight: "800", fontSize: 12 },
  matchCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#fff",
    gap: 10,
  },
  matchName: { fontSize: 14.5, fontWeight: "800", color: COLORS.ink },
  matchMeta: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  bookPill: { backgroundColor: COLORS.primarySoft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  bookPillText: { color: COLORS.primary, fontWeight: "800", fontSize: 12 },
});
