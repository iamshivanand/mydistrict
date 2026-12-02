"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api, clearAuthTokens, getStoredToken } from "../../lib/api";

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

  const navItems = [
    { href: "/", label: "Home" },
    { href: "/providers", label: "Services" },
    ...(user
      ? [
          { href: "/bookings", label: "My Bookings" },
          user.role === "PROVIDER"
            ? { href: "/provider-dashboard", label: "Provider Hub" }
            : { href: "/become-provider", label: "Become Provider" },
        ]
      : []),
    { href: "/help", label: "Help" },
  ];

  return (
    <header className="site-header">
      <div className="nav-inner">
        <a href="/" className="brand">
          <span className="brand-mark">M</span>
          <span>MyDistrict</span>
        </a>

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

        <div className="nav-actions" style={{ position: "relative" }}>
          {!ready ? (
            <a href="/login" className="nav-cta">
              Sign In
            </a>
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
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                    <strong style={{ fontSize: 14 }}>Notifications</strong>
                    {unread > 0 && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={markAllRead}>
                        Mark all read
                      </button>
                    )}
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
                Sign Out
              </button>
            </>
          ) : (
            <a href="/login" className="nav-cta">
              Sign In
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
