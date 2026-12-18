"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, API_FILES, getStoredToken } from "../../lib/api";
import { SkillCard, type SkillCredentialItem } from "../components/SkillCard";
import { FlyerStudio } from "../components/FlyerStudio";
import { ServiceDetailsBadges } from "../components/ServiceSpecificUI";
import { ItemizedQuoteBuilder } from "../components/service-modules/ItemizedQuoteBuilder";
import { CompletionProofCard } from "../components/service-modules/CompletionProofCard";
import { resolveServiceBlueprint } from "@mydistrict/shared-types";
import { useInfiniteScroll } from "../../lib/useInfiniteScroll";
import { useRealtime } from "../../lib/useRealtime";
import { useWebLang } from "../../lib/i18n";
import { VoiceNoteRecorder } from "../components/VoiceNoteRecorder";
import { MaskedCallModal } from "../components/MaskedCallModal";

interface ProviderService {
  serviceId: string;
  price: number;
  active: boolean;
  service: {
    id: string;
    name: string;
    basePrice: number;
    unit?: string;
    isCustom?: boolean;
    category?: { id: string; name: string } | null;
  };
}

interface CatalogCategoryOption {
  id: string;
  name: string;
  icon?: string | null;
  services: { id: string; name: string; basePrice: number; unit?: string }[];
}

interface ProviderLeave {
  id: string;
  date: string;
  reason?: string | null;
}

interface StaffMember {
  id: string;
  userId?: string | null;
  name: string;
  phone?: string | null;
  roleTitle?: string | null;
  onLeave: boolean;
}

interface ProviderProfile {
  id: string;
  displayName: string;
  verificationStatus: string;
  rejectionReason?: string | null;
  avgRating?: number;
  isAvailable?: boolean;
  creditBalance?: number;
  reliabilityScore?: number;
  consecutiveMissedSla?: number;
  isEmergencyReady?: boolean;
  workStartHour?: number;
  workEndHour?: number;
  skillCardNumber?: string | null;
  skillTier?: string;
  skillHeadline?: string | null;
  experienceYears?: number;
  district?: { name: string };
  services: ProviderService[];
  leaves?: ProviderLeave[];
  credentials?: SkillCredentialItem[];
  staff?: StaffMember[];
  subServices?: Array<{ id: string; name: string; price: number; unit: string }>;
  coveredPincodes?: string[];
}

interface ProviderBooking {
  id: string;
  status: string;
  paymentMode: string;
  paymentStatus: string;
  priceQuoted: number;
  priceFinal?: number | null;
  priceNote?: string | null;
  isUrgent?: boolean;
  recipientName?: string | null;
  issuePhotoUrls?: string[];
  completionPhotoUrls?: string[];
  completionProof?: Record<string, unknown> | null;
  quoteApprovalStatus?: string;
  quoteProposedPrice?: number | null;
  warrantyClaimedAt?: string | null;
  warrantyIssue?: string | null;
  assignedStaffName?: string | null;
  providerCheckedInAt?: string | null;
  acceptDeadlineAt?: string | null;
  serviceDetails?: Record<string, unknown> | null;
  scheduledAt: string;
  addressText: string;
  landmark?: string | null;
  service: { name: string; category?: { id: string; name: string; slug: string; uiConfig?: Record<string, unknown> | null } | null };
  consumer?: { name?: string | null };
}

export default function ProviderDashboardPage() {
  const router = useRouter();
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [bookings, setBookings] = useState<ProviderBooking[]>([]);
  const [bookingsPage, setBookingsPage] = useState(1);
  const [bookingsHasMore, setBookingsHasMore] = useState(false);
  const [bookingsTotal, setBookingsTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [otpByBooking, setOtpByBooking] = useState<Record<string, string>>({});
  const [finalByBooking, setFinalByBooking] = useState<Record<string, string>>({});
  const [noteByBooking, setNoteByBooking] = useState<Record<string, string>>({});
  const [leaveDate, setLeaveDate] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [workStart, setWorkStart] = useState(9);
  const [workEnd, setWorkEnd] = useState(19);
  const [skillHeadline, setSkillHeadline] = useState("");
  const [experienceYears, setExperienceYears] = useState(0);
  const [credType, setCredType] = useState<"PRIOR_WORK" | "CERTIFICATE" | "DIPLOMA" | "DEGREE" | "LICENSE">("PRIOR_WORK");
  const [credTitle, setCredTitle] = useState("");
  const [credIssuer, setCredIssuer] = useState("");
  const [credYear, setCredYear] = useState("");
  const [credDesc, setCredDesc] = useState("");
  const [credFile, setCredFile] = useState<File | null>(null);
  const [staffName, setStaffName] = useState("");
  const [staffPhone, setStaffPhone] = useState("");
  const [staffRole, setStaffRole] = useState("");
  const [quotePriceByBooking, setQuotePriceByBooking] = useState<Record<string, string>>({});
  const [quoteNoteByBooking, setQuoteNoteByBooking] = useState<Record<string, string>>({});
  const [chatId, setChatId] = useState<string | null>(null);
  const [chatMsgs, setChatMsgs] = useState<{ id: string; senderRole: string; kind?: string; body: string; audioUrl?: string | null }[]>([]);
  const [callTarget, setCallTarget] = useState<{ bookingId: string; peerLabel: string } | null>(null);
  const [growthSettings, setGrowthSettings] = useState({ comboDiscountEnabled: true, comboDiscountPct: 10, acceptsGroupBookings: true, groupDiscountPct: 10 });
  const [growthCaps, setGrowthCaps] = useState({ maxComboDiscountPct: 20, maxGroupDiscountPct: 15 });
  const [demandHints, setDemandHints] = useState<Array<{ term: string; searches: number; zeroResults: number }>>([]);
  const [chatText, setChatText] = useState("");
  const [catalogCats, setCatalogCats] = useState<CatalogCategoryOption[]>([]);
  const [addSvcId, setAddSvcId] = useState("");
  const [addSvcPrice, setAddSvcPrice] = useState("299");
  const [customCatId, setCustomCatId] = useState("");
  const [customNewCat, setCustomNewCat] = useState("");
  const [customNewIcon, setCustomNewIcon] = useState("✨");
  const [customSvcName, setCustomSvcName] = useState("");
  const [customSvcPrice, setCustomSvcPrice] = useState("399");
  const [customSvcUnit, setCustomSvcUnit] = useState("visit");
  const [customSvcDesc, setCustomSvcDesc] = useState("");
  const [creatingCustom, setCreatingCustom] = useState(false);
  const [providerSubs, setProviderSubs] = useState<Array<{
    id: string;
    status: string;
    addressText: string;
    pausedUntil?: string | null;
    plan: { title: string; cadence: string; price: number };
    consumer?: { name?: string | null; phone: string };
  }>>([]);
  const [analytics, setAnalytics] = useState<{
    cardViews: number;
    cardShares: number;
    totalBookings: number;
    completedCount: number;
    conversionRatePct: number;
  } | null>(null);
  const [provReviews, setProvReviews] = useState<Array<{
    id: string;
    bookingId: string;
    rating: number;
    comment?: string | null;
    providerReply?: string | null;
    consumer?: { name?: string | null };
    booking?: { service?: { name: string } };
  }>>([]);
  const [replyDraft, setReplyDraft] = useState<Record<string, string>>({});
  const [coverageInput, setCoverageInput] = useState("");
  const [creditBalance, setCreditBalance] = useState<number>(500);
  const [creditLedger, setCreditLedger] = useState<Array<{ id: string; amount: number; type: string; note: string; createdAt: string }>>([]);
  const [showLedger, setShowLedger] = useState(false);
  const { ui } = useWebLang();
  const [partnerTab, setPartnerTab] = useState<"jobs" | "wallet" | "services" | "growth">("jobs");
  const [isTechnicianUser, setIsTechnicianUser] = useState(false);
  const [techBookings, setTechBookings] = useState<ProviderBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ text: string; kind: "ok" | "err" } | null>(null);

  async function loadAll() {
    setLoading(true);
    try {
      const [statusRes, bookingsRes, catRes, subRes, analyticsRes, creditsRes, meRes, techRes] = await Promise.all([
        api().get<{ profile: ProviderProfile | null }>("/providers/me/status"),
        api().get<{ bookings: ProviderBooking[]; pagination?: { page: number; hasMore: boolean; total: number } }>("/bookings/mine?as=provider&page=1&limit=15"),
        api().get<{ categories: CatalogCategoryOption[] }>("/catalog/categories?page=1&limit=100").catch(() => ({ categories: [] })),
        api().get<{ subscriptions: typeof providerSubs }>("/subscriptions/mine?as=provider").catch(() => ({ subscriptions: [] })),
        api().get<{ analytics: typeof analytics; reviews: typeof provReviews }>("/providers/me/analytics").catch(() => ({ analytics: null, reviews: [] })),
        api().get<{ creditBalance: number; ledger: typeof creditLedger }>("/providers/me/credits").catch(() => ({ creditBalance: 500, ledger: [] })),
        api().get<{ user?: { isTechnician?: boolean } }>("/auth/me").catch(() => ({ user: undefined })),
        api().get<{ bookings: ProviderBooking[] }>("/bookings/mine?as=technician&page=1&limit=15").catch(() => ({ bookings: [] })),
      ]);
      setProfile(statusRes.profile);
      setCreditBalance(creditsRes.creditBalance ?? statusRes.profile?.creditBalance ?? 500);
      setCreditLedger(creditsRes.ledger ?? []);
      setIsTechnicianUser(Boolean(meRes.user?.isTechnician));
      setTechBookings(techRes.bookings ?? []);
      setCatalogCats(catRes.categories ?? []);
      setProviderSubs(subRes.subscriptions ?? []);
      setAnalytics(analyticsRes.analytics ?? null);
      setProvReviews(analyticsRes.reviews ?? []);
      if (statusRes.profile?.coveredPincodes) {
        setCoverageInput(statusRes.profile.coveredPincodes.join(", "));
      }
      const rows = bookingsRes.bookings ?? [];
      setBookings(rows);
      setBookingsPage(bookingsRes.pagination?.page ?? 1);
      setBookingsHasMore(bookingsRes.pagination?.hasMore ?? false);
      setBookingsTotal(bookingsRes.pagination?.total ?? rows.length);
      if (statusRes.profile) {
        setWorkStart(statusRes.profile.workStartHour ?? 9);
        setWorkEnd(statusRes.profile.workEndHour ?? 19);
        setSkillHeadline(statusRes.profile.skillHeadline ?? "");
        setExperienceYears(statusRes.profile.experienceYears ?? 0);
      }
      const map: Record<string, string> = {};
      for (const s of statusRes.profile?.services ?? []) {
        map[s.serviceId] = String(s.price);
      }
      setPrices(map);
      const profAny = statusRes.profile as (ProviderProfile & {
        comboDiscountEnabled?: boolean;
        comboDiscountPct?: number;
        acceptsGroupBookings?: boolean;
        groupDiscountPct?: number;
      }) | null;
      if (profAny) {
        setGrowthSettings({
          comboDiscountEnabled: profAny.comboDiscountEnabled ?? true,
          comboDiscountPct: profAny.comboDiscountPct ?? 10,
          acceptsGroupBookings: profAny.acceptsGroupBookings ?? true,
          groupDiscountPct: profAny.groupDiscountPct ?? 10,
        });
      }
      api().get<{ config?: { maxComboDiscountPct?: number; maxGroupDiscountPct?: number } }>("/platform/public")
        .then((p) => {
          if (p.config) {
            setGrowthCaps({
              maxComboDiscountPct: p.config.maxComboDiscountPct ?? 20,
              maxGroupDiscountPct: p.config.maxGroupDiscountPct ?? 15,
            });
          }
        })
        .catch(() => {});
      api().get<{ hints: Array<{ term: string; searches: number; zeroResults: number }> }>("/providers/me/demand-hints")
        .then((h) => setDemandHints(h.hints ?? []))
        .catch(() => {});
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!getStoredToken()) {
      router.replace("/login?next=/provider-dashboard");
      return;
    }
    loadAll();
  }, [router]);

  useRealtime((type) => {
    if (type === "booking_update") {
      void loadAll();
    } else if (type === "chat_message" && chatId) {
      api().get<{ messages: typeof chatMsgs }>(`/bookings/${chatId}/messages`).then((r) => setChatMsgs(r.messages ?? [])).catch(() => {});
    }
  });

  const loadMoreJobs = useCallback(async () => {
    if (loadingMore || !bookingsHasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = bookingsPage + 1;
      const res = await api().get<{ bookings: ProviderBooking[]; pagination?: { page: number; hasMore: boolean; total: number } }>(
        `/bookings/mine?as=provider&page=${nextPage}&limit=15`
      );
      const nextRows = res.bookings ?? [];
      setBookings((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        return [...prev, ...nextRows.filter((x) => !seen.has(x.id))];
      });
      setBookingsPage(res.pagination?.page ?? nextPage);
      setBookingsHasMore(res.pagination?.hasMore ?? false);
      if (typeof res.pagination?.total === "number") setBookingsTotal(res.pagination.total);
    } catch (e) {
      setMsg({ text: String(e), kind: "err" });
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, bookingsHasMore, bookingsPage]);

  const jobsSentinelRef = useInfiniteScroll({
    hasMore: bookingsHasMore,
    loadingMore,
    onLoadMore: loadMoreJobs,
  });

  async function updateBooking(id: string, status: "CONFIRMED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED") {
    setMsg(null);
    try {
      const finalVal = finalByBooking[id]?.trim();
      await api().patch(`/bookings/${id}/status`, {
        status,
        ...(status === "COMPLETED"
          ? {
              otp: (otpByBooking[id] ?? "").trim(),
              ...(finalVal ? { priceFinal: Number(finalVal) } : {}),
              ...(noteByBooking[id]?.trim() ? { priceNote: noteByBooking[id].trim() } : {}),
            }
          : {}),
      });
      setMsg({ text: `Booking updated to ${status}.`, kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }


  async function saveSkillCard(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      await api().put("/providers/me/skill-card", {
        skillHeadline: skillHeadline.trim() || undefined,
        experienceYears: Number(experienceYears) || 0,
      });
      setMsg({ text: "Skill Card profile updated.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function submitCredential(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append("type", credType);
      fd.append("title", credTitle.trim());
      if (credIssuer.trim()) fd.append("issuer", credIssuer.trim());
      if (credYear.trim()) fd.append("year", credYear.trim());
      if (credDesc.trim()) fd.append("description", credDesc.trim());
      if (credFile) fd.append("document", credFile);
      await api().postForm("/providers/me/credentials", fd);
      setCredTitle("");
      setCredIssuer("");
      setCredYear("");
      setCredDesc("");
      setCredFile(null);
      setMsg({ text: "Credential submitted for admin verification.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function deleteCredential(id: string) {
    setMsg(null);
    try {
      await api().request(`/providers/me/credentials/${id}`, "DELETE");
      setMsg({ text: "Credential removed.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function toggleEmergency(nextVal: boolean) {
    setMsg(null);
    try {
      await api().put("/providers/me/availability", { isEmergencyReady: nextVal });
      setMsg({ text: nextVal ? "24×7 Emergency Ready enabled." : "Emergency Ready disabled.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function addStaff(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      await api().post("/providers/me/staff", {
        name: staffName.trim(),
        ...(staffPhone.trim() ? { phone: staffPhone.trim() } : {}),
        ...(staffRole.trim() ? { roleTitle: staffRole.trim() } : {}),
      });
      setStaffName("");
      setStaffPhone("");
      setStaffRole("");
      setMsg({ text: "Team member added.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function removeStaff(id: string) {
    try {
      await api().request(`/providers/me/staff/${id}`, "DELETE");
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function assignStaff(bookingId: string, staffId: string) {
    try {
      const selected = (profile?.staff ?? []).find((s) => s.id === staffId);
      await api().patch(`/bookings/${bookingId}/assign-staff`, {
        staffId: staffId || undefined,
        staffName: selected?.name ?? "",
      });
      setMsg({ text: selected ? `Assigned to ${selected.name}.` : "Staff unassigned.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function topUpCredits(amount: number) {
    setMsg(null);
    try {
      const res = await api().post<{ creditBalance: number }>("/providers/me/credits/topup", { amount });
      setCreditBalance(res.creditBalance);
      setMsg({ text: `✓ Added ₹${amount} to your credit wallet!`, kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function checkInOnMyWay(bookingId: string) {
    setMsg(null);
    try {
      await api().post(`/bookings/${bookingId}/check-in`, {});
      setMsg({ text: "✓ Checked in! Customer notified that you are on the way.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  function shareLiveLocation(bookingId: string) {
    if (!navigator.geolocation) {
      setMsg({ text: "Geolocation is not supported in this browser.", kind: "err" });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await api().patch(`/bookings/${bookingId}/location`, {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
          setMsg({ text: "Live location shared with customer.", kind: "ok" });
          loadAll();
        } catch (err) {
          setMsg({ text: (err as Error).message, kind: "err" });
        }
      },
      () => setMsg({ text: "Please allow location permission to share live GPS.", kind: "err" }),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function proposeQuote(bookingId: string) {
    const price = Number(quotePriceByBooking[bookingId]);
    if (!Number.isFinite(price) || price < 0) return;
    try {
      await api().post(`/bookings/${bookingId}/quote`, {
        price,
        note: quoteNoteByBooking[bookingId]?.trim(),
      });
      setMsg({ text: `Estimate ₹${price} sent to customer for approval.`, kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function openChat(bookingId: string) {
    if (chatId === bookingId) {
      setChatId(null);
      return;
    }
    setChatId(bookingId);
    const res = await api().get<{ messages: typeof chatMsgs }>(`/bookings/${bookingId}/messages`);
    setChatMsgs(res.messages ?? []);
  }

  async function sendChat(bookingId: string, overrideText?: string) {
    const body = (overrideText ?? chatText).trim();
    if (!body) return;
    await api().post(`/bookings/${bookingId}/messages`, { body });
    if (!overrideText) setChatText("");
    const res = await api().get<{ messages: typeof chatMsgs }>(`/bookings/${bookingId}/messages`);
    setChatMsgs(res.messages ?? []);
  }

  async function toggleAvailability(nextVal: boolean) {
    setMsg(null);
    try {
      await api().put("/providers/me/availability", {
        isAvailable: nextVal,
        workStartHour: workStart,
        workEndHour: workEnd,
      });
      setMsg({ text: nextVal ? "Bookings enabled." : "New bookings paused.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }


  async function saveHours(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      await api().put("/providers/me/availability", {
        workStartHour: workStart,
        workEndHour: workEnd,
      });
      setMsg({ text: "Working hours saved.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }


  async function addLeave(e: React.FormEvent) {
    e.preventDefault();
    if (!leaveDate) return;
    setMsg(null);
    try {
      await api().post("/providers/me/leaves", { date: leaveDate, reason: leaveReason });
      setLeaveDate("");
      setLeaveReason("");
      setMsg({ text: "Leave date added.", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }


  async function removeLeave(id: string) {
    try {
      await api().request(`/providers/me/leaves/${id}`, "DELETE");
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }


  async function savePricing(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setMsg(null);
    try {
      const items = profile.services.map((s) => ({
        serviceId: s.serviceId,
        price: Math.max(0, Number(prices[s.serviceId] ?? s.price)),
      }));
      await api().put("/providers/me/pricing", { items });
      setMsg({ text: "Service pricing updated!", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function addCatalogService(e: React.FormEvent) {
    e.preventDefault();
    if (!addSvcId) return;
    setMsg(null);
    try {
      await api().post("/providers/me/services", {
        serviceId: addSvcId,
        price: Math.max(0, Math.round(Number(addSvcPrice) || 0)),
      });
      setAddSvcId("");
      setMsg({ text: "Service added to your profile!", kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function toggleServiceActive(serviceId: string, price: number, nextActive: boolean) {
    setMsg(null);
    try {
      await api().put("/providers/me/pricing", {
        items: [{ serviceId, price, active: nextActive }],
      });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function createCustomService(e: React.FormEvent) {
    e.preventDefault();
    if (!customSvcName.trim()) return;
    if (!customCatId && !customNewCat.trim()) {
      setMsg({ text: "Select a category or enter a new category name.", kind: "err" });
      return;
    }
    setCreatingCustom(true);
    setMsg(null);
    try {
      const res = await api().post<{ service: { name: string } }>("/catalog/custom-service", {
        ...(customCatId && customCatId !== "__NEW__" ? { categoryId: customCatId } : {}),
        ...(customCatId === "__NEW__" || !customCatId
          ? { newCategoryName: customNewCat.trim(), newCategoryIcon: customNewIcon.trim() || "✨" }
          : {}),
        name: customSvcName.trim(),
        basePrice: Math.max(0, Math.round(Number(customSvcPrice) || 0)),
        unit: customSvcUnit.trim() || "visit",
        description: customSvcDesc.trim() || undefined,
      });
      setCustomSvcName("");
      setCustomSvcDesc("");
      setCustomNewCat("");
      setMsg({ text: `Custom service "${res.service.name}" created & listed on your profile!`, kind: "ok" });
      loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    } finally {
      setCreatingCustom(false);
    }
  }

  async function saveCoverage(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const list = coverageInput.split(/[,\s]+/).map((s) => s.trim()).filter((s) => /^\d{6}$/.test(s));
    try {
      const res = await api().put<{ coveredPincodes: string[] }>("/providers/me/coverage", { coveredPincodes: list });
      setCoverageInput(res.coveredPincodes.join(", "));
      setMsg({ text: `✓ Service coverage updated (${res.coveredPincodes.length} pincodes).`, kind: "ok" });
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }

  async function replyReview(bookingId: string) {
    const reply = (replyDraft[bookingId] ?? "").trim();
    if (reply.length < 2) return;
    setMsg(null);
    try {
      await api().post(`/bookings/${bookingId}/review/reply`, { reply });
      setReplyDraft((m) => ({ ...m, [bookingId]: "" }));
      setMsg({ text: "✓ Reply posted!", kind: "ok" });
      void loadAll();
    } catch (err) {
      setMsg({ text: (err as Error).message, kind: "err" });
    }
  }


  if (loading) return <div className="card">Loading Provider Hub…</div>;

  if (!profile && isTechnicianUser) {
    return (
      <div style={{ display: "grid", gap: 18 }}>
        <div className="card">
          <h1 style={{ margin: "0 0 6px", fontSize: 22 }}>🔧 Field Technician Assigned Jobs ({techBookings.length})</h1>
          <p style={{ margin: 0, color: "#64748b", fontSize: 13.5 }}>
            🔒 Customer phone numbers are private — use In-App Chat to coordinate arrival and enter the customer&apos;s 6-digit completion OTP after work.
          </p>
        </div>
        {msg && <div className={msg.kind === "ok" ? "alert alert-ok" : "alert"}>{msg.text}</div>}
        {techBookings.length === 0 ? (
          <div className="card" style={{ color: "#64748b" }}>No jobs assigned to your technician account yet.</div>
        ) : (
          techBookings.map((b) => (
            <div key={b.id} className="card" style={{ display: "grid", gap: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                <strong>#{b.id.slice(-6).toUpperCase()} · {b.service?.name} · ₹{b.priceFinal ?? b.priceQuoted}</strong>
                <span className="pill pill-blue">{b.status}</span>
              </div>
              <p style={{ margin: 0, fontSize: 13.5, color: "#475569" }}>
                Customer: {b.consumer?.name || "Customer"} · {new Date(b.scheduledAt).toLocaleString()}
              </p>
              <p style={{ margin: 0, fontSize: 13.5, color: "#64748b" }}>
                📍 {b.addressText}{b.landmark ? ` (Landmark: ${b.landmark})` : ""}
              </p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => openChat(b.id)}>💬 In-App Chat</button>
                {b.status === "CONFIRMED" && !b.providerCheckedInAt && (
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => checkInOnMyWay(b.id)}>🚗 On My Way</button>
                )}
                {b.providerCheckedInAt && <span className="pill pill-green">✓ On The Way</span>}
                {["CONFIRMED", "IN_PROGRESS"].includes(b.status) && (
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => shareLiveLocation(b.id)}>🛰️ Share GPS</button>
                )}
                {b.status === "CONFIRMED" && (
                  <button type="button" className="btn btn-sm" onClick={() => updateBooking(b.id, "IN_PROGRESS")}>Start Job</button>
                )}
                {b.status === "IN_PROGRESS" && (
                  <>
                    <input
                      className="input"
                      style={{ maxWidth: 150 }}
                      placeholder="Customer 6-digit OTP"
                      value={otpByBooking[b.id] ?? ""}
                      onChange={(e) => setOtpByBooking({ ...otpByBooking, [b.id]: e.target.value })}
                    />
                    <button type="button" className="btn btn-sm" onClick={() => updateBooking(b.id, "COMPLETED")}>Complete Job</button>
                  </>
                )}
              </div>
              {chatId === b.id && (
                <div style={{ paddingTop: 8, borderTop: "1px solid var(--border)", display: "grid", gap: 6 }}>
                  <div style={{ fontSize: 11.5, color: "#64748b" }}>🔒 Platform Chat Only — phone numbers are blocked.</div>
                  {chatMsgs.map((m) => (
                    <div key={m.id} style={{ padding: "6px 10px", borderRadius: 8, background: m.senderRole !== "CONSUMER" ? "var(--primary-soft)" : "#f1f5f9", fontSize: 13 }}>
                      <strong>{m.senderRole !== "CONSUMER" ? "You" : "Customer"}:</strong> {m.body}
                    </div>
                  ))}
                  <div style={{ display: "flex", gap: 8 }}>
                    <input className="input" placeholder="Message customer…" value={chatText} onChange={(e) => setChatText(e.target.value)} />
                    <button type="button" className="btn btn-sm" onClick={() => sendChat(b.id)}>Send</button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="card" style={{ maxWidth: 540, margin: "24px auto", textAlign: "center" }}>
        <h2>Not registered as a provider yet</h2>
        <p style={{ color: "#64748b", marginBottom: 18 }}>
          Submit your KYC documents and choose your services to start receiving local bookings.
        </p>
        <a href="/become-provider" className="btn">Complete Provider Onboarding →</a>
      </div>
    );
  }

  const completed = bookings.filter((b) => b.status === "COMPLETED");
  const totalEarnings = completed.reduce((s, b) => s + (b.priceFinal ?? b.priceQuoted), 0);
  const cashEarnings = completed
    .filter((b) => b.paymentStatus === "CASH_COLLECTED")
    .reduce((s, b) => s + (b.priceFinal ?? b.priceQuoted), 0);

  return (
    <div style={{ display: "grid", gap: 22 }}>
      <div className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <span className={`pill ${profile.verificationStatus === "APPROVED" ? "pill-green" : "pill-yellow"}`}>
              KYC: {profile.verificationStatus}
            </span>
            <span className="pill pill-green" title="Real-time SSE updates connected">
              🟢 Live
            </span>
          </div>
          <h1 style={{ margin: "8px 0 4px", fontSize: 24 }}>{profile.displayName}</h1>
          <p style={{ margin: 0, color: "#64748b", fontSize: 14 }}>
            {profile.district?.name ?? "District"} · Manage availability, leaves, jobs, and pricing
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className={`btn ${profile.isEmergencyReady ? "" : "btn-outline"}`}
            onClick={() => toggleEmergency(!profile.isEmergencyReady)}
          >
            {profile.isEmergencyReady ? "🚨 24×7 Urgent: ON" : "🚨 Enable 24×7 Urgent"}
          </button>
          <button
            type="button"
            className={`btn ${profile.isAvailable === false ? "" : "btn-outline"}`}
            onClick={() => toggleAvailability(profile.isAvailable === false)}
          >
            {profile.isAvailable === false ? "Resume New Bookings" : "Pause New Bookings"}
          </button>
          <a href="/become-provider" className="btn btn-outline">Update KYC</a>
        </div>
      </div>

      {/* 4-Tab Partner Switcher */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", padding: "6px", background: "#fff", borderRadius: 12, border: "1px solid var(--border)" }}>
        {([
          ["jobs", `📋 ${ui.tabJobs} (${bookingsTotal || bookings.length})`],
          ["wallet", `💳 Wallet & Earnings (₹${creditBalance})`],
          ["services", `🛠️ ${ui.tabServices}`],
          ["growth", `🪪 ${ui.tabGrowth}`],
        ] as const).map(([key, label]) => {
          const active = partnerTab === key;
          return (
            <button
              key={key}
              type="button"
              className={`btn btn-sm ${active ? "" : "btn-outline"}`}
              style={{ flex: "1 1 150px", borderColor: active ? "var(--primary)" : "var(--border)" }}
              onClick={() => setPartnerTab(key)}
            >
              {label}
            </button>
          );
        })}
      </div>

      {msg && (
        <div className={`alert ${msg.kind === "err" ? "alert-err" : "alert-ok"}`}>{msg.text}</div>
      )}

      {/* TAB: WALLET & EARNINGS */}
      {partnerTab === "wallet" && (
      <>
      {/* Earnings & Stats */}
      <section className="card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, background: creditBalance < 50 ? "#fef2f2" : "#f8fafc" }}>
        <div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <strong style={{ fontSize: 16 }}>💳 Provider Credit Wallet: ₹{creditBalance}</strong>
            <span className={`pill ${(profile.reliabilityScore ?? 100) >= 80 ? "pill-green" : "pill-amber"}`}>
              ⭐ Reliability: {profile.reliabilityScore ?? 100}%
            </span>
            {profile.isAvailable === false && (profile.consecutiveMissedSla ?? 0) >= 3 && (
              <span className="pill pill-red">⚠️ Auto-Paused (3 missed SLAs) — Click Resume New Bookings when ready</span>
            )}
            {creditBalance < 50 && (
              <span className="pill pill-red">Low balance — top up to accept new bookings</span>
            )}
          </div>
          <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 4 }}>
            Small refundable lead fee (10%, ₹20–₹150) is deducted only when you Accept a booking, and refunded if the customer cancels before work starts.
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn btn-sm" onClick={() => topUpCredits(500)}>+ Top Up ₹500</button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowLedger(!showLedger)}>
            {showLedger ? "Hide Ledger" : `Ledger (${creditLedger.length})`}
          </button>
        </div>
        {showLedger && creditLedger.length > 0 && (
          <div style={{ width: "100%", display: "grid", gap: 6, paddingTop: 8, borderTop: "1px solid var(--border)" }}>
            {creditLedger.slice(0, 8).map((entry) => (
              <div key={entry.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5 }}>
                <span>{entry.note}</span>
                <strong style={{ color: entry.amount >= 0 ? "#15803d" : "#b91c1c" }}>
                  {entry.amount >= 0 ? `+₹${entry.amount}` : `-₹${Math.abs(entry.amount)}`}
                </strong>
              </div>
            ))}
          </div>
        )}
      </section>
      <div className="grid-3">
        <div className="card">
          <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700 }}>NET PAYOUT (95%)</div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>
            ₹{Math.round(totalEarnings * 0.95).toLocaleString("en-IN")}
          </div>
          <div style={{ fontSize: 12.5, color: "#64748b" }}>
            Gross: ₹{totalEarnings} · Fee (5%): ₹{Math.round(totalEarnings * 0.05)}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700 }}>COMPLETED JOBS</div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>{completed.length}</div>
          <div style={{ fontSize: 12.5, color: "#64748b" }}>{bookingsTotal || bookings.length} total bookings</div>
        </div>
        <div className="card">
          <div style={{ fontSize: 12, color: "#64748b", fontWeight: 700 }}>AVERAGE RATING</div>
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4 }}>★ {(profile.avgRating ?? 0).toFixed(1)}</div>
          <div style={{ fontSize: 12.5, color: "#64748b" }}>{profile.isAvailable === false ? "Paused" : "Active & Visible"}</div>
        </div>
      </div>
      </>
      )}

      {partnerTab === "jobs" && (
      <>
      {/* Availability & Leave / Time-Off */}
      <section className="card">
        <h2 style={{ margin: "0 0 12px", fontSize: 18 }}>Working Hours & Leave / Time-Off</h2>
        <form onSubmit={saveHours} style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 18 }}>
          <div>
            <label className="field-label">Start Hour (0-22)</label>
            <input className="input" type="number" min={0} max={22} style={{ width: 110 }} value={workStart} onChange={(e) => setWorkStart(Number(e.target.value))} />
          </div>
          <div>
            <label className="field-label">End Hour (1-23)</label>
            <input className="input" type="number" min={1} max={23} style={{ width: 110 }} value={workEnd} onChange={(e) => setWorkEnd(Number(e.target.value))} />
          </div>
          <button type="submit" className="btn btn-outline btn-sm">Save Hours</button>
        </form>

        <form onSubmit={addLeave} style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 12 }}>
          <div>
            <label className="field-label">Mark Leave Date</label>
            <input className="input" type="date" min={new Date().toISOString().slice(0, 10)} value={leaveDate} onChange={(e) => setLeaveDate(e.target.value)} required />
          </div>
          <div style={{ flex: 1, minWidth: 180 }}>
            <label className="field-label">Reason (optional)</label>
            <input className="input" placeholder="e.g. Family function / Out of town" value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-sm">+ Apply Leave</button>
        </form>

        {(profile.leaves ?? []).length > 0 && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {(profile.leaves ?? []).map((l) => (
              <span key={l.id} className="pill pill-yellow" style={{ gap: 8 }}>
                {l.date}{l.reason ? ` · ${l.reason}` : ""}
                <button
                  type="button"
                  onClick={() => removeLeave(l.id)}
                  style={{ border: "none", background: "transparent", cursor: "pointer", fontWeight: 800, color: "#92400e" }}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Incoming Jobs */}
      <section className="card">
        <h2 style={{ margin: "0 0 14px", fontSize: 18 }}>
          Incoming & Active Jobs ({bookingsTotal || bookings.length})
        </h2>
        {bookings.length === 0 ? (
          <p style={{ color: "#64748b", margin: 0 }}>No bookings assigned yet.</p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {bookings.map((b) => (
              <div key={b.id} style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
                  <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                    <strong>#{b.id.slice(-6).toUpperCase()} · {b.service?.name} · ₹{b.priceFinal ?? b.priceQuoted}</strong>
                    {b.isUrgent && <span className="pill pill-red" style={{ fontSize: 11 }}>🚨 Urgent</span>}
                    {b.status === "REQUESTED" && b.acceptDeadlineAt && (
                      <span className="pill pill-amber" style={{ fontSize: 11 }}>
                        ⏱ Respond by {new Date(b.acceptDeadlineAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    )}
                    {b.recipientName && (
                      <span className="pill pill-blue" style={{ fontSize: 11 }}>
                        👪 For: {b.recipientName}
                      </span>
                    )}
                    {b.providerCheckedInAt && (
                      <span className="pill pill-green" style={{ fontSize: 11 }}>🚗 Checked In (On The Way)</span>
                    )}
                    {b.warrantyClaimedAt && (
                      <span className="pill pill-amber" style={{ fontSize: 11 }}>🛡️ Warranty Re-visit</span>
                    )}
                  </div>
                  <span className="pill pill-blue">{b.status} · {b.paymentMode} ({b.paymentStatus})</span>
                </div>
                <p style={{ margin: "6px 0", fontSize: 13.5, color: "#475569" }}>
                  Customer: {b.consumer?.name || "Customer"} · Scheduled: {new Date(b.scheduledAt).toLocaleString()}
                </p>
                <p style={{ margin: "0 0 10px", fontSize: 13.5, color: "#64748b" }}>
                  Address: {b.addressText}{b.landmark ? ` (Landmark: ${b.landmark})` : ""}
                </p>
                <ServiceDetailsBadges details={b.serviceDetails} />
                {b.warrantyIssue && (
                  <div className="alert" style={{ marginBottom: 10 }}>🛡️ Warranty Issue: {b.warrantyIssue}</div>
                )}
                {(b.issuePhotoUrls ?? []).length > 0 && (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                    {(b.issuePhotoUrls ?? []).map((u, idx) => (
                      <a key={idx} href={`${API_FILES}${u}`} target="_blank" rel="noopener noreferrer">
                        <img src={`${API_FILES}${u}`} alt="Issue" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 8 }} />
                      </a>
                    ))}
                  </div>
                )}

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => openChat(b.id)}>
                    💬 Chat / Ping
                  </button>
                  {["CONFIRMED", "IN_PROGRESS"].includes(b.status) && (
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => shareLiveLocation(b.id)}>
                      🛰️ Share Live Location
                    </button>
                  )}
                  {(profile.staff ?? []).length > 0 && (
                    <select
                      className="select"
                      style={{ width: 170 }}
                      value={(profile.staff ?? []).find((st) => st.name === b.assignedStaffName)?.id ?? ""}
                      onChange={(e) => assignStaff(b.id, e.target.value)}
                    >
                      <option value="">Assign Technician…</option>
                      {(profile.staff ?? []).map((st) => (
                        <option key={st.id} value={st.id}>{st.name}{st.userId ? " 📱" : ""}</option>
                      ))}
                    </select>
                  )}
                  {["CONFIRMED", "IN_PROGRESS"].includes(b.status) && (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setCallTarget({ bookingId: b.id, peerLabel: b.consumer?.name || "Customer" })}
                    >
                      📞 Safe Call
                    </button>
                  )}
                  {b.status === "CONFIRMED" && !b.providerCheckedInAt && (
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => checkInOnMyWay(b.id)}>
                      🚗 On My Way
                    </button>
                  )}
                  {b.status === "REQUESTED" && (
                    <>
                      <button type="button" className="btn btn-sm" onClick={() => updateBooking(b.id, "CONFIRMED")}>Accept Booking</button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => updateBooking(b.id, "CANCELLED")}>Decline</button>
                    </>
                  )}
                  {b.status === "CONFIRMED" && (
                    <button type="button" className="btn btn-sm" onClick={() => updateBooking(b.id, "IN_PROGRESS")}>Start Job</button>
                  )}
                  {b.status === "IN_PROGRESS" && (
                    <>
                      <input
                        className="input"
                        style={{ maxWidth: 150 }}
                        placeholder="Customer 6-digit OTP"
                        value={otpByBooking[b.id] ?? ""}
                        onChange={(e) => setOtpByBooking({ ...otpByBooking, [b.id]: e.target.value })}
                      />
                      <input
                        className="input"
                        type="number"
                        style={{ maxWidth: 130 }}
                        placeholder={`Final ₹ (${b.priceQuoted})`}
                        value={finalByBooking[b.id] ?? ""}
                        onChange={(e) => setFinalByBooking({ ...finalByBooking, [b.id]: e.target.value })}
                      />
                      <input
                        className="input"
                        style={{ maxWidth: 200 }}
                        placeholder="Billing note (optional)"
                        value={noteByBooking[b.id] ?? ""}
                        onChange={(e) => setNoteByBooking({ ...noteByBooking, [b.id]: e.target.value })}
                      />
                      <button type="button" className="btn btn-sm" onClick={() => updateBooking(b.id, "COMPLETED")}>
                        Complete Job
                      </button>
                    </>
                  )}
                </div>

                {["CONFIRMED", "IN_PROGRESS"].includes(b.status) && (() => {
                  const bp = resolveServiceBlueprint(
                    b.service?.category?.slug,
                    b.service?.category?.name,
                    b.service?.category?.uiConfig ?? null
                  );
                  return (
                    <div style={{ display: "grid", gap: 10, marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--border)" }}>
                      {bp.modules.itemizedQuote && (
                        <ItemizedQuoteBuilder
                          bookingId={b.id}
                          partsPresets={bp.partsRates}
                          baseQuoted={b.priceQuoted}
                          onSubmitted={() => {
                            setMsg({ text: "✓ Itemized quote sent to customer!", kind: "ok" });
                            void loadAll();
                          }}
                        />
                      )}
                      {b.status === "IN_PROGRESS" && bp.modules.completionProof && (
                        <CompletionProofCard
                          mode="provider"
                          bookingId={b.id}
                          sopReadings={bp.sopReadings}
                          existingPhotos={b.completionPhotoUrls ?? []}
                          existingProof={b.completionProof ?? null}
                          required={bp.modules.requireCompletionProof}
                          onSaved={() => void loadAll()}
                        />
                      )}
                    </div>
                  );
                })()}

                {chatId === b.id && (
                  <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--border)", display: "grid", gap: 8 }}>
                    <div style={{ fontSize: 11.5, color: "#475569" }}>
                      🔒 <strong>Platform Chat Only:</strong> Sharing phone numbers or WhatsApp links is blocked.
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => sendChat(b.id, "On my way (15 mins)")}>
                        🚗 On my way
                      </button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => sendChat(b.id, "Reached your gate")}>
                        📍 Reached gate
                      </button>
                    </div>
                    <div style={{ maxHeight: 140, overflowY: "auto", display: "grid", gap: 6 }}>
                      {chatMsgs.map((m) => (
                        <div key={m.id} style={{ padding: "6px 10px", borderRadius: 8, background: m.senderRole === "PROVIDER" ? "var(--primary-soft)" : "#f1f5f9", fontSize: 13 }}>
                          <strong>{m.senderRole === "PROVIDER" ? "You" : "Customer"}:</strong> {m.body}
                          {m.kind === "VOICE" && m.audioUrl && (
                            <audio controls src={`${API_FILES}${m.audioUrl}`} style={{ display: "block", width: "100%", height: 32, marginTop: 6 }} />
                          )}
                        </div>
                      ))}
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                      <input className="input" style={{ flex: 1, minWidth: 160 }} placeholder="Message customer…" value={chatText} onChange={(e) => setChatText(e.target.value)} />
                      <VoiceNoteRecorder
                        bookingId={b.id}
                        onUploaded={async () => {
                          const r = await api().get<{ messages: typeof chatMsgs }>(`/bookings/${b.id}/messages`);
                          setChatMsgs(r.messages ?? []);
                        }}
                        onError={(e) => setMsg({ text: e, kind: "err" })}
                      />
                      <button type="button" className="btn btn-sm" onClick={() => sendChat(b.id)}>Send</button>
                    </div>
                  </div>
                )}
              </div>
            ))}
            {(bookingsHasMore || loadingMore) && (
              <div ref={jobsSentinelRef} style={{ textAlign: "center", padding: "12px 0", color: "#64748b", fontSize: 13 }}>
                {loadingMore ? "Loading more jobs…" : ""}
              </div>
            )}
          </div>
        )}
      </section>
      </>
      )}

      {partnerTab === "services" && (
      <>
      {/* Agency / Team Staff */}
      <section className="card">
        <h2 style={{ margin: "0 0 12px", fontSize: 18 }}>Agency &amp; Team Technicians ({profile.staff?.length ?? 0})</h2>
        <form onSubmit={addStaff} style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
          <input className="input" style={{ flex: 1, minWidth: 160 }} required placeholder="Technician name" value={staffName} onChange={(e) => setStaffName(e.target.value)} />
          <input className="input" style={{ width: 150 }} placeholder="Phone (optional)" value={staffPhone} onChange={(e) => setStaffPhone(e.target.value)} />
          <input className="input" style={{ width: 160 }} placeholder="Role (e.g. AC Tech)" value={staffRole} onChange={(e) => setStaffRole(e.target.value)} />
          <button type="submit" className="btn btn-sm">+ Add Staff</button>
        </form>
        {(profile.staff ?? []).length > 0 && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {(profile.staff ?? []).map((st) => (
              <span key={st.id} className="pill pill-blue" style={{ gap: 8 }}>
                👤 {st.name}{st.roleTitle ? ` (${st.roleTitle})` : ""}{st.userId ? " · 📱 Sub-Account Active" : ""}
                <button
                  type="button"
                  onClick={() => removeStaff(st.id)}
                  style={{ border: "none", background: "transparent", cursor: "pointer", fontWeight: 800 }}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Pricing & Custom Service Creator */}
      <section className="card" style={{ display: "grid", gap: 18 }}>
        <div>
          <h2 style={{ margin: "0 0 6px", fontSize: 18 }}>My Services, Pricing &amp; Custom Service Creator</h2>
          <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>
            Update your rates, add catalog services, or create your own service if it isn&apos;t listed yet.
          </p>
        </div>

        <form onSubmit={savePricing} style={{ display: "grid", gap: 10, maxWidth: 640 }}>
          {profile.services.map((s) => (
            <div key={s.serviceId} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "8px 10px", borderRadius: 10, border: "1px solid var(--border)" }}>
              <div>
                <span style={{ fontWeight: 600 }}>{s.service.name}</span>
                {s.service.isCustom && (
                  <span className="pill pill-blue" style={{ marginLeft: 6, fontSize: 10.5 }}>✨ Custom</span>
                )}
                {s.service.category?.name && (
                  <div style={{ fontSize: 11.5, color: "#64748b" }}>{s.service.category.name}</div>
                )}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span>₹</span>
                <input
                  className="input"
                  type="number"
                  min={0}
                  style={{ width: 110 }}
                  value={prices[s.serviceId] ?? String(s.price)}
                  onChange={(e) => setPrices({ ...prices, [s.serviceId]: e.target.value })}
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => toggleServiceActive(s.serviceId, Number(prices[s.serviceId] ?? s.price), !s.active)}
                >
                  {s.active ? "Pause" : "Resume"}
                </button>
              </div>
            </div>
          ))}
          <button type="submit" className="btn" style={{ width: "fit-content" }}>Save Pricing</button>
        </form>

        {/* Add existing catalog service */}
        <form onSubmit={addCatalogService} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", paddingTop: 14, borderTop: "1px solid var(--border)" }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <label className="field-label">Add Another Listed Service</label>
            <select
              className="select"
              value={addSvcId}
              onChange={(e) => {
                const sid = e.target.value;
                setAddSvcId(sid);
                const found = catalogCats.flatMap((c) => c.services).find((x) => x.id === sid);
                if (found) setAddSvcPrice(String(found.basePrice));
              }}
            >
              <option value="">Choose service from catalog…</option>
              {catalogCats.map((cat) => (
                <optgroup key={cat.id} label={`${cat.icon ?? ""} ${cat.name}`}>
                  {cat.services.map((sv) => (
                    <option key={sv.id} value={sv.id}>{sv.name} (Std ₹{sv.basePrice})</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div style={{ width: 120 }}>
            <label className="field-label">Your Price ₹</label>
            <input className="input" type="number" min={0} value={addSvcPrice} onChange={(e) => setAddSvcPrice(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-outline btn-sm" disabled={!addSvcId}>+ Add Service</button>
        </form>

        {/* Create own custom service */}
        <form onSubmit={createCustomService} style={{ display: "grid", gap: 10, padding: 14, borderRadius: 12, background: "#f8fafc", border: "1px solid var(--border)" }}>
          <div style={{ fontWeight: 800, fontSize: 14 }}>✨ Create Your Own Service (If Not Listed)</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
            <select className="select" value={customCatId} onChange={(e) => setCustomCatId(e.target.value)}>
              <option value="">Select category…</option>
              {catalogCats.map((c) => (
                <option key={c.id} value={c.id}>{c.icon ?? ""} {c.name}</option>
              ))}
              <option value="__NEW__">+ Create New Category</option>
            </select>
            {(customCatId === "__NEW__" || !customCatId) && (
              <div style={{ display: "flex", gap: 6 }}>
                <input
                  className="input"
                  placeholder="New category name"
                  value={customNewCat}
                  onChange={(e) => setCustomNewCat(e.target.value)}
                />
                <input
                  className="input"
                  style={{ width: 64 }}
                  value={customNewIcon}
                  onChange={(e) => setCustomNewIcon(e.target.value)}
                  title="Category icon"
                />
              </div>
            )}
            <input
              className="input"
              placeholder="Custom service name *"
              value={customSvcName}
              onChange={(e) => setCustomSvcName(e.target.value)}
              required
            />
            <input
              className="input"
              type="number"
              min={0}
              placeholder="Price ₹"
              value={customSvcPrice}
              onChange={(e) => setCustomSvcPrice(e.target.value)}
              required
            />
            <select className="select" value={customSvcUnit} onChange={(e) => setCustomSvcUnit(e.target.value)}>
              <option value="visit">per visit</option>
              <option value="hour">per hour</option>
              <option value="session">per session</option>
              <option value="day">per day</option>
              <option value="month">per month</option>
              <option value="trip">per trip</option>
              <option value="item">per item</option>
            </select>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <input
              className="input"
              style={{ flex: 1, minWidth: 200 }}
              placeholder="Short description (optional)"
              value={customSvcDesc}
              onChange={(e) => setCustomSvcDesc(e.target.value)}
            />
            <button type="submit" className="btn btn-sm" disabled={creatingCustom}>
              {creatingCustom ? "Creating…" : "+ Create & List Service"}
            </button>
          </div>
        </form>
      </section>
      </>
      )}

      {partnerTab === "growth" && (
      <>
      {/* Digital Skill Card & Credentials */}
      <section className="card" style={{ display: "grid", gap: 16 }}>
        <div>
          <h2 style={{ margin: "0 0 6px", fontSize: 18 }}>My Verified Skill Card</h2>
          <p style={{ margin: 0, fontSize: 13.5, color: "#64748b" }}>
            Upgrade your card tier by adding prior work photos or verified diplomas/certificates.
          </p>
        </div>

        <SkillCard provider={profile} showShare={profile.verificationStatus === "APPROVED"} />

        <form onSubmit={saveSkillCard} style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <label className="field-label">Skill Headline</label>
            <input
              className="input"
              placeholder="e.g. Certified Split AC & Inverter Technician"
              value={skillHeadline}
              onChange={(e) => setSkillHeadline(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">Years of Experience</label>
            <input
              className="input"
              type="number"
              min={0}
              max={60}
              style={{ width: 130 }}
              value={experienceYears}
              onChange={(e) => setExperienceYears(Number(e.target.value))}
            />
          </div>
          <button type="submit" className="btn btn-outline btn-sm">Update Card Info</button>
        </form>

        <form onSubmit={submitCredential} style={{ borderTop: "1px solid var(--border)", paddingTop: 14, display: "grid", gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>Add Prior Work, Diploma or Certificate</h3>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <select className="select" style={{ width: 170 }} value={credType} onChange={(e) => setCredType(e.target.value as never)}>
              <option value="PRIOR_WORK">Prior Work Sample</option>
              <option value="CERTIFICATE">Certificate</option>
              <option value="DIPLOMA">Diploma / ITI</option>
              <option value="DEGREE">Degree</option>
              <option value="LICENSE">Trade License</option>
            </select>
            <input
              className="input"
              style={{ flex: 1, minWidth: 200 }}
              required
              placeholder="Title (e.g. ITI Electrician / Daikin AC Install)"
              value={credTitle}
              onChange={(e) => setCredTitle(e.target.value)}
            />
            <input
              className="input"
              style={{ width: 180 }}
              placeholder="Issuer / Client (optional)"
              value={credIssuer}
              onChange={(e) => setCredIssuer(e.target.value)}
            />
            <input
              className="input"
              type="number"
              style={{ width: 100 }}
              placeholder="Year"
              value={credYear}
              onChange={(e) => setCredYear(e.target.value)}
            />
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <input
              className="input"
              style={{ flex: 1, minWidth: 220 }}
              placeholder="Short description of work or credential (optional)"
              value={credDesc}
              onChange={(e) => setCredDesc(e.target.value)}
            />
            <input
              type="file"
              accept="image/*,application/pdf"
              onChange={(e) => setCredFile(e.target.files?.[0] ?? null)}
            />
            <button type="submit" className="btn btn-sm">+ Submit for Verification</button>
          </div>
        </form>

        {(profile.credentials ?? []).length > 0 && (
          <div style={{ display: "grid", gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>Submitted Credentials ({profile.credentials?.length})</h3>
            {(profile.credentials ?? []).map((c) => (
              <div
                key={c.id}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 10,
                  padding: "10px 12px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <strong>{c.title}</strong>{" "}
                  <span className="pill pill-blue" style={{ fontSize: 11 }}>{c.type.replace("_", " ")}</span>{" "}
                  <span className={`pill ${c.status === "APPROVED" ? "pill-green" : c.status === "REJECTED" ? "pill-red" : "pill-yellow"}`} style={{ fontSize: 11 }}>
                    {c.status}
                  </span>
                  {(c.issuer || c.year) && (
                    <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 2 }}>
                      {[c.issuer, c.year].filter(Boolean).join(" · ")}
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  {c.documentUrl && (
                    <a href={`${API_FILES}${c.documentUrl}`} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                      View Proof
                    </a>
                  )}
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => deleteCredential(c.id)}>
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {profile.verificationStatus === "APPROVED" && (
        <FlyerStudio
          providerId={profile.id}
          displayName={profile.displayName}
          districtName={profile.district?.name ?? "Bareilly"}
          skillCardNumber={profile.skillCardNumber}
          initialSubServices={profile.subServices}
        />
      )}

      {/* Active Subscribers & Delivery Roster */}
      <section className="card" style={{ display: "grid", gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>
          🔁 Active Subscribers &amp; Daily Roster ({providerSubs.filter((s) => s.status === "ACTIVE").length} Active)
        </h2>
        {providerSubs.length === 0 ? (
          <p style={{ margin: 0, color: "#64748b", fontSize: 13.5 }}>No subscribers yet. Publish a recurring plan above!</p>
        ) : (
          <div style={{ display: "grid", gap: 8 }}>
            {providerSubs.map((sub) => (
              <div key={sub.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, padding: "10px 12px", borderRadius: 10, border: "1px solid var(--border)" }}>
                <div>
                  <strong>{sub.consumer?.name || "Customer"}</strong> — {sub.plan.title} ({sub.plan.cadence})
                  <div style={{ fontSize: 12.5, color: "#64748b" }}>📍 {sub.addressText}</div>
                </div>
                <span className={`pill ${sub.status === "ACTIVE" ? "pill-green" : sub.status === "PAUSED" ? "pill-amber" : "pill-red"}`}>
                  {sub.status}{sub.pausedUntil ? ` until ${new Date(sub.pausedUntil).toLocaleDateString()}` : ""}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Analytics & Pincode Coverage */}
      <section className="card" style={{ display: "grid", gap: 14 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>📈 Profile Analytics &amp; Pincode Coverage</h2>
        {analytics && (
          <div className="grid-3">
            <div style={{ padding: 12, borderRadius: 10, background: "#f8fafc", border: "1px solid var(--border)" }}>
              <div style={{ fontSize: 11.5, color: "#64748b", fontWeight: 700 }}>SKILL CARD VIEWS</div>
              <div style={{ fontSize: 22, fontWeight: 800 }}>{analytics.cardViews}</div>
            </div>
            <div style={{ padding: 12, borderRadius: 10, background: "#f8fafc", border: "1px solid var(--border)" }}>
              <div style={{ fontSize: 11.5, color: "#64748b", fontWeight: 700 }}>CARD SHARES</div>
              <div style={{ fontSize: 22, fontWeight: 800 }}>{analytics.cardShares}</div>
            </div>
            <div style={{ padding: 12, borderRadius: 10, background: "#f8fafc", border: "1px solid var(--border)" }}>
              <div style={{ fontSize: 11.5, color: "#64748b", fontWeight: 700 }}>CONVERSION RATE</div>
              <div style={{ fontSize: 22, fontWeight: 800 }}>{analytics.conversionRatePct}%</div>
            </div>
          </div>
        )}
        <form onSubmit={saveCoverage} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <label className="field-label">Covered Pincodes (comma-separated 6-digit codes)</label>
            <input
              className="input"
              placeholder="e.g. 243001, 243005, 243122"
              value={coverageInput}
              onChange={(e) => setCoverageInput(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-outline btn-sm">Save Coverage</button>
        </form>
      </section>

      {/* Bounded Combo & Group Discount Settings + Local Demand Hints */}
      <section className="card" style={{ display: "grid", gap: 14 }}>
        <div>
          <h2 style={{ margin: "0 0 4px", fontSize: 18 }}>🎯 Combo &amp; Mohalla Group Offers</h2>
          <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>
            Attract multi-service &amp; neighborhood bookings within Super Admin limits (Max Combo {growthCaps.maxComboDiscountPct}%, Max Group {growthCaps.maxGroupDiscountPct}%).
          </p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
          <label style={{ display: "grid", gap: 6, padding: 10, border: "1px solid var(--border)", borderRadius: 10 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 13.5 }}>
              <input
                type="checkbox"
                checked={growthSettings.comboDiscountEnabled}
                onChange={(e) => setGrowthSettings({ ...growthSettings, comboDiscountEnabled: e.target.checked })}
              />
              Multi-Service Combo Off (%)
            </span>
            <input
              className="input"
              type="number"
              min={0}
              max={growthCaps.maxComboDiscountPct}
              value={growthSettings.comboDiscountPct}
              onChange={(e) => setGrowthSettings({ ...growthSettings, comboDiscountPct: Math.min(growthCaps.maxComboDiscountPct, Math.max(0, Number(e.target.value))) })}
            />
          </label>
          <label style={{ display: "grid", gap: 6, padding: 10, border: "1px solid var(--border)", borderRadius: 10 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 13.5 }}>
              <input
                type="checkbox"
                checked={growthSettings.acceptsGroupBookings}
                onChange={(e) => setGrowthSettings({ ...growthSettings, acceptsGroupBookings: e.target.checked })}
              />
              Accept Mohalla Group Pools (%)
            </span>
            <input
              className="input"
              type="number"
              min={0}
              max={growthCaps.maxGroupDiscountPct}
              value={growthSettings.groupDiscountPct}
              onChange={(e) => setGrowthSettings({ ...growthSettings, groupDiscountPct: Math.min(growthCaps.maxGroupDiscountPct, Math.max(0, Number(e.target.value))) })}
            />
          </label>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          style={{ width: "fit-content" }}
          onClick={async () => {
            try {
              await api().patch("/providers/me/growth-settings", growthSettings);
              setMsg({ text: "Combo & Group offer settings saved!", kind: "ok" });
            } catch (e) {
              setMsg({ text: (e as Error).message, kind: "err" });
            }
          }}
        >
          Save Offer Settings
        </button>

        {demandHints.length > 0 && (
          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
            <strong style={{ fontSize: 14 }}>🔥 Local Search Demand Hints in Your District</strong>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
              {demandHints.map((h) => (
                <span key={h.term} className="pill pill-amber">
                  &ldquo;{h.term}&rdquo; · {h.searches} searches ({h.zeroResults} unmet)
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Customer Reviews & Reply */}
      {provReviews.length > 0 && (
        <section className="card" style={{ display: "grid", gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>⭐ Customer Reviews &amp; Replies ({provReviews.length})</h2>
          {provReviews.map((rv) => (
            <div key={rv.id} style={{ padding: 12, borderRadius: 10, border: "1px solid var(--border)", display: "grid", gap: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong>{rv.consumer?.name || "Customer"} · {rv.booking?.service?.name}</strong>
                <span className="pill pill-amber">★ {rv.rating}</span>
              </div>
              {rv.comment && <p style={{ margin: 0, fontSize: 13.5, color: "#334155" }}>{rv.comment}</p>}
              {rv.providerReply ? (
                <div style={{ fontSize: 12.5, background: "#f0fdf4", padding: "6px 10px", borderRadius: 8, color: "#15803d" }}>
                  <strong>Your Reply:</strong> {rv.providerReply}
                </div>
              ) : (
                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    className="input"
                    placeholder="Write a polite reply..."
                    value={replyDraft[rv.bookingId] ?? ""}
                    onChange={(e) => setReplyDraft({ ...replyDraft, [rv.bookingId]: e.target.value })}
                  />
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => replyReview(rv.bookingId)}>
                    Reply
                  </button>
                </div>
              )}
            </div>
          ))}
        </section>
      )}
      </>
      )}
      {callTarget && (
        <MaskedCallModal
          bookingId={callTarget.bookingId}
          peerLabel={callTarget.peerLabel}
          onClose={() => setCallTarget(null)}
        />
      )}
    </div>
  );
}
