export type UiLang = "en" | "hi";

export interface UiStrings {
  explore: string;
  events: string;
  community: string;
  bookings: string;
  jobs: string;
  account: string;
  signIn: string;
  signedIn: string;
  findPros: string;
  heroSub: string;
  searchPlaceholder: string;
  go: string;
  filterSort: string;
  allCategories: string;
  allDistricts: string;
  urgent247: string;
  savedOnly: string;
  resetFilters: string;
  startsAt: string;
  jobsDone: string;
  reliability: string;
  stepService: string;
  stepSpecs: string;
  stepSlot: string;
  stepPay: string;
  continueBtn: string;
  backBtn: string;
  confirmBooking: string;
  priceBreakdown: string;
  baseService: string;
  customizations: string;
  addOns: string;
  couponDiscount: string;
  finalEstimate: string;
  chatWithPro: string;
  moreActions: string;
  onTheWay: string;
  otpBannerTitle: string;
  quickReplies: string[];
  tabJobs: string;
  tabWallet: string;
  tabServices: string;
  tabGrowth: string;
  acceptJob: string;
  declineJob: string;
  startJob: string;
  completeJob: string;
  topUpCredits: string;
  creditWallet: string;
}

export const UI_STRINGS: Record<UiLang, UiStrings> = {
  en: {
    explore: "Explore",
    events: "Events",
    community: "Community",
    bookings: "Bookings",
    jobs: "Jobs",
    account: "Account",
    signIn: "Sign In",
    signedIn: "✓ Signed In",
    findPros: "Find trusted pros nearby",
    heroSub: "ID-verified technicians & local shops with 7-day warranty",
    searchPlaceholder: "Search service or pro...",
    go: "Go",
    filterSort: "Filter & Sort",
    allCategories: "All Categories",
    allDistricts: "All Districts",
    urgent247: "24×7 Urgent",
    savedOnly: "Saved Only",
    resetFilters: "Reset Filters",
    startsAt: "Starts at",
    jobsDone: "jobs done",
    reliability: "Reliability",
    stepService: "Service",
    stepSpecs: "Specs",
    stepSlot: "Slot",
    stepPay: "Pay",
    continueBtn: "Continue",
    backBtn: "← Back",
    confirmBooking: "Confirm Booking",
    priceBreakdown: "Price Breakdown",
    baseService: "Base Service",
    customizations: "Customizations",
    addOns: "Add-Ons",
    couponDiscount: "Coupon Discount",
    finalEstimate: "Final Estimate",
    chatWithPro: "Chat",
    moreActions: "More",
    onTheWay: "On My Way",
    otpBannerTitle: "Share this 6-digit Completion OTP only after work is done:",
    quickReplies: [
      "I am at the gate",
      "Please wait 5 mins",
      "Where have you reached?",
      "Please share work photo",
    ],
    tabJobs: "Jobs",
    tabWallet: "Wallet",
    tabServices: "Services & Team",
    tabGrowth: "Skill Card",
    acceptJob: "Accept Job",
    declineJob: "Decline",
    startJob: "Start Job",
    completeJob: "Complete Job",
    topUpCredits: "+ Top Up ₹500",
    creditWallet: "Credit Wallet",
  },
  hi: {
    explore: "खोजें",
    events: "कार्यक्रम",
    community: "समुदाय",
    bookings: "बुकिंग",
    jobs: "काम",
    account: "खाता",
    signIn: "लॉगिन",
    signedIn: "✓ लॉगिन",
    findPros: "पास के भरोसेमंद प्रो खोजें",
    heroSub: "ID-सत्यापित कारीगर और दुकानें · 7-दिन की वारंटी",
    searchPlaceholder: "सेवा या कारीगर खोजें...",
    go: "खोजें",
    filterSort: "फ़िल्टर और क्रम",
    allCategories: "सभी श्रेणियाँ",
    allDistricts: "सभी जिले",
    urgent247: "24×7 इमरजेंसी",
    savedOnly: "पसंदीदा",
    resetFilters: "फ़िल्टर रीसेट करें",
    startsAt: "शुरू",
    jobsDone: "काम पूरे",
    reliability: "भरोसा",
    stepService: "सेवा",
    stepSpecs: "विवरण",
    stepSlot: "समय",
    stepPay: "भुगतान",
    continueBtn: "आगे बढ़ें",
    backBtn: "← वापस",
    confirmBooking: "बुकिंग पक्की करें",
    priceBreakdown: "कीमत का विवरण",
    baseService: "मूल सेवा शुल्क",
    customizations: "अतिरिक्त विकल्प",
    addOns: "ऐड-ऑन",
    couponDiscount: "कूपन छूट",
    finalEstimate: "कुल अनुमानित राशि",
    chatWithPro: "चैट करें",
    moreActions: "और विकल्प",
    onTheWay: "मैं आ रहा हूँ",
    otpBannerTitle: "काम पूरा होने के बाद ही यह 6-अंकीय OTP दें:",
    quickReplies: [
      "मैं गेट पर हूँ",
      "कृपया 5 मिनट रुकें",
      "आप कहाँ तक पहुँचे?",
      "कृपया काम की फोटो भेजें",
    ],
    tabJobs: "काम",
    tabWallet: "वॉलेट",
    tabServices: "सेवाएं और टीम",
    tabGrowth: "स्किल कार्ड",
    acceptJob: "काम स्वीकारें",
    declineJob: "अस्वीकार",
    startJob: "काम शुरू करें",
    completeJob: "काम पूरा करें",
    topUpCredits: "+ ₹500 जोड़ें",
    creditWallet: "क्रेडिट वॉलेट",
  },
};
