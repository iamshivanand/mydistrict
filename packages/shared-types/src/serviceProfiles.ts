export type ServiceFieldType = "chips" | "counter" | "select" | "toggle" | "text" | "multi_chips" | "dimensions";

export interface ServiceFieldOption {
  label: string;
  value: string;
  priceDelta?: number;
  priceMultiplier?: number;
}

export interface ServiceFieldConfig {
  key: string;
  label: string;
  type: ServiceFieldType;
  defaultValue: string | number | boolean;
  options?: ServiceFieldOption[];
  min?: number;
  max?: number;
  unitPriceDelta?: number; // for counter: (val - 1) * unitPriceDelta, or for toggle: +unitPriceDelta when true
  placeholder?: string;
}

export interface ServiceUiProfile {
  slug: string;
  icon: string;
  accent: string;
  softBg: string;
  border: string;
  tagline: string;
  estimatorLabel: string;
  highlights: string[];
  prepTips: string[];
  recommendedUrgent?: boolean;
  recommendedTier?: "CERTIFIED_PRO" | "WORK_VERIFIED";
  fields: ServiceFieldConfig[];
}

const PROFILES: Record<string, ServiceUiProfile> = {
  "plumbing-water": {
    slug: "plumbing-water",
    icon: "🔧",
    accent: "#1d4ed8",
    softBg: "#eff6ff",
    border: "#bfdbfe",
    tagline: "Leak-free fittings, concealed pipe checks & 7-day workmanship warranty.",
    estimatorLabel: "Plumbing Scope & Fixture Estimator",
    highlights: ["Pressure & leak test included", "Genuine brass/CPVC fittings support", "7-day post-repair warranty"],
    prepTips: ["Keep main water valve accessible", "Clear under-sink cabinet before arrival"],
    recommendedUrgent: true,
    fields: [
      {
        key: "fixtureType",
        label: "Issue / Fixture Location",
        type: "chips",
        defaultValue: "Bathroom Tap / Mixer",
        options: [
          { label: "Bathroom Tap / Mixer", value: "Bathroom Tap / Mixer" },
          { label: "Kitchen Sink / Drain", value: "Kitchen Sink / Drain", priceDelta: 50 },
          { label: "Concealed Wall Pipe", value: "Concealed Wall Pipe", priceDelta: 150 },
          { label: "Overhead Tank / Motor", value: "Overhead Tank / Motor", priceDelta: 200 },
        ],
      },
      {
        key: "pointsCount",
        label: "Number of Taps / Points",
        type: "counter",
        defaultValue: 1,
        min: 1,
        max: 10,
        unitPriceDelta: 120,
      },
      {
        key: "partsNeeded",
        label: "Need spare tap/valve brought by plumber?",
        type: "toggle",
        defaultValue: false,
        unitPriceDelta: 150,
      },
    ],
  },
  "electrician-wiring": {
    slug: "electrician-wiring",
    icon: "⚡",
    accent: "#b45309",
    softBg: "#fffbeb",
    border: "#fde68a",
    tagline: "Insulated tool safety, MCB load check & shock-proof wiring.",
    estimatorLabel: "Electrical Load & Point Estimator",
    highlights: ["Multimeter & phase load check", "ISI-grade tape & MCB testing", "Emergency fault isolation"],
    prepTips: ["Know your main MCB / meter board location", "Unplug sensitive electronics if short-circuit"],
    recommendedUrgent: true,
    recommendedTier: "CERTIFIED_PRO",
    fields: [
      {
        key: "workType",
        label: "Work Type",
        type: "chips",
        defaultValue: "Switch / Socket Fix",
        options: [
          { label: "Switch / Socket Fix", value: "Switch / Socket Fix" },
          { label: "Fan / Light Mount", value: "Fan / Light Mount", priceDelta: 70 },
          { label: "MCB / Inverter Wiring", value: "MCB / Inverter Wiring", priceDelta: 180 },
          { label: "Short-Circuit Tracing", value: "Short-Circuit Tracing", priceDelta: 150 },
        ],
      },
      {
        key: "pointsCount",
        label: "Points / Appliances",
        type: "counter",
        defaultValue: 1,
        min: 1,
        max: 12,
        unitPriceDelta: 90,
      },
      {
        key: "powerBackup",
        label: "High-voltage / 3-Phase connection",
        type: "toggle",
        defaultValue: false,
        unitPriceDelta: 150,
      },
    ],
  },
  "ac-service-repair": {
    slug: "ac-service-repair",
    icon: "❄️",
    accent: "#0369a1",
    softBg: "#f0f9ff",
    border: "#bae6fd",
    tagline: "High-pressure foam jet wash, cooling delta check & genuine R32/R410A gas.",
    estimatorLabel: "AC Unit, Tonnage & Issue Estimator",
    highlights: ["Jacket-covered mess-free foam wash", "Pre & post airflow temperature check", "60-day gas & leak warranty"],
    prepTips: ["Keep bucket & water tap nearby for jet pump", "Clear space 3 ft below indoor unit"],
    recommendedTier: "CERTIFIED_PRO",
    fields: [
      {
        key: "acType",
        label: "AC Type",
        type: "chips",
        defaultValue: "Split AC",
        options: [
          { label: "Split AC", value: "Split AC" },
          { label: "Window AC", value: "Window AC", priceDelta: -50 },
          { label: "Inverter Split AC", value: "Inverter Split AC", priceDelta: 100 },
        ],
      },
      {
        key: "tonnage",
        label: "Capacity",
        type: "chips",
        defaultValue: "1.5 Ton",
        options: [
          { label: "1.0 Ton", value: "1.0 Ton" },
          { label: "1.5 Ton", value: "1.5 Ton" },
          { label: "2.0 Ton", value: "2.0 Ton", priceDelta: 150 },
        ],
      },
      {
        key: "units",
        label: "Number of AC Units",
        type: "counter",
        defaultValue: 1,
        min: 1,
        max: 8,
        unitPriceDelta: 499,
      },
      {
        key: "symptom",
        label: "Reported Issue",
        type: "select",
        defaultValue: "Routine Foam Service",
        options: [
          { label: "Routine Foam Service", value: "Routine Foam Service" },
          { label: "Low Cooling / Gas Check", value: "Low Cooling / Gas Check", priceDelta: 300 },
          { label: "Water Dripping / Drain Block", value: "Water Dripping / Drain Block", priceDelta: 150 },
          { label: "PCB / Compressor Noise", value: "PCB / Compressor Noise", priceDelta: 250 },
        ],
      },
    ],
  },
  "home-deep-cleaning": {
    slug: "home-deep-cleaning",
    icon: "🧹",
    accent: "#0f766e",
    softBg: "#f0fdfa",
    border: "#99f6e4",
    tagline: "Eco-safe disinfectants, machine scrubbing & trained 2–4 person crew.",
    estimatorLabel: "Home Size & Cleaning Scope Calculator",
    highlights: ["Eco-safe hospital-grade solutions", "Single-disc floor & steam sanitization", "Before/after inspection checklist"],
    prepTips: ["Declutter tabletops & floors before team arrives", "Ensure running water & electricity"],
    fields: [
      {
        key: "homeSize",
        label: "Home / Area Size",
        type: "chips",
        defaultValue: "2 BHK",
        options: [
          { label: "1 BHK / Studio", value: "1 BHK", priceDelta: -600 },
          { label: "2 BHK", value: "2 BHK" },
          { label: "3 BHK", value: "3 BHK", priceDelta: 900 },
          { label: "Independent House", value: "Independent House", priceDelta: 1500 },
        ],
      },
      {
        key: "furnishing",
        label: "Occupancy",
        type: "chips",
        defaultValue: "Furnished",
        options: [
          { label: "Unfurnished (Move-in)", value: "Unfurnished", priceDelta: -300 },
          { label: "Furnished", value: "Furnished" },
        ],
      },
      {
        key: "addSofa",
        label: "Add 5-Seater Sofa Shampooing",
        type: "toggle",
        defaultValue: false,
        unitPriceDelta: 499,
      },
    ],
  },
  "pest-control": {
    slug: "pest-control",
    icon: "🦟",
    accent: "#15803d",
    softBg: "#f0fdf4",
    border: "#bbf7d0",
    tagline: "Odorless Bayer/Govt-approved gel & herbal spray, child & pet safe.",
    estimatorLabel: "Pest Treatment & Property Planner",
    highlights: ["Odorless gel (no kitchen emptying)", "Child & pet friendly formulations", "30-day free re-service guarantee"],
    prepTips: ["Cover open food items", "Keep pets away from sprayed corners for 2 hours"],
    fields: [
      {
        key: "propertySize",
        label: "Property Size",
        type: "chips",
        defaultValue: "2 BHK",
        options: [
          { label: "1 BHK", value: "1 BHK", priceDelta: -150 },
          { label: "2 BHK", value: "2 BHK" },
          { label: "3 BHK+", value: "3 BHK+", priceDelta: 350 },
        ],
      },
      {
        key: "infestationLevel",
        label: "Infestation Severity",
        type: "chips",
        defaultValue: "Moderate",
        options: [
          { label: "Preventive / Light", value: "Light" },
          { label: "Moderate", value: "Moderate", priceDelta: 100 },
          { label: "Heavy (2 Visits)", value: "Heavy", priceDelta: 450 },
        ],
      },
    ],
  },
  "salon-women": {
    slug: "salon-women",
    icon: "💆‍♀️",
    accent: "#be185d",
    softBg: "#fdf2f8",
    border: "#fbcfe8",
    tagline: "Sealed single-use sachets, sanitized tools & hygienic doorstep setup.",
    estimatorLabel: "Beauty & Salon Session Customizer",
    highlights: ["100% sealed mono-dose kits", "Disposable sheets & sanitized brushes", "Female verified beauticians"],
    prepTips: ["Keep a well-lit room & plug point ready", "Avoid heavy creams before facial/waxing"],
    recommendedTier: "CERTIFIED_PRO",
    fields: [
      {
        key: "skinType",
        label: "Skin / Service Preference",
        type: "chips",
        defaultValue: "Normal / Sensitive",
        options: [
          { label: "Normal / Sensitive", value: "Normal / Sensitive" },
          { label: "Rica / Chocolate Wax", value: "Rica / Chocolate Wax", priceDelta: 250 },
          { label: "O3+ / Bridal Glow", value: "O3+ / Bridal Glow", priceDelta: 500 },
        ],
      },
      {
        key: "guests",
        label: "Number of People",
        type: "counter",
        defaultValue: 1,
        min: 1,
        max: 5,
        unitPriceDelta: 499,
      },
    ],
  },
  "mens-grooming": {
    slug: "mens-grooming",
    icon: "💈",
    accent: "#334155",
    softBg: "#f8fafc",
    border: "#cbd5e1",
    tagline: "Fresh disposable blades, sanitized clippers & clean-up cape included.",
    estimatorLabel: "Grooming & Styling Selector",
    highlights: ["Fresh blade & sanitized trimmer", "Post-cut floor cleanup included", "Zero salon wait time"],
    prepTips: ["Keep a chair near good lighting", "Have a towel handy if opting for head massage"],
    fields: [
      {
        key: "style",
        label: "Grooming Focus",
        type: "chips",
        defaultValue: "Haircut + Beard",
        options: [
          { label: "Haircut Only", value: "Haircut Only" },
          { label: "Haircut + Beard", value: "Haircut + Beard", priceDelta: 100 },
          { label: "Haircut + De-Tan", value: "Haircut + De-Tan", priceDelta: 299 },
        ],
      },
      {
        key: "persons",
        label: "Number of Persons",
        type: "counter",
        defaultValue: 1,
        min: 1,
        max: 4,
        unitPriceDelta: 199,
      },
    ],
  },
  "appliance-repair": {
    slug: "appliance-repair",
    icon: "🧺",
    accent: "#4338ca",
    softBg: "#eef2ff",
    border: "#c7d2fe",
    tagline: "Multi-brand PCB, motor & compressor diagnostics with transparent spares.",
    estimatorLabel: "Appliance Brand & Symptom Helper",
    highlights: ["180-day warranty on replaced parts", "Upfront spare estimate approval", "LG, Samsung, IFB, Whirlpool experts"],
    prepTips: ["Keep appliance model sticker visible", "Ensure power socket is working"],
    fields: [
      {
        key: "applianceType",
        label: "Appliance",
        type: "chips",
        defaultValue: "Washing Machine",
        options: [
          { label: "Washing Machine", value: "Washing Machine" },
          { label: "Refrigerator", value: "Refrigerator" },
          { label: "Microwave / Oven", value: "Microwave / Oven" },
          { label: "Geyser", value: "Geyser" },
        ],
      },
      {
        key: "brand",
        label: "Brand (e.g. LG, IFB, Samsung)",
        type: "text",
        defaultValue: "",
        placeholder: "Enter brand & front/top load",
      },
    ],
  },
  "ro-water-purifier": {
    slug: "ro-water-purifier",
    icon: "💧",
    accent: "#0284c7",
    softBg: "#f0f9ff",
    border: "#bae6fd",
    tagline: "Digital TDS meter test before & after service with genuine filters.",
    estimatorLabel: "RO Purifier & TDS Check Planner",
    highlights: ["Free digital TDS reading", "Food-grade sediment & carbon filters", "Leak-proof elbow & pipe check"],
    prepTips: ["Keep tap water supply on", "Note when filters were last changed"],
    fields: [
      {
        key: "brand",
        label: "Purifier Type",
        type: "chips",
        defaultValue: "RO + UV + UF",
        options: [
          { label: "RO + UV + UF", value: "RO + UV + UF" },
          { label: "Kent / Aquaguard", value: "Kent / Aquaguard", priceDelta: 100 },
          { label: "Under-Sink RO", value: "Under-Sink RO", priceDelta: 150 },
        ],
      },
      {
        key: "tdsTest",
        label: "Include Full Membrane Check",
        type: "toggle",
        defaultValue: true,
      },
    ],
  },
  "carpentry-furniture": {
    slug: "carpentry-furniture",
    icon: "🪚",
    accent: "#9a3412",
    softBg: "#fff7ed",
    border: "#fed7aa",
    tagline: "Precision hinge alignment, lock fitting & modular furniture assembly.",
    estimatorLabel: "Carpentry & Furniture Job Estimator",
    highlights: ["Laser/spirit level alignment", "Hydraulic & soft-close hinge experts", "Minimal sawdust cleanup"],
    prepTips: ["Keep screws/hardware packet ready if flat-pack", "Clear floor space for assembly"],
    fields: [
      {
        key: "material",
        label: "Wood / Material Type",
        type: "chips",
        defaultValue: "Plywood / Laminate",
        options: [
          { label: "Plywood / Laminate", value: "Plywood / Laminate" },
          { label: "Solid Teak / Sheesham", value: "Solid Wood", priceDelta: 100 },
          { label: "MDF / Engineered", value: "MDF / Engineered" },
        ],
      },
      {
        key: "itemCount",
        label: "Doors / Furniture Units",
        type: "counter",
        defaultValue: 1,
        min: 1,
        max: 10,
        unitPriceDelta: 200,
      },
    ],
  },
  "house-painting": {
    slug: "house-painting",
    icon: "🎨",
    accent: "#7c3aed",
    softBg: "#f5f3ff",
    border: "#ddd6fe",
    tagline: "Masking tape protection, putty leveling & Asian/Berger shade consultation.",
    estimatorLabel: "Room & Paint Finish Estimator",
    highlights: ["Furniture & floor masking included", "2-coat putty + primer + emulsion", "Post-paint daily cleanup"],
    prepTips: ["Move small decor away from walls", "Share preferred paint brand/shade if decided"],
    fields: [
      {
        key: "rooms",
        label: "Number of Rooms / Doors",
        type: "counter",
        defaultValue: 1,
        min: 1,
        max: 8,
        unitPriceDelta: 1800,
      },
      {
        key: "finish",
        label: "Paint Finish",
        type: "chips",
        defaultValue: "Tractor Emulsion",
        options: [
          { label: "Tractor Emulsion", value: "Tractor Emulsion" },
          { label: "Royale Luxury", value: "Royale Luxury", priceDelta: 800 },
          { label: "Waterproof Damp Coat", value: "Waterproof Damp Coat", priceDelta: 600 },
        ],
      },
    ],
  },
  "home-nursing-care": {
    slug: "home-nursing-care",
    icon: "🩺",
    accent: "#dc2626",
    softBg: "#fef2f2",
    border: "#fecaca",
    tagline: "ANM/GNM certified nurses, vitals monitoring & compassionate elder care.",
    estimatorLabel: "Patient Care & Shift Planner",
    highlights: ["Verified nursing/physio credentials", "Vitals & medication log sheet", "Male/female caregiver preference"],
    prepTips: ["Keep doctor prescription & medical file ready", "Mention mobility or ICU needs below"],
    recommendedUrgent: true,
    recommendedTier: "CERTIFIED_PRO",
    fields: [
      {
        key: "shiftType",
        label: "Care Duration",
        type: "chips",
        defaultValue: "12-Hr Day Shift",
        options: [
          { label: "Single Visit (Injection/Dressing)", value: "Single Visit", priceDelta: -400 },
          { label: "12-Hr Day Shift", value: "12-Hr Day Shift" },
          { label: "12-Hr Night Shift", value: "12-Hr Night Shift", priceDelta: 150 },
          { label: "24-Hr Live-in Care", value: "24-Hr Live-in Care", priceDelta: 750 },
        ],
      },
      {
        key: "caregiverGender",
        label: "Caregiver Preference",
        type: "chips",
        defaultValue: "Female Nurse",
        options: [
          { label: "Female Nurse", value: "Female Nurse" },
          { label: "Male Attendant", value: "Male Attendant" },
          { label: "Any Verified Pro", value: "Any" },
        ],
      },
    ],
  },
  "maid-cook-babysitter": {
    slug: "maid-cook-babysitter",
    icon: "🍳",
    accent: "#ea580c",
    softBg: "#fff7ed",
    border: "#fed7aa",
    tagline: "Police/ID-verified domestic help, home cooks & trusted babysitters.",
    estimatorLabel: "Household Help & Meal Requirement",
    highlights: ["Aadhaar & local address verified", "Trial-day option before monthly hire", "Hygienic North/South Indian cooking"],
    prepTips: ["Keep groceries/spices ready for cook trials", "Share dietary preferences (Veg/Jain/No-onion)"],
    fields: [
      {
        key: "dietType",
        label: "Cooking / Help Preference",
        type: "chips",
        defaultValue: "Pure Veg Home Food",
        options: [
          { label: "Pure Veg Home Food", value: "Pure Veg" },
          { label: "Veg + Non-Veg", value: "Veg + Non-Veg", priceDelta: 100 },
          { label: "Cleaning & Utensils", value: "Cleaning & Utensils" },
          { label: "Baby / Toddler Care", value: "Baby Care", priceDelta: 150 },
        ],
      },
      {
        key: "familyMembers",
        label: "Family Members",
        type: "counter",
        defaultValue: 3,
        min: 1,
        max: 10,
        unitPriceDelta: 60,
      },
    ],
  },
  "packers-movers": {
    slug: "packers-movers",
    icon: "🚚",
    accent: "#0f766e",
    softBg: "#f0fdfa",
    border: "#99f6e4",
    tagline: "Bubble-wrap cushioning, closed carrier tempo & floor-to-floor shifting.",
    estimatorLabel: "Home Shifting & Floor Estimator",
    highlights: ["3-layer corrugated & bubble packing", "TV/fridge dismantling & re-fit", "Zero hidden labour charges"],
    prepTips: ["Pack valuables & documents personally", "Inform society gate security for truck entry"],
    fields: [
      {
        key: "homeSize",
        label: "Load Size",
        type: "chips",
        defaultValue: "1 BHK",
        options: [
          { label: "Few Items / Room", value: "Few Items", priceDelta: -1200 },
          { label: "1 BHK", value: "1 BHK" },
          { label: "2 BHK", value: "2 BHK", priceDelta: 1800 },
          { label: "3 BHK", value: "3 BHK", priceDelta: 3400 },
        ],
      },
      {
        key: "liftAvailable",
        label: "Service Lift Available at Both Ends",
        type: "toggle",
        defaultValue: true,
        unitPriceDelta: -300,
      },
    ],
  },
  "cctv-security": {
    slug: "cctv-security",
    icon: "📹",
    accent: "#1e293b",
    softBg: "#f8fafc",
    border: "#cbd5e1",
    tagline: "HD/IP camera mounting, clean conduit cabling & mobile app live view.",
    estimatorLabel: "CCTV Camera & DVR Setup Planner",
    highlights: ["Hikvision & CP Plus certified setup", "Mobile phone remote view config", "Night-vision angle optimization"],
    prepTips: ["Keep Wi-Fi router password handy for mobile view", "Decide entry/gate blind-spot angles"],
    recommendedTier: "CERTIFIED_PRO",
    fields: [
      {
        key: "cameras",
        label: "Number of Cameras",
        type: "counter",
        defaultValue: 4,
        min: 1,
        max: 16,
        unitPriceDelta: 300,
      },
      {
        key: "cameraType",
        label: "System Type",
        type: "chips",
        defaultValue: "HD Wired (DVR)",
        options: [
          { label: "HD Wired (DVR)", value: "HD Wired (DVR)" },
          { label: "Wi-Fi Smart Cam", value: "Wi-Fi Smart Cam", priceDelta: -300 },
          { label: "IP PoE System", value: "IP PoE System", priceDelta: 500 },
        ],
      },
    ],
  },
  "inverter-battery-solar": {
    slug: "inverter-battery-solar",
    icon: "🔋",
    accent: "#ca8a04",
    softBg: "#fefce8",
    border: "#fef08a",
    tagline: "Distilled water top-up, terminal descaling & rooftop solar efficiency wash.",
    estimatorLabel: "Inverter & Solar Capacity Estimator",
    highlights: ["Load backup & gravity check", "Anti-corrosion terminal grease", "Soft-brush solar panel cleaning"],
    prepTips: ["Ensure roof access for solar cleaning", "Switch off main inverter load during wiring"],
    fields: [
      {
        key: "systemType",
        label: "System Type",
        type: "chips",
        defaultValue: "Single Battery Inverter",
        options: [
          { label: "Single Battery Inverter", value: "Single Battery Inverter" },
          { label: "Double Battery (24V)", value: "Double Battery", priceDelta: 200 },
          { label: "Rooftop Solar (kW)", value: "Rooftop Solar", priceDelta: 300 },
        ],
      },
      {
        key: "capacityKw",
        label: "Solar kW / Batteries",
        type: "counter",
        defaultValue: 1,
        min: 1,
        max: 10,
        unitPriceDelta: 250,
      },
    ],
  },
  "borewell-submersible": {
    slug: "borewell-submersible",
    icon: "🚰",
    accent: "#0e7490",
    softBg: "#ecfeff",
    border: "#a5f3fc",
    tagline: "Starter panel capacitor check, motor winding test & pump pull-out support.",
    estimatorLabel: "Pump & Motor Fault Estimator",
    highlights: ["Ampere & capacitor load check", "Pressure switch & NRV inspection", "Emergency water supply restore"],
    prepTips: ["Keep pump starter box accessible", "Mention borewell depth if motor needs lifting"],
    recommendedUrgent: true,
    fields: [
      {
        key: "pumpType",
        label: "Pump Type",
        type: "chips",
        defaultValue: "Tullu / Monoblock",
        options: [
          { label: "Tullu / Monoblock", value: "Tullu / Monoblock" },
          { label: "Submersible (1–2 HP)", value: "Submersible", priceDelta: 250 },
          { label: "Automatic Controller", value: "Automatic Controller", priceDelta: 100 },
        ],
      },
    ],
  },
  "car-wash-detailing": {
    slug: "car-wash-detailing",
    icon: "🚗",
    accent: "#2563eb",
    softBg: "#eff6ff",
    border: "#bfdbfe",
    tagline: "pH-neutral snow foam, microfiber wipe & deep interior vacuum at your gate.",
    estimatorLabel: "Vehicle Segment & Wash Package",
    highlights: ["Swirl-free 2-bucket microfiber wash", "Dashboard UV dressing & tyre shine", "Doorstep power/water compatible"],
    prepTips: ["Park in shade if possible", "Remove personal valuables from seats & boot"],
    fields: [
      {
        key: "carSegment",
        label: "Car Segment",
        type: "chips",
        defaultValue: "Hatchback / Sedan",
        options: [
          { label: "Hatchback / Sedan", value: "Hatchback / Sedan" },
          { label: "Compact SUV", value: "Compact SUV", priceDelta: 100 },
          { label: "7-Seater SUV / MUV", value: "7-Seater SUV", priceDelta: 200 },
        ],
      },
      {
        key: "interiorSteam",
        label: "Include AC Vent & Seat Steam Clean",
        type: "toggle",
        defaultValue: false,
        unitPriceDelta: 250,
      },
    ],
  },
  "two-wheeler-mechanic": {
    slug: "two-wheeler-mechanic",
    icon: "🛵",
    accent: "#dc2626",
    softBg: "#fef2f2",
    border: "#fecaca",
    tagline: "Doorstep oil change, brake/clutch tune-up & tubeless puncture rescue.",
    estimatorLabel: "Bike / Scooty Model & Service Helper",
    highlights: ["10W30/10W40 genuine oil options", "Chain clean, lube & brake pad check", "Fast roadside jumpstart"],
    prepTips: ["Keep RC/key ready", "Mention if bike is BS6 / FI or EV scooter"],
    recommendedUrgent: true,
    fields: [
      {
        key: "vehicleType",
        label: "Two-Wheeler Type",
        type: "chips",
        defaultValue: "Scooty / Gearless",
        options: [
          { label: "Scooty / Gearless", value: "Scooty" },
          { label: "Commuter Bike (100–150cc)", value: "Commuter Bike" },
          { label: "Cruiser / Sports (200cc+)", value: "Sports / Cruiser", priceDelta: 150 },
        ],
      },
      {
        key: "modelName",
        label: "Model (e.g. Activa 6G, Pulsar)",
        type: "text",
        defaultValue: "",
        placeholder: "Enter bike/scooty model",
      },
    ],
  },
  "laptop-computer-repair": {
    slug: "laptop-computer-repair",
    icon: "💻",
    accent: "#4f46e5",
    softBg: "#eef2ff",
    border: "#c7d2fe",
    tagline: "On-spot SSD/RAM upgrade, OS tune-up & Wi-Fi/printer networking.",
    estimatorLabel: "Device & Diagnostics Helper",
    highlights: ["Data-safe repair in front of you", "Thermal paste & fan dust cleaning", "Genuine NVMe SSD & RAM options"],
    prepTips: ["Back up critical files before OS reinstall", "Keep laptop charger handy"],
    fields: [
      {
        key: "deviceType",
        label: "Device",
        type: "chips",
        defaultValue: "Windows Laptop",
        options: [
          { label: "Windows Laptop", value: "Windows Laptop" },
          { label: "MacBook", value: "MacBook", priceDelta: 300 },
          { label: "Desktop PC", value: "Desktop PC" },
          { label: "Printer / Wi-Fi", value: "Printer / Wi-Fi", priceDelta: -100 },
        ],
      },
      {
        key: "issue",
        label: "Primary Issue",
        type: "select",
        defaultValue: "Slow Performance / SSD Upgrade",
        options: [
          { label: "Slow Performance / SSD Upgrade", value: "Slow Performance / SSD Upgrade" },
          { label: "No Display / Hinges / Keyboard", value: "Hardware Repair", priceDelta: 200 },
          { label: "Windows / Virus Cleanup", value: "Software / OS", priceDelta: -50 },
        ],
      },
    ],
  },
  "mobile-tablet-repair": {
    slug: "mobile-tablet-repair",
    icon: "📱",
    accent: "#0284c7",
    softBg: "#f0f9ff",
    border: "#bae6fd",
    tagline: "Doorstep battery, charging port & screen diagnostics with seal warranty.",
    estimatorLabel: "Phone Model & Repair Helper",
    highlights: ["90-day warranty on screen/battery", "Zero data wipe for hardware fixes", "Original & OEM grade parts"],
    prepTips: ["Ensure phone has 20%+ charge if possible", "Remove SIM tray before technician arrives"],
    fields: [
      {
        key: "brand",
        label: "Phone Brand",
        type: "chips",
        defaultValue: "Android (Samsung/Redmi/Vivo)",
        options: [
          { label: "Android (Samsung/Redmi/Vivo)", value: "Android" },
          { label: "iPhone / iPad", value: "Apple", priceDelta: 300 },
        ],
      },
      {
        key: "issue",
        label: "Issue",
        type: "chips",
        defaultValue: "Screen / Touch",
        options: [
          { label: "Screen / Touch", value: "Screen / Touch" },
          { label: "Battery Drain", value: "Battery Drain" },
          { label: "Charging Port / Mic", value: "Charging Port / Mic" },
        ],
      },
    ],
  },
  "home-tuition": {
    slug: "home-tuition",
    icon: "📚",
    accent: "#0d9488",
    softBg: "#f0fdfa",
    border: "#99f6e4",
    tagline: "Verified subject tutors for CBSE/ICSE/UP Board with weekly test tracking.",
    estimatorLabel: "Student Class, Board & Subject Selector",
    highlights: ["Qualified B.Ed / M.Sc / B.Tech tutors", "1-on-1 diagnostic trial session", "Monthly progress report for parents"],
    prepTips: ["Keep school syllabus & textbooks ready", "Set up a quiet study table"],
    recommendedTier: "CERTIFIED_PRO",
    fields: [
      {
        key: "board",
        label: "School Board",
        type: "chips",
        defaultValue: "CBSE",
        options: [
          { label: "CBSE", value: "CBSE" },
          { label: "ICSE / ISC", value: "ICSE / ISC", priceDelta: 100 },
          { label: "UP Board", value: "UP Board" },
        ],
      },
      {
        key: "grade",
        label: "Class / Level",
        type: "chips",
        defaultValue: "Class 6–10",
        options: [
          { label: "Class 1–5", value: "Class 1–5", priceDelta: -50 },
          { label: "Class 6–10", value: "Class 6–10" },
          { label: "Class 11–12 / JEE-NEET", value: "Class 11–12", priceDelta: 200 },
        ],
      },
    ],
  },
  "wedding-photography": {
    slug: "wedding-photography",
    icon: "📸",
    accent: "#9333ea",
    softBg: "#faf5ff",
    border: "#e9d5ff",
    tagline: "Full-frame candid cameras, gimbal reels & cloud gallery delivery in 7 days.",
    estimatorLabel: "Event Coverage & Deliverables Planner",
    highlights: ["Full-frame Sony/Canon gear", "Color-graded photos + teaser reel", "Experienced wedding & family crew"],
    prepTips: ["Share event schedule & venue lighting details", "List must-have family group shots"],
    fields: [
      {
        key: "deliverable",
        label: "Coverage Type",
        type: "chips",
        defaultValue: "Photo + Candid",
        options: [
          { label: "Photo Only", value: "Photo Only" },
          { label: "Photo + Candid", value: "Photo + Candid", priceDelta: 1500 },
          { label: "Photo + 4K Video + Drone", value: "Full Cinema", priceDelta: 4500 },
        ],
      },
      {
        key: "hours",
        label: "Event Hours",
        type: "counter",
        defaultValue: 4,
        min: 2,
        max: 12,
        unitPriceDelta: 600,
      },
    ],
  },
  "catering-tiffin": {
    slug: "catering-tiffin",
    icon: "🍱",
    accent: "#16a34a",
    softBg: "#f0fdf4",
    border: "#bbf7d0",
    tagline: "Hygienic home-cooked meals & party catering with customizable spice levels.",
    estimatorLabel: "Meal & Portion Planner",
    highlights: ["Fresh morning/evening prep", "Zero artificial colors or soda", "Flexible pause/skip for subscribers"],
    prepTips: ["Mention Jain / no-onion-garlic preference", "Confirm delivery gate or floor"],
    fields: [
      {
        key: "mealPref",
        label: "Meal Preference",
        type: "chips",
        defaultValue: "Pure Veg",
        options: [
          { label: "Pure Veg", value: "Pure Veg" },
          { label: "Jain (No Onion/Garlic)", value: "Jain" },
          { label: "High-Protein / Less Oil", value: "Fitness" },
        ],
      },
      {
        key: "plates",
        label: "Meals / Plates",
        type: "counter",
        defaultValue: 1,
        min: 1,
        max: 100,
        unitPriceDelta: 120,
      },
    ],
  },
  "tiffin-home-meals": {
    slug: "tiffin-home-meals",
    icon: "🍱",
    accent: "#15803d",
    softBg: "#f0fdf4",
    border: "#bbf7d0",
    tagline: "Hot ghar-ka-khana tiffins with daily rotating sabzi & monthly pause control.",
    estimatorLabel: "Daily Tiffin & Subscription Planner",
    highlights: ["4 Phulka, Dal, Sabzi, Rice & Salad", "Delivered hot in insulated boxes", "WhatsApp menu & pause anytime"],
    prepTips: ["Subscribe directly from provider profile for monthly savings", "Specify lunch/dinner slot"],
    fields: [
      {
        key: "slot",
        label: "Meal Slot",
        type: "chips",
        defaultValue: "Lunch + Dinner",
        options: [
          { label: "Lunch Only", value: "Lunch Only", priceDelta: -1200 },
          { label: "Dinner Only", value: "Dinner Only", priceDelta: -1200 },
          { label: "Lunch + Dinner", value: "Lunch + Dinner" },
        ],
      },
      {
        key: "diet",
        label: "Dietary Style",
        type: "chips",
        defaultValue: "Regular Homestyle",
        options: [
          { label: "Regular Homestyle", value: "Regular" },
          { label: "Jain / Satvik", value: "Jain" },
          { label: "Low-Oil / Senior Friendly", value: "Low-Oil" },
        ],
      },
    ],
  },
  "catering-function-chefs": {
    slug: "catering-function-chefs",
    icon: "🍛",
    accent: "#b45309",
    softBg: "#fffbeb",
    border: "#fde68a",
    tagline: "Traditional Halwai, bhandara cooks & full-service home party catering.",
    estimatorLabel: "Guest Count & Menu Estimator",
    highlights: ["Experienced Halwai & helper team", "Pure desi ghee / mustard oil options", "Chafing dishes & serving staff available"],
    prepTips: ["Confirm if raw material is arranged by you or chef", "Mention kitchen/terrace cooking space"],
    fields: [
      {
        key: "guests",
        label: "Guest Count",
        type: "chips",
        defaultValue: "25–40 Guests",
        options: [
          { label: "15–25 Guests", value: "15–25 Guests", priceDelta: -1000 },
          { label: "25–40 Guests", value: "25–40 Guests" },
          { label: "50–100 Guests", value: "50–100 Guests", priceDelta: 3500 },
        ],
      },
      {
        key: "withIngredients",
        label: "Chef brings raw groceries & utensils",
        type: "toggle",
        defaultValue: true,
        unitPriceDelta: 1500,
      },
    ],
  },
  "tent-dj-event-decor": {
    slug: "tent-dj-event-decor",
    icon: "🎪",
    accent: "#7c3aed",
    softBg: "#f5f3ff",
    border: "#ddd6fe",
    tagline: "Waterproof pandals, truss DJ lighting & fresh floral stage setups.",
    estimatorLabel: "Event Venue & Decor Customizer",
    highlights: ["Clean carpets, covers & LED par lights", "JBL/line-array DJ sound within norms", "On-time setup 4 hrs before event"],
    prepTips: ["Share venue dimensions or terrace access", "Check local sound curfew timings"],
    fields: [
      {
        key: "venueType",
        label: "Venue Type",
        type: "chips",
        defaultValue: "Home Lawn / Terrace",
        options: [
          { label: "Home Lawn / Terrace", value: "Home Lawn / Terrace" },
          { label: "Community Hall / Street", value: "Community Hall", priceDelta: 1000 },
          { label: "Farmhouse / Banquet", value: "Farmhouse", priceDelta: 2500 },
        ],
      },
      {
        key: "lightingUpgrade",
        label: "Add LED Fairy Lights & Floral Arch",
        type: "toggle",
        defaultValue: false,
        unitPriceDelta: 1200,
      },
    ],
  },
  "auto-tempo-loader": {
    slug: "auto-tempo-loader",
    icon: "🛺",
    accent: "#047857",
    softBg: "#ecfdf5",
    border: "#a7f3d0",
    tagline: "Verified local drivers for Chota Hathi, e-rickshaw & material transport.",
    estimatorLabel: "Vehicle & Load Distance Helper",
    highlights: ["Transparent per-trip fare", "Rope & tarpaulin cover included", "GPS-tracked & verified drivers"],
    prepTips: ["Mention pickup & drop landmarks", "Select helper if loading heavy items"],
    recommendedUrgent: true,
    fields: [
      {
        key: "vehicle",
        label: "Vehicle Size",
        type: "chips",
        defaultValue: "Tata Ace (Chota Hathi)",
        options: [
          { label: "E-Rickshaw / Auto", value: "Auto / E-Rickshaw", priceDelta: -400 },
          { label: "Tata Ace (Chota Hathi)", value: "Tata Ace" },
          { label: "Pickup / 8-ft Loader", value: "Pickup 8-ft", priceDelta: 500 },
        ],
      },
      {
        key: "needHelper",
        label: "Include 1 Loading/Unloading Helper",
        type: "toggle",
        defaultValue: false,
        unitPriceDelta: 300,
      },
    ],
  },
  "local-cabs-outstation": {
    slug: "local-cabs-outstation",
    icon: "🚕",
    accent: "#1d4ed8",
    softBg: "#eff6ff",
    border: "#bfdbfe",
    tagline: "Clean AC cabs, police-verified drivers & fixed Bareilly–Delhi/Lucknow drops.",
    estimatorLabel: "Cab Type & Trip Route Helper",
    highlights: ["AC Sedan, Ertiga & Innova fleet", "No surge pricing — fixed district rates", "24×7 airport & railway pickups"],
    prepTips: ["Enter pickup landmark & drop city", "Toll/parking actuals apply on outstation"],
    recommendedUrgent: true,
    fields: [
      {
        key: "carClass",
        label: "Cab Category",
        type: "chips",
        defaultValue: "AC Sedan (Dzire/Aura)",
        options: [
          { label: "AC Sedan (Dzire/Aura)", value: "AC Sedan" },
          { label: "SUV 6-Seater (Ertiga)", value: "SUV Ertiga", priceDelta: 400 },
          { label: "Innova Crysta", value: "Innova Crysta", priceDelta: 900 },
        ],
      },
      {
        key: "roundTrip",
        label: "Return / Round Trip",
        type: "toggle",
        defaultValue: false,
        unitPriceDelta: 800,
      },
    ],
  },
  "laundry-dry-cleaning": {
    slug: "laundry-dry-cleaning",
    icon: "👔",
    accent: "#0369a1",
    softBg: "#f0f9ff",
    border: "#bae6fd",
    tagline: "Doorstep pickup, fabric-safe hydrocarbon dry clean & crisp steam press.",
    estimatorLabel: "Garment & Pickup Estimator",
    highlights: ["Color-bleed & stain pre-treatment", "Delicate zari/silk lehenga care", "48-hr doorstep delivery"],
    prepTips: ["Check pockets before handover", "Separate delicate silk/woolen garments"],
    fields: [
      {
        key: "garments",
        label: "Number of Items / Bundles",
        type: "counter",
        defaultValue: 1,
        min: 1,
        max: 20,
        unitPriceDelta: 150,
      },
      {
        key: "express",
        label: "24-Hr Express Delivery",
        type: "toggle",
        defaultValue: false,
        unitPriceDelta: 100,
      },
    ],
  },
  "tailoring-boutique": {
    slug: "tailoring-boutique",
    icon: "🧵",
    accent: "#be185d",
    softBg: "#fdf2f8",
    border: "#fbcfe8",
    tagline: "Home measurement pickup, designer blouse/suit stitching & perfect fit.",
    estimatorLabel: "Stitching & Measurement Helper",
    highlights: ["Doorstep measurement & fabric pickup", "1 free fitting alteration included", "Bridal & festive designer cuts"],
    prepTips: ["Keep a well-fitting sample garment ready", "Share design reference photo after booking"],
    fields: [
      {
        key: "garmentType",
        label: "Garment Type",
        type: "chips",
        defaultValue: "Blouse / Kurti",
        options: [
          { label: "Blouse / Kurti", value: "Blouse / Kurti" },
          { label: "Salwar Suit + Lining", value: "Salwar Suit", priceDelta: 250 },
          { label: "Bridal Lehenga Fit", value: "Bridal Fit", priceDelta: 600 },
        ],
      },
      {
        key: "pieces",
        label: "Number of Pieces",
        type: "counter",
        defaultValue: 1,
        min: 1,
        max: 10,
        unitPriceDelta: 350,
      },
    ],
  },
  "waterproofing-masonry": {
    slug: "waterproofing-masonry",
    icon: "🧱",
    accent: "#b45309",
    softBg: "#fffbeb",
    border: "#fde68a",
    tagline: "Moisture-meter seepage diagnosis, Dr. Fixit polymer coating & tile grouting.",
    estimatorLabel: "Seepage Area & Civil Repair Helper",
    highlights: ["Root-cause terrace & wall inspection", "Elastomeric waterproof membrane", "Epoxy bathroom tile grouting"],
    prepTips: ["Clear roof/balcony corners for inspection", "Point out damp patches during monsoon"],
    fields: [
      {
        key: "areaType",
        label: "Affected Area",
        type: "chips",
        defaultValue: "Terrace / Roof",
        options: [
          { label: "Terrace / Roof", value: "Terrace / Roof" },
          { label: "Bathroom Tile Joints", value: "Bathroom Tiles" },
          { label: "Exterior / Damp Wall", value: "Damp Wall", priceDelta: 200 },
        ],
      },
    ],
  },
  "pandit-puja": {
    slug: "pandit-puja",
    icon: "🪔",
    accent: "#c2410c",
    softBg: "#fff7ed",
    border: "#fed7aa",
    tagline: "Vedic Vidhi scholars for Griha Pravesh, Satyanarayan Katha & Vastu.",
    estimatorLabel: "Puja Vidhi & Samagri Customizer",
    highlights: ["Authentic Sanskrit Vedic mantras", "Complete Samagri checklist provided", "Auspicious Muhurat guidance"],
    prepTips: ["Confirm family Gotra & preferred morning/evening Muhurat", "Keep puja space clean"],
    recommendedTier: "CERTIFIED_PRO",
    fields: [
      {
        key: "samagri",
        label: "Puja Samagri",
        type: "chips",
        defaultValue: "Pandit Brings Samagri",
        options: [
          { label: "Pandit Brings Samagri", value: "Pandit Brings Samagri", priceDelta: 500 },
          { label: "Family Arranges Samagri", value: "Family Arranges" },
        ],
      },
      {
        key: "language",
        label: "Vidhi Preference",
        type: "chips",
        defaultValue: "Hindi + Sanskrit",
        options: [
          { label: "Hindi + Sanskrit", value: "Hindi + Sanskrit" },
          { label: "Detailed Vedic (2+ Hrs)", value: "Detailed Vedic", priceDelta: 400 },
        ],
      },
    ],
  },
  "car-mechanic-roadside": {
    slug: "car-mechanic-roadside",
    icon: "🚘",
    accent: "#dc2626",
    softBg: "#fef2f2",
    border: "#fecaca",
    tagline: "Doorstep car jumpstart, puncture rescue & periodic servicing.",
    estimatorLabel: "Car Rescue & Service Customizer",
    highlights: ["24×7 roadside assistance", "Battery & alternator check", "Genuine oil/filter options"],
    prepTips: ["Share car model & fuel type", "Turn on hazard lights if roadside"],
    recommendedUrgent: true,
    fields: [
      { key: "fuelType", label: "Fuel Type", type: "chips", defaultValue: "Petrol", options: [{ label: "Petrol", value: "Petrol" }, { label: "Diesel", value: "Diesel", priceDelta: 150 }, { label: "CNG", value: "CNG", priceDelta: 100 }] },
      { key: "carModel", label: "Car Model", type: "text", defaultValue: "", placeholder: "e.g. Swift Dzire / Creta" },
    ],
  },
  "driver-on-demand": {
    slug: "driver-on-demand",
    icon: "🧑‍✈️",
    accent: "#2563eb",
    softBg: "#eff6ff",
    border: "#bfdbfe",
    tagline: "DL-verified local & outstation drivers for your personal car.",
    estimatorLabel: "Driver Shift Customizer",
    highlights: ["Verified commercial/LMV license", "Automatic & manual trained", "Transparent overtime rate"],
    prepTips: ["Keep RC, Insurance & PUC in glovebox"],
    fields: [
      { key: "transmission", label: "Transmission", type: "chips", defaultValue: "Manual", options: [{ label: "Manual", value: "Manual" }, { label: "Automatic", value: "Automatic", priceDelta: 100 }] },
      { key: "hours", label: "Duty Hours", type: "counter", defaultValue: 4, min: 2, max: 14, unitPriceDelta: 120 },
    ],
  },
  "gardening-lawn-care": {
    slug: "gardening-lawn-care",
    icon: "🌿",
    accent: "#16a34a",
    softBg: "#f0fdf4",
    border: "#bbf7d0",
    tagline: "Lawn mowing, terrace garden upkeep, repotting & organic manure.",
    estimatorLabel: "Garden & Terrace Care Customizer",
    highlights: ["Clean trimming & waste bagging", "Seasonal flowering care"],
    prepTips: ["Keep water hose accessible"],
    fields: [
      { key: "gardenSize", label: "Garden / Terrace Size", type: "chips", defaultValue: "Small Balcony", options: [{ label: "Small Balcony", value: "Small Balcony" }, { label: "Medium Terrace", value: "Medium Terrace", priceDelta: 250 }, { label: "Full Lawn", value: "Full Lawn", priceDelta: 600 }] },
    ],
  },
  "pet-grooming-vet": {
    slug: "pet-grooming-vet",
    icon: "🐾",
    accent: "#d97706",
    softBg: "#fffbeb",
    border: "#fde68a",
    tagline: "Gentle doorstep bath, nail trim, de-shedding & vet checkups.",
    estimatorLabel: "Pet Care Customizer",
    highlights: ["Pet-safe herbal shampoos", "Stress-free home grooming"],
    prepTips: ["Keep vaccination card handy for vet visits"],
    fields: [
      { key: "petType", label: "Pet Size", type: "chips", defaultValue: "Small Dog / Cat", options: [{ label: "Small Dog / Cat", value: "Small Dog / Cat" }, { label: "Medium Breed", value: "Medium Breed", priceDelta: 200 }, { label: "Large Breed", value: "Large Breed", priceDelta: 400 }] },
    ],
  },
  "yoga-fitness-trainer": {
    slug: "yoga-fitness-trainer",
    icon: "🧘",
    accent: "#0d9488",
    softBg: "#f0fdfa",
    border: "#99f6e4",
    tagline: "Certified yoga, weight-loss & senior mobility coaches at home.",
    estimatorLabel: "Fitness Coaching Customizer",
    highlights: ["Personalized routine", "Trial session available"],
    prepTips: ["Keep yoga mat & ventilated space ready"],
    fields: [
      { key: "goal", label: "Focus Goal", type: "chips", defaultValue: "General Wellness", options: [{ label: "General Wellness", value: "General Wellness" }, { label: "Weight Loss", value: "Weight Loss" }, { label: "Senior / Rehab", value: "Senior / Rehab", priceDelta: 100 }] },
    ],
  },
  "home-lab-diagnostics": {
    slug: "home-lab-diagnostics",
    icon: "🧪",
    accent: "#0284c7",
    softBg: "#f0f9ff",
    border: "#bae6fd",
    tagline: "Hygienic morning blood & urine sample collection from home.",
    estimatorLabel: "Lab Sample Pickup Customizer",
    highlights: ["Sterile sealed vacutainers", "Digital report on WhatsApp/Email"],
    prepTips: ["Observe 8–12 hr fasting if ordered by doctor"],
    fields: [
      { key: "fasting", label: "Morning Fasting Slot (6–9 AM)", type: "toggle", defaultValue: true },
      { key: "patients", label: "Patients Count", type: "counter", defaultValue: 1, min: 1, max: 5, unitPriceDelta: 150 },
    ],
  },
  "interior-false-ceiling": {
    slug: "interior-false-ceiling",
    icon: "🏛️",
    accent: "#7c3aed",
    softBg: "#f5f3ff",
    border: "#ddd6fe",
    tagline: "POP/Gypsum false ceiling, fluted panels & modular consultation.",
    estimatorLabel: "Interior Scope & Measurement",
    highlights: ["Laser-leveled framing", "Milestone BOQ approval"],
    prepTips: ["Share room dimensions & inspiration photo"],
    fields: [
      { key: "dimensions", label: "Approx Area (L × W ft)", type: "dimensions", defaultValue: "10x12", unitPriceDelta: 35, placeholder: "e.g. 10x12" },
    ],
  },
  "welding-glass-fabrication": {
    slug: "welding-glass-fabrication",
    icon: "🔥",
    accent: "#b45309",
    softBg: "#fffbeb",
    border: "#fde68a",
    tagline: "Gate hinge welding, balcony safety grill & toughened glass work.",
    estimatorLabel: "Welding & Fabrication Customizer",
    highlights: ["On-site arc welding", "Heavy-gauge material options"],
    prepTips: ["Provide nearby 16A power socket"],
    fields: [
      { key: "dimensions", label: "Grill / Glass Size (L × H ft)", type: "dimensions", defaultValue: "4x6", unitPriceDelta: 25, placeholder: "e.g. 4x6" },
    ],
  },
  "generator-dg-repair": {
    slug: "generator-dg-repair",
    icon: "⚙️",
    accent: "#475569",
    softBg: "#f8fafc",
    border: "#cbd5e1",
    tagline: "Commercial & home DG set servicing, AVR repair & AMC.",
    estimatorLabel: "Generator / DG Customizer",
    highlights: ["Load bank & voltage test", "Genuine filter kits"],
    prepTips: ["Share DG kVA rating & fault symptoms"],
    fields: [
      { key: "kva", label: "DG Capacity", type: "chips", defaultValue: "5-15 kVA", options: [{ label: "5-15 kVA", value: "5-15 kVA" }, { label: "20-62.5 kVA", value: "20-62.5 kVA", priceDelta: 500 }, { label: "82+ kVA", value: "82+ kVA", priceDelta: 1200 }] },
    ],
  },
  "agri-equipment-spray": {
    slug: "agri-equipment-spray",
    icon: "🌾",
    accent: "#15803d",
    softBg: "#f0fdf4",
    border: "#bbf7d0",
    tagline: "Power sprayer, rotavator & farm equipment hire by bigha/hour.",
    estimatorLabel: "Farm Service Customizer",
    highlights: ["On-time field arrival", "Transparent per-bigha rate"],
    prepTips: ["Share farm landmark & water source"],
    fields: [
      { key: "bigha", label: "Area (Bigha)", type: "counter", defaultValue: 2, min: 1, max: 30, unitPriceDelta: 200 },
    ],
  },
  "mehndi-saree-draping": {
    slug: "mehndi-saree-draping",
    icon: "🌺",
    accent: "#be185d",
    softBg: "#fdf2f8",
    border: "#fbcfe8",
    tagline: "Organic bridal mehndi & neat pleated saree/lehenga draping.",
    estimatorLabel: "Mehndi & Draping Customizer",
    highlights: ["100% natural chemical-free henna", "Home visit on function day"],
    prepTips: ["Wash hands without oil/lotion before mehndi"],
    fields: [
      { key: "package", label: "Package", type: "chips", defaultValue: "Guest Mehndi", options: [{ label: "Guest Mehndi", value: "Guest Mehndi" }, { label: "Bridal Full", value: "Bridal Full", priceDelta: 2000 }, { label: "Saree Draping", value: "Saree Draping", priceDelta: 300 }] },
    ],
  },
  "water-tanker-jars": {
    slug: "water-tanker-jars",
    icon: "🚛",
    accent: "#0284c7",
    softBg: "#f0f9ff",
    border: "#bae6fd",
    tagline: "Sealed 20L RO drinking jars & 3,000L/5,000L emergency tankers.",
    estimatorLabel: "Water Delivery Customizer",
    highlights: ["Hygienic TDS-tested water", "Scheduled daily or urgent drop"],
    prepTips: ["Keep empty jars ready for exchange"],
    fields: [
      { key: "jars", label: "20L Jars / Tankers", type: "counter", defaultValue: 2, min: 1, max: 20, unitPriceDelta: 35 },
    ],
  },
  "legal-notary-ca": {
    slug: "legal-notary-ca",
    icon: "⚖️",
    accent: "#334155",
    softBg: "#f8fafc",
    border: "#cbd5e1",
    tagline: "Rent agreements, affidavits, ITR/GST filing & property doc review.",
    estimatorLabel: "Legal & Tax Filing Customizer",
    highlights: ["Verified local advocate / CA", "Clear checklist & ack receipt"],
    prepTips: ["Keep Aadhaar, PAN & supporting papers ready"],
    fields: [
      { key: "docType", label: "Document / Filing Type", type: "chips", defaultValue: "Rent Agreement", options: [{ label: "Rent Agreement", value: "Rent Agreement" }, { label: "ITR / GST Filing", value: "ITR / GST Filing", priceDelta: 300 }, { label: "Affidavit / Notary", value: "Affidavit / Notary" }] },
    ],
  },
  "security-guards-bouncers": {
    slug: "security-guards-bouncers",
    icon: "🛡️",
    accent: "#1e293b",
    softBg: "#f1f5f9",
    border: "#cbd5e1",
    tagline: "Uniformed guards & event bouncers for weddings, shops & societies.",
    estimatorLabel: "Security Staffing Customizer",
    highlights: ["ID-verified trained personnel", "Uniformed 8h / 12h shifts"],
    prepTips: ["Specify gate count & shift timings"],
    fields: [
      { key: "guards", label: "Guards Count", type: "counter", defaultValue: 2, min: 1, max: 20, unitPriceDelta: 700 },
    ],
  },
  "music-dance-hobby-tutor": {
    slug: "music-dance-hobby-tutor",
    icon: "🎸",
    accent: "#9333ea",
    softBg: "#faf5ff",
    border: "#e9d5ff",
    tagline: "Home guitar, vocal, classical/bollywood dance & sketching tutors.",
    estimatorLabel: "Hobby Tutor Customizer",
    highlights: ["Beginner to graded levels", "Trial class option"],
    prepTips: ["Keep instrument or practice space ready"],
    fields: [
      { key: "discipline", label: "Art Form", type: "chips", defaultValue: "Guitar / Keyboard", options: [{ label: "Guitar / Keyboard", value: "Guitar / Keyboard" }, { label: "Vocal / Classical", value: "Vocal / Classical" }, { label: "Dance / Drawing", value: "Dance / Drawing" }] },
    ],
  },
  "scrap-kabadiwala-pickup": {
    slug: "scrap-kabadiwala-pickup",
    icon: "♻️",
    accent: "#15803d",
    softBg: "#f0fdf4",
    border: "#bbf7d0",
    tagline: "Doorstep digital-scale scrap pickup with instant UPI payout to you.",
    estimatorLabel: "Scrap & E-Waste Pickup",
    highlights: ["Certified digital weighing scale", "Instant UPI / Cash payment to you"],
    prepTips: ["Keep paper, metal & e-waste separated"],
    fields: [
      { key: "scrapNote", label: "Items Summary", type: "text", defaultValue: "", placeholder: "e.g. 15 kg newspapers, old cooler" },
    ],
  },
};

export function resolveServiceProfile(
  categorySlug?: string | null,
  categoryName?: string | null,
  serviceName?: string | null
): ServiceUiProfile {
  if (categorySlug && PROFILES[categorySlug]) {
    return PROFILES[categorySlug];
  }

  const hay = `${categorySlug ?? ""} ${categoryName ?? ""} ${serviceName ?? ""}`.toLowerCase();

  if (hay.includes("ac") || hay.includes("cool") || hay.includes("hvac")) return PROFILES["ac-service-repair"];
  if (hay.includes("plumb") || hay.includes("pipe") || hay.includes("water")) return PROFILES["plumbing-water"];
  if (hay.includes("electr") || hay.includes("wire") || hay.includes("solar")) return PROFILES["electrician-wiring"];
  if (hay.includes("clean") || hay.includes("maid")) return PROFILES["home-deep-cleaning"];
  if (hay.includes("tiffin") || hay.includes("meal") || hay.includes("food") || hay.includes("cater")) {
    return PROFILES["tiffin-home-meals"];
  }
  if (hay.includes("cab") || hay.includes("taxi") || hay.includes("auto") || hay.includes("tempo")) {
    return PROFILES["local-cabs-outstation"];
  }
  if (hay.includes("tuition") || hay.includes("coach") || hay.includes("teach")) return PROFILES["home-tuition"];
  if (hay.includes("salon") || hay.includes("beauty") || hay.includes("makeup")) return PROFILES["salon-women"];
  if (hay.includes("nurse") || hay.includes("physio") || hay.includes("care")) return PROFILES["home-nursing-care"];
  if (hay.includes("tent") || hay.includes("dj") || hay.includes("event") || hay.includes("photo")) {
    return PROFILES["tent-dj-event-decor"];
  }

  return {
    slug: categorySlug || "custom",
    icon: "✨",
    accent: "#2563eb",
    softBg: "#eff6ff",
    border: "#bfdbfe",
    tagline: `Verified local specialist for ${categoryName || serviceName || "this service"} with transparent pricing.`,
    estimatorLabel: `${categoryName || "Service"} Requirement Customizer`,
    highlights: [
      "KYC-verified local provider",
      "Upfront estimate approval before extra work",
      "7-day workmanship warranty",
    ],
    prepTips: [
      "Describe your exact requirement below so the provider arrives prepared",
      "Confirm access & timing before the scheduled slot",
    ],
    fields: [
      {
        key: "scope",
        label: "Service Scope",
        type: "chips",
        defaultValue: "Standard Visit",
        options: [
          { label: "Standard Visit", value: "Standard Visit" },
          { label: "Detailed / Multi-Item", value: "Detailed / Multi-Item", priceDelta: 200 },
          { label: "Full Setup / Package", value: "Full Setup", priceDelta: 500 },
        ],
      },
      {
        key: "quantity",
        label: "Units / Hours",
        type: "counter",
        defaultValue: 1,
        min: 1,
        max: 10,
        unitPriceDelta: 150,
      },
      {
        key: "notes",
        label: "Specific Requirement",
        type: "text",
        defaultValue: "",
        placeholder: "Any brand, size, or special instructions...",
      },
    ],
  };
}

export function computeEstimatedTotal(
  basePrice: number,
  profile: ServiceUiProfile,
  values: Record<string, string | number | boolean>
): number {
  let total = basePrice;
  for (const field of profile.fields) {
    const val = values[field.key] ?? field.defaultValue;
    if ((field.type === "chips" || field.type === "select") && field.options) {
      const opt = field.options.find((o) => o.value === String(val));
      if (opt?.priceDelta) total += opt.priceDelta;
    } else if (field.type === "counter" && field.unitPriceDelta) {
      const n = Math.max(field.min ?? 1, Number(val) || 1);
      total += (n - (field.min ?? 1)) * field.unitPriceDelta;
    } else if (field.type === "toggle" && field.unitPriceDelta && val === true) {
      total += field.unitPriceDelta;
    } else if (field.type === "multi_chips" && field.options) {
      const selected = Array.isArray(val) ? val : String(val || "").split(",").map((s) => s.trim()).filter(Boolean);
      for (const s of selected) {
        const opt = field.options.find((o) => o.value === s);
        if (opt?.priceDelta) total += opt.priceDelta;
      }
    } else if (field.type === "dimensions" && field.unitPriceDelta) {
      const m = String(val || "").toLowerCase().match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)/);
      if (m) {
        const area = Math.max(1, Number(m[1]) * Number(m[2]));
        total += Math.round(area * field.unitPriceDelta);
      }
    }
  }
  return Math.max(0, Math.round(total));
}

export function getDefaultProfileValues(profile: ServiceUiProfile): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const f of profile.fields) {
    out[f.key] = f.defaultValue;
  }
  return out;
}
