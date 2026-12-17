export type SuperCategoryId =
  | "home-repairs"
  | "cleaning-shifting"
  | "salon-care"
  | "auto-tech"
  | "daily-learning"
  | "events-pro";

export interface SuperCategoryDef {
  id: SuperCategoryId;
  label: string;
  shortLabel: string;
  icon: string;
}

export const SUPER_CATEGORIES: SuperCategoryDef[] = [
  { id: "home-repairs", label: "Home Repairs & Electrical", shortLabel: "Repairs", icon: "🛠️" },
  { id: "cleaning-shifting", label: "Cleaning, Painting & Shifting", shortLabel: "Cleaning", icon: "✨" },
  { id: "salon-care", label: "Salon, Care & Domestic", shortLabel: "Salon & Care", icon: "💇" },
  { id: "auto-tech", label: "Vehicles & Electronics", shortLabel: "Auto & Tech", icon: "🚗" },
  { id: "daily-learning", label: "Daily Essentials & Classes", shortLabel: "Daily & Classes", icon: "🍱" },
  { id: "events-pro", label: "Events, Rituals & Pro", shortLabel: "Events & Pro", icon: "🎉" },
];

const SLUG_TO_SUPER: Record<string, SuperCategoryId> = {
  // Home Repairs & Electrical
  "plumbing-water": "home-repairs",
  "electrician-wiring": "home-repairs",
  "ac-service-repair": "home-repairs",
  "appliance-repair": "home-repairs",
  "ro-water-purifier": "home-repairs",
  "carpentry-furniture": "home-repairs",
  "cctv-security": "home-repairs",
  "inverter-battery-solar": "home-repairs",
  "borewell-submersible": "home-repairs",
  "welding-glass-fabrication": "home-repairs",
  "generator-dg-repair": "home-repairs",
  "interior-false-ceiling": "home-repairs",

  // Cleaning, Painting & Shifting
  "home-deep-cleaning": "cleaning-shifting",
  "pest-control": "cleaning-shifting",
  "house-painting": "cleaning-shifting",
  "waterproofing-masonry": "cleaning-shifting",
  "packers-movers": "cleaning-shifting",
  "gardening-lawn-care": "cleaning-shifting",
  "scrap-kabadiwala-pickup": "cleaning-shifting",
  "agri-equipment-spray": "cleaning-shifting",

  // Salon, Care & Domestic
  "salon-women": "salon-care",
  "mens-grooming": "salon-care",
  "home-nursing-care": "salon-care",
  "maid-cook-babysitter": "salon-care",
  "laundry-dry-cleaning": "salon-care",
  "tailoring-boutique": "salon-care",
  "home-lab-diagnostics": "salon-care",
  "pet-grooming-vet": "salon-care",
  "mehndi-saree-draping": "salon-care",

  // Vehicles & Electronics
  "car-wash-detailing": "auto-tech",
  "two-wheeler-mechanic": "auto-tech",
  "car-mechanic-roadside": "auto-tech",
  "driver-on-demand": "auto-tech",
  "auto-tempo-loader": "auto-tech",
  "local-cabs-outstation": "auto-tech",
  "laptop-computer-repair": "auto-tech",
  "mobile-tablet-repair": "auto-tech",

  // Daily Essentials & Classes
  "catering-tiffin": "daily-learning",
  "tiffin-home-meals": "daily-learning",
  "water-tanker-jars": "daily-learning",
  "home-tuition": "daily-learning",
  "yoga-fitness-trainer": "daily-learning",
  "music-dance-hobby-tutor": "daily-learning",

  // Events, Rituals & Pro
  "wedding-photography": "events-pro",
  "catering-function-chefs": "events-pro",
  "tent-dj-event-decor": "events-pro",
  "pandit-puja": "events-pro",
  "legal-notary-ca": "events-pro",
  "security-guards-bouncers": "events-pro",
};

export function resolveSuperCategoryId(slug?: string | null, name?: string | null): SuperCategoryId {
  const s = (slug ?? "").trim().toLowerCase();
  if (s && SLUG_TO_SUPER[s]) return SLUG_TO_SUPER[s];

  const text = `${s} ${(name ?? "").toLowerCase()}`;
  if (/plumb|electr|ac\b|air\s*cond|applianc|ro\b|purifier|carpent|cctv|invert|solar|borewell|weld|glass|repair|generator|ceiling/.test(text)) {
    return "home-repairs";
  }
  if (/clean|pest|paint|waterproof|packer|mover|sofa|carpet|garden|sanit|scrap|kabadi|agri/.test(text)) {
    return "cleaning-shifting";
  }
  if (/salon|groom|nurs|maid|cook|babysit|physio|laundry|iron|tailor|elder|spa|diagnost|lab|pet|vet|mehndi|saree/.test(text)) {
    return "salon-care";
  }
  if (/car\b|bike|two-wheeler|auto|tempo|cab|driver|laptop|computer|mobile|tablet|printer|wifi|tv\b/.test(text)) {
    return "auto-tech";
  }
  if (/tiffin|meal|dairy|water|tanker|tuition|yoga|fitness|music|dance|driv|coach|class/.test(text)) {
    return "daily-learning";
  }
  return "events-pro";
}

export function groupCategoriesBySuper<T extends { slug?: string | null; name: string }>(
  categories: T[]
): Array<{ group: SuperCategoryDef; items: T[] }> {
  const buckets = new Map<SuperCategoryId, T[]>();
  for (const g of SUPER_CATEGORIES) {
    buckets.set(g.id, []);
  }
  for (const cat of categories) {
    const id = resolveSuperCategoryId(cat.slug, cat.name);
    buckets.get(id)!.push(cat);
  }
  return SUPER_CATEGORIES.map((group) => ({
    group,
    items: buckets.get(group.id) ?? [],
  })).filter((entry) => entry.items.length > 0);
}
