import { useEffect, useRef } from "react";
import { Animated, View, StyleSheet } from "react-native";
import { COLORS } from "../theme";

export function SkeletonList({ count = 3 }: { count?: number }) {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.9, duration: 750, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={styles.wrap}>
      {Array.from({ length: count }).map((_, idx) => (
        <Animated.View key={idx} style={[styles.card, { opacity: pulse }]}>
          <View style={styles.row}>
            <View style={styles.avatar} />
            <View style={{ flex: 1, gap: 8 }}>
              <View style={[styles.line, { width: "68%", height: 14 }]} />
              <View style={[styles.line, { width: "44%", height: 10 }]} />
            </View>
          </View>
          <View style={[styles.line, { width: "90%", height: 10, marginTop: 10 }]} />
          <View style={[styles.line, { width: "55%", height: 10, marginTop: 6 }]} />
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 14, paddingTop: 8, gap: 10 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 15,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 46, height: 46, borderRadius: 14, backgroundColor: "#e2e8f0" },
  line: { borderRadius: 6, backgroundColor: "#e2e8f0" },
});
