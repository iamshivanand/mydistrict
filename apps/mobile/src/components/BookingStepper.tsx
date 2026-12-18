import { useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import type { ProviderServiceItem } from "../api";
import { ServiceCustomizer } from "./ServiceCustomizer";
import { useLang } from "../i18n";
import { COLORS } from "../theme";
import { computeCartBundlePricing } from "@mydistrict/shared-types";

interface SlotItem {
  hour: number;
  label: string;
  iso: string;
  booked: boolean;
}

interface SavedAddr {
  id: string;
  label: string;
  addressText: string;
}

interface Props {
  services: ProviderServiceItem[];
  serviceId: string;
  onSelectService: (id: string) => void;
  cartQtyMap?: Record<string, number>;
  onSetCartQty?: (serviceId: string, qty: number) => void;
  comboDiscountPct?: number;
  activeService?: ProviderServiceItem;
  serviceDetails: Record<string, unknown>;
  onChangeServiceDetails: (next: Record<string, unknown>) => void;
  selectedAddOns: Record<string, boolean>;
  onToggleAddOn: (name: string) => void;
  dates: Array<{ label: string; date: string }>;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  slots: SlotItem[];
  slotUnavailableReason: string | null;
  selectedSlotIso: string;
  onSelectSlot: (iso: string) => void;
  savedAddrs: SavedAddr[];
  addressText: string;
  onChangeAddressText: (text: string) => void;
  landmark: string;
  onChangeLandmark: (text: string) => void;
  pinLat: number | null;
  pinLng: number | null;
  onOpenLocationPicker: () => void;
  isUrgent: boolean;
  onToggleUrgent: () => void;
  forFamily: boolean;
  onToggleFamily: () => void;
  recipientName: string;
  onChangeRecipientName: (text: string) => void;
  paymentMode: "OFFLINE" | "ONLINE";
  onChangePaymentMode: (mode: "OFFLINE" | "ONLINE") => void;
  couponCode: string;
  onChangeCouponCode: (code: string) => void;
  onApplyCoupon: () => void;
  couponDiscount: number;
  couponMsg: string;
  finalEstimate: number;
  submitting: boolean;
  msg: string;
  onSubmit: () => void;
}

const STEPS = [
  { num: 1, label: "Service" },
  { num: 2, label: "Details" },
  { num: 3, label: "Time & Place" },
  { num: 4, label: "Confirm" },
] as const;

export function BookingStepper(props: Props) {
  const { t } = useLang();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [addOnsOpen, setAddOnsOpen] = useState(false);
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [stepErr, setStepErr] = useState("");

  const steps = [
    { num: 1 as const, label: t.stepService },
    { num: 2 as const, label: t.stepSpecs },
    { num: 3 as const, label: t.stepSlot },
    { num: 4 as const, label: t.stepPay },
  ];

  const basePrice = props.activeService?.price ?? 0;
  const cartEntries = useMemo(() => {
    const map = props.cartQtyMap ?? {};
    const list: Array<{ price: number; qty: number }> = [];
    for (const s of props.services) {
      const q = map[s.serviceId] ?? 0;
      if (q > 0) list.push({ price: s.price, qty: q });
    }
    if (list.length === 0 && props.activeService) {
      list.push({ price: props.activeService.price, qty: 1 });
    }
    return list;
  }, [props.cartQtyMap, props.services, props.activeService]);
  const bundle = useMemo(
    () => computeCartBundlePricing(cartEntries, props.comboDiscountPct ?? 10),
    [cartEntries, props.comboDiscountPct]
  );
  const estDetailsRaw = Number(String(props.serviceDetails.estimatedTotal ?? "").replace(/[^\d]/g, "")) || basePrice;
  const customDelta = Math.max(0, estDetailsRaw - basePrice);
  const addOnTotal = (props.activeService?.subServices ?? [])
    .filter((sub) => props.selectedAddOns[sub.name])
    .reduce((sum, sub) => sum + sub.price, 0);
  const displayTotal = Math.max(0, bundle.totalAfterBundle + customDelta + addOnTotal - props.couponDiscount);

  const groupedServices = useMemo(() => {
    const map = new Map<string, { title: string; items: ProviderServiceItem[] }>();
    for (const s of props.services) {
      const catName = s.service.category?.name ?? "Services";
      const key = s.service.category?.slug ?? catName;
      if (!map.has(key)) map.set(key, { title: `🛠️ ${catName}`, items: [] });
      map.get(key)!.items.push(s);
    }
    return Array.from(map.values());
  }, [props.services]);

  const addOnCount = Object.values(props.selectedAddOns).filter(Boolean).length;
  const subServices = props.activeService?.subServices ?? [];
  const selectedSlotLabel = props.slots.find((s) => s.iso === props.selectedSlotIso)?.label ?? "Slot selected";
  const selectedDateLabel = props.dates.find((d) => d.date === props.selectedDate)?.label ?? props.selectedDate;

  function goNext() {
    setStepErr("");
    if (step === 1 && !props.serviceId) {
      setStepErr("Please choose a service to continue.");
      return;
    }
    if (step === 3) {
      if (props.slotUnavailableReason || !props.selectedSlotIso) {
        setStepErr("Please choose an available time slot.");
        return;
      }
      if (!props.addressText.trim() || !props.landmark.trim()) {
        setStepErr("Please enter both your street address and nearest landmark.");
        return;
      }
    }
    if (step < 4) setStep((step + 1) as 1 | 2 | 3 | 4);
  }

  return (
    <View style={styles.card}>
      {/* Connected 4-Step Progress Bar */}
      <View style={styles.connectedBar}>
        {steps.map((st, idx) => {
          const done = step > st.num;
          const active = step === st.num;
          return (
            <View key={st.num} style={{ flex: 1, flexDirection: "row", alignItems: "center" }}>
              <TouchableOpacity
                disabled={st.num > step}
                onPress={() => {
                  setStepErr("");
                  setStep(st.num);
                }}
                style={{ alignItems: "center", flex: 1 }}
              >
                <View style={[styles.nodeCircle, active && styles.nodeActive, done && styles.nodeDone]}>
                  <Text style={[styles.nodeNum, (active || done) && { color: "#fff" }]}>
                    {done ? "✓" : st.num}
                  </Text>
                </View>
                <Text style={[styles.nodeLabel, active && { color: COLORS.primary }, done && { color: COLORS.success }]} numberOfLines={1}>
                  {st.label}
                </Text>
              </TouchableOpacity>
              {idx < steps.length - 1 && (
                <View style={[styles.connector, done && { backgroundColor: COLORS.success }]} />
              )}
            </View>
          );
        })}
      </View>

      {/* STAGE 1: Service & Optional Add-Ons */}
      {step === 1 && (
        <View style={styles.stageBox}>
          <Text style={styles.stageTitle}>1. Select Service</Text>
          {groupedServices.map((grp) => (
            <View key={grp.title} style={{ gap: 6 }}>
              {groupedServices.length > 1 && <Text style={styles.groupHeading}>{grp.title}</Text>}
              {grp.items.map((s) => {
                const qty = props.cartQtyMap?.[s.serviceId] ?? 0;
                const active = props.serviceId === s.serviceId || qty > 0;
                return (
                  <TouchableOpacity
                    key={s.serviceId}
                    style={[styles.option, active && styles.optionActive]}
                    onPress={() => props.onSelectService(s.serviceId)}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={[styles.optionText, active && styles.optionTextActive]}>
                        {active ? "● " : "○ "}{s.service.name}
                      </Text>
                      <Text style={{ fontSize: 11, color: COLORS.muted, marginTop: 2 }}>
                        ⏱ ~{s.durationMin ?? 60} min · ₹{s.price}
                      </Text>
                    </View>
                    {props.onSetCartQty ? (
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        {qty > 0 ? (
                          <>
                            <TouchableOpacity
                              style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1, borderColor: COLORS.border, backgroundColor: "#fff" }}
                              onPress={() => props.onSetCartQty!(s.serviceId, qty - 1)}
                            >
                              <Text style={{ fontWeight: "800" }}>−</Text>
                            </TouchableOpacity>
                            <Text style={{ fontWeight: "800", fontSize: 13 }}>{qty}</Text>
                            <TouchableOpacity
                              style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: COLORS.primary }}
                              onPress={() => props.onSetCartQty!(s.serviceId, qty + 1)}
                            >
                              <Text style={{ fontWeight: "800", color: "#fff" }}>+</Text>
                            </TouchableOpacity>
                          </>
                        ) : (
                          <TouchableOpacity
                            style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: COLORS.primary, backgroundColor: "#fff" }}
                            onPress={() => props.onSetCartQty!(s.serviceId, 1)}
                          >
                            <Text style={{ fontWeight: "700", fontSize: 12, color: COLORS.primary }}>+ Add</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    ) : (
                      <Text style={styles.priceText}>₹{s.price}</Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}

          {subServices.length > 0 && (
            <View style={styles.drawer}>
              <TouchableOpacity style={styles.drawerHeader} onPress={() => setAddOnsOpen((v) => !v)}>
                <Text style={styles.drawerTitle}>+ Optional Add-Ons ({subServices.length})</Text>
                <Text style={styles.drawerBadge}>
                  {addOnCount > 0 ? `${addOnCount} added · ` : ""}{addOnsOpen ? "▲" : "▼"}
                </Text>
              </TouchableOpacity>
              {addOnsOpen && (
                <View style={{ padding: 10, gap: 6, borderTopWidth: 1, borderTopColor: COLORS.border }}>
                  {subServices.map((sub) => {
                    const checked = Boolean(props.selectedAddOns[sub.name]);
                    return (
                      <TouchableOpacity
                        key={sub.name}
                        style={[styles.option, checked && styles.optionActive]}
                        onPress={() => props.onToggleAddOn(sub.name)}
                      >
                        <Text style={[styles.optionText, checked && styles.optionTextActive]}>
                          {checked ? "☑" : "☐"} {sub.name}
                        </Text>
                        <Text style={styles.priceText}>+₹{sub.price}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          )}
        </View>
      )}

      {/* STAGE 2: Categorized Service Customization */}
      {step === 2 && (
        <View style={styles.stageBox}>
          <Text style={styles.stageTitle}>2. Customize Job Details</Text>
          <Text style={styles.stageSub}>Adjust essentials below or open optional sections if needed.</Text>
          {props.activeService ? (
            <ServiceCustomizer
              categorized
              categorySlug={props.activeService.service.category?.slug}
              categoryName={props.activeService.service.category?.name}
              categoryUiConfig={props.activeService.service.category?.uiConfig ?? null}
              basePrice={props.activeService.price}
              values={props.serviceDetails}
              onChange={props.onChangeServiceDetails}
            />
          ) : (
            <Text style={styles.stageSub}>No extra options needed for this service.</Text>
          )}
        </View>
      )}

      {/* STAGE 3: When & Where */}
      {step === 3 && (
        <View style={styles.stageBox}>
          <Text style={styles.stageTitle}>3. When &amp; Where</Text>

          <View style={styles.subCard}>
            <Text style={styles.subHeading}>📅 Date &amp; Time</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {props.dates.map((d) => (
                <TouchableOpacity
                  key={d.date}
                  style={[styles.chip, props.selectedDate === d.date && styles.chipActive]}
                  onPress={() => props.onSelectDate(d.date)}
                >
                  <Text style={[styles.chipText, props.selectedDate === d.date && styles.chipTextActive]}>
                    {d.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {props.slotUnavailableReason ? (
              <Text style={styles.unavailableBox}>{props.slotUnavailableReason}</Text>
            ) : (
              <View style={styles.slotGrid}>
                {props.slots.map((s) => {
                  const active = props.selectedSlotIso === s.iso;
                  return (
                    <TouchableOpacity
                      key={s.hour}
                      disabled={s.booked}
                      onPress={() => props.onSelectSlot(s.iso)}
                      style={[styles.slotChip, active && styles.chipActive, s.booked && styles.slotDisabled]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{s.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <TouchableOpacity
              style={[styles.payChip, props.isUrgent && styles.payChipActive, { marginTop: 4 }]}
              onPress={props.onToggleUrgent}
            >
              <Text style={[styles.payText, props.isUrgent && styles.payTextActive]}>
                {props.isUrgent ? "✓ " : ""}🚨 Urgent 2-Hour Express Dispatch
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.subCard}>
            <Text style={styles.subHeading}>📍 Service Address &amp; Landmark</Text>
            <TouchableOpacity
              style={[styles.chip, { alignSelf: "flex-start", backgroundColor: COLORS.primarySoft, borderColor: COLORS.primaryBorder }]}
              onPress={props.onOpenLocationPicker}
            >
              <Text style={[styles.chipText, { color: COLORS.primary, fontWeight: "700" }]}>
                {props.pinLat != null && props.pinLng != null
                  ? `📍 Pinned (${props.pinLat.toFixed(4)}, ${props.pinLng.toFixed(4)}) · Change`
                  : "📍 Use Current GPS / Pin on Map"}
              </Text>
            </TouchableOpacity>

            {props.savedAddrs.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {props.savedAddrs.map((a) => (
                  <TouchableOpacity
                    key={a.id}
                    style={styles.chip}
                    onPress={() => props.onChangeAddressText(a.addressText)}
                  >
                    <Text style={styles.chipText}>📍 {a.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            <TextInput
              style={styles.input}
              value={props.addressText}
              onChangeText={props.onChangeAddressText}
              placeholder="House no, street, mohalla *"
              multiline
            />
            <TextInput
              style={styles.input}
              value={props.landmark}
              onChangeText={props.onChangeLandmark}
              placeholder="Nearest Landmark (e.g. Near Hanuman Mandir) *"
            />

            <TouchableOpacity
              style={[styles.payChip, props.forFamily && styles.payChipActive]}
              onPress={props.onToggleFamily}
            >
              <Text style={[styles.payText, props.forFamily && styles.payTextActive]}>
                {props.forFamily ? "✓ " : ""}👪 Book for Parents / Family Member
              </Text>
            </TouchableOpacity>

            {props.forFamily && (
              <View style={{ gap: 4 }}>
                <TextInput
                  style={styles.input}
                  value={props.recipientName}
                  onChangeText={props.onChangeRecipientName}
                  placeholder="Family member name"
                />
                <Text style={{ fontSize: 11.5, color: COLORS.muted }}>
                  🔒 Phone numbers stay private — all updates stay inside MyDistrict.
                </Text>
              </View>
            )}
          </View>
        </View>
      )}

      {/* STAGE 4: Review & Pay */}
      {step === 4 && (
        <View style={styles.stageBox}>
          <Text style={styles.stageTitle}>4. Review &amp; Confirm</Text>

          <View style={styles.summaryBox}>
            <Text style={styles.summaryRow}><Text style={styles.bold}>Service:</Text> {props.activeService?.service.name}</Text>
            <Text style={styles.summaryRow}><Text style={styles.bold}>Schedule:</Text> {selectedDateLabel} · {selectedSlotLabel}{props.isUrgent ? " (Urgent)" : ""}</Text>
            <Text style={styles.summaryRow}><Text style={styles.bold}>Address:</Text> {props.addressText}</Text>
            <Text style={styles.summaryRow}><Text style={styles.bold}>Landmark:</Text> {props.landmark}</Text>
            {props.forFamily && props.recipientName.trim() ? (
              <Text style={styles.summaryRow}><Text style={styles.bold}>For:</Text> {props.recipientName.trim()}</Text>
            ) : null}
            <Text style={{ fontSize: 11.5, color: COLORS.muted, marginTop: 4 }}>
              🛡️ 7-Day Warranty · 🔒 Platform Chat Only (No phone sharing)
            </Text>
          </View>

          <Text style={styles.subHeading}>Promo Coupon</Text>
          <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <TextInput
              style={[styles.input, { flex: 1, marginBottom: 0 }]}
              value={props.couponCode}
              onChangeText={props.onChangeCouponCode}
              placeholder="WELCOME100 / BAREILLY15"
            />
            <TouchableOpacity style={[styles.chip, styles.chipActive, { marginRight: 0 }]} onPress={props.onApplyCoupon}>
              <Text style={styles.chipTextActive}>Apply</Text>
            </TouchableOpacity>
          </View>
          {props.couponMsg ? (
            <Text style={{ fontSize: 12, color: props.couponMsg.startsWith("✓") ? "#15803d" : COLORS.danger }}>
              {props.couponMsg}
            </Text>
          ) : null}

          <Text style={styles.subHeading}>Payment Mode</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            {(["OFFLINE", "ONLINE"] as const).map((m) => (
              <TouchableOpacity
                key={m}
                style={[styles.payChip, { flex: 1 }, props.paymentMode === m && styles.payChipActive]}
                onPress={() => props.onChangePaymentMode(m)}
              >
                <Text style={[styles.payText, props.paymentMode === m && styles.payTextActive]}>
                  {m === "OFFLINE" ? "Cash / UPI" : "Pay Online"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {stepErr ? <Text style={styles.errText}>{stepErr}</Text> : null}
      {props.msg ? <Text style={styles.errText}>{props.msg}</Text> : null}

      {/* Tappable Price Breakdown */}
      <View style={styles.breakdownWrap}>
        <TouchableOpacity
          style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}
          onPress={() => setBreakdownOpen((v) => !v)}
        >
          <Text style={{ fontSize: 12, fontWeight: "700", color: COLORS.ink2 }}>
            🧾 {t.priceBreakdown}: ₹{displayTotal}
          </Text>
          <Text style={{ fontSize: 11.5, fontWeight: "700", color: COLORS.primary }}>
            {breakdownOpen ? "Hide ▲" : "Details ▼"}
          </Text>
        </TouchableOpacity>
        {breakdownOpen && (
          <View style={{ marginTop: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: COLORS.border, gap: 3 }}>
            <View style={styles.bRow}><Text style={styles.bLbl}>{t.baseService} ({bundle.totalQty})</Text><Text style={styles.bVal}>₹{bundle.subtotal}</Text></View>
            {bundle.bundleDiscount > 0 && <View style={styles.bRow}><Text style={[styles.bLbl, { color: COLORS.success }]}>🎉 Combo ({bundle.comboDiscountPct}% OFF)</Text><Text style={[styles.bVal, { color: COLORS.success }]}>-₹{bundle.bundleDiscount}</Text></View>}
            {customDelta > 0 && <View style={styles.bRow}><Text style={styles.bLbl}>{t.customizations}</Text><Text style={styles.bVal}>+₹{customDelta}</Text></View>}
            {addOnTotal > 0 && <View style={styles.bRow}><Text style={styles.bLbl}>{t.addOns}</Text><Text style={styles.bVal}>+₹{addOnTotal}</Text></View>}
            {props.couponDiscount > 0 && <View style={styles.bRow}><Text style={styles.bLbl}>{t.couponDiscount}</Text><Text style={[styles.bVal, { color: COLORS.success }]}>-₹{props.couponDiscount}</Text></View>}
            <View style={styles.bRow}><Text style={[styles.bLbl, { fontWeight: "800", color: COLORS.ink }]}>{t.finalEstimate}</Text><Text style={[styles.bVal, { fontWeight: "800", color: COLORS.primary }]}>₹{displayTotal}</Text></View>
          </View>
        )}
      </View>

      {/* Bottom Sticky Action Row */}
      <View style={styles.footerRow}>
        {step > 1 ? (
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => {
              setStepErr("");
              setStep((step - 1) as 1 | 2 | 3 | 4);
            }}
          >
            <Text style={styles.backBtnText}>{t.backBtn}</Text>
          </TouchableOpacity>
        ) : null}

        {step < 4 ? (
          <TouchableOpacity style={[styles.nextBtn, { flex: 1 }]} onPress={goNext}>
            <Text style={styles.nextBtnText}>{t.continueBtn} · Est. ₹{displayTotal} →</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.nextBtn, { flex: 1 }, Boolean(props.slotUnavailableReason) && { opacity: 0.5 }]}
            onPress={props.onSubmit}
            disabled={props.submitting || Boolean(props.slotUnavailableReason)}
          >
            {props.submitting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.nextBtnText}>{t.confirmBooking} · ₹{displayTotal}</Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
    gap: 12,
  },
  stepRow: { flexDirection: "row", gap: 6 },
  connectedBar: { flexDirection: "row", alignItems: "center", paddingBottom: 4 },
  nodeCircle: { width: 24, height: 24, borderRadius: 12, backgroundColor: COLORS.border, alignItems: "center", justifyContent: "center" },
  nodeActive: { backgroundColor: COLORS.primary },
  nodeDone: { backgroundColor: COLORS.success },
  nodeNum: { fontSize: 11.5, fontWeight: "800", color: COLORS.ink2 },
  nodeLabel: { fontSize: 11, fontWeight: "700", color: COLORS.muted, marginTop: 3 },
  connector: { height: 2, width: 14, backgroundColor: COLORS.border, marginBottom: 14 },
  breakdownWrap: { padding: 10, borderRadius: 10, backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.border },
  bRow: { flexDirection: "row", justifyContent: "space-between" },
  bLbl: { fontSize: 12, color: COLORS.ink2 },
  bVal: { fontSize: 12, fontWeight: "700", color: COLORS.ink },
  stepPill: {
    flex: 1,
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    alignItems: "center",
  },
  stepPillActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  stepPillDone: { borderColor: "#bbf7d0", backgroundColor: "#f0fdf4" },
  stepText: { fontSize: 11, fontWeight: "700", color: COLORS.muted },
  stepTextActive: { color: COLORS.primary },
  stageBox: { gap: 10 },
  stageTitle: { fontSize: 16, fontWeight: "800", color: COLORS.ink },
  stageSub: { fontSize: 12.5, color: COLORS.muted },
  groupHeading: { fontSize: 12, fontWeight: "800", color: COLORS.ink2, marginTop: 4 },
  option: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#fff",
  },
  optionActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  optionText: { color: COLORS.ink, fontSize: 13.5, fontWeight: "600", flex: 1, paddingRight: 8 },
  optionTextActive: { color: COLORS.primary, fontWeight: "700" },
  priceText: { fontSize: 13.5, fontWeight: "800", color: COLORS.ink },
  drawer: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    overflow: "hidden",
  },
  drawerHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 11,
  },
  drawerTitle: { fontSize: 13, fontWeight: "700", color: COLORS.ink },
  drawerBadge: { fontSize: 12, fontWeight: "700", color: COLORS.primary },
  subCard: {
    padding: 11,
    borderRadius: 12,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  subHeading: { fontSize: 13, fontWeight: "700", color: COLORS.ink },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
    backgroundColor: "#fff",
  },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 12.5, fontWeight: "600", color: COLORS.ink2 },
  chipTextActive: { color: "#fff" },
  slotGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  slotChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#fff",
  },
  slotDisabled: { opacity: 0.35 },
  unavailableBox: {
    backgroundColor: COLORS.dangerSoft,
    color: COLORS.danger,
    padding: 10,
    borderRadius: 10,
    fontSize: 12.5,
    fontWeight: "600",
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 10,
    backgroundColor: "#fff",
    fontSize: 13.5,
  },
  payChip: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#fff",
    alignItems: "center",
  },
  payChipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  payText: { color: COLORS.ink2, fontWeight: "600", fontSize: 13 },
  payTextActive: { color: COLORS.primary, fontWeight: "700" },
  summaryBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  summaryRow: { fontSize: 13, color: COLORS.ink2 },
  bold: { fontWeight: "700", color: COLORS.ink },
  errText: { color: COLORS.danger, fontSize: 12.5, fontWeight: "600" },
  footerRow: { flexDirection: "row", gap: 8, marginTop: 4 },
  backBtn: {
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    justifyContent: "center",
  },
  backBtnText: { fontWeight: "700", color: COLORS.ink2 },
  nextBtn: {
    backgroundColor: COLORS.primary,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  nextBtnText: { color: "#fff", fontWeight: "700", fontSize: 14.5 },
});
