"use client";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { ReactNode } from "react";

const NAV = [
  { href: "/", icon: "📊", label: "Dashboard" },
  { href: "/providers", icon: "🏷️", label: "Providers" },
  { href: "/users", icon: "👥", label: "Users" },
  { href: "/bookings", icon: "📋", label: "Bookings" },
  { href: "/catalog", icon: "🗂️", label: "Catalog" },
  { href: "/audit-logs", icon: "📜", label: "Audit Logs" },
];

export default function AdminShell({ children, title, breadcrumb }: {
  children: ReactNode;
  title: string;
  breadcrumb?: string;
}) {
  const path = usePathname();

  return (
    <div className="admin-shell">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="sidebar-logo-mark">M</div>
          <div>
            <div className="sidebar-logo-text">MyDistrict</div>
            <div className="sidebar-logo-sub">Admin Panel</div>
          </div>
        </div>

        <div className="nav-section-label">Navigation</div>
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`nav-link ${path === item.href ? "active" : ""}`}
          >
            <span className="nav-icon">{item.icon}</span>
            {item.label}
          </Link>
        ))}

        <div className="sidebar-footer">
          <Link href="/login" className="btn btn-ghost btn-sm" style={{ width: "100%", justifyContent: "center" }}>
            🔑 Login / Switch Account
          </Link>
        </div>
      </aside>

      {/* Main */}
      <div className="main-content">
        <header className="topbar">
          <div>
            <div className="topbar-title">{title}</div>
            {breadcrumb && <div className="topbar-breadcrumb">Admin › {breadcrumb}</div>}
          </div>
          <div className="topbar-actions">
            <span className="badge badge-green">● Live</span>
          </div>
        </header>
        <div className="page-body">{children}</div>
      </div>
    </div>
  );
}
