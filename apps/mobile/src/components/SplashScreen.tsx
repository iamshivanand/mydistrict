import { useEffect, useRef } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";

export function SplashScreen() {
  const scale = useRef(new Animated.Value(0.75)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const subOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.spring(scale, {
          toValue: 1,
          friction: 5,
          tension: 70,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 420,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(subOpacity, {
        toValue: 1,
        duration: 320,
        useNativeDriver: true,
      }),
    ]).start();
  }, [opacity, scale, subOpacity]);

  return (
    <View style={styles.root}>
      <Animated.View style={[styles.logoBox, { opacity, transform: [{ scale }] }]}>
        <Text style={styles.logoText}>M</Text>
      </Animated.View>
      <Animated.Text style={[styles.brand, { opacity }]}>MyDistrict</Animated.Text>
      <Animated.Text style={[styles.tagline, { opacity: subOpacity }]}>
        Trusted Local Services · Bareilly
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#edf3ff",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  logoBox: {
    width: 84,
    height: 84,
    borderRadius: 24,
    backgroundColor: "#2f5bd3",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#2f5bd3",
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 6,
    marginBottom: 18,
  },
  logoText: {
    color: "#fff",
    fontSize: 42,
    fontWeight: "900",
  },
  brand: {
    color: "#162032",
    fontSize: 30,
    fontWeight: "900",
    letterSpacing: -0.5,
  },
  tagline: {
    color: "#2f5bd3",
    fontSize: 14,
    fontWeight: "700",
    marginTop: 8,
  },
});
