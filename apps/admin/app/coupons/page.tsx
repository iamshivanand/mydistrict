"use client";
import { useEffect, useState } from "react";
import { adminApi } from "../../lib/api";
import AdminShell from "../AdminShell";

interface CouponRow {
  id: string;
  code: string;
  description?: string | null;
  discountPct: number;
  flatOff: number;
  minOrder: number;
  maxDiscount?: number | null;
  maxUses: number;
  usedCount: number;
  active: boolean;
  createdAt: string;
}

export default function CouponsPage() {
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [discountPct, setDiscountPct] = useState("15");
  const [flatOff, setFlatOff] = useState("0");
  const [minOrder, setMinOrder] = useState("199");
  const [maxDiscount, setMaxDiscount] = useState("150");
  const [maxUses, setMaxUses] = useState("500");

  async function load() {
    setLoading(true);
    try {
      const d = await adminApi().get<{ coupons: CouponRow[] }>("/coupons");
      setCoupons(d.coupons ?? []);
    } catch (e) {
      setMsg(String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function createCoupon(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setMsg("");
    try {
      await adminApi().post("/coupons", {
        code: code.trim().toUpperCase(),
        description: description.trim() || undefined,
        discountPct: Number(discountPct) || 0,
        flatOff: Number(flatOff) || 0,
        minOrder: Number(minOrder) || 0,
        maxDiscount: Number(maxDiscount) > 0 ? Number(maxDiscount) : undefined,
        maxUses: Number(maxUses) || 100,
      });
      setCode("");
      setDescription("");
      setMsg("✓ Coupon created.");
      await load();
    } catch (e) {
      setMsg(String(e));
    }
  }

  async function toggleActive(c: CouponRow) {
    try {
      await adminApi().patch(`/coupons/${c.id}`, { active: !c.active });
      setMsg(`✓ Coupon ${c.code} ${!c.active ? "activated" : "deactivated"}.`);
      await load();
    } catch (e) {
      setMsg(String(e));
    }
  }

  return (
    <AdminShell title="Coupons & Offers" breadcrumb="Promotions">
      {msg && <div className="msg msg-info">{msg}</div>}

      <form className="form-card section-gap" onSubmit={createCoupon}>
        <div className="form-title">🎁 Create Promo Coupon</div>
        <div className="form-row">
          <div className="form-col" style={{ maxWidth: 160 }}>
            <label className="form-label">Code *</label>
            <input
              required
              placeholder="DIWALI20"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
            />
          </div>
          <div className="form-col">
            <label className="form-label">Description</label>
            <input
              placeholder="20% off festive offer"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="form-col" style={{ maxWidth: 110 }}>
            <label className="form-label">% Off</label>
            <input type="number" min={0} max={90} value={discountPct} onChange={(e) => setDiscountPct(e.target.value)} />
          </div>
          <div className="form-col" style={{ maxWidth: 110 }}>
            <label className="form-label">Flat ₹ Off</label>
            <input type="number" min={0} value={flatOff} onChange={(e) => setFlatOff(e.target.value)} />
          </div>
          <div className="form-col" style={{ maxWidth: 110 }}>
            <label className="form-label">Min Order ₹</label>
            <input type="number" min={0} value={minOrder} onChange={(e) => setMinOrder(e.target.value)} />
          </div>
          <div className="form-col" style={{ maxWidth: 110 }}>
            <label className="form-label">Max Cap ₹</label>
            <input type="number" min={0} value={maxDiscount} onChange={(e) => setMaxDiscount(e.target.value)} />
          </div>
          <div className="form-col" style={{ maxWidth: 110 }}>
            <label className="form-label">Max Uses</label>
            <input type="number" min={1} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-primary" style={{ alignSelf: "flex-end" }}>
            + Create
          </button>
        </div>
      </form>

      <div className="table-card">
        <div className="table-header">
          <span className="table-title">All Coupons ({coupons.length})</span>
        </div>
        {loading ? (
          <div className="loading"><div className="spinner" /></div>
        ) : coupons.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">🎁</div>
            <div className="empty-state-text">No coupons yet.</div>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Discount</th>
                <th>Min Order</th>
                <th>Usage</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong style={{ fontFamily: "monospace" }}>{c.code}</strong>
                    {c.description && <div style={{ fontSize: 12, color: "var(--text-dim)" }}>{c.description}</div>}
                  </td>
                  <td>
                    {c.flatOff > 0 ? `₹${c.flatOff} flat` : `${c.discountPct}%`}
                    {c.maxDiscount ? ` (cap ₹${c.maxDiscount})` : ""}
                  </td>
                  <td>₹{c.minOrder}</td>
                  <td>{c.usedCount} / {c.maxUses}</td>
                  <td>
                    <span className={`badge ${c.active ? "badge-green" : "badge-gray"}`}>
                      {c.active ? "ACTIVE" : "INACTIVE"}
                    </span>
                  </td>
                  <td>
                    <button type="button" className="btn btn-ghost btn-xs" onClick={() => void toggleActive(c)}>
                      {c.active ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AdminShell>
  );
}
