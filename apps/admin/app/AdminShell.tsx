"use client";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { ReactNode, useEffect, useState } from "react";
import {
  adminApi,
  clearAdminSession,
  getAdminDistrict,
  getAdminPincode,
  getAdminUser,
  isPathAllowedForUser,
  setAdminDistrict,
  setAdminPincode,
  setAdminUser,
  type AdminUserInfo,
} from "../lib/api";

const DISTRICTS = (process.env.NEXT_PUBLIC_DISTRICTS ?? "bareilly:Bareilly")
  .split(",")
  .map((entry) => {
    const [slug, name] = entry.split(":");
    return { slug: slug?.trim() || "bareilly", name: (name ?? slug)?.trim() || "Bareilly" };
  });

const NAV = [
  { href: "/", icon: "📊", label: "Dashboard" },
  { href: "/dispatch-desk", icon: "🚨", label: "Live Dispatch Desk" },
  { href: "/platform-controls", icon: "⚙️", label: "Platform Controls" },
  { href: "/demand-radar", icon: "🎯", label: "Demand-Gap Radar" },
  { href: "/seo-manager", icon: "🔎", label: "SEO Overrides" },
  { href: "/providers", icon: "🏷️", label: "Providers & KYC" },
  { href: "/bulk-import", icon: "📥", label: "Bulk Import" },
  { href: "/catalog", icon: "🗂️", label: "Service Catalog" },
  { href: "/events", icon: "🎟️", label: "City Events" },
  { href: "/coupons", icon: "🎁", label: "Coupons & Offers" },
  { href: "/bookings", icon: "📋", label: "Bookings" },
  { href: "/payouts", icon: "💸", label: "Payouts" },
  { href: "/disputes", icon: "🛡️", label: "Disputes" },
  { href: "/community", icon: "📢", label: "Community" },
  { href: "/users", icon: "👥", label: "Users & Roles" },
  { href: "/audit-logs", icon: "📜", label: "Audit Logs" },
];

const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: "Super Admin",
  ADMIN: "Admin",
  ONBOARDING_MANAGER: "Onboarding & Listing",
  EVENT_MANAGER: "Event Manager",
  SUPPORT_AGENT: "Support Agent",
};

export default function AdminShell({ children, title, breadcrumb }: {
  children: ReactNode;
  title: string;
  breadcrumb?: string;
}) {
  const path = usePathname();
  const [district, setDistrict] = useState("bareilly");
  const [pincode, setPincode] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<AdminUserInfo | null>(null);

  useEffect(() => {
    setDistrict(getAdminDistrict());
    setPincode(getAdminPincode());
    setCurrentUser(getAdminUser());

    const tok = typeof window !== "undefined" ? localStorage.getItem("md_admin_token") : null;
    if (!tok && path !== "/login") {
      window.location.href = "/login";
      return;
    }
    if (tok) {
      adminApi()
        .get<{ user: AdminUserInfo; permissions?: string[] }>("/auth/me")
        .then((res) => {
          if (res.user) {
            const enriched = { ...res.user, permissions: res.permissions };
            setCurrentUser(enriched);
            setAdminUser(enriched);
          }
        })
        .catch((err: { status?: number }) => {
          if (err?.status === 401 && path !== "/login") {
            clearAdminSession();
            window.location.href = "/login";
          }
        });
    }
  }, []);

  function onDistrictChange(next: string) {
    setDistrict(next);
    setAdminDistrict(next);
    window.location.reload();
  }

  function onPincodeApply() {
    setAdminPincode(pincode);
    window.location.reload();
  }

  function logout() {
    clearAdminSession();
    window.location.href = "/login";
  }

  const visibleNav = NAV.filter((item) => isPathAllowedForUser(item.href, currentUser));
  const allowed = isPathAllowedForUser(path || "/", currentUser);

  return (
    <div className="admin-shell">
      {/* Sidebar */}
      <aside className={`sidebar ${drawerOpen ? "open" : ""}`}>
        <div className="sidebar-logo">
          <div className="sidebar-logo-mark">M</div>
          <div>
            <div className="sidebar-logo-text">MyDistrict</div>
            <div className="sidebar-logo-sub">Admin Panel</div>
          </div>
        </div>

        <div className="nav-section-label">
          {ROLE_LABEL[currentUser?.role ?? ""] ?? "Navigation"}
        </div>
        {visibleNav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`nav-link ${path === item.href ? "active" : ""}`}
          >
            <span className="nav-icon">{item.icon}</span>
            {item.label}
          </Link>
        ))}

        <div className="sidebar-footer" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {currentUser && (
            <div style={{ padding: "6px 8px", borderRadius: 8, background: "rgba(255,255,255,0.06)", marginBottom: 4 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#f8fafc" }}>
                {currentUser.name || currentUser.phone}
              </div>
              <div style={{ fontSize: 10.5, color: "#93c5fd", marginTop: 2 }}>
                {ROLE_LABEL[currentUser.role] ?? currentUser.role}
              </div>
            </div>
          )}
          <Link href="/login" className="btn btn-ghost btn-sm" style={{ width: "100%", justifyContent: "center" }}>
            🔑 Switch Account
          </Link>
          <button type="button" onClick={logout} className="btn btn-ghost btn-sm" style={{ width: "100%", justifyContent: "center" }}>
            🚪 Logout
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="main-content">
        <header className="topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label="Toggle Menu"
              onClick={() => setDrawerOpen((o) => !o)}
            >
              ☰
            </button>
            <div>
              <div className="topbar-title">{title}</div>
              {breadcrumb && <div className="topbar-breadcrumb">Admin › {breadcrumb}</div>}
            </div>
          </div>
          <div className="topbar-actions" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <select
              aria-label="Filter by District"
              value={district}
              onChange={(e) => onDistrictChange(e.target.value)}
              style={{ padding: "5px 10px", borderRadius: 7, background: "var(--surface-2)", color: "var(--text)", border: "1px solid var(--border)", fontSize: 12.5, fontWeight: 600 }}
            >
              {DISTRICTS.map((d) => (
                <option key={d.slug} value={d.slug}>
                  📍 {d.name}
                </option>
              ))}
            </select>
            <input
              aria-label="Filter by Pincode"
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onPincodeApply()}
              placeholder="Pincode filter"
              maxLength={6}
              style={{ width: 110, padding: "5px 10px", borderRadius: 7, background: "var(--surface-2)", color: "var(--text)", border: "1px solid var(--border)", fontSize: 12.5 }}
            />
            <span className="badge badge-green">● Live</span>
          </div>
        </header>
        <div className="page-body">
          {!allowed ? (
            <div className="table-card" style={{ padding: 28, maxWidth: 560, margin: "24px auto", textAlign: "center" }}>
              <div style={{ fontSize: 36, marginBottom: 8 }}>🔒</div>
              <h2 style={{ marginBottom: 8 }}>Restricted Access</h2>
              <p style={{ color: "var(--text-muted)", fontSize: 14, marginBottom: 18 }}>
                Your role (<strong>{ROLE_LABEL[currentUser?.role ?? ""] ?? currentUser?.role}</strong>) only has access to{" "}
                <strong>Service Provider Onboarding</strong> and <strong>Service Listing / Catalog</strong>.
              </p>
              <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                <Link href="/providers" className="btn btn-primary">Go to Providers &amp; KYC</Link>
                <Link href="/catalog" className="btn btn-ghost">Go to Service Catalog</Link>
              </div>
            </div>
          ) : (
            children
          )}
        </div>
      </div>
    </div>
  );
}
