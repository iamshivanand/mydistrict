import { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, StatusBar } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { api, loadStoredToken, ProviderSummary } from "./src/api";
import { LangProvider, useLang } from "./src/i18n";
import { hasCompletedOnboarding, setCompletedOnboarding } from "./src/cache";
import { SplashScreen } from "./src/components/SplashScreen";
import { OnboardingScreen } from "./src/screens/OnboardingScreen";
import { COLORS } from "./src/theme";
import { BrowseScreen } from "./src/screens/BrowseScreen";
import { ProviderDetailScreen } from "./src/screens/ProviderDetailScreen";
import { BookingsScreen } from "./src/screens/BookingsScreen";
import { AccountScreen } from "./src/screens/AccountScreen";
import { ProviderJobsScreen } from "./src/screens/ProviderJobsScreen";
import { BecomeProviderScreen } from "./src/screens/BecomeProviderScreen";
import { CommunityScreen } from "./src/screens/CommunityScreen";
import { EventsScreen } from "./src/screens/EventsScreen";
import { JobsScreen } from "./src/screens/JobsScreen";
import { SubscriptionsScreen } from "./src/screens/SubscriptionsScreen";
import { VoiceCommandSheet } from "./src/components/VoiceCommandSheet";

type Tab = "browse" | "city" | "bookings" | "provider" | "jobs" | "subscriptions" | "account";
type LaunchPhase = "splash" | "onboarding" | "auth" | "main";

export default function App() {
  return (
    <LangProvider>
      <AppInner />
    </LangProvider>
  );
}

function AppInner() {
  const { lang, toggleLang, t } = useLang();
  const [phase, setPhase] = useState<LaunchPhase>("splash");
  const [tab, setTab] = useState<Tab>("browse");
  const [selectedProvider, setSelectedProvider] = useState<ProviderSummary | null>(null);
  const [showBecomeProvider, setShowBecomeProvider] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [isProvider, setIsProvider] = useState(false);
  const [citySubTab, setCitySubTab] = useState<"events" | "community">("events");
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceFilter, setVoiceFilter] = useState<{ query?: string; categorySlug?: string; urgent?: boolean; nonce: number } | undefined>(undefined);
  const [liveAlert, setLiveAlert] = useState<{ id: string; title: string; body: string } | null>(null);
  const [seenAlertId, setSeenAlertId] = useState<string>("");

  async function refreshRole(hasToken: boolean) {
    if (!hasToken) {
      setIsProvider(false);
      return;
    }
    try {
      const res = await api.get<{ user: { role: string; isTechnician?: boolean } }>("/auth/me");
      setIsProvider(res.user?.role === "PROVIDER" || Boolean(res.user?.isTechnician));
    } catch {
      setIsProvider(false);
    }
  }

  useEffect(() => {
    let active = true;
    const minSplash = new Promise((res) => setTimeout(res, 1100));
    Promise.all([loadStoredToken(), hasCompletedOnboarding(), minSplash]).then(([t, onboarded]) => {
      if (!active) return;
      const ok = Boolean(t);
      setLoggedIn(ok);
      refreshRole(ok);
      if (ok) {
        setPhase("main");
      } else if (!onboarded) {
        setPhase("onboarding");
      } else {
        setPhase("auth");
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!loggedIn) return;
    let active = true;
    const poll = () => {
      api
        .get<{ notifications: Array<{ id: string; title: string; body: string; readAt?: string | null }> }>("/notifications?page=1&limit=1")
        .then((res) => {
          if (!active) return;
          const latest = res.notifications?.[0];
          if (latest && !latest.readAt && latest.id !== seenAlertId) {
            setSeenAlertId(latest.id);
            setLiveAlert({ id: latest.id, title: latest.title, body: latest.body });
          }
        })
        .catch(() => {});
    };
    const timer = setInterval(poll, 18_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [loggedIn, seenAlertId]);

  function switchTab(next: Tab) {
    setSelectedProvider(null);
    setShowBecomeProvider(false);
    setTab(next);
  }

  const secondTab = loggedIn && isProvider
    ? { key: "provider" as const, label: t.jobs, icon: "🛠️" }
    : { key: "bookings" as const, label: t.bookings, icon: "📋" };

  const leftTabs = [
    { key: "browse" as const, label: t.explore, icon: "🔍" },
    secondTab,
  ];
  const rightTabs = [
    { key: "city" as const, label: lang === "hi" ? "शहर" : "City", icon: "📢" },
    { key: "account" as const, label: loggedIn ? t.account : t.signIn, icon: "👤" },
  ];

  if (phase === "splash") {
    return (
      <SafeAreaProvider>
        <StatusBar barStyle="light-content" />
        <SplashScreen />
      </SafeAreaProvider>
    );
  }

  if (phase === "onboarding") {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.safe}>
          <StatusBar barStyle="dark-content" />
          <OnboardingScreen
            onDone={() => {
              void setCompletedOnboarding();
              setPhase("auth");
            }}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  if (phase === "auth" && !loggedIn) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.safe}>
          <StatusBar barStyle="dark-content" />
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
          </View>
          <AccountScreen
            loggedIn={false}
            onAuthChange={(val) => {
              setLoggedIn(val);
              refreshRole(val);
              if (val) {
                setPhase("main");
                switchTab("browse");
              }
            }}
            onOpenBecomeProvider={() => {
              setPhase("main");
              setShowBecomeProvider(true);
            }}
            onOpenProviderHub={() => {
              setPhase("main");
              switchTab("provider");
            }}
            onBrowseAsGuest={() => {
              setPhase("main");
              switchTab("browse");
            }}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="dark-content" />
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
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <TouchableOpacity
              onPress={toggleLang}
              style={[styles.badge, { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border }]}
            >
              <Text style={[styles.badgeText, { color: COLORS.ink }]}>
                {lang === "en" ? "हिं" : "EN"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => switchTab("account")}
              style={[styles.badge, loggedIn ? styles.badgeActive : styles.badgeGuest]}
            >
              <Text style={[styles.badgeText, loggedIn ? styles.badgeTextActive : styles.badgeTextGuest]}>
                {loggedIn ? t.signedIn : t.signIn}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.body}>
          {liveAlert ? (
            <TouchableOpacity
              onPress={() => setLiveAlert(null)}
              style={{ backgroundColor: COLORS.primarySoft, borderBottomWidth: 1, borderBottomColor: COLORS.primaryBorder, paddingHorizontal: 14, paddingVertical: 8, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
            >
              <Text style={{ fontSize: 12, fontWeight: "700", color: COLORS.ink, flex: 1 }} numberOfLines={1}>
                🔔 {liveAlert.title} — {liveAlert.body}
              </Text>
              <Text style={{ fontSize: 12, fontWeight: "800", color: COLORS.primary, marginLeft: 8 }}>✕</Text>
            </TouchableOpacity>
          ) : null}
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
                <BrowseScreen
                  onSelectProvider={(p) => setSelectedProvider(p)}
                  externalFilter={voiceFilter}
                  onOpenVoice={() => setVoiceOpen(true)}
                  onOpenJobs={() => switchTab("jobs")}
                />
              ) : null}

              {tab === "city" ? (
                <View style={{ flex: 1 }}>
                  <View style={styles.citySegmentRow}>
                    <TouchableOpacity
                      style={[styles.citySegmentBtn, citySubTab === "events" && styles.citySegmentBtnActive]}
                      onPress={() => setCitySubTab("events")}
                    >
                      <Text style={[styles.citySegmentText, citySubTab === "events" && styles.citySegmentTextActive]}>
                        🎟️ {t.events}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.citySegmentBtn, citySubTab === "community" && styles.citySegmentBtnActive]}
                      onPress={() => setCitySubTab("community")}
                    >
                      <Text style={[styles.citySegmentText, citySubTab === "community" && styles.citySegmentTextActive]}>
                        📢 {t.community}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <View style={{ flex: 1 }}>
                    {citySubTab === "events" ? (
                      <EventsScreen onRequireLogin={() => switchTab("account")} />
                    ) : (
                      <CommunityScreen onRequireLogin={() => switchTab("account")} />
                    )}
                  </View>
                </View>
              ) : null}

              {tab === "bookings" ? (
                <BookingsScreen onRequireLogin={() => switchTab("account")} />
              ) : null}

              {tab === "provider" ? (
                <ProviderJobsScreen onBecomeProvider={() => setShowBecomeProvider(true)} />
              ) : null}

              {tab === "jobs" ? (
                <JobsScreen onRequireLogin={() => switchTab("account")} />
              ) : null}

              {tab === "subscriptions" ? (
                <SubscriptionsScreen onRequireLogin={() => switchTab("account")} />
              ) : null}

              {tab === "account" ? (
                <AccountScreen
                  loggedIn={loggedIn}
                  onAuthChange={(val) => {
                    setLoggedIn(val);
                    refreshRole(val);
                    if (val) switchTab("browse");
                    else setPhase("auth");
                  }}
                  onOpenBecomeProvider={() => setShowBecomeProvider(true)}
                  onOpenProviderHub={() => switchTab("provider")}
                  onOpenJobs={() => switchTab("jobs")}
                  onOpenSubscriptions={() => switchTab("subscriptions")}
                />
              ) : null}
            </>
          )}
        </View>

        <VoiceCommandSheet
          visible={voiceOpen}
          onClose={() => setVoiceOpen(false)}
          onApplyFilter={(f) => {
            setVoiceFilter({ ...f, nonce: Date.now() });
            switchTab("browse");
          }}
          onSelectProvider={(p) => {
            setTab("browse");
            setShowBecomeProvider(false);
            setSelectedProvider(p);
          }}
        />

        <View style={styles.tabBar}>
          {leftTabs.map((item) => {
            const active = tab === item.key && !showBecomeProvider;
            return (
              <TouchableOpacity
                key={item.key}
                style={[styles.tabItem, active && styles.tabItemActive]}
                onPress={() => switchTab(item.key)}
              >
                <Text style={styles.tabIcon}>{item.icon}</Text>
                <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}

          <TouchableOpacity
            style={styles.centerMicSlot}
            onPress={() => setVoiceOpen(true)}
            activeOpacity={0.85}
            accessibilityLabel="Speak to find a service"
          >
            <View style={styles.centerMicBtn}>
              <Text style={{ fontSize: 22 }}>🎙️</Text>
            </View>
            <Text style={styles.centerMicLabel}>{lang === "hi" ? "बोलें" : "Speak"}</Text>
          </TouchableOpacity>

          {rightTabs.map((item) => {
            const active = tab === item.key && !showBecomeProvider;
            return (
              <TouchableOpacity
                key={item.key}
                style={[styles.tabItem, active && styles.tabItemActive]}
                onPress={() => switchTab(item.key)}
              >
                <Text style={styles.tabIcon}>{item.icon}</Text>
                <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>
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
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandMark: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  brandMarkText: { color: "#fff", fontSize: 17, fontWeight: "800" },
  brand: { fontSize: 18, fontWeight: "800", color: COLORS.ink, letterSpacing: -0.3 },
  tagline: { fontSize: 11, color: COLORS.muted, fontWeight: "500" },
  badge: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  badgeActive: { backgroundColor: COLORS.successSoft, borderColor: COLORS.successBorder },
  badgeGuest: { backgroundColor: COLORS.primarySoft, borderColor: COLORS.primaryBorder },
  badgeText: { fontSize: 12, fontWeight: "700" },
  badgeTextActive: { color: COLORS.success },
  badgeTextGuest: { color: COLORS.primary },
  body: { flex: 1 },
  tabBar: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingBottom: 6,
    paddingTop: 4,
  },
  tabItem: { flex: 1, paddingVertical: 8, alignItems: "center", gap: 2 },
  tabItemActive: { borderTopWidth: 2, borderTopColor: COLORS.primary },
  tabIcon: { fontSize: 16 },
  tabText: { fontSize: 11.5, fontWeight: "600", color: COLORS.muted },
  tabTextActive: { color: COLORS.primary, fontWeight: "700" },
  centerMicSlot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "flex-end",
    paddingBottom: 4,
  },
  centerMicBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -12,
    borderWidth: 3,
    borderColor: COLORS.surface,
    shadowColor: COLORS.primary,
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  centerMicLabel: { fontSize: 10.5, fontWeight: "800", color: COLORS.primary, marginTop: 2 },
  citySegmentRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  citySegmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: "center",
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  citySegmentBtnActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  citySegmentText: { fontSize: 13, fontWeight: "700", color: COLORS.muted },
  citySegmentTextActive: { color: COLORS.primary },
});
