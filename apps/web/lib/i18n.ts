"use client";
import { useEffect, useState } from "react";
import { UI_STRINGS, type UiLang } from "@mydistrict/shared-types";

export type Lang = UiLang;

const LANG_KEY = "md_lang";

export function getStoredLang(): Lang {
  if (typeof window === "undefined") return "en";
  const ls = localStorage.getItem(LANG_KEY);
  if (ls === "hi" || ls === "en") return ls;
  const cookieMatch = document.cookie.match(/(?:^|;\s*)md_lang=(hi|en)/);
  return cookieMatch?.[1] === "hi" ? "hi" : "en";
}

export function setStoredLang(lang: Lang) {
  if (typeof window === "undefined") return;
  localStorage.setItem(LANG_KEY, lang);
  document.cookie = `md_lang=${lang}; path=/; max-age=31536000; SameSite=Lax`;
  window.dispatchEvent(new Event("md-lang-change"));
}

export function useWebLang() {
  const [lang, setLang] = useState<Lang>("en");
  useEffect(() => {
    setLang(getStoredLang());
    const onLang = () => setLang(getStoredLang());
    window.addEventListener("md-lang-change", onLang);
    window.addEventListener("storage", onLang);
    return () => {
      window.removeEventListener("md-lang-change", onLang);
      window.removeEventListener("storage", onLang);
    };
  }, []);
  return { lang, t: STRINGS[lang], ui: UI_STRINGS[lang] };
}

export const STRINGS: Record<Lang, Record<string, string>> = {
  en: {
    home: "Home",
    services: "Services",
    community: "Community",
    myBookings: "My Bookings",
    providerHub: "Provider Hub",
    becomeProvider: "Become Provider",
    subscriptions: "Subscriptions",
    help: "Help",
    signIn: "Sign In",
    signUp: "Sign Up",
    signOut: "Sign Out",
    heroTitle: "Book trusted services in your district",
    heroSub: "Plumbers, electricians, salons, repairs — verified local providers with upfront pricing and flexible online or cash/UPI payment.",
    searchPlaceholder: "Search plumber, bijli, nal, dabba, electrician...",
    searchBtn: "Search",
    browseCategory: "Browse by Category",
    events: "City Events",
    jobs: "Jobs",
    myPasses: "My Passes",
    organizerHub: "Organizer Hub",
    gateScanner: "Gate Entry Scanner",
    skillCard: "Verified Skill Card",
    payOnline: "Pay Online",
    subscribe: "Subscribe",
    sortRating: "Top Rated",
    sortPriceAsc: "Lowest Price",
    sortPriceDesc: "Highest Price",
    sortReviews: "Most Reviews",
    savedPros: "Saved Pros",
    compare: "Compare",
    bookNow: "Confirm Booking",
    cancelBooking: "Cancel Booking",
    reportIssue: "Report Issue",
    wallet: "Wallet & Referrals",
  },
  hi: {
    home: "होम",
    services: "सेवाएं",
    community: "समुदाय",
    myBookings: "मेरी बुकिंग",
    providerHub: "प्रोवाइडर हब",
    becomeProvider: "प्रोवाइडर बनें",
    subscriptions: "सदस्यताएं",
    help: "सहायता",
    signIn: "लॉग इन",
    signUp: "साइन अप",
    signOut: "लॉग आउट",
    heroTitle: "अपने ज़िले में भरोसेमंद सेवाएं बुक करें",
    heroSub: "प्लंबर, इलेक्ट्रीशियन, सैलून, रिपेयर — सत्यापित स्थानीय विशेषज्ञ, स्पष्ट कीमत और ऑनलाइन या कैश/UPI भुगतान।",
    searchPlaceholder: "प्लंबर, बिजली, नल, टिफिन, सैलून खोजें...",
    searchBtn: "खोजें",
    browseCategory: "श्रेणी के अनुसार चुनें",
    events: "शहर के कार्यक्रम",
    jobs: "काम / बोलियाँ",
    myPasses: "मेरे पास",
    organizerHub: "आयोजक हब",
    gateScanner: "गेट एंट्री स्कैनर",
    skillCard: "सत्यापित स्किल कार्ड",
    payOnline: "ऑनलाइन भुगतान करें",
    subscribe: "सदस्यता लें",
    sortRating: "सर्वश्रेष्ठ रेटिंग",
    sortPriceAsc: "सबसे कम कीमत",
    sortPriceDesc: "सबसे अधिक कीमत",
    sortReviews: "सर्वाधिक समीक्षाएं",
    savedPros: "पसंदीदा प्रो",
    compare: "तुलना करें",
    bookNow: "बुकिंग कन्फर्म करें",
    cancelBooking: "बुकिंग रद्द करें",
    reportIssue: "समस्या दर्ज करें",
    wallet: "वॉलेट और रेफरल",
  },
};
