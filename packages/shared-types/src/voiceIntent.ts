import type { SuperCategoryId } from "./categoryGroups";

export type ServiceImageKey =
  | "ac-service"
  | "plumbing-fix"
  | "electrician-work"
  | "home-cleaning"
  | "salon-home"
  | "ro-purifier";

export interface PopularServiceTile {
  id: string;
  titleEn: string;
  titleHi: string;
  categorySlug: string;
  imageKey: ServiceImageKey;
  startingPrice: number;
  durationLabel: string;
}

export const POPULAR_SERVICES: PopularServiceTile[] = [
  {
    id: "pop-ac",
    titleEn: "Split AC Service",
    titleHi: "एसी सर्विस",
    categorySlug: "ac-service-repair",
    imageKey: "ac-service",
    startingPrice: 499,
    durationLabel: "~45 min",
  },
  {
    id: "pop-plumbing",
    titleEn: "Tap & Pipe Leak Fix",
    titleHi: "नल व पाइप मरम्मत",
    categorySlug: "plumbing-water",
    imageKey: "plumbing-fix",
    startingPrice: 199,
    durationLabel: "~30 min",
  },
  {
    id: "pop-electrician",
    titleEn: "Electrician Visit",
    titleHi: "इलेक्ट्रीशियन विजिट",
    categorySlug: "electrician-wiring",
    imageKey: "electrician-work",
    startingPrice: 149,
    durationLabel: "~30 min",
  },
  {
    id: "pop-cleaning",
    titleEn: "Home Deep Clean",
    titleHi: "होम डीप क्लीनिंग",
    categorySlug: "home-deep-cleaning",
    imageKey: "home-cleaning",
    startingPrice: 1499,
    durationLabel: "~3 hrs",
  },
  {
    id: "pop-salon",
    titleEn: "Salon at Home",
    titleHi: "घर पर सैलून",
    categorySlug: "salon-women",
    imageKey: "salon-home",
    startingPrice: 599,
    durationLabel: "~60 min",
  },
  {
    id: "pop-ro",
    titleEn: "RO Purifier Service",
    titleHi: "आरओ सर्विस",
    categorySlug: "ro-water-purifier",
    imageKey: "ro-purifier",
    startingPrice: 349,
    durationLabel: "~45 min",
  },
];

export const VOICE_EXAMPLES_EN: string[] = [
  "AC service chahiye",
  "Tap leak / Nal tapak raha hai",
  "Urgent electrician bhejo",
  "Home deep cleaning",
  "Salon at home",
  "RO water purifier service",
];

export const VOICE_EXAMPLES_HI: string[] = [
  "एसी सर्विस चाहिए",
  "नल टपक रहा है",
  "तुरंत इलेक्ट्रीशियन भेजो",
  "घर की सफाई करवानी है",
  "घर पर सैलून",
  "आरओ फिल्टर सर्विस",
];

export interface VoiceIntentResult {
  categorySlug?: string;
  superCategoryId?: SuperCategoryId;
  searchQuery: string;
  urgent: boolean;
  matchedLabel?: string;
}

const INTENT_RULES: Array<{
  pattern: RegExp;
  categorySlug?: string;
  superCategoryId: SuperCategoryId;
  searchQuery: string;
  matchedLabel: string;
}> = [
  {
    pattern: /\b(ac|a\.c\.|air\s*cond|cooling|thanda|split\s*ac|window\s*ac)\b|एसी|ठंडा|कूलिंग/i,
    categorySlug: "ac-service-repair",
    superCategoryId: "home-repairs",
    searchQuery: "AC",
    matchedLabel: "AC Service & Repair",
  },
  {
    pattern: /\b(plumb\w*|nal|paani|pani|tap|pipe|leak\w*|sink|washbasin|toilet|flush|tanki)\b|नल|पानी|पाइप|टंकी|प्लंबर/i,
    categorySlug: "plumbing-water",
    superCategoryId: "home-repairs",
    searchQuery: "Plumbing",
    matchedLabel: "Plumbing & Water",
  },
  {
    pattern: /\b(electri\w*|bijli|switch\w*|mcb|wiring|fan|pankha|light|fuse|short\s*circuit)\b|बिजली|इलेक्ट्री|पंखा|स्विच/i,
    categorySlug: "electrician-wiring",
    superCategoryId: "home-repairs",
    searchQuery: "Electrician",
    matchedLabel: "Electrician & Wiring",
  },
  {
    pattern: /\b(ro|r\.o\.|purifier|water\s*filter|kent|aquaguard)\b|आरओ|फिल्टर/i,
    categorySlug: "ro-water-purifier",
    superCategoryId: "home-repairs",
    searchQuery: "RO",
    matchedLabel: "RO Water Purifier",
  },
  {
    pattern: /\b(inverter|battery|solar)\b|इन्वर्टर|बैटरी|सोलर/i,
    categorySlug: "inverter-battery-solar",
    superCategoryId: "home-repairs",
    searchQuery: "Inverter",
    matchedLabel: "Inverter & Battery",
  },
  {
    pattern: /\b(fridge|refrigerator|washing\s*machine|microwave|geyser|chimney|appliance)\b|फ्रिज|वाशिंग|गीजर/i,
    categorySlug: "appliance-repair",
    superCategoryId: "home-repairs",
    searchQuery: "Appliance",
    matchedLabel: "Appliance Repair",
  },
  {
    pattern: /\b(carpent\w*|door|lock|kundi|furniture|bed|cupboard|darwaza|badhai)\b|बढ़ई|दरवाजा|फर्नीचर|लॉक/i,
    categorySlug: "carpentry-furniture",
    superCategoryId: "home-repairs",
    searchQuery: "Carpenter",
    matchedLabel: "Carpentry & Furniture",
  },
  {
    pattern: /\b(clean\w*|safai|jhadu|pocha|sofa|carpet|bathroom|kitchen\s*clean|deep\s*clean)\b|सफाई|क्लीन|झाड़ू/i,
    categorySlug: "home-deep-cleaning",
    superCategoryId: "cleaning-shifting",
    searchQuery: "Cleaning",
    matchedLabel: "Home Deep Cleaning",
  },
  {
    pattern: /\b(pest|cockroach|termite|deemak|mosquito|machhar|bed\s*bug)\b|दीमक|कॉकरोच|कीड़े/i,
    categorySlug: "pest-control",
    superCategoryId: "cleaning-shifting",
    searchQuery: "Pest",
    matchedLabel: "Pest Control",
  },
  {
    pattern: /\b(paint\w*|putai|whitewash|wall|rang)\b|पेंट|पुताई/i,
    categorySlug: "house-painting",
    superCategoryId: "cleaning-shifting",
    searchQuery: "Painting",
    matchedLabel: "House Painting",
  },
  {
    pattern: /\b(salon|parlor|parlour|facial|waxing|manicure|pedicure|makeup|beauty)\b|सैलून|पार्लर|फेशियल|ब्यूटी/i,
    categorySlug: "salon-women",
    superCategoryId: "salon-care",
    searchQuery: "Salon",
    matchedLabel: "Salon at Home",
  },
  {
    pattern: /\b(haircut|shave|beard|barber|grooming|naai|baal)\b|बाल|दाढ़ी|नाई/i,
    categorySlug: "mens-grooming",
    superCategoryId: "salon-care",
    searchQuery: "Grooming",
    matchedLabel: "Men's Grooming",
  },
  {
    pattern: /\b(maid|cook|khana|babysitter|nanny|kaamwali|bai)\b|रसोइया|कामवाली|बाई/i,
    categorySlug: "maid-cook-babysitter",
    superCategoryId: "salon-care",
    searchQuery: "Maid",
    matchedLabel: "Maid, Cook & Care",
  },
  {
    pattern: /\b(nurse|nursing|elder|patient|injection|physio)\b|नर्स|बुजुर्ग|मरीज/i,
    categorySlug: "home-nursing-care",
    superCategoryId: "salon-care",
    searchQuery: "Nursing",
    matchedLabel: "Home Nursing Care",
  },
  {
    pattern: /\b(car\s*wash|car\s*mechanic|puncture|bike|scooty|two\s*wheeler|mechanic)\b|गाड़ी|बाइक|मैकेनिक|कार/i,
    categorySlug: "car-mechanic-roadside",
    superCategoryId: "auto-tech",
    searchQuery: "Mechanic",
    matchedLabel: "Vehicle Mechanic",
  },
  {
    pattern: /\b(driver|chalanewala)\b|ड्राइवर/i,
    categorySlug: "driver-on-demand",
    superCategoryId: "auto-tech",
    searchQuery: "Driver",
    matchedLabel: "Driver on Demand",
  },
  {
    pattern: /\b(laptop|computer|pc|mobile|phone\s*repair|screen\s*repair)\b|लैपटॉप|कंप्यूटर|मोबाइल/i,
    categorySlug: "laptop-computer-repair",
    superCategoryId: "auto-tech",
    searchQuery: "Repair",
    matchedLabel: "Laptop & Mobile Repair",
  },
  {
    pattern: /\b(tiffin|dabba|meal|lunch|dinner)\b|टिफिन|खाना/i,
    categorySlug: "tiffin-home-meals",
    superCategoryId: "daily-learning",
    searchQuery: "Tiffin",
    matchedLabel: "Tiffin & Home Meals",
  },
  {
    pattern: /\b(tuition|tutor|teacher|padhai|coaching)\b|ट्यूशन|टीचर/i,
    categorySlug: "home-tuition",
    superCategoryId: "daily-learning",
    searchQuery: "Tuition",
    matchedLabel: "Home Tuition",
  },
  {
    pattern: /\b(pandit|puja|pooja|havan|griha\s*pravesh|katha)\b|पंडित|पूजा|हवन/i,
    categorySlug: "pandit-puja",
    superCategoryId: "events-pro",
    searchQuery: "Puja",
    matchedLabel: "Pandit & Puja Services",
  },
];

export function resolveVoiceIntent(rawText: string): VoiceIntentResult {
  const cleaned = rawText.trim();
  const urgent = /\b(urgent|turant|abhi|emergency|jaldi|asap|immediate)\b|तुरंत|जल्दी|अभी|इमरजेंसी/i.test(cleaned);
  if (!cleaned) {
    return { searchQuery: "", urgent };
  }
  for (const rule of INTENT_RULES) {
    if (rule.pattern.test(cleaned)) {
      return {
        categorySlug: rule.categorySlug,
        superCategoryId: rule.superCategoryId,
        searchQuery: rule.searchQuery,
        urgent,
        matchedLabel: rule.matchedLabel,
      };
    }
  }
  return {
    searchQuery: cleaned,
    urgent,
  };
}
