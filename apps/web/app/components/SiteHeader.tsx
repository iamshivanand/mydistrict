"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api, clearAuthTokens, getStoredToken } from "../../lib/api";
import { getPreferredDistrictId, setPreferredDistrictId } from "../../lib/cache";
import { getStoredLang, setStoredLang, STRINGS, type Lang } from "../../lib/i18n";
import { useRealtime } from "../../lib/useRealtime";

interface MeUser {
  id: string;
  phone: string;
  name?: string | null;
  role: string;
}

interface NotifItem {
  id: string;
  title: string;
  body: string;
  readAt?: string | null;
  createdAt: string;
}

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<MeUser | null>(null);
  const [ready, setReady] = useState(false);
  const [notifs, setNotifs] = useState<NotifItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [bellOpen, setBellOpen] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const [districts, setDistricts] = useState<Array<{ id: string; name: string }>>([]);
  const [activeDistrictId, setActiveDistrictId] = useState("");

  useEffect(() => {
    setLang(getStoredLang());
    setActiveDistrictId(getPreferredDistrictId() ?? "");
    api()
      .get<{ districts: Array<{ id: string; name: string }> }>("/catalog/districts")
      .then((d) => {
        const list = d.districts ?? [];
        setDistricts(list);
        if (!getPreferredDistrictId() && list[0]) {
          setActiveDistrictId(list[0].id);
          setPreferredDistrictId(list[0].id);
        }
      })
      .catch(() => {});
    const onLang = () => setLang(getStoredLang());
    window.addEventListener("md-lang-change", onLang);
    return () => window.removeEventListener("md-lang-change", onLang);
  }, []);

  async function syncAuth() {
    const tok = getStoredToken();
    if (!tok) {
      setUser(null);
      setNotifs([]);
      setUnread(0);
      setReady(true);
      return;
    }
    try {
      const [meRes, notifRes] = await Promise.all([
        api().get<{ user: MeUser }>("/auth/me"),
        api().get<{ notifications: NotifItem[]; unreadCount: number }>("/notifications").catch(() => ({
          notifications: [],
          unreadCount: 0,
        })),
      ]);
      setUser(meRes.user ?? null);
      setNotifs(notifRes.notifications ?? []);
      setUnread(notifRes.unreadCount ?? 0);
    } catch {
      setUser(null);
    } finally {
      setReady(true);
    }
  }

  useEffect(() => {
    syncAuth();
    const handler = () => syncAuth();
    window.addEventListener("md-auth-change", handler);
    window.addEventListener("storage", handler);
    return () => {
      window.removeEventListener("md-auth-change", handler);
      window.removeEventListener("storage", handler);
    };
  }, []);

  useRealtime(
    (type, data) => {
      if (type === "call_signal") {
        window.dispatchEvent(new CustomEvent("md-call-signal", { detail: data }));
        return;
      }
      if (type === "notification" || type === "booking_update" || type === "job_bid") {
        void syncAuth();
        if (typeof window !== "undefined") {
          try {
            const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (Ctx) {
              const ctx = new Ctx();
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.frequency.value = 660;
              gain.gain.value = 0.05;
              osc.connect(gain);
              gain.connect(ctx.destination);
              osc.start();
              osc.stop(ctx.currentTime + 0.14);
            }
          } catch {
            // ignore audio context block
          }
          if ("Notification" in window && Notification.permission === "granted") {
            const d = (data ?? {}) as { title?: string; body?: string };
            if (d.title) {
              new Notification(d.title, { body: d.body || "Open MyDistrict for live details." });
            }
          }
        }
      }
    },
    Boolean(user)
  );

  async function markAllRead() {
    try {
      await api().post("/notifications/read-all", {});
      setUnread(0);
      setNotifs((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
    } catch {
      // ignore
    }
  }

  function handleLogout() {
    clearAuthTokens();
    setUser(null);
    setBellOpen(false);
    router.push("/");
  }

  const t = STRINGS[lang];
  const navItems = [
    { href: "/", label: t.home },
    { href: "/providers", label: t.services },
    { href: "/care-pass", label: "👑 Care Pass" },
    { href: "/events", label: t.events || "Events" },
    { href: "/jobs", label: t.jobs || "Jobs" },
    ...(user
      ? [
          { href: "/bookings", label: t.myBookings },
          { href: "/community", label: t.community },
          user.role === "PROVIDER"
            ? { href: "/provider-dashboard", label: t.providerHub }
            : { href: "/become-provider", label: t.becomeProvider },
        ]
      : [{ href: "/community", label: t.community }]),
  ];

  const mobileTabs = [
    { href: "/", icon: "🏠", label: t.home },
    { href: "/providers", icon: "🛠️", label: t.services },
    { href: "/events", icon: "🎟️", label: "Events" },
    { href: "/bookings", icon: "📋", label: "Bookings" },
    { href: user ? "/account" : "/login", icon: "👤", label: user ? "Account" : t.signIn },
  ];

  return (
    <>
      <header className="site-header">
        <div className="nav-inner">
          <a href="/" className="brand">
            <span className="brand-mark">M</span>
            <span>MyDistrict</span>
          </a>

          {districts.length > 0 && (
            <div className="district-pill" title="Active District">
              <span>📍</span>
              <select
                aria-label="Select District"
                value={activeDistrictId}
                onChange={(e) => {
                  setActiveDistrictId(e.target.value);
                  setPreferredDistrictId(e.target.value);
                  window.location.reload();
                }}
              >
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          )}

        <nav className="nav-links">
          {navItems.map((item) => {
            const active =
              item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
            return (
              <a
                key={item.href}
                href={item.href}
                className={`nav-link${active ? " nav-link-active" : ""}`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <div className="nav-actions" style={{ position: "relative", display: "flex", alignItems: "center", gap: 8 }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setStoredLang(lang === "en" ? "hi" : "en")}
            title="Switch Language"
          >
            {lang === "en" ? "हिन्दी" : "EN"}
          </button>
          {!ready ? (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <a href="/login" className="btn btn-outline btn-sm">
                Sign In
              </a>
              <a href="/signup" className="nav-cta">
                Sign Up
              </a>
            </div>
          ) : user ? (
            <>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setBellOpen((o) => !o)}
                aria-label="Notifications"
                style={{ position: "relative" }}
              >
                🔔{unread > 0 ? ` ${unread}` : ""}
              </button>

              {bellOpen && (
                <div
                  className="card"
                  style={{
                    position: "absolute",
                    top: 44,
                    right: 0,
                    width: 310,
                    zIndex: 60,
                    padding: 14,
                    boxShadow: "0 14px 32px rgba(15,23,42,0.14)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, gap: 6 }}>
                    <strong style={{ fontSize: 14 }}>Notifications</strong>
                    <div style={{ display: "flex", gap: 6 }}>
                      {typeof window !== "undefined" && "Notification" in window && Notification.permission !== "granted" && (
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => void Notification.requestPermission()}
                        >
                          Enable Push
                        </button>
                      )}
                      {unread > 0 && (
                        <button type="button" className="btn btn-outline btn-sm" onClick={markAllRead}>
                          Mark all read
                        </button>
                      )}
                    </div>
                  </div>
                  {notifs.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>No notifications yet.</p>
                  ) : (
                    <div style={{ display: "grid", gap: 8, maxHeight: 260, overflowY: "auto" }}>
                      {notifs.slice(0, 8).map((n) => (
                        <div
                          key={n.id}
                          style={{
                            padding: 8,
                            borderRadius: 8,
                            background: n.readAt ? "#f8fafc" : "#eff6ff",
                            fontSize: 12.5,
                          }}
                        >
                          <div style={{ fontWeight: 700 }}>{n.title}</div>
                          <div style={{ color: "#475569", marginTop: 2 }}>{n.body}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <a href="/account" className="nav-user-pill">
                <span className="nav-avatar">
                  {(user.name || user.phone).slice(0, 1).toUpperCase()}
                </span>
                <span>{user.name || user.phone}</span>
              </a>
              <button type="button" onClick={handleLogout} className="btn btn-outline btn-sm">
                {t.signOut}
              </button>
            </>
          ) : (
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <a href="/login" className="btn btn-outline btn-sm">
                Sign In
              </a>
              <a href="/signup" className="nav-cta">
                Sign Up
              </a>
            </div>
          )}
        </div>
        </div>
      </header>

      <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
        {mobileTabs.map((tab) => {
          const active = tab.href === "/" ? pathname === "/" : pathname?.startsWith(tab.href);
          return (
            <a
              key={tab.href}
              href={tab.href}
              className={`mobile-bottom-link${active ? " active" : ""}`}
            >
              <span style={{ fontSize: 18 }}>{tab.icon}</span>
              <span>{tab.label}</span>
            </a>
          );
        })}
      </nav>
    </>
  );
}
