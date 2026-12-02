import { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, StatusBar } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { api, loadStoredToken, ProviderSummary } from "./src/api";
import { BrowseScreen } from "./src/screens/BrowseScreen";
import { ProviderDetailScreen } from "./src/screens/ProviderDetailScreen";
import { BookingsScreen } from "./src/screens/BookingsScreen";
import { AccountScreen } from "./src/screens/AccountScreen";
import { ProviderJobsScreen } from "./src/screens/ProviderJobsScreen";
import { BecomeProviderScreen } from "./src/screens/BecomeProviderScreen";

type Tab = "browse" | "bookings" | "provider" | "account";

export default function App() {
  const [tab, setTab] = useState<Tab>("browse");
  const [selectedProvider, setSelectedProvider] = useState<ProviderSummary | null>(null);
  const [showBecomeProvider, setShowBecomeProvider] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [isProvider, setIsProvider] = useState(false);

  async function refreshRole(hasToken: boolean) {
    if (!hasToken) {
      setIsProvider(false);
      return;
    }
    try {
      const res = await api.get<{ user: { role: string } }>("/auth/me");
      setIsProvider(res.user?.role === "PROVIDER");
    } catch {
      setIsProvider(false);
    }
  }

  useEffect(() => {
    loadStoredToken().then((t) => {
      const ok = Boolean(t);
      setLoggedIn(ok);
      refreshRole(ok);
    });
  }, []);

  function switchTab(next: Tab) {
    setSelectedProvider(null);
    setShowBecomeProvider(false);
    setTab(next);
  }

  const tabs = [
    { key: "browse" as const, label: "Explore", icon: "🔍" },
    ...(loggedIn ? [{ key: "bookings" as const, label: "Bookings", icon: "📋" }] : []),
    ...(loggedIn && isProvider
      ? [{ key: "provider" as const, label: "Jobs", icon: "🛠️" }]
      : []),
    { key: "account" as const, label: loggedIn ? "Account" : "Login", icon: "👤" },
  ];

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.brandMark}>
              <Text style={styles.brandMarkText}>M</Text>
            </View>
            <View>
              <Text style={styles.brand}>MyDistrict</Text>
              <Text style={styles.tagline}>Local Verified Services</Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => switchTab("account")}
            style={[styles.badge, loggedIn ? styles.badgeActive : styles.badgeGuest]}
          >
            <Text style={[styles.badgeText, loggedIn ? styles.badgeTextActive : styles.badgeTextGuest]}>
              {loggedIn ? "✓ Signed In" : "Sign In"}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.body}>
          {showBecomeProvider ? (
            <BecomeProviderScreen
              onBack={() => setShowBecomeProvider(false)}
              onSubmitted={() => {
                setShowBecomeProvider(false);
                refreshRole(true);
                switchTab("provider");
              }}
            />
          ) : (
            <>
              {tab === "browse" && selectedProvider ? (
                <ProviderDetailScreen
                  provider={selectedProvider}
                  onBack={() => setSelectedProvider(null)}
                  onBooked={() => switchTab("bookings")}
                  onRequireLogin={() => switchTab("account")}
                />
              ) : null}

              {tab === "browse" && !selectedProvider ? (
                <BrowseScreen onSelectProvider={(p) => setSelectedProvider(p)} />
              ) : null}

              {tab === "bookings" ? (
                <BookingsScreen onRequireLogin={() => switchTab("account")} />
              ) : null}

              {tab === "provider" ? (
                <ProviderJobsScreen onBecomeProvider={() => setShowBecomeProvider(true)} />
              ) : null}

              {tab === "account" ? (
                <AccountScreen
                  loggedIn={loggedIn}
                  onAuthChange={(val) => {
                    setLoggedIn(val);
                    refreshRole(val);
                    if (val) switchTab("browse");
                  }}
                  onOpenBecomeProvider={() => setShowBecomeProvider(true)}
                  onOpenProviderHub={() => switchTab("provider")}
                />
              ) : null}
            </>
          )}
        </View>

        <View style={styles.tabBar}>
          {tabs.map((item) => {
            const active = tab === item.key && !showBecomeProvider;
            return (
              <TouchableOpacity
                key={item.key}
                style={[styles.tabItem, active && styles.tabItemActive]}
                onPress={() => switchTab(item.key)}
              >
                <Text style={styles.tabIcon}>{item.icon}</Text>
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandMark: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: "#2563eb",
    alignItems: "center",
    justifyContent: "center",
  },
  brandMarkText: { color: "#fff", fontSize: 17, fontWeight: "800" },
  brand: { fontSize: 18, fontWeight: "800", color: "#0f172a", letterSpacing: -0.3 },
  tagline: { fontSize: 11, color: "#64748b", fontWeight: "500" },
  badge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  badgeActive: { backgroundColor: "#ecfdf5" },
  badgeGuest: { backgroundColor: "#eff6ff" },
  badgeText: { fontSize: 12, fontWeight: "700" },
  badgeTextActive: { color: "#059669" },
  badgeTextGuest: { color: "#2563eb" },
  body: { flex: 1 },
  tabBar: {
    flexDirection: "row",
    backgroundColor: "#ffffff",
    borderTopWidth: 1,
    borderTopColor: "#e2e8f0",
    paddingBottom: 6,
    paddingTop: 4,
  },
  tabItem: { flex: 1, paddingVertical: 8, alignItems: "center", gap: 2 },
  tabItemActive: { borderTopWidth: 2, borderTopColor: "#2563eb" },
  tabIcon: { fontSize: 16 },
  tabText: { fontSize: 12, fontWeight: "600", color: "#64748b" },
  tabTextActive: { color: "#2563eb", fontWeight: "700" },
});
