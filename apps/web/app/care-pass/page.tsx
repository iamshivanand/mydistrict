"use client";
import { FormEvent, useEffect, useState } from "react";
import { api } from "../../lib/api";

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
}

interface ActivePass {
  id: string;
  pricePaid: number;
  expiresAt: string;
  freeInspectionsLeft: number;
  planSnapshot: { name?: string; prioritySlaMinutes?: number; warrantyDays?: number };
  coveredMembers?: Array<{ name: string; relation: string; addressText: string; pincode?: string }>;
}

export default function CarePassPage() {
  const [enabled, setEnabled] = useState(true);
  const [plans, setPlans] = useState<CarePassPlan[]>([]);
  const [activePass, setActivePass] = useState<ActivePass | null>(null);
  const [msg, setMsg] = useState("");
  const [memberName, setMemberName] = useState("");
  const [memberRelation, setMemberRelation] = useState("Parents");
  const [memberAddress, setMemberAddress] = useState("");
  const [memberPincode, setMemberPincode] = useState("");

  async function load() {
    try {
      const res = await api().get<{ enabled: boolean; plans: CarePassPlan[] }>("/care-pass/plans");
      setEnabled(res.enabled);
      setPlans(res.plans ?? []);
    } catch {
      // ignore
    }
    try {
      const me = await api().get<{ enabled: boolean; activePass: ActivePass | null }>("/care-pass/me");
      setActivePass(me.activePass);
    } catch {
      // not signed in
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function subscribe(planId: string) {
    setMsg("");
    try {
      await api().post("/care-pass/subscribe", { planId });
      setMsg("👑 Family Care Pass activated! Priority SLA & extended warranty apply automatically.");
      await load();
    } catch (e) {
      setMsg((e as Error).message || "Please sign in first to activate Care Pass");
    }
  }

  async function addMember(e: FormEvent) {
    e.preventDefault();
    if (!activePass) return;
    const next = [
      ...(activePass.coveredMembers ?? []),
      {
        name: memberName.trim(),
        relation: memberRelation.trim(),
        addressText: memberAddress.trim(),
        ...(memberPincode.trim() ? { pincode: memberPincode.trim() } : {}),
      },
    ];
    try {
      await api().patch("/care-pass/members", { members: next });
      setMemberName("");
      setMemberAddress("");
      setMemberPincode("");
      setMsg("Hometown family profile saved!");
      await load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <section className="card" style={{ background: "linear-gradient(135deg, #fff5f1 0%, #ffffff 100%)" }}>
        <span className="pill pill-blue">👑 MYDISTRICT FAMILY CARE PASS</span>
        <h1 style={{ margin: "10px 0 6px", fontSize: 28 }}>Priority Home Care for Your Family &amp; Parents</h1>
        <p style={{ margin: 0, color: "var(--muted)", fontSize: 15 }}>
          Built for busy families and people booking trusted local technicians for parents back home.
        </p>
      </section>

      {msg && <div className="alert">{msg}</div>}

      {!enabled && (
        <div className="alert alert-err">Family Care Pass enrollment is currently paused by platform admin.</div>
      )}

      {activePass && (
        <section className="card" style={{ borderColor: "var(--success)", background: "var(--success-soft)", display: "grid", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <div>
              <strong style={{ fontSize: 18 }}>✅ Active: {activePass.planSnapshot?.name || "Family Care Pass"}</strong>
              <div style={{ fontSize: 13.5, color: "var(--ink-2)", marginTop: 2 }}>
                {activePass.planSnapshot?.prioritySlaMinutes ?? 15}-min Priority SLA ·{" "}
                {activePass.planSnapshot?.warrantyDays ?? 15}-day Warranty ·{" "}
                {activePass.freeInspectionsLeft} Free Inspection(s) left · Valid until{" "}
                {new Date(activePass.expiresAt).toLocaleDateString()}
              </div>
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
            <strong style={{ fontSize: 14.5 }}>👪 Saved Hometown Family Profiles</strong>
            {(activePass.coveredMembers ?? []).length > 0 && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                {(activePass.coveredMembers ?? []).map((m, idx) => (
                  <span key={idx} className="pill" style={{ background: "#fff", border: "1px solid var(--border)" }}>
                    {m.name} ({m.relation}) · {m.addressText}
                  </span>
                ))}
              </div>
            )}
            <form onSubmit={addMember} style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              <input className="input" style={{ flex: "1 1 150px" }} required placeholder="Parent / Family Name" value={memberName} onChange={(e) => setMemberName(e.target.value)} />
              <input className="input" style={{ width: 120 }} required placeholder="Relation" value={memberRelation} onChange={(e) => setMemberRelation(e.target.value)} />
              <input className="input" style={{ flex: "2 1 220px" }} required placeholder="Full Home Address" value={memberAddress} onChange={(e) => setMemberAddress(e.target.value)} />
              <input className="input" style={{ width: 110 }} placeholder="Pincode" value={memberPincode} onChange={(e) => setMemberPincode(e.target.value)} />
              <button type="submit" className="btn btn-sm">+ Save Profile</button>
            </form>
          </div>
        </section>
      )}

      <div className="grid-2">
        {plans.map((p) => (
          <section key={p.id} className="card" style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>{p.name}</h2>
              <strong style={{ fontSize: 24, color: "var(--primary)" }}>₹{p.price}</strong>
            </div>
            <p style={{ margin: 0, fontSize: 13.5, color: "var(--muted)" }}>{p.tagline}</p>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, color: "var(--ink-2)", display: "grid", gap: 4 }}>
              <li>⚡ {p.prioritySlaMinutes}-minute Priority Partner Matching</li>
              <li>🛡️ {p.warrantyDays}-day Extended Re-visit Warranty</li>
              <li>🔧 {p.freeInspections} Free Seasonal Inspection(s)</li>
              <li>{p.zeroConvenienceFee ? "✓ Zero Convenience Fee" : "Standard Fees"} · Valid {p.durationDays} days</li>
            </ul>
            <button type="button" className="btn" disabled={!enabled} onClick={() => void subscribe(p.id)}>
              Activate {p.name} · ₹{p.price}
            </button>
          </section>
        ))}
      </div>
    </div>
  );
}
