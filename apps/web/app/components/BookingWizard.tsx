"use client";
import { useMemo, useState } from "react";
import { computeCartBundlePricing } from "@mydistrict/shared-types";
import { MapView } from "./MapView";
import { ServiceBookingCustomizer, type ServiceSpecs } from "./ServiceSpecificUI";
import { useWebLang } from "../../lib/i18n";

export interface WizardServiceItem {
  serviceId: string;
  price: number;
  durationMin?: number;
  service: {
    id: string;
    name: string;
    isCustom?: boolean;
    category?: { id: string; name: string; slug: string; uiConfig?: Record<string, unknown> | null } | null;
  };
}

export interface WizardSubServiceItem {
  id: string;
  name: string;
  price: number;
  unit: string;
  description?: string | null;
}

export interface WizardSlotItem {
  hour: number;
  label: string;
  iso: string;
  booked: boolean;
}

export interface WizardFormState {
  serviceId: string;
  scheduledAt: string;
  addressText: string;
  landmark: string;
  lat?: number;
  lng?: number;
  paymentMode: "ONLINE" | "OFFLINE";
  isUrgent: boolean;
  recipientName: string;
}

interface Props {
  services: WizardServiceItem[];
  subServices: WizardSubServiceItem[];
  selectedAddOnIds: string[];
  onToggleAddOn: (id: string) => void;
  cartQtyMap?: Record<string, number>;
  onSetCartQty?: (serviceId: string, qty: number) => void;
  comboDiscountPct?: number;
  form: WizardFormState;
  onChangeForm: (next: WizardFormState) => void;
  serviceDetails: ServiceSpecs;
  onChangeServiceDetails: (next: ServiceSpecs) => void;
  bookingPhotos: File[];
  onPhotosChange: (files: File[]) => void;
  savedMeasurements: Record<string, string | number> | null;
  dateStr: string;
  onChangeDateStr: (d: string) => void;
  slots: WizardSlotItem[];
  slotInfo: { available: boolean; onLeave: boolean; reason?: string };
  savedAddrs: { id: string; label: string; addressText: string }[];
  providerLat?: number;
  providerLng?: number;
  forFamily: boolean;
  onToggleForFamily: (next: boolean) => void;
  couponCode: string;
  onChangeCouponCode: (c: string) => void;
  onApplyCoupon: () => void;
  couponInfo: { code: string; discountAmount: number } | null;
  couponErr: string;
  walletBalance: number;
  useWallet: boolean;
  onToggleUseWallet: (next: boolean) => void;
  msg: string;
  onSubmit: (e: React.FormEvent) => void;
}

const STEPS = [
  { num: 1, label: "Service" },
  { num: 2, label: "Details" },
  { num: 3, label: "Time & Place" },
  { num: 4, label: "Confirm" },
] as const;

export function BookingWizard(props: Props) {
  const { ui } = useWebLang();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [addOnsOpen, setAddOnsOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [stepErr, setStepErr] = useState("");

  const steps = [
    { num: 1 as const, label: ui.stepService },
    { num: 2 as const, label: ui.stepSpecs },
    { num: 3 as const, label: ui.stepSlot },
    { num: 4 as const, label: ui.stepPay },
  ];

  const groupedServices = useMemo(() => {
    const map = new Map<string, { catName: string; items: WizardServiceItem[] }>();
    for (const s of props.services) {
      const catName = s.service.category?.name ?? "Services";
      if (!map.has(catName)) map.set(catName, { catName, items: [] });
      map.get(catName)!.items.push(s);
    }
    return Array.from(map.values());
  }, [props.services]);

  const chosen = props.services.find((s) => s.serviceId === props.form.serviceId);
  const addOnTotal = props.subServices
    .filter((sub) => props.selectedAddOnIds.includes(sub.id))
    .reduce((sum, sub) => sum + sub.price, 0);
  const cartEntries = useMemo(() => {
    const map = props.cartQtyMap ?? {};
    const list: Array<{ price: number; qty: number }> = [];
    for (const s of props.services) {
      const q = map[s.serviceId] ?? 0;
      if (q > 0) list.push({ price: s.price, qty: q });
    }
    if (list.length === 0 && chosen) {
      list.push({ price: chosen.price, qty: 1 });
    }
    return list;
  }, [props.cartQtyMap, props.services, chosen]);
  const bundle = useMemo(
    () => computeCartBundlePricing(cartEntries, props.comboDiscountPct ?? 10),
    [cartEntries, props.comboDiscountPct]
  );
  const basePrice = bundle.subtotal;
  const bundleDiscount = bundle.bundleDiscount;
  const chosenSinglePrice = chosen?.price ?? 0;
  const baseEstRaw = Number(String(props.serviceDetails.estimatedTotal ?? "").replace(/[^\d]/g, "")) || chosenSinglePrice;
  const customDelta = Math.max(0, baseEstRaw - chosenSinglePrice);
  const discount = props.couponInfo?.discountAmount ?? 0;
  const estTotal = Math.max(0, bundle.totalAfterBundle + customDelta + addOnTotal - discount);
  const selectedSlotLabel = props.slots.find((s) => s.iso === props.form.scheduledAt)?.label ?? "";

  function handleNext() {
    setStepErr("");
    if (step === 1 && !props.form.serviceId) {
      setStepErr("Please choose a service first.");
      return;
    }
    if (step === 3) {
      if (!props.slotInfo.available || !props.form.scheduledAt) {
        setStepErr("Please select an available date and time slot.");
        return;
      }
      if (!props.form.addressText.trim() || !props.form.landmark.trim()) {
        setStepErr("Please enter both your service address and nearest landmark.");
        return;
      }
    }
    if (step < 4) setStep((step + 1) as 1 | 2 | 3 | 4);
  }

  return (
    <div className="card" style={{ position: "sticky", top: 84, display: "grid", gap: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <h3 style={{ margin: 0 }}>Book a Service</h3>
        {chosen && <span className="pill pill-blue" style={{ fontSize: 12 }}>Est. ₹{estTotal}</span>}
      </div>

      {/* Connected 4-Stage Stepper */}
      <div style={{ display: "flex", alignItems: "center" }}>
        {steps.map((st, idx) => {
          const done = step > st.num;
          const active = step === st.num;
          return (
            <div key={st.num} style={{ flex: 1, display: "flex", alignItems: "center" }}>
              <button
                type="button"
                disabled={st.num > step}
                onClick={() => {
                  setStepErr("");
                  setStep(st.num);
                }}
                style={{
                  flex: 1,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 3,
                  background: "transparent",
                  border: "none",
                  padding: 0,
                  cursor: st.num <= step ? "pointer" : "default",
                }}
              >
                <span
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 11.5,
                    fontWeight: 800,
                    background: done ? "var(--success)" : active ? "var(--primary)" : "var(--border)",
                    color: done || active ? "#ffffff" : "var(--ink-2)",
                  }}
                >
                  {done ? "✓" : st.num}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: done ? "var(--success)" : active ? "var(--primary)" : "var(--muted)",
                  }}
                >
                  {st.label}
                </span>
              </button>
              {idx < steps.length - 1 && (
                <div
                  style={{
                    height: 2,
                    width: 18,
                    marginBottom: 14,
                    background: done ? "var(--success)" : "var(--border)",
                  }}
                />
              )}
            </div>
          );
        })}
      </div>

      <form
        onSubmit={(e) => {
          if (step !== 4) {
            e.preventDefault();
            return;
          }
          props.onSubmit(e);
        }}
        style={{ display: "grid", gap: 12 }}
      >
        {/* STAGE 1 */}
        {step === 1 && (
          <div style={{ display: "grid", gap: 10 }}>
            <label className="field-label" style={{ margin: 0 }}>1. Choose Service</label>
            <div style={{ display: "grid", gap: 8, maxHeight: 240, overflowY: "auto" }}>
              {groupedServices.map((grp) => (
                <div key={grp.catName} style={{ display: "grid", gap: 6 }}>
                  {groupedServices.length > 1 && (
                    <div style={{ fontSize: 11.5, fontWeight: 800, color: "var(--muted)" }}>{grp.catName}</div>
                  )}
                  {grp.items.map((s) => {
                    const qty = props.cartQtyMap?.[s.serviceId] ?? 0;
                    const active = props.form.serviceId === s.serviceId || qty > 0;
                    return (
                      <div
                        key={s.serviceId}
                        onClick={() => props.onChangeForm({ ...props.form, serviceId: s.serviceId })}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "10px 12px",
                          borderRadius: 10,
                          textAlign: "left",
                          cursor: "pointer",
                          border: active ? "1.5px solid var(--primary)" : "1px solid var(--border)",
                          background: active ? "var(--primary-soft)" : "#ffffff",
                          gap: 8,
                        }}
                      >
                        <div style={{ flex: 1 }}>
                          <div style={{ fontWeight: 700, fontSize: 13.5, color: active ? "var(--primary-dark)" : "var(--ink)" }}>
                            {active ? "● " : "○ "}{s.service.isCustom ? "✨ " : ""}{s.service.name}
                          </div>
                          <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 2 }}>
                            ⏱ ~{s.durationMin ?? 60} min · ₹{s.price}
                          </div>
                        </div>
                        {props.onSetCartQty ? (
                          <div style={{ display: "flex", alignItems: "center", gap: 6 }} onClick={(e) => e.stopPropagation()}>
                            {qty > 0 ? (
                              <>
                                <button type="button" className="btn btn-outline btn-sm" style={{ padding: "3px 8px" }} onClick={() => props.onSetCartQty!(s.serviceId, qty - 1)}>−</button>
                                <strong style={{ minWidth: 16, textAlign: "center", fontSize: 13 }}>{qty}</strong>
                                <button type="button" className="btn btn-sm" style={{ padding: "3px 8px" }} onClick={() => props.onSetCartQty!(s.serviceId, qty + 1)}>+</button>
                              </>
                            ) : (
                              <button type="button" className="btn btn-outline btn-sm" style={{ padding: "4px 10px" }} onClick={() => props.onSetCartQty!(s.serviceId, 1)}>
                                + Add
                              </button>
                            )}
                          </div>
                        ) : (
                          <strong style={{ color: active ? "var(--primary)" : "var(--ink)", fontSize: 14 }}>₹{s.price}</strong>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>

            {props.subServices.length > 0 && (
              <div style={{ borderRadius: 10, border: "1px solid var(--border)", background: "#f8fafc", overflow: "hidden" }}>
                <button
                  type="button"
                  onClick={() => setAddOnsOpen((v) => !v)}
                  style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 12px", background: "transparent", border: "none", cursor: "pointer", fontWeight: 700, fontSize: 12.5 }}
                >
                  <span>🧾 Optional Add-Ons ({props.subServices.length})</span>
                  <span style={{ color: "var(--primary)" }}>
                    {props.selectedAddOnIds.length > 0 ? `${props.selectedAddOnIds.length} added (+₹${addOnTotal}) · ` : ""}
                    {addOnsOpen ? "▲" : "▼"}
                  </span>
                </button>
                {addOnsOpen && (
                  <div style={{ padding: "0 10px 10px", display: "grid", gap: 6, borderTop: "1px solid var(--border)" }}>
                    {props.subServices.map((sub) => {
                      const checked = props.selectedAddOnIds.includes(sub.id);
                      return (
                        <label
                          key={sub.id}
                          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 10px", borderRadius: 8, background: checked ? "var(--primary-soft)" : "#ffffff", border: checked ? "1.5px solid var(--primary)" : "1px solid var(--border)", cursor: "pointer", fontSize: 12.5 }}
                        >
                          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <input type="checkbox" checked={checked} onChange={() => props.onToggleAddOn(sub.id)} />
                            <strong>{sub.name}</strong>
                          </span>
                          <strong style={{ color: "var(--primary)" }}>+₹{sub.price}</strong>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* STAGE 2 */}
        {step === 2 && chosen && (
          <div style={{ display: "grid", gap: 8 }}>
            <div style={{ fontSize: 12.5, color: "#64748b" }}>
              2. Customize job essentials below, or expand optional sections if needed.
            </div>
            <ServiceBookingCustomizer
              categorized
              categorySlug={chosen.service.category?.slug}
              categoryName={chosen.service.category?.name}
              categoryUiConfig={chosen.service.category?.uiConfig ?? null}
              serviceName={chosen.service.name}
              basePrice={chosen.price}
              value={props.serviceDetails}
              onChange={props.onChangeServiceDetails}
              photos={props.bookingPhotos}
              onPhotosChange={props.onPhotosChange}
              savedMeasurements={props.savedMeasurements}
            />
          </div>
        )}

        {/* STAGE 3 */}
        {step === 3 && (
          <div style={{ display: "grid", gap: 12 }}>
            <div style={{ padding: 10, borderRadius: 10, background: "#f8fafc", border: "1px solid var(--border)", display: "grid", gap: 8 }}>
              <strong style={{ fontSize: 13 }}>📅 Date &amp; Time Slot</strong>
              <input
                className="input"
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                value={props.dateStr}
                onChange={(e) => props.onChangeDateStr(e.target.value)}
                required
              />
              {!props.slotInfo.available ? (
                <div className="alert alert-err" style={{ marginTop: 2 }}>
                  {props.slotInfo.onLeave
                    ? `Provider is on leave on ${props.dateStr}${props.slotInfo.reason ? ` (${props.slotInfo.reason})` : ""}.`
                    : props.slotInfo.reason || "Provider is unavailable on this date."}
                </div>
              ) : (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {props.slots.map((s) => {
                    const selected = props.form.scheduledAt === s.iso;
                    return (
                      <button
                        key={s.hour}
                        type="button"
                        disabled={s.booked}
                        onClick={() => props.onChangeForm({ ...props.form, scheduledAt: s.iso })}
                        className={`btn btn-sm ${selected ? "" : "btn-outline"}`}
                        style={{ opacity: s.booked ? 0.4 : 1 }}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              )}
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={props.form.isUrgent}
                  onChange={(e) => props.onChangeForm({ ...props.form, isUrgent: e.target.checked })}
                />
                <span>🚨 Urgent / 2-Hour Express Dispatch</span>
              </label>
            </div>

            <div style={{ padding: 10, borderRadius: 10, background: "#f8fafc", border: "1px solid var(--border)", display: "grid", gap: 8 }}>
              <strong style={{ fontSize: 13 }}>📍 Address &amp; Landmark</strong>
              {props.savedAddrs.length > 0 && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {props.savedAddrs.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => props.onChangeForm({ ...props.form, addressText: a.addressText })}
                    >
                      📍 {a.label}
                    </button>
                  ))}
                </div>
              )}
              <input
                className="input"
                required
                placeholder="House no, street, mohalla *"
                value={props.form.addressText}
                onChange={(e) => props.onChangeForm({ ...props.form, addressText: e.target.value })}
              />
              <input
                className="input"
                required
                placeholder="Nearest Landmark (e.g. Near Hanuman Mandir) *"
                value={props.form.landmark}
                onChange={(e) => props.onChangeForm({ ...props.form, landmark: e.target.value })}
              />

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setMapOpen((v) => !v)}
                >
                  {mapOpen ? "Hide Map Pin" : props.form.lat ? "📍 Change Map Pin" : "📍 Pin Exact Location (Optional)"}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    if (typeof navigator !== "undefined" && navigator.geolocation) {
                      navigator.geolocation.getCurrentPosition(
                        (pos) =>
                          props.onChangeForm({
                            ...props.form,
                            lat: Number(pos.coords.latitude.toFixed(6)),
                            lng: Number(pos.coords.longitude.toFixed(6)),
                          }),
                        () => setStepErr("Could not read GPS location. Tap Pin Exact Location to drop a pin.")
                      );
                    }
                  }}
                >
                  🛰️ Use My GPS
                </button>
              </div>
              {mapOpen && (
                <MapView
                  height={160}
                  zoom={13}
                  center={
                    props.form.lat && props.form.lng
                      ? [props.form.lat, props.form.lng]
                      : props.providerLat && props.providerLng
                        ? [props.providerLat, props.providerLng]
                        : [28.367, 79.4304]
                  }
                  markers={props.form.lat && props.form.lng ? [{ id: "pin", lat: props.form.lat, lng: props.form.lng, title: "Booking Pin" }] : []}
                  onPickLocation={(lat, lng) => props.onChangeForm({ ...props.form, lat, lng })}
                />
              )}
              {props.form.lat && props.form.lng && (
                <div style={{ fontSize: 11.5, color: "#15803d" }}>
                  ✓ Pinned: {props.form.lat.toFixed(4)}, {props.form.lng.toFixed(4)}
                </div>
              )}

              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={props.forFamily}
                  onChange={(e) => props.onToggleForFamily(e.target.checked)}
                />
                <span>👪 Book for Parents / Family Member</span>
              </label>
              {props.forFamily && (
                <div style={{ display: "grid", gap: 6 }}>
                  <input
                    className="input"
                    placeholder="Family member name (e.g. Father / Mrs. Verma)"
                    value={props.form.recipientName}
                    onChange={(e) => props.onChangeForm({ ...props.form, recipientName: e.target.value })}
                  />
                  <div style={{ fontSize: 11.5, color: "#64748b" }}>
                    🔒 Phone numbers are kept private — updates &amp; chat stay inside MyDistrict.
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* STAGE 4 */}
        {step === 4 && (
          <div style={{ display: "grid", gap: 10 }}>
            <div style={{ padding: 12, borderRadius: 10, background: "#f8fafc", border: "1px solid var(--border)", fontSize: 13, display: "grid", gap: 4 }}>
              <div><strong>Service:</strong> {chosen?.service.name}</div>
              <div><strong>When:</strong> {props.dateStr}{selectedSlotLabel ? ` · ${selectedSlotLabel}` : ""}{props.form.isUrgent ? " (🚨 Urgent)" : ""}</div>
              <div><strong>Where:</strong> {props.form.addressText} ({props.form.landmark})</div>
              {props.forFamily && props.form.recipientName.trim() && (
                <div><strong>For:</strong> {props.form.recipientName.trim()}</div>
              )}
            </div>

            <div>
              <label className="field-label">Coupon Code (try WELCOME100)</label>
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  className="input"
                  placeholder="Enter coupon code"
                  value={props.couponCode}
                  onChange={(e) => props.onChangeCouponCode(e.target.value.toUpperCase())}
                />
                <button type="button" className="btn btn-outline btn-sm" onClick={props.onApplyCoupon}>
                  Apply
                </button>
              </div>
              {props.couponInfo && (
                <div style={{ fontSize: 12, color: "#15803d", fontWeight: 700, marginTop: 4 }}>
                  ✓ {props.couponInfo.code} applied (-₹{props.couponInfo.discountAmount})
                </div>
              )}
              {props.couponErr && <div style={{ fontSize: 12, color: "#dc2626", marginTop: 4 }}>{props.couponErr}</div>}
            </div>

            {props.walletBalance > 0 && (
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer" }}>
                <input type="checkbox" checked={props.useWallet} onChange={(e) => props.onToggleUseWallet(e.target.checked)} />
                <span>💰 Use Wallet Balance (₹{props.walletBalance} available, up to 50% off)</span>
              </label>
            )}

            <div>
              <label className="field-label">Payment Mode</label>
              <select
                className="select"
                value={props.form.paymentMode}
                onChange={(e) => props.onChangeForm({ ...props.form, paymentMode: e.target.value as "ONLINE" | "OFFLINE" })}
              >
                <option value="OFFLINE">Cash / UPI to provider</option>
                <option value="ONLINE">Pay online (Razorpay)</option>
              </select>
            </div>

            <div style={{ fontSize: 12, color: "#64748b", background: "#f8fafc", padding: "8px 10px", borderRadius: 8 }}>
              🛡️ Includes <strong>7-Day Workmanship Warranty</strong> &amp; pre-work estimate approval.<br />
              🔒 <strong>Privacy First:</strong> All conversations happen inside MyDistrict chat — phone numbers are never shared.
            </div>
          </div>
        )}

        {stepErr && <div className="alert alert-err">{stepErr}</div>}

        {chosen && (
          <div style={{ padding: "8px 10px", borderRadius: 10, background: "#f8fafc", border: "1px solid var(--border)", fontSize: 12 }}>
            <button
              type="button"
              onClick={() => setBreakdownOpen((v) => !v)}
              style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", background: "transparent", border: "none", padding: 0, cursor: "pointer", fontWeight: 700, color: "var(--ink-2)" }}
            >
              <span>🧾 {ui.priceBreakdown}: ₹{estTotal}</span>
              <span style={{ color: "var(--primary)" }}>{breakdownOpen ? "Hide ▲" : "Details ▼"}</span>
            </button>
            {breakdownOpen && (
              <div style={{ marginTop: 6, paddingTop: 6, borderTop: "1px solid var(--border)", display: "grid", gap: 3 }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}><span>{ui.baseService} ({bundle.totalQty})</span><strong>₹{basePrice}</strong></div>
                {bundleDiscount > 0 && <div style={{ display: "flex", justifyContent: "space-between", color: "var(--success)" }}><span>🎉 Multi-Service Combo ({bundle.comboDiscountPct}% OFF)</span><strong>-₹{bundleDiscount}</strong></div>}
                {customDelta > 0 && <div style={{ display: "flex", justifyContent: "space-between" }}><span>{ui.customizations}</span><strong>+₹{customDelta}</strong></div>}
                {addOnTotal > 0 && <div style={{ display: "flex", justifyContent: "space-between" }}><span>{ui.addOns}</span><strong>+₹{addOnTotal}</strong></div>}
                {discount > 0 && <div style={{ display: "flex", justifyContent: "space-between", color: "var(--success)" }}><span>{ui.couponDiscount}</span><strong>-₹{discount}</strong></div>}
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 800, color: "var(--primary)" }}><span>{ui.finalEstimate}</span><span>₹{estTotal}</span></div>
              </div>
            )}
          </div>
        )}

        <div style={{ display: "flex", gap: 8 }}>
          {step > 1 && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => {
                setStepErr("");
                setStep((step - 1) as 1 | 2 | 3 | 4);
              }}
            >
              {ui.backBtn}
            </button>
          )}
          {step < 4 ? (
            <button
              key="wizard-next"
              type="button"
              className="btn"
              style={{ flex: 1 }}
              onClick={(e) => {
                e.preventDefault();
                handleNext();
              }}
            >
              {ui.continueBtn} · Est. ₹{estTotal} →
            </button>
          ) : (
            <button key="wizard-submit" type="submit" className="btn" style={{ flex: 1 }} disabled={!props.slotInfo.available}>
              {ui.confirmBooking} · ₹{estTotal}
            </button>
          )}
        </div>
      </form>
      {props.msg && <div className="alert">{props.msg}</div>}
    </div>
  );
}
