const HINGLISH_MAP: Record<string, string[]> = {
  bijli: ["electrician", "wiring", "mcb", "inverter"],
  light: ["electrician", "wiring"],
  pankha: ["fan", "electrician"],
  nal: ["plumber", "tap", "pipe"],
  pani: ["plumbing", "water", "ro", "tank", "pump", "borewell"],
  toti: ["tap", "plumber"],
  khana: ["tiffin", "meal", "catering", "cook"],
  dabba: ["tiffin", "meal"],
  thali: ["tiffin", "meal"],
  rasoi: ["tiffin", "cook", "catering"],
  safai: ["cleaning", "deep cleaning", "wash"],
  jhadu: ["cleaning", "maid"],
  maid: ["maid", "cook", "house help"],
  bai: ["maid", "cook"],
  gaadi: ["cab", "car", "auto", "tempo"],
  taxi: ["cab", "outstation"],
  rikshaw: ["auto", "tempo"],
  thela: ["tempo", "loader"],
  dawai: ["nursing", "care", "nurse"],
  bimar: ["nursing", "care"],
  puja: ["pandit", "puja", "vastu"],
  pandit: ["pandit", "puja"],
  havan: ["pandit", "puja"],
  paint: ["painting", "polish"],
  rang: ["painting", "polish"],
  putai: ["painting"],
  machhar: ["pest", "mosquito"],
  deemak: ["pest", "termite"],
  keeda: ["pest"],
  kapde: ["laundry", "dry cleaning", "tailoring"],
  silai: ["tailoring", "boutique"],
  darzi: ["tailoring", "boutique"],
  lakdi: ["carpentry", "furniture"],
  mistri: ["carpentry", "masonry", "plumbing"],
  camera: ["cctv", "photography"],
  shadi: ["wedding", "tent", "catering", "photography"],
  halwai: ["catering", "chefs"],
  padhai: ["tuition", "coaching"],
  master: ["tuition", "coaching"],
  seelan: ["waterproofing", "masonry"],
  chalak: ["driver"],
  driver: ["driver", "cab"],
  mali: ["gardening", "lawn"],
  bagicha: ["gardening", "lawn"],
  paudha: ["gardening", "lawn"],
  kutta: ["pet", "grooming", "vet"],
  billi: ["pet", "grooming", "vet"],
  khoon: ["lab", "diagnostics", "blood"],
  jaanch: ["lab", "diagnostics", "blood"],
  blood: ["lab", "diagnostics"],
  kabadi: ["scrap", "kabadiwala", "e-waste"],
  raddi: ["scrap", "kabadiwala"],
  loha: ["welding", "scrap", "grill"],
  welding: ["welding", "grill", "glass"],
  mehndi: ["mehndi", "draping"],
  tanker: ["tanker", "water"],
  wakeel: ["legal", "notary"],
  notary: ["legal", "notary"],
  itr: ["legal", "ca", "tax"],
  guard: ["security", "bouncer"],
  bouncer: ["security", "bouncer"],
  yoga: ["yoga", "fitness"],
  guitar: ["music", "dance", "hobby"],
  dance: ["music", "dance", "hobby"],
};

export function expandSearchTerms(raw?: string): string[] {
  const clean = (raw ?? "").trim().toLowerCase();
  if (!clean) return [];
  const terms = new Set<string>([clean]);
  const words = clean.split(/\s+/);
  for (const w of words) {
    if (HINGLISH_MAP[w]) {
      for (const mapped of HINGLISH_MAP[w]) {
        terms.add(mapped);
      }
    }
  }
  return Array.from(terms).slice(0, 6);
}
