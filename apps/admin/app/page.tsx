"use client";
import { useEffect, useState } from "react";
import { adminApi, getAdminUser } from "../lib/api";
import AdminShell from "./AdminShell";

interface KPIs {
  users: number;
  pendingProviders: number;
  bookings: number;
  revenue: number;
  activeBookings?: number;
  pendingEvents?: number;
  pendingNotices?: number;
  openDisputes?: number;
  ticketsSold?: number;
  ticketRevenue?: number;
  pendingPayoutCount?: number;
  pendingPayoutAmount?: number;
}

interface OnboardingKPIs {
  pendingProviders: number;
  approvedProviders: number;
  rejectedProviders: number;
  pendingCredentials: number;
  totalCategories: number;
  totalServices: number;
  customServicesCount: number;
  pendingSuggestions: number;
}

interface EventKPIs {
  pendingEvents: number;
  approvedEvents: number;
  cancelledEvents: number;
  ticketsSold: number;
  ticketRevenue: number;
  platformFee: number;
}

interface SupportKPIs {
  openDisputes: number;
  inReviewDisputes: number;
  resolvedDisputes: number;
  pendingNotices: number;
  activeBookings: number;
}

interface SystemReadiness {
  database: string;
  smsOtp: string;
  payments: string;
  push: string;
  storage: string;
  realtime: string;
  contactPrivacy: { mode: string; whatsappDirectReply: boolean; chatContactFilter: boolean };
  flaggedConsumersCount: number;
  autoPausedProvidersCount: number;
}

export default function Dashboard() {
  const [kpis, setKpis] = useState<KPIs | null>(null);
  const [readiness, setReadiness] = useState<SystemReadiness | null>(null);
  const [onboardingKpis, setOnboardingKpis] = useState<OnboardingKPIs | null>(null);
  const [eventKpis, setEventKpis] = useState<EventKPIs | null>(null);
  const [supportKpis, setSupportKpis] = useState<SupportKPIs | null>(null);
  const [role, setRole] = useState<string>("");
  const [isOnboardingRole, setIsOnboardingRole] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [totpSecret, setTotpSecret] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [totpMsg, setTotpMsg] = useState("");
  const [totpEnabled, setTotpEnabled] = useState(false);

  useEffect(() => {
    const user = getAdminUser();
    const userRole = user?.role ?? "";
    setRole(userRole);
    setTotpEnabled(Boolean(user?.totpEnabled));
    const onboardingOnly = userRole === "ONBOARDING_MANAGER";
    setIsOnboardingRole(onboardingOnly);

    if (onboardingOnly) {
      adminApi()
        .get<{ kpis: OnboardingKPIs }>("/admin/onboarding-dashboard")
        .then((d) => setOnboardingKpis(d.kpis))
        .catch((e) => setErr(String(e)))
        .finally(() => setLoading(false));
    } else if (userRole === "EVENT_MANAGER") {
      adminApi()
        .get<{ kpis: EventKPIs }>("/admin/event-dashboard")
        .then((d) => setEventKpis(d.kpis))
        .catch((e) => setErr(String(e)))
        .finally(() => setLoading(false));
    } else if (userRole === "SUPPORT_AGENT") {
      adminApi()
        .get<{ kpis: SupportKPIs }>("/admin/support-dashboard")
        .then((d) => setSupportKpis(d.kpis))
        .catch((e) => setErr(String(e)))
        .finally(() => setLoading(false));
    } else {
      Promise.all([
        adminApi().get<{ kpis: KPIs }>("/admin/dashboard"),
        adminApi().get<{ readiness: SystemReadiness }>("/admin/system-readiness").catch(() => ({ readiness: null })),
      ])
        .then(([d, r]) => {
          setKpis(d.kpis);
          setReadiness(r.readiness ?? null);
        })
        .catch((e) => setErr(String(e)))
        .finally(() => setLoading(false));
    }
  }, []);

  async function setupTotp() {
    setTotpMsg("");
    try {
      const res = await adminApi().post<{ secret: string }>("/auth/admin/totp/setup", {});
      setTotpSecret(res.secret);
      setTotpMsg("Add this secret to Google Authenticator / Authy and enter the 6-digit code below.");
    } catch (e) {
      setTotpMsg(String(e));
    }
  }

  async function enableTotp() {
    setTotpMsg("");
    try {
      await adminApi().post("/auth/admin/totp/enable", { code: totpCode });
      setTotpEnabled(true);
      setTotpSecret("");
      setTotpCode("");
      setTotpMsg("✓ 2FA Authenticator enabled for your account.");
    } catch (e) {
      setTotpMsg(String(e));
    }
  }

  async function disableTotp() {
    setTotpMsg("");
    try {
      await adminApi().post("/auth/admin/totp/disable", {});
      setTotpEnabled(false);
      setTotpMsg("2FA Authenticator disabled.");
    } catch (e) {
      setTotpMsg(String(e));
    }
  }

  const cards = kpis
    ? [
        { label: "Total Users", value: kpis.users, icon: "👥", iconClass: "blue", meta: "Registered accounts" },
        { label: "Pending KYC", value: kpis.pendingProviders, icon: "⏳", iconClass: "yellow", meta: "Providers awaiting review" },
        { label: "Pending Events", value: kpis.pendingEvents ?? 0, icon: "🎟️", iconClass: "purple", meta: "City events awaiting approval" },
        { label: "Active Bookings", value: kpis.activeBookings ?? 0, icon: "📋", iconClass: "blue", meta: `${kpis.bookings} all time` },
        { label: "Service Revenue ₹", value: kpis.revenue.toLocaleString("en-IN"), icon: "💰", iconClass: "green", meta: "Bookings collected" },
        { label: "Event Tickets Sold", value: kpis.ticketsSold ?? 0, icon: "🎫", iconClass: "purple", meta: `₹${(kpis.ticketRevenue ?? 0).toLocaleString("en-IN")} gross` },
        { label: "Pending Payouts ₹", value: (kpis.pendingPayoutAmount ?? 0).toLocaleString("en-IN"), icon: "💸", iconClass: "yellow", meta: `${kpis.pendingPayoutCount ?? 0} settlements due` },
        { label: "Open Disputes", value: kpis.openDisputes ?? 0, icon: "🛡️", iconClass: "red", meta: `${kpis.pendingNotices ?? 0} notices pending` },
      ]
    : [];

  const onboardingCards = onboardingKpis
    ? [
        { label: "Pending KYC", value: onboardingKpis.pendingProviders, icon: "⏳", iconClass: "yellow", meta: "Awaiting verification" },
        { label: "Approved Providers", value: onboardingKpis.approvedProviders, icon: "✅", iconClass: "green", meta: "Live on marketplace" },
        { label: "Pending Credentials", value: onboardingKpis.pendingCredentials, icon: "🎓", iconClass: "blue", meta: "Skill proofs to review" },
        { label: "Categories", value: onboardingKpis.totalCategories, icon: "🗂️", iconClass: "purple", meta: "Active service categories" },
        { label: "Listed Services", value: onboardingKpis.totalServices, icon: "🛠️", iconClass: "blue", meta: `${onboardingKpis.customServicesCount} custom aggregator` },
        { label: "Service Suggestions", value: onboardingKpis.pendingSuggestions, icon: "💡", iconClass: "yellow", meta: "Pending catalog review" },
      ]
    : [];

  return (
    <AdminShell
      title={isOnboardingRole ? "Onboarding & Service Listing Workspace" : "District Operations Dashboard"}
      breadcrumb="Overview"
    >
      {loading && (
        <div className="loading">
          <div className="spinner" />
        </div>
      )}

      {err && (
        <div className="msg msg-err">
          ⚠️ {err} — Please <a href="/login">login as admin</a> first.
        </div>
      )}

      {!loading && isOnboardingRole && onboardingKpis && (
        <>
          <div className="stats-grid">
            {onboardingCards.map((c) => (
              <div className="stat-card" key={c.label}>
                <div className={`stat-icon ${c.iconClass}`}>{c.icon}</div>
                <div className="stat-label">{c.label}</div>
                <div className="stat-value">{c.value}</div>
                <div className="stat-meta">{c.meta}</div>
              </div>
            ))}
          </div>

          <div className="table-card">
            <div className="table-header">
              <span className="table-title">Provider Onboarding &amp; Service Catalog Actions</span>
            </div>
            <div style={{ padding: "20px", display: "flex", gap: "12px", flexWrap: "wrap" }}>
              <a href="/providers" className="btn btn-primary">🏷️ Review Providers ({onboardingKpis.pendingProviders})</a>
              <a href="/catalog" className="btn btn-primary">🗂️ Manage Services &amp; Custom Listings ({onboardingKpis.customServicesCount})</a>
              <a href="/bulk-import" className="btn btn-ghost">📥 Bulk CSV Import</a>
            </div>
          </div>
        </>
      )}

      {!loading && role === "EVENT_MANAGER" && eventKpis && (
        <div className="stats-grid">
          <div className="stat-card"><div className="stat-icon yellow">⏳</div><div className="stat-label">Pending Events</div><div className="stat-value">{eventKpis.pendingEvents}</div></div>
          <div className="stat-card"><div className="stat-icon green">🎟️</div><div className="stat-label">Approved Events</div><div className="stat-value">{eventKpis.approvedEvents}</div></div>
          <div className="stat-card"><div className="stat-icon purple">🎫</div><div className="stat-label">Tickets Sold</div><div className="stat-value">{eventKpis.ticketsSold}</div></div>
          <div className="stat-card"><div className="stat-icon blue">💰</div><div className="stat-label">Ticket Revenue ₹</div><div className="stat-value">{eventKpis.ticketRevenue.toLocaleString("en-IN")}</div></div>
        </div>
      )}

      {!loading && role === "SUPPORT_AGENT" && supportKpis && (
        <div className="stats-grid">
          <div className="stat-card"><div className="stat-icon red">🛡️</div><div className="stat-label">Open Disputes</div><div className="stat-value">{supportKpis.openDisputes}</div></div>
          <div className="stat-card"><div className="stat-icon yellow">🔍</div><div className="stat-label">In Review</div><div className="stat-value">{supportKpis.inReviewDisputes}</div></div>
          <div className="stat-card"><div className="stat-icon green">✅</div><div className="stat-label">Resolved</div><div className="stat-value">{supportKpis.resolvedDisputes}</div></div>
          <div className="stat-card"><div className="stat-icon blue">📢</div><div className="stat-label">Pending Notices</div><div className="stat-value">{supportKpis.pendingNotices}</div></div>
        </div>
      )}

      {!loading && !isOnboardingRole && role !== "EVENT_MANAGER" && role !== "SUPPORT_AGENT" && kpis && (
        <>
          <div className="stats-grid">
            {cards.map((c) => (
              <div className="stat-card" key={c.label}>
                <div className={`stat-icon ${c.iconClass}`}>{c.icon}</div>
                <div className="stat-label">{c.label}</div>
                <div className="stat-value">{c.value}</div>
                <div className="stat-meta">{c.meta}</div>
              </div>
            ))}
          </div>

          <div className="table-card">
            <div className="table-header">
              <span className="table-title">Unified Approval Queues &amp; Operations</span>
            </div>
            <div style={{ padding: "20px", display: "flex", gap: "12px", flexWrap: "wrap" }}>
              <a href="/providers" className="btn btn-primary">🏷️ Review Providers ({kpis.pendingProviders})</a>
              <a href="/events" className="btn btn-primary">🎟️ Review City Events ({kpis.pendingEvents ?? 0})</a>
              <a href="/community" className="btn btn-ghost">📢 Review Notices ({kpis.pendingNotices ?? 0})</a>
              <a href="/payouts" className="btn btn-ghost">💸 Settle Payouts ({kpis.pendingPayoutCount ?? 0})</a>
              <a href="/disputes" className="btn btn-ghost">🛡️ Resolve Disputes ({kpis.openDisputes ?? 0})</a>
              <a href="/bulk-import" className="btn btn-ghost">📥 Bulk CSV Import</a>
              <a href="/users" className="btn btn-ghost">👥 Manage Staff Roles</a>
            </div>
          </div>

          {readiness && (
            <div className="table-card" style={{ marginTop: 20 }}>
              <div className="table-header">
                <span className="table-title">🛡️ Production Readiness &amp; Trust/Privacy Guard</span>
                <span className="badge badge-green">{readiness.contactPrivacy.mode}</span>
              </div>
              <div style={{ padding: 16, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, fontSize: 13 }}>
                <div><strong>Database:</strong> {readiness.database}</div>
                <div><strong>SMS OTP:</strong> {readiness.smsOtp}</div>
                <div><strong>Payments:</strong> {readiness.payments}</div>
                <div><strong>Push:</strong> {readiness.push}</div>
                <div><strong>Object Storage:</strong> {readiness.storage}</div>
                <div><strong>Realtime Bus:</strong> {readiness.realtime}</div>
                <div><strong>Contact Filter:</strong> {readiness.contactPrivacy.chatContactFilter ? "Active (No Phone Sharing)" : "Off"}</div>
                <div><strong>WA Direct Reply:</strong> {readiness.contactPrivacy.whatsappDirectReply ? "On" : "Disabled"}</div>
                <div><strong>Flagged Consumers:</strong> {readiness.flaggedConsumersCount}</div>
                <div><strong>Auto-Paused Pros:</strong> {readiness.autoPausedProvidersCount}</div>
              </div>
            </div>
          )}
        </>
      )}

      {!loading && !kpis && !onboardingKpis && !eventKpis && !supportKpis && !err && (
        <div className="msg msg-info">
          ℹ️ Please <a href="/login">login as admin</a> to view dashboard statistics.
        </div>
      )}

      {!loading && !err && (
        <div className="table-card" style={{ marginTop: 20 }}>
          <div className="table-header">
            <span className="table-title">🔐 Account Security (2FA Authenticator)</span>
            <span className={`badge ${totpEnabled ? "badge-green" : "badge-gray"}`}>{totpEnabled ? "2FA Enabled" : "Optional"}</span>
          </div>
          <div style={{ padding: 16, display: "grid", gap: 10 }}>
            {totpMsg && <div className="msg msg-info" style={{ margin: 0 }}>{totpMsg}</div>}
            {!totpEnabled ? (
              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void setupTotp()}>
                  Generate 2FA Secret
                </button>
                {totpSecret && (
                  <>
                    <code style={{ padding: "4px 8px", background: "rgba(255,255,255,0.06)", borderRadius: 6 }}>{totpSecret}</code>
                    <input
                      placeholder="6-digit code"
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      style={{ width: 130, margin: 0 }}
                    />
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => void enableTotp()}>
                      Enable 2FA
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div>
                <button type="button" className="btn btn-danger btn-sm" onClick={() => void disableTotp()}>
                  Disable 2FA
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </AdminShell>
  );
}
