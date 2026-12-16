import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface Props {
  onDone: () => void;
}

const SLIDES = [
  {
    icon: "🛡️",
    title: "Verified Local Pros & Shops",
    body: "Book KYC-verified solo technicians offering multiple services or trusted local shops with dedicated staff in Bareilly.",
  },
  {
    icon: "📍",
    title: "Pin Your Exact Doorstep",
    body: "Use your current GPS location or drop a pin on the map so technicians reach your exact address without hassle.",
  },
  {
    icon: "✓",
    title: "Upfront Estimates & 7-Day Warranty",
    body: "Approve any extra work estimate before it starts and stay protected with OTP job completion and a 7-day service warranty.",
  },
];

export function OnboardingScreen({ onDone }: Props) {
  const [idx, setIdx] = useState(0);
  const slide = SLIDES[idx];
  const isLast = idx === SLIDES.length - 1;

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <Text style={styles.brand}>MyDistrict</Text>
        <TouchableOpacity onPress={onDone}>
          <Text style={styles.skip}>Skip →</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <View style={styles.iconCircle}>
          <Text style={styles.icon}>{slide.icon}</Text>
        </View>
        <Text style={styles.title}>{slide.title}</Text>
        <Text style={styles.body}>{slide.body}</Text>
      </View>

      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((_, i) => (
            <View key={i} style={[styles.dot, i === idx && styles.dotActive]} />
          ))}
        </View>

        <TouchableOpacity
          style={styles.btn}
          onPress={() => {
            if (isLast) onDone();
            else setIdx((n) => n + 1);
          }}
        >
          <Text style={styles.btnText}>{isLast ? "Continue →" : "Next →"}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#f8fafc",
    padding: 22,
    justifyContent: "space-between",
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 8,
  },
  brand: { fontSize: 20, fontWeight: "900", color: "#0f172a" },
  skip: { fontSize: 14, fontWeight: "700", color: "#2563eb" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 24,
    padding: 28,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    alignItems: "center",
    gap: 14,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#eff6ff",
    borderWidth: 1,
    borderColor: "#bfdbfe",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  icon: { fontSize: 36 },
  title: { fontSize: 22, fontWeight: "900", color: "#0f172a", textAlign: "center" },
  body: { fontSize: 14.5, color: "#475569", textAlign: "center", lineHeight: 21 },
  footer: { gap: 16, paddingBottom: 12 },
  dots: { flexDirection: "row", justifyContent: "center", gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#cbd5e1" },
  dotActive: { width: 24, backgroundColor: "#2563eb" },
  btn: {
    backgroundColor: "#2563eb",
    paddingVertical: 15,
    borderRadius: 14,
    alignItems: "center",
  },
  btnText: { color: "#fff", fontWeight: "800", fontSize: 16 },
});
