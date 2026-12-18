"use client";
import { FormEvent, useEffect, useState } from "react";
import AdminShell from "../AdminShell";
import { adminApi } from "../../lib/api";

interface PlatformConfig {
  platformFeePct: number;
  leadFeePct: number;
  leadFeeMin: number;
  leadFeeMax: number;
  referralRewardAmount: number;
  defaultSlaMinutes: number;
  defaultWarrantyDays: number;
  defaultComboDiscountPct: number;
  maxComboDiscountPct: number;
  groupPoolMinHomes: number;
  maxGroupDiscountPct: number;
  maskedCallEnabled: boolean;
  voiceNotesEnabled: boolean;
  carePassEnabled: boolean;
  groupPoolsEnabled: boolean;
  maxVoiceNoteSec: number;
  maxCallMinutes: number;
  updatedAt?: string;
}

interface CarePassPlan {
  id: string;
  code: string;
  name: string;
  tagline?: string | null;
  price: number;
  durationDays: number;
  prioritySlaMinutes: number;
  warrantyDays: number;
  freeInspections: number;
  zeroConvenienceFee: boolean;
  active: boolean;
  sortOrder: number;
}

export default function PlatformControlsPage() {
  const [tab, setTab] = useState<"economics" | "flags" | "carepass">("economics");
  const [cfg, setCfg] = useState<PlatformConfig | null>(null);
  const [plans, setPlans] = useState<CarePassPlan[]>([]);
  const [activeSubs, setActiveSubs] = useState(0);
  const [canEdit, setCanEdit] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // New Care Pass Plan form
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newTagline, setNewTagline] = useState("");
  const [newPrice, setNewPrice] = useState("299");
  const [newDays, setNewDays] = useState("90");
  const [newSla, setNewSla] = useState("15");
  const [newWarranty, setNewWarranty] = useState("15");
  const [newInspections, setNewInspections] = useState("1");

  async function load() {
    try {
      const res = await adminApi().get<{
        config: PlatformConfig;
        carePassPlans: CarePassPlan[];
        activeSubscribers: number;
        canEdit: boolean;
      }>("/platform/admin");
      setCfg(res.config);
      setPlans(res.carePassPlans ?? []);
      setActiveSubs(res.activeSubscribers ?? 0);
      setCanEdit(Boolean(res.canEdit));
    } catch (e) {
      setMsg({ kind: "err", text: (e as Error).message });
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function saveConfig(partial: Partial<PlatformConfig>) {
    if (!canEdit) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await adminApi().patch<{ ok: boolean; config: PlatformConfig }>("/platform/admin", partial);
      setCfg(res.config);
      setMsg({ kind: "ok", text: "Platform configuration updated & logged to AuditLog." });
    } catch (e) {
      setMsg({ kind: "err", text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEconomics(e: FormEvent) {
    e.preventDefault();
    if (!cfg) return;
    await saveConfig({
      platformFeePct: Number(cfg.platformFeePct),
      leadFeePct: Number(cfg.leadFeePct),
      leadFeeMin: Number(cfg.leadFeeMin),
      leadFeeMax: Number(cfg.leadFeeMax),
      referralRewardAmount: Number(cfg.referralRewardAmount),
      defaultSlaMinutes: Number(cfg.defaultSlaMinutes),
      defaultWarrantyDays: Number(cfg.defaultWarrantyDays),
      defaultComboDiscountPct: Number(cfg.defaultComboDiscountPct),
      maxComboDiscountPct: Number(cfg.maxComboDiscountPct),
      groupPoolMinHomes: Number(cfg.groupPoolMinHomes),
      maxGroupDiscountPct: Number(cfg.maxGroupDiscountPct),
    });
  }

  async function createPlan(e: FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    setSaving(true);
    setMsg(null);
    try {
      await adminApi().post("/platform/admin/care-pass-plans", {
        code: newCode.trim().toUpperCase(),
        name: newName.trim(),
        tagline: newTagline.trim() || undefined,
        price: Number(newPrice),
        durationDays: Number(newDays),
        prioritySlaMinutes: Number(newSla),
        warrantyDays: Number(newWarranty),
        freeInspections: Number(newInspections),
        zeroConvenienceFee: true,
        active: true,
        sortOrder: plans.length + 1,
      });
      setNewCode("");
      setNewName("");
      setNewTagline("");
      setMsg({ kind: "ok", text: "Family Care Pass plan created!" });
      await load();
    } catch (e) {
      setMsg({ kind: "err", text: (e as Error).message });
    } finally {
      setSaving(false);
    }
  }

  async function togglePlanActive(plan: CarePassPlan) {
    if (!canEdit) return;
    try {
      await adminApi().patch(`/platform/admin/care-pass-plans/${plan.id}`, { active: !plan.active });
      await load();
    } catch (e) {
      setMsg({ kind: "err", text: (e as Error).message });
    }
  }

  return (
    <AdminShell title="Platform Controls & Governance" breadcrumb="Super Admin Upper-Hand Settings">
      <div className="card" style={{ marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <span className={`badge ${canEdit ? "badge-green" : "badge-amber"}`}>
            {canEdit ? "👑 SUPER ADMIN — FULL CONTROL" : "🔒 READ-ONLY — SUPER ADMIN REQUIRED TO EDIT"}
          </span>
          <p style={{ margin: "6px 0 0", fontSize: 13.5, color: "#64748b" }}>
            Configure platform fees, discount ceilings, Care Pass plans, and live feature kill-switches without code deploys.
          </p>
        </div>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#0f172a" }}>
          Active Care Pass Subscribers: <span style={{ color: "#e07a5f" }}>{activeSubs}</span>
        </div>
      </div>

      {msg && (
        <div className={`card`} style={{ marginBottom: 14, background: msg.kind === "ok" ? "#ecfdf5" : "#fef2f2", borderColor: msg.kind === "ok" ? "#6ee7b7" : "#fecaca", color: msg.kind === "ok" ? "#065f46" : "#991b1b" }}>
          {msg.text}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        {([
          ["economics", "💰 Economics & Caps"],
          ["flags", "🚦 Feature Kill-Switches"],
          ["carepass", "👑 Family Care Pass Plans"],
        ] as const).map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={`btn ${tab === k ? "" : "btn-outline"}`}
            onClick={() => setTab(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {!cfg ? (
        <div className="card">Loading platform controls…</div>
      ) : (
        <>
          {tab === "economics" && (
            <form onSubmit={handleSaveEconomics} className="card" style={{ display: "grid", gap: 14 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Platform Economics, SLA &amp; Discount Ceilings</h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 12 }}>
                {([
                  ["Platform Fee (%)", "platformFeePct"],
                  ["Provider Lead Fee (%)", "leadFeePct"],
                  ["Lead Fee Min (₹)", "leadFeeMin"],
                  ["Lead Fee Max (₹)", "leadFeeMax"],
                  ["Referral Reward (₹)", "referralRewardAmount"],
                  ["Default SLA (mins)", "defaultSlaMinutes"],
                  ["Default Warranty (days)", "defaultWarrantyDays"],
                  ["Default Combo Off (%)", "defaultComboDiscountPct"],
                  ["Max Combo Cap (%)", "maxComboDiscountPct"],
                  ["Mohalla Min Homes", "groupPoolMinHomes"],
                  ["Max Group Off (%)", "maxGroupDiscountPct"],
                ] as const).map(([label, field]) => (
                  <label key={field} style={{ display: "grid", gap: 4 }}>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: "#475569" }}>{label}</span>
                    <input
                      className="input"
                      type="number"
                      disabled={!canEdit}
                      value={cfg[field]}
                      onChange={(e) => setCfg({ ...cfg, [field]: Number(e.target.value) })}
                    />
                  </label>
                ))}
              </div>
              {canEdit && (
                <button type="submit" className="btn" disabled={saving} style={{ width: "fit-content" }}>
                  {saving ? "Saving…" : "Save Economics & Caps"}
                </button>
              )}
            </form>
          )}

          {tab === "flags" && (
            <div className="card" style={{ display: "grid", gap: 14 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Live Feature Kill-Switches &amp; Limits</h2>
              <div style={{ display: "grid", gap: 10 }}>
                {([
                  ["maskedCallEnabled", "📞 In-App Masked Calling (WebRTC)", "Allow CONFIRMED/IN_PROGRESS bookings to place privacy-masked audio calls"],
                  ["voiceNotesEnabled", "🎙️ Chat Voice Notes", "Allow customers & pros to record and play voice notes inside booking chat"],
                  ["carePassEnabled", "👑 Family Care Pass", "Allow consumers to subscribe and apply Priority SLA + 15-day warranty"],
                  ["groupPoolsEnabled", "🏘️ Mohalla Group Booking Pools", "Allow neighbors in the same pincode to unlock group discounts"],
                ] as const).map(([key, title, desc]) => (
                  <div key={key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: 12, border: "1px solid #e2e8f0", borderRadius: 10, gap: 12 }}>
                    <div>
                      <strong style={{ fontSize: 14.5 }}>{title}</strong>
                      <div style={{ fontSize: 12.5, color: "#64748b" }}>{desc}</div>
                    </div>
                    <button
                      type="button"
                      disabled={!canEdit || saving}
                      className={`btn ${cfg[key] ? "" : "btn-outline"}`}
                      onClick={() => void saveConfig({ [key]: !cfg[key] })}
                    >
                      {cfg[key] ? "✓ Enabled" : "Paused"}
                    </button>
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
                <label style={{ display: "grid", gap: 4 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 600 }}>Max Voice Note (sec)</span>
                  <input
                    className="input"
                    type="number"
                    disabled={!canEdit}
                    value={cfg.maxVoiceNoteSec}
                    onChange={(e) => setCfg({ ...cfg, maxVoiceNoteSec: Number(e.target.value) })}
                  />
                </label>
                <label style={{ display: "grid", gap: 4 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 600 }}>Max Masked Call (min)</span>
                  <input
                    className="input"
                    type="number"
                    disabled={!canEdit}
                    value={cfg.maxCallMinutes}
                    onChange={(e) => setCfg({ ...cfg, maxCallMinutes: Number(e.target.value) })}
                  />
                </label>
                {canEdit && (
                  <button
                    type="button"
                    className="btn"
                    disabled={saving}
                    onClick={() => void saveConfig({ maxVoiceNoteSec: cfg.maxVoiceNoteSec, maxCallMinutes: cfg.maxCallMinutes })}
                  >
                    Save Limits
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === "carepass" && (
            <div style={{ display: "grid", gap: 16 }}>
              <div className="card" style={{ display: "grid", gap: 10 }}>
                <h2 style={{ margin: 0, fontSize: 18 }}>Configured Family Care Pass Plans ({plans.length})</h2>
                {plans.map((p) => (
                  <div key={p.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, padding: 12, borderRadius: 10, border: "1px solid #e2e8f0" }}>
                    <div>
                      <strong>{p.name}</strong> <span className="badge badge-blue">{p.code}</span>{" "}
                      <span className={`badge ${p.active ? "badge-green" : "badge-amber"}`}>{p.active ? "ACTIVE" : "PAUSED"}</span>
                      <div style={{ fontSize: 13, color: "#475569", marginTop: 4 }}>
                        ₹{p.price} / {p.durationDays} days · {p.prioritySlaMinutes}m Priority SLA · {p.warrantyDays}d Warranty · {p.freeInspections} Free Inspection(s)
                      </div>
                    </div>
                    {canEdit && (
                      <button type="button" className="btn btn-outline" onClick={() => void togglePlanActive(p)}>
                        {p.active ? "Pause Plan" : "Activate Plan"}
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {canEdit && (
                <form onSubmit={createPlan} className="card" style={{ display: "grid", gap: 10 }}>
                  <h3 style={{ margin: 0, fontSize: 16 }}>+ Create New Care Pass Plan</h3>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 10 }}>
                    <input className="input" placeholder="Code (e.g. SENIOR_599)" value={newCode} onChange={(e) => setNewCode(e.target.value)} required />
                    <input className="input" placeholder="Plan Name" value={newName} onChange={(e) => setNewName(e.target.value)} required />
                    <input className="input" type="number" placeholder="Price (₹)" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} required />
                    <input className="input" type="number" placeholder="Duration (days)" value={newDays} onChange={(e) => setNewDays(e.target.value)} required />
                    <input className="input" type="number" placeholder="Priority SLA (mins)" value={newSla} onChange={(e) => setNewSla(e.target.value)} required />
                    <input className="input" type="number" placeholder="Warranty (days)" value={newWarranty} onChange={(e) => setNewWarranty(e.target.value)} required />
                    <input className="input" type="number" placeholder="Free Inspections" value={newInspections} onChange={(e) => setNewInspections(e.target.value)} required />
                  </div>
                  <input className="input" placeholder="Tagline (optional)" value={newTagline} onChange={(e) => setNewTagline(e.target.value)} />
                  <button type="submit" className="btn" disabled={saving} style={{ width: "fit-content" }}>
                    {saving ? "Creating…" : "Create Care Pass Plan"}
                  </button>
                </form>
              )}
            </div>
          )}
        </>
      )}
    </AdminShell>
  );
}
