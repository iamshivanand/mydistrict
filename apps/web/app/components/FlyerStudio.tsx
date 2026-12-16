"use client";
import { useEffect, useState } from "react";
import { api } from "../../lib/api";

interface FlyerItem {
  name: string;
  price: string;
  note?: string;
}

interface FlyerRow {
  id: string;
  templateType: string;
  title: string;
  subtitle?: string | null;
  items: FlyerItem[];
  accentColor: string;
  whatsappText?: string | null;
  shareCount: number;
}

interface PlanRow {
  id: string;
  title: string;
  description?: string | null;
  cadence: string;
  price: number;
  mealType?: string | null;
}

export function FlyerStudio({
  providerId,
  displayName,
  districtName,
  skillCardNumber,
  initialSubServices,
}: {
  providerId: string;
  displayName: string;
  districtName: string;
  skillCardNumber?: string | null;
  initialSubServices?: Array<{ id?: string; name: string; price: number; unit: string }>;
}) {
  const [flyers, setFlyers] = useState<FlyerRow[]>([]);
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [msg, setMsg] = useState("");

  // Flyer form
  const [templateType, setTemplateType] = useState("TIFFIN_MENU");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [accentColor, setAccentColor] = useState("#1e3a8a");
  const [whatsappText, setWhatsappText] = useState("");
  const [items, setItems] = useState<FlyerItem[]>([
    { name: "Monthly Veg Tiffin (2 Meals)", price: "₹2800/mo", note: "4 Roti, Dal, Sabzi, Rice, Salad" },
    { name: "Single Home Thali", price: "₹120/meal", note: "Freshly cooked" },
  ]);

  // Subscription plan form
  const [planTitle, setPlanTitle] = useState("");
  const [planPrice, setPlanPrice] = useState("");
  const [planCadence, setPlanCadence] = useState("MONTHLY");
  const [planDesc, setPlanDesc] = useState("");

  // Sub-services & catalog suggestion
  const [subServices, setSubServices] = useState<Array<{ name: string; price: string; unit: string }>>(() =>
    initialSubServices && initialSubServices.length > 0
      ? initialSubServices.map((s) => ({ name: s.name, price: String(s.price), unit: s.unit }))
      : [{ name: "Extra Valve / Tap Replacement", price: "250", unit: "item" }]
  );

  useEffect(() => {
    if (initialSubServices && initialSubServices.length > 0) {
      setSubServices(initialSubServices.map((s) => ({ name: s.name, price: String(s.price), unit: s.unit })));
    }
  }, [initialSubServices]);
  const [sugCat, setSugCat] = useState("");
  const [sugSvc, setSugSvc] = useState("");
  const [sugPrice, setSugPrice] = useState("299");

  const cardCode = skillCardNumber || `MD-PRO-${providerId.slice(-6).toUpperCase()}`;

  async function loadAll() {
    try {
      const [fRes, pRes] = await Promise.all([
        api().get<{ flyers: FlyerRow[] }>("/flyers/mine"),
        api().get<{ plans: PlanRow[] }>(`/subscriptions/plans?providerId=${encodeURIComponent(providerId)}`),
      ]);
      setFlyers(fRes.flyers ?? []);
      setPlans(pRes.plans ?? []);
    } catch {
      // Ignore initial load errors if not yet onboarded
    }
  }

  useEffect(() => {
    loadAll();
  }, [providerId]);

  async function createFlyer(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      await api().post("/flyers", {
        templateType,
        title,
        subtitle,
        items: items.filter((i) => i.name.trim()),
        accentColor,
        whatsappText,
      });
      setTitle("");
      setSubtitle("");
      setWhatsappText("");
      setMsg("✓ Co-branded brochure/menu saved! Ready to share on WhatsApp.");
      loadAll();
    } catch (err) {
      setMsg(`Error: ${(err as Error).message}`);
    }
  }

  async function shareFlyerWhatsApp(flyerId: string) {
    try {
      const res = await api().post<{ whatsappUrl: string }>(`/flyers/${flyerId}/share`, {
        origin: typeof window !== "undefined" ? window.location.origin : "",
      });
      window.open(res.whatsappUrl, "_blank", "noopener,noreferrer");
      loadAll();
    } catch (err) {
      setMsg(`Error: ${(err as Error).message}`);
    }
  }

  async function broadcastFlyer(flyerId: string) {
    try {
      const res = await api().post<{ queuedSubscribers: number; whatsappUrl: string }>("/whatsapp/broadcast-menu", {
        flyerId,
        origin: typeof window !== "undefined" ? window.location.origin : "",
      });
      setMsg(`✓ Queued for ${res.queuedSubscribers} opted-in subscribers! Opening WhatsApp share…`);
      window.open(res.whatsappUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setMsg(`Error: ${(err as Error).message}`);
    }
  }

  function downloadFlyerPng(flyer: FlyerRow) {
    if (typeof document === "undefined") return;
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 1080, 1350);

    // Top Banner
    ctx.fillStyle = flyer.accentColor || "#1e3a8a";
    ctx.fillRect(0, 0, 1080, 280);

    ctx.fillStyle = "#93c5fd";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText(`${flyer.templateType.replace("_", " ")} • ${districtName.toUpperCase()}`, 64, 72);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 54px sans-serif";
    ctx.fillText(flyer.title.slice(0, 28), 64, 150);

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "28px sans-serif";
    ctx.fillText(`${displayName}${flyer.subtitle ? ` — ${flyer.subtitle.slice(0, 40)}` : ""}`, 64, 210);

    // Menu / Rate Card Items
    const list = Array.isArray(flyer.items) ? flyer.items : [];
    let y = 360;
    list.slice(0, 8).forEach((item) => {
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.roundRect(64, y - 42, 952, 86, 14);
      ctx.fill();

      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 30px sans-serif";
      ctx.fillText(item.name.slice(0, 36), 90, y);

      if (item.price) {
        ctx.fillStyle = flyer.accentColor || "#1e3a8a";
        ctx.font = "bold 30px sans-serif";
        ctx.fillText(item.price, 800, y);
      }
      if (item.note) {
        ctx.fillStyle = "#64748b";
        ctx.font = "20px sans-serif";
        ctx.fillText(item.note.slice(0, 62), 90, y + 28);
      }
      y += 102;
    });

    // Mandatory MyDistrict Co-Branded Footer
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 1140, 1080, 210);
    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 26px sans-serif";
    ctx.fillText("VERIFIED ON MYDISTRICT • SCAN / VISIT TO BOOK", 64, 1205);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 34px sans-serif";
    ctx.fillText(`Skill Card: ${cardCode}`, 64, 1258);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "24px monospace";
    const url = typeof window !== "undefined" ? `${window.location.origin}/card/${cardCode}` : `mydistrict.in/card/${cardCode}`;
    ctx.fillText(url, 64, 1304);

    const a = document.createElement("a");
    a.download = `mydistrict-flyer-${flyer.id.slice(-6)}.png`;
    a.href = canvas.toDataURL("image/png");
    a.click();
  }

  async function saveSubServices() {
    setMsg("");
    try {
      await api().put("/providers/me/sub-services", {
        items: subServices
          .filter((s) => s.name.trim())
          .map((s) => ({ name: s.name.trim(), price: Number(s.price) || 0, unit: s.unit || "item" })),
      });
      setMsg("✓ Sub-services & add-on rate card updated!");
    } catch (err) {
      setMsg(`Error: ${(err as Error).message}`);
    }
  }

  async function suggestCatalogService(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      await api().post("/catalog/suggestions", {
        categoryName: sugCat,
        serviceName: sugSvc,
        suggestedPrice: Number(sugPrice) || 299,
      });
      setSugCat("");
      setSugSvc("");
      setMsg("✓ Service suggestion sent to Admin for catalog approval!");
    } catch (err) {
      setMsg(`Error: ${(err as Error).message}`);
    }
  }

  async function createPlan(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      await api().post("/subscriptions/plans", {
        title: planTitle,
        price: Number(planPrice),
        cadence: planCadence,
        description: planDesc,
      });
      setPlanTitle("");
      setPlanPrice("");
      setPlanDesc("");
      setMsg("✓ Recurring subscription plan published!");
      loadAll();
    } catch (err) {
      setMsg(`Error: ${(err as Error).message}`);
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {msg && (
        <div className="card" style={{ background: msg.startsWith("Error") ? "#fef2f2" : "#f0fdf4", borderColor: "#cbd5e1" }}>
          {msg}
        </div>
      )}

      {/* Co-Branded Brochure & Tiffin Menu Studio */}
      <div className="card">
        <h2 style={{ marginTop: 0 }}>📢 Co-Branded Menu &amp; Pamphlet Studio</h2>
        <p style={{ color: "#475569", fontSize: 13.5, marginTop: 4 }}>
          Create custom menus, rate cards, or festival brochures. Every download &amp; WhatsApp share automatically includes your{" "}
          <strong>MyDistrict Verified Skill Card</strong> &amp; booking link so customers trust you and discover MyDistrict.
        </p>

        <form onSubmit={createFlyer} style={{ display: "grid", gap: 10, marginTop: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
            <select value={templateType} onChange={(e) => setTemplateType(e.target.value)}>
              <option value="TIFFIN_MENU">🍱 Tiffin &amp; Meal Menu</option>
              <option value="RATE_CARD">📋 Service Rate Card</option>
              <option value="FESTIVAL_OFFER">🎉 Festival / Special Offer</option>
              <option value="SHOP_PAMPHLET">🏪 Shop Pamphlet</option>
            </select>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Headline (e.g. Maa Annapurna Tiffin Menu)"
              required
            />
            <input
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Subtitle (e.g. Pure Veg Home Meals • Civil Lines)"
            />
            <input
              type="color"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              title="Brand accent color"
              style={{ height: 40, padding: 2 }}
            />
          </div>

          <div style={{ display: "grid", gap: 8 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: "#475569" }}>Menu / Service Items</div>
            {items.map((it, idx) => (
              <div key={idx} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 2fr auto", gap: 8 }}>
                <input
                  value={it.name}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...next[idx], name: e.target.value };
                    setItems(next);
                  }}
                  placeholder="Item / Service name"
                />
                <input
                  value={it.price}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...next[idx], price: e.target.value };
                    setItems(next);
                  }}
                  placeholder="₹ Price"
                />
                <input
                  value={it.note ?? ""}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...next[idx], note: e.target.value };
                    setItems(next);
                  }}
                  placeholder="Short note (optional)"
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setItems(items.filter((_, i) => i !== idx))}
                >
                  ✕
                </button>
              </div>
            ))}
            <div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setItems([...items, { name: "", price: "", note: "" }])}
              >
                + Add Item
              </button>
            </div>
          </div>

          <input
            value={whatsappText}
            onChange={(e) => setWhatsappText(e.target.value)}
            placeholder="Custom WhatsApp note (e.g. Morning delivery 8:30 AM, Evening 7:30 PM)"
          />

          <div>
            <button type="submit" className="btn btn-sm">
              Save Co-Branded Brochure
            </button>
          </div>
        </form>

        {flyers.length > 0 && (
          <div style={{ display: "grid", gap: 10, marginTop: 16 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>Your Saved Brochures &amp; Menus ({flyers.length})</h3>
            {flyers.map((f) => (
              <div key={f.id} style={{ border: "1px solid #e2e8f0", borderRadius: 10, padding: 12, display: "grid", gap: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <div>
                    <strong>{f.title}</strong>{" "}
                    <span className="pill pill-blue">{f.templateType}</span>
                    <span style={{ fontSize: 12, color: "#64748b", marginLeft: 8 }}>🔗 {f.shareCount} shares</span>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button type="button" className="btn btn-sm" style={{ background: "#16a34a", color: "#fff" }} onClick={() => shareFlyerWhatsApp(f.id)}>
                      💬 Share on WhatsApp
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => broadcastFlyer(f.id)}>
                      📣 Broadcast to Subscribers
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => downloadFlyerPng(f)}>
                      🖼️ Download PNG
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 12, color: "#475569", background: "#f8fafc", padding: "6px 10px", borderRadius: 6 }}>
                  Co-branded footer included: <strong>Verified on MyDistrict ({cardCode})</strong>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Recurring Subscription Plans (Tiffin / Daily Services) */}
      <div className="card">
        <h2 style={{ marginTop: 0 }}>🔁 Recurring Subscription Plans (Tiffin / Weekly / Monthly)</h2>
        <form onSubmit={createPlan} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
          <input value={planTitle} onChange={(e) => setPlanTitle(e.target.value)} placeholder="Plan Title (e.g. Monthly Veg Tiffin)" required />
          <input type="number" min={1} value={planPrice} onChange={(e) => setPlanPrice(e.target.value)} placeholder="Price (₹)" required />
          <select value={planCadence} onChange={(e) => setPlanCadence(e.target.value)}>
            <option value="DAILY">Daily</option>
            <option value="WEEKDAYS">Weekdays (Mon–Fri)</option>
            <option value="WEEKLY">Weekly</option>
            <option value="MONTHLY">Monthly</option>
          </select>
          <input value={planDesc} onChange={(e) => setPlanDesc(e.target.value)} placeholder="Details (e.g. 2 meals/day)" />
          <button type="submit" className="btn btn-sm">Publish Plan</button>
        </form>

        {plans.length > 0 && (
          <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
            {plans.map((p) => (
              <div key={p.id} style={{ display: "flex", justifyContent: "space-between", padding: "8px 12px", border: "1px solid #e2e8f0", borderRadius: 8 }}>
                <span>
                  <strong>{p.title}</strong> ({p.cadence}) — ₹{p.price}
                </span>
                <span className="pill pill-green">Active</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Custom Sub-Services & Add-on Rate Card */}
      <div className="card">
        <h2 style={{ marginTop: 0 }}>🔧 Sub-Services &amp; Add-On Rate Card</h2>
        <div style={{ display: "grid", gap: 8 }}>
          {subServices.map((s, idx) => (
            <div key={idx} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr auto", gap: 8 }}>
              <input
                value={s.name}
                onChange={(e) => {
                  const next = [...subServices];
                  next[idx] = { ...next[idx], name: e.target.value };
                  setSubServices(next);
                }}
                placeholder="Sub-service / Add-on name"
              />
              <input
                type="number"
                min={0}
                value={s.price}
                onChange={(e) => {
                  const next = [...subServices];
                  next[idx] = { ...next[idx], price: e.target.value };
                  setSubServices(next);
                }}
                placeholder="₹ Price"
              />
              <input
                value={s.unit}
                onChange={(e) => {
                  const next = [...subServices];
                  next[idx] = { ...next[idx], unit: e.target.value };
                  setSubServices(next);
                }}
                placeholder="Unit (item/hr)"
              />
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setSubServices(subServices.filter((_, i) => i !== idx))}>
                ✕
              </button>
            </div>
          ))}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setSubServices([...subServices, { name: "", price: "199", unit: "item" }])}>
              + Add Sub-Service
            </button>
            <button type="button" className="btn btn-sm" onClick={saveSubServices}>
              Save Rate Card
            </button>
          </div>
        </div>
      </div>

      {/* Suggest New Service to Admin */}
      <div className="card">
        <h2 style={{ marginTop: 0 }}>💡 Suggest a New Service to Admin</h2>
        <form onSubmit={suggestCatalogService} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
          <input value={sugCat} onChange={(e) => setSugCat(e.target.value)} placeholder="Category (e.g. Solar Repair)" required />
          <input value={sugSvc} onChange={(e) => setSugSvc(e.target.value)} placeholder="Service Name" required />
          <input type="number" min={0} value={sugPrice} onChange={(e) => setSugPrice(e.target.value)} placeholder="Suggested ₹" />
          <button type="submit" className="btn btn-sm">Submit Suggestion</button>
        </form>
      </div>
    </div>
  );
}
