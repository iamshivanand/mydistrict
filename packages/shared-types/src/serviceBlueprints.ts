export type ServiceArchetype =
  | "REPAIR"
  | "SPACE_ASSET"
  | "MOBILITY"
  | "PERSONAL_STYLE"
  | "RECURRING_CARE"
  | "EVENTS_HOSPITALITY"
  | "ADVISORY_DOCS";

export type ServiceOverlayKey =
  | "none"
  | "tiffin_menu"
  | "tailoring_measurements"
  | "puja_samagri"
  | "tuition_profile"
  | "nursing_brief"
  | "event_guest_builder";

export interface ModuleVisibilityConfig {
  photoCapture: boolean; // M2
  partsRateSheet: boolean; // M3
  scopeMatrix: boolean; // M4
  routeAccess: boolean; // M5
  schedulePlanner: boolean; // M6
  responsibilityChecklist: boolean; // M7
  itemizedQuote: boolean; // M8
  completionProof: boolean; // M9
  requireCompletionProof: boolean; // Strict M9 gate before OTP completion
}

export interface PartsRateItem {
  name: string;
  minPrice: number;
  maxPrice: number;
  unit?: string;
}

export interface ScopeMatrixItem {
  key: string;
  label: string;
  icon: string;
  unitPrice: number;
  max?: number;
}

export interface SopReadingField {
  key: string;
  label: string;
  placeholder: string;
  unit?: string;
}

export interface RouteModuleConfig {
  showVehicleRec?: boolean;
  showFloors?: boolean;
  vehicleOptions?: string[];
}

export interface ServiceBlueprint {
  archetype: ServiceArchetype;
  modules: ModuleVisibilityConfig;
  photoPrompt: string;
  symptoms: string[];
  partsRates: PartsRateItem[];
  scopeMatrixTitle?: string;
  scopeMatrixItems: ScopeMatrixItem[];
  routeConfig?: RouteModuleConfig;
  scheduleMode?: "recurring" | "multi_day";
  providerBrings: string[];
  customerArranges: string[];
  sopReadings: SopReadingField[];
  overlay: ServiceOverlayKey;
}

const ARCHETYPE_DEFAULTS: Record<ServiceArchetype, Omit<ServiceBlueprint, "archetype">> = {
  REPAIR: {
    modules: {
      photoCapture: true,
      partsRateSheet: true,
      scopeMatrix: false,
      routeAccess: false,
      schedulePlanner: false,
      responsibilityChecklist: true,
      itemizedQuote: true,
      completionProof: true,
      requireCompletionProof: false,
    },
    photoPrompt: "Attach 1–3 photos of the faulty unit, leak, or error code (optional)",
    symptoms: ["Not starting / No power", "Unusual noise or vibration", "Leakage / Wiring fault", "Routine checkup"],
    partsRates: [
      { name: "Standard Inspection & Minor Consumables", minPrice: 0, maxPrice: 150, unit: "visit" },
      { name: "Replacement Switch / Capacitor / Valve", minPrice: 180, maxPrice: 550, unit: "piece" },
    ],
    scopeMatrixItems: [],
    providerBrings: ["Standard tool kit & multimeter", "Basic fasteners, tape & testing gear"],
    customerArranges: ["Power socket / water supply access", "Clear space around the appliance"],
    sopReadings: [
      { key: "postCheck", label: "Post-Repair Test Result", placeholder: "e.g. Working normal, zero leak" },
      { key: "partsChanged", label: "Parts Replaced (if any)", placeholder: "e.g. Brass angle valve" },
    ],
    overlay: "none",
  },
  SPACE_ASSET: {
    modules: {
      photoCapture: true,
      partsRateSheet: false,
      scopeMatrix: true,
      routeAccess: false,
      schedulePlanner: false,
      responsibilityChecklist: true,
      itemizedQuote: true,
      completionProof: true,
      requireCompletionProof: false,
    },
    photoPrompt: "Attach photos of the rooms, walls, or area to be serviced",
    symptoms: [],
    partsRates: [],
    scopeMatrixTitle: "Select Areas / Units",
    scopeMatrixItems: [
      { key: "room", label: "Standard Room", icon: "🛋️", unitPrice: 350, max: 10 },
      { key: "kitchen", label: "Kitchen", icon: "🍳", unitPrice: 450, max: 3 },
      { key: "bathroom", label: "Bathroom", icon: "🚿", unitPrice: 300, max: 6 },
      { key: "balcony", label: "Balcony / Terrace", icon: "🪴", unitPrice: 250, max: 4 },
    ],
    providerBrings: ["Equipment, eco-safe chemicals & protective sheets", "Trained crew & safety gear"],
    customerArranges: ["Running water & electricity connection", "Fragile / valuable items cleared"],
    sopReadings: [
      { key: "areaCovered", label: "Area / Units Completed", placeholder: "e.g. 2 Bedrooms + Kitchen" },
      { key: "handoverNote", label: "Handover Note", placeholder: "e.g. Dry time 2 hours" },
    ],
    overlay: "none",
  },
  MOBILITY: {
    modules: {
      photoCapture: true,
      partsRateSheet: false,
      scopeMatrix: true,
      routeAccess: true,
      schedulePlanner: false,
      responsibilityChecklist: true,
      itemizedQuote: true,
      completionProof: true,
      requireCompletionProof: false,
    },
    photoPrompt: "Attach photos of luggage, furniture, or items to be picked up",
    symptoms: [],
    partsRates: [],
    scopeMatrixTitle: "Select Items / Load",
    scopeMatrixItems: [
      { key: "carton", label: "Cartons / Bags", icon: "📦", unitPrice: 80, max: 30 },
      { key: "appliance", label: "Fridge / Washer", icon: "🧊", unitPrice: 250, max: 5 },
      { key: "bed", label: "Bed / Sofa", icon: "🛏️", unitPrice: 350, max: 5 },
    ],
    routeConfig: { showVehicleRec: true, showFloors: true, vehicleOptions: ["Auto / E-Rickshaw", "Tata Ace (Chota Hathi)", "14ft Pickup", "Sedan / SUV"] },
    providerBrings: ["Verified vehicle & driver", "Loading straps & basic ropes"],
    customerArranges: ["Items packed & ready at pickup gate", "Society entry / gate pass if required"],
    sopReadings: [
      { key: "odometerKm", label: "Trip Distance / Odometer", placeholder: "e.g. 14 km", unit: "km" },
      { key: "deliveryState", label: "Handover Condition", placeholder: "e.g. All items delivered intact" },
    ],
    overlay: "none",
  },
  PERSONAL_STYLE: {
    modules: {
      photoCapture: true,
      partsRateSheet: false,
      scopeMatrix: false,
      routeAccess: false,
      schedulePlanner: false,
      responsibilityChecklist: true,
      itemizedQuote: false,
      completionProof: true,
      requireCompletionProof: false,
    },
    photoPrompt: "Attach reference hairstyle, makeup look, or garment design photo",
    symptoms: [],
    partsRates: [],
    scopeMatrixItems: [],
    providerBrings: ["Sanitized tools, branded kit & single-use disposables", "Setup mat / mirror"],
    customerArranges: ["Well-lit seating area with power point", "2 towels & warm water if needed"],
    sopReadings: [
      { key: "styleNote", label: "Session Summary", placeholder: "e.g. Facial + cleanup completed" },
    ],
    overlay: "none",
  },
  RECURRING_CARE: {
    modules: {
      photoCapture: false,
      partsRateSheet: false,
      scopeMatrix: false,
      routeAccess: false,
      schedulePlanner: true,
      responsibilityChecklist: true,
      itemizedQuote: false,
      completionProof: true,
      requireCompletionProof: false,
    },
    photoPrompt: "Attach prescription, syllabus, or dietary note (optional)",
    symptoms: [],
    partsRates: [],
    scopeMatrixItems: [],
    scheduleMode: "recurring",
    providerBrings: ["ID-verified background checked specialist", "Required session materials"],
    customerArranges: ["Clear daily/shift instructions", "Emergency contact number"],
    sopReadings: [
      { key: "sessionStatus", label: "Session / Shift Completed", placeholder: "e.g. Day 1 completed on time" },
    ],
    overlay: "none",
  },
  EVENTS_HOSPITALITY: {
    modules: {
      photoCapture: true,
      partsRateSheet: false,
      scopeMatrix: false,
      routeAccess: false,
      schedulePlanner: true,
      responsibilityChecklist: true,
      itemizedQuote: true,
      completionProof: true,
      requireCompletionProof: false,
    },
    photoPrompt: "Attach venue photo or decor/stage inspiration image",
    symptoms: [],
    partsRates: [],
    scopeMatrixItems: [],
    scheduleMode: "multi_day",
    providerBrings: ["Setup crew, equipment & props", "On-time venue coordination"],
    customerArranges: ["Venue permission & power connection", "Final guest count 24h prior"],
    sopReadings: [
      { key: "deliverables", label: "Setup / Deliverables Check", placeholder: "e.g. Stage & sound tested" },
    ],
    overlay: "event_guest_builder",
  },
  ADVISORY_DOCS: {
    modules: {
      photoCapture: true,
      partsRateSheet: false,
      scopeMatrix: false,
      routeAccess: false,
      schedulePlanner: false,
      responsibilityChecklist: true,
      itemizedQuote: true,
      completionProof: true,
      requireCompletionProof: false,
    },
    photoPrompt: "Attach clear photos of documents/IDs to be verified or filed",
    symptoms: [],
    partsRates: [],
    scopeMatrixItems: [],
    providerBrings: ["Verified consultant / notary stamp", "Filing & acknowledgement receipt"],
    customerArranges: ["Original Aadhaar / PAN / Property papers", "Registered mobile for OTP"],
    sopReadings: [
      { key: "ackNumber", label: "Filing / Receipt Reference", placeholder: "e.g. Ack #2026-8841" },
    ],
    overlay: "none",
  },
};

type PartialBlueprintOverride = Partial<Omit<ServiceBlueprint, "modules" | "archetype">> & {
  archetype: ServiceArchetype;
  modules?: Partial<ModuleVisibilityConfig>;
};

const SLUG_OVERRIDES: Record<string, PartialBlueprintOverride> = {
  // ---- 1. DIAGNOSTIC & REPAIR (10 existing + 2 future) ----
  "plumbing-water": {
    archetype: "REPAIR",
    photoPrompt: "Photo of leaking tap, pipe joint, or overhead tank",
    symptoms: ["Tap dripping / loose mixer", "Concealed pipe leak", "Blocked drain / sink", "Overhead tank overflow"],
    partsRates: [
      { name: "Tap Spindle / Washer", minPrice: 80, maxPrice: 200, unit: "piece" },
      { name: "Brass Angle Valve / Jet Spray", minPrice: 250, maxPrice: 650, unit: "piece" },
      { name: "PVC / CPVC Elbow & Solvent", minPrice: 120, maxPrice: 350, unit: "set" },
    ],
    sopReadings: [
      { key: "leakTest", label: "Pressure / Leak Test", placeholder: "Zero drip after 10-min check" },
    ],
  },
  "electrician-wiring": {
    archetype: "REPAIR",
    photoPrompt: "Photo of burnt switchboard, MCB box, or appliance point",
    symptoms: ["MCB tripping repeatedly", "Burnt socket / switch", "Fan regulator / capacitor", "Inverter wiring check"],
    partsRates: [
      { name: "Modular Switch / 6A Socket", minPrice: 90, maxPrice: 220, unit: "piece" },
      { name: "16A Power Socket / MCB", minPrice: 220, maxPrice: 480, unit: "piece" },
      { name: "Ceiling Fan Capacitor (2.5mfd)", minPrice: 80, maxPrice: 160, unit: "piece" },
    ],
    sopReadings: [
      { key: "voltageCheck", label: "Voltage / Earthing Check", placeholder: "e.g. 228V AC, Earthing OK" },
    ],
  },
  "ac-service-repair": {
    archetype: "REPAIR",
    photoPrompt: "Photo of AC indoor/outdoor unit or display error code",
    symptoms: ["Low / No cooling", "Water dripping indoors", "Gas leak suspected", "Foam jet seasonal service"],
    partsRates: [
      { name: "Outdoor Capacitor (36/45 mfd)", minPrice: 350, maxPrice: 650, unit: "piece" },
      { name: "R32 / R410A Gas Top-Up", minPrice: 1400, maxPrice: 2200, unit: "unit" },
      { name: "Drain Pipe Flush / Insulation Tape", minPrice: 150, maxPrice: 350, unit: "set" },
    ],
    providerBrings: ["Jet pressure pump & AC service jacket", "Manifold gauge & leak detector"],
    customerArranges: ["Bucket & nearby water tap", "Ladder/stool if unit is above 9 ft"],
    sopReadings: [
      { key: "tempBefore", label: "Grill Temp Before (°C)", placeholder: "e.g. 24°C", unit: "°C" },
      { key: "tempAfter", label: "Grill Temp After (°C)", placeholder: "e.g. 9.5°C", unit: "°C" },
    ],
  },
  "appliance-repair": {
    archetype: "REPAIR",
    photoPrompt: "Photo of washing machine/fridge model sticker or error display",
    symptoms: ["Not cooling / heating", "Spin / drum error", "Water inlet / drain jam", "PCB / thermostat fault"],
    partsRates: [
      { name: "Thermostat / Relay / Drain Pump", minPrice: 450, maxPrice: 1200, unit: "piece" },
      { name: "Inlet Solenoid Valve", minPrice: 380, maxPrice: 750, unit: "piece" },
    ],
  },
  "ro-water-purifier": {
    archetype: "REPAIR",
    photoPrompt: "Photo of RO purifier unit and storage tank",
    symptoms: ["Low water flow", "Bad taste / high TDS", "Pump noise / vibration", "Full annual filter kit"],
    partsRates: [
      { name: "Sediment + Carbon Pre-Filter Set", minPrice: 450, maxPrice: 750, unit: "pair" },
      { name: "RO Membrane (80 GPD)", minPrice: 950, maxPrice: 1550, unit: "piece" },
      { name: "Booster Pump (24V DC)", minPrice: 1400, maxPrice: 2100, unit: "piece" },
    ],
    sopReadings: [
      { key: "tdsBefore", label: "TDS Before (ppm)", placeholder: "e.g. 420 ppm", unit: "ppm" },
      { key: "tdsAfter", label: "TDS After (ppm)", placeholder: "e.g. 55 ppm", unit: "ppm" },
    ],
  },
  "inverter-battery-solar": {
    archetype: "REPAIR",
    photoPrompt: "Photo of inverter display, battery terminals, or solar panels",
    symptoms: ["Backup drains too fast", "Inverter overload / beep", "Terminal corrosion", "Solar panel dust cleaning"],
    partsRates: [
      { name: "Distilled Battery Water (5L)", minPrice: 120, maxPrice: 200, unit: "can" },
      { name: "Heavy Brass Terminal Clamp", minPrice: 150, maxPrice: 300, unit: "pair" },
    ],
    sopReadings: [
      { key: "batteryVoltage", label: "Battery Charge Voltage", placeholder: "e.g. 13.6V DC", unit: "V" },
    ],
  },
  "borewell-submersible": {
    archetype: "REPAIR",
    photoPrompt: "Photo of starter panel, motor head, or borewell cap",
    symptoms: ["Starter tripping", "Motor humming / no water", "Low discharge pressure", "Starter capacitor burnt"],
    partsRates: [
      { name: "Start/Run Capacitor Set", minPrice: 300, maxPrice: 650, unit: "set" },
      { name: "Submersible Control Panel Relay", minPrice: 450, maxPrice: 900, unit: "piece" },
    ],
  },
  "two-wheeler-mechanic": {
    archetype: "REPAIR",
    photoPrompt: "Photo of bike/scooty issue or punctured tyre",
    symptoms: ["Self/kick start failure", "Flat tyre / puncture", "Engine oil & filter service", "Brake / clutch cable snap"],
    partsRates: [
      { name: "Engine Oil (10W30 / 20W40)", minPrice: 320, maxPrice: 520, unit: "litre" },
      { name: "Spark Plug / Brake Shoe", minPrice: 140, maxPrice: 380, unit: "piece" },
    ],
    sopReadings: [
      { key: "testRide", label: "Road / Idle Check", placeholder: "Starts in 1 crank, brakes OK" },
    ],
  },
  "laptop-computer-repair": {
    archetype: "REPAIR",
    photoPrompt: "Photo of laptop screen, BSOD error, or hinge damage",
    symptoms: ["Very slow / Windows hang", "SSD / RAM upgrade", "No display / hinge broken", "Wi-Fi / printer setup"],
    partsRates: [
      { name: "256GB / 512GB NVMe SSD", minPrice: 1650, maxPrice: 3400, unit: "piece" },
      { name: "8GB DDR4 Laptop RAM", minPrice: 1400, maxPrice: 2200, unit: "stick" },
    ],
    customerArranges: ["Backup of critical files before OS reinstall", "Laptop charger"],
  },
  "mobile-tablet-repair": {
    archetype: "REPAIR",
    photoPrompt: "Photo of cracked screen or swollen battery",
    symptoms: ["Cracked glass / touch issue", "Battery draining fast", "Charging port loose", "Speaker / mic muffled"],
    partsRates: [
      { name: "Charging Flex / Sub-board", minPrice: 350, maxPrice: 750, unit: "piece" },
      { name: "Original-Grade Battery", minPrice: 800, maxPrice: 1800, unit: "piece" },
    ],
  },
  "car-mechanic-roadside": {
    archetype: "REPAIR",
    modules: { routeAccess: true },
    photoPrompt: "Photo of dashboard warning lights, flat tyre, or engine bay",
    symptoms: ["Battery dead (Jumpstart)", "Flat tyre / spare change", "Overheating / coolant leak", "Periodic oil & filter service"],
    partsRates: [
      { name: "Jumpstart / Emergency Assistance", minPrice: 299, maxPrice: 599, unit: "visit" },
      { name: "5W30 Synthetic Engine Oil (4L)", minPrice: 1600, maxPrice: 2600, unit: "pack" },
    ],
    routeConfig: { showFloors: false, showVehicleRec: false },
    sopReadings: [
      { key: "batteryHealth", label: "Alternator / Battery Voltage", placeholder: "e.g. 14.1V running" },
    ],
  },
  "generator-dg-repair": {
    archetype: "REPAIR",
    photoPrompt: "Photo of DG control panel, fuel filter, or oil leak",
    symptoms: ["DG fails to crank", "Low voltage output", "Excess smoke / fuel leak", "Periodic oil & filter AMC"],
    partsRates: [
      { name: "Diesel Fuel & Oil Filter Kit", minPrice: 650, maxPrice: 1450, unit: "kit" },
      { name: "AVR Voltage Regulator", minPrice: 1200, maxPrice: 2800, unit: "piece" },
    ],
  },

  // ---- 2. SPACE, AREA & ASSET CARE (7 existing + 3 future) ----
  "home-deep-cleaning": {
    archetype: "SPACE_ASSET",
    scopeMatrixTitle: "Tap Rooms & Zones to Clean",
    scopeMatrixItems: [
      { key: "bedroom", label: "Bedroom", icon: "🛏️", unitPrice: 450, max: 6 },
      { key: "living", label: "Living / Dining", icon: "🛋️", unitPrice: 550, max: 3 },
      { key: "kitchen", label: "Kitchen Degreasing", icon: "🍳", unitPrice: 650, max: 2 },
      { key: "bathroom", label: "Bathroom Scrub", icon: "🚿", unitPrice: 350, max: 6 },
      { key: "sofa", label: "Sofa Seat (Shampoo)", icon: "🪑", unitPrice: 140, max: 12 },
    ],
  },
  "house-painting": {
    archetype: "SPACE_ASSET",
    scopeMatrixTitle: "Select Walls / Rooms / Doors",
    scopeMatrixItems: [
      { key: "room", label: "Standard Room", icon: "🎨", unitPrice: 2200, max: 8 },
      { key: "ceiling", label: "Ceiling Coat", icon: "⬆️", unitPrice: 700, max: 8 },
      { key: "door", label: "Door / Frame Polish", icon: "🚪", unitPrice: 950, max: 12 },
    ],
    providerBrings: ["Rollers, putty knives, masking tape & floor sheets", "Sample shade card"],
    customerArranges: ["Confirm paint brand (Asian Paints / Berger / Nerolac)", "Move furniture to center of room"],
  },
  "pest-control": {
    archetype: "SPACE_ASSET",
    scopeMatrixTitle: "Select Treatment Zones",
    scopeMatrixItems: [
      { key: "kitchen", label: "Kitchen Gel", icon: "🐜", unitPrice: 399, max: 2 },
      { key: "room", label: "Room Spray", icon: "🛏️", unitPrice: 250, max: 8 },
      { key: "wood", label: "Termite Drill Point", icon: "🪵", unitPrice: 180, max: 20 },
    ],
    sopReadings: [
      { key: "chemicalUsed", label: "Treatment & Re-entry Time", placeholder: "Odorless gel, safe immediately" },
    ],
  },
  "waterproofing-masonry": {
    archetype: "SPACE_ASSET",
    scopeMatrixTitle: "Select Affected Areas",
    scopeMatrixItems: [
      { key: "roof100", label: "Roof Patch (100 sq.ft)", icon: "🏠", unitPrice: 1200, max: 20 },
      { key: "bathroom", label: "Bathroom Tile Grout", icon: "🚿", unitPrice: 650, max: 6 },
      { key: "wall", label: "Damp Wall Coat", icon: "🧱", unitPrice: 800, max: 10 },
    ],
  },
  "carpentry-furniture": {
    archetype: "SPACE_ASSET",
    scopeMatrixTitle: "Select Carpentry Tasks",
    scopeMatrixItems: [
      { key: "hinge", label: "Hinge / Channel Fix", icon: "🔩", unitPrice: 150, max: 15 },
      { key: "lock", label: "Door Lock Install", icon: "🔐", unitPrice: 250, max: 8 },
      { key: "bed", label: "Bed / Wardrobe Assembly", icon: "🛏️", unitPrice: 599, max: 4 },
    ],
  },
  "cctv-security": {
    archetype: "SPACE_ASSET",
    scopeMatrixTitle: "Select Camera & DVR Points",
    scopeMatrixItems: [
      { key: "outdoor", label: "Outdoor Bullet Cam", icon: "📹", unitPrice: 450, max: 16 },
      { key: "indoor", label: "Indoor Dome Cam", icon: "🎥", unitPrice: 350, max: 16 },
      { key: "dvr", label: "DVR + Mobile App Setup", icon: "📱", unitPrice: 500, max: 2 },
    ],
    sopReadings: [
      { key: "camsOnline", label: "Cameras Online & Mobile View", placeholder: "4/4 cams recording + app live" },
    ],
  },
  "car-wash-detailing": {
    archetype: "SPACE_ASSET",
    scopeMatrixTitle: "Select Vehicle & Add-Ons",
    scopeMatrixItems: [
      { key: "hatch", label: "Hatchback / Sedan", icon: "🚗", unitPrice: 399, max: 4 },
      { key: "suv", label: "SUV / MUV", icon: "🚙", unitPrice: 499, max: 4 },
      { key: "wax", label: "Ceramic / Wax Coat", icon: "✨", unitPrice: 299, max: 4 },
    ],
  },
  "gardening-lawn-care": {
    archetype: "SPACE_ASSET",
    modules: { schedulePlanner: true },
    scheduleMode: "recurring",
    photoPrompt: "Attach photos of your lawn, terrace pots, or hedges",
    scopeMatrixTitle: "Select Lawn & Plant Scope",
    scopeMatrixItems: [
      { key: "lawn", label: "Lawn Trim (250 sq.ft)", icon: "🌿", unitPrice: 300, max: 15 },
      { key: "pots", label: "Potted Plants (5 pots)", icon: "🪴", unitPrice: 150, max: 20 },
      { key: "tree", label: "Heavy Pruning / Hedge", icon: "🌳", unitPrice: 350, max: 6 },
    ],
  },
  "interior-false-ceiling": {
    archetype: "SPACE_ASSET",
    photoPrompt: "Attach room photo and ceiling/wall inspiration design",
    scopeMatrixTitle: "Select Interior / Ceiling Scope",
    scopeMatrixItems: [
      { key: "ceiling100", label: "False Ceiling (100 sq.ft)", icon: "🏛️", unitPrice: 4500, max: 20 },
      { key: "panel", label: "PVC / Fluted Wall Panel", icon: "🪵", unitPrice: 1800, max: 15 },
      { key: "design3d", label: "3D Layout Visit", icon: "📐", unitPrice: 499, max: 2 },
    ],
  },
  "welding-glass-fabrication": {
    archetype: "SPACE_ASSET",
    photoPrompt: "Attach photo of balcony, window grill, or broken glass frame",
    scopeMatrixTitle: "Select Fabrication Items",
    scopeMatrixItems: [
      { key: "weld", label: "Gate / Grill Weld Spot", icon: "🔥", unitPrice: 250, max: 10 },
      { key: "mesh", label: "Mosquito / Safety Mesh", icon: "🪟", unitPrice: 450, max: 12 },
      { key: "glass", label: "Toughened Glass Fit", icon: "🪞", unitPrice: 900, max: 8 },
    ],
  },
  "agri-equipment-spray": {
    archetype: "SPACE_ASSET",
    modules: { routeAccess: true },
    routeConfig: { showFloors: false, showVehicleRec: false },
    photoPrompt: "Attach photo of field, crop, or sprayer/pump equipment",
    scopeMatrixTitle: "Select Acreage / Equipment",
    scopeMatrixItems: [
      { key: "bigha", label: "Spray per Bigha", icon: "🌾", unitPrice: 250, max: 40 },
      { key: "rotavator", label: "Tractor / Till Hour", icon: "🚜", unitPrice: 700, max: 12 },
    ],
  },

  // ---- 3. MOBILITY, SHIFTING & PICKUP (4 existing + 3 future) ----
  "packers-movers": {
    archetype: "MOBILITY",
    scopeMatrixTitle: "Household Shifting Inventory",
    scopeMatrixItems: [
      { key: "bed", label: "Double Bed / Wardrobe", icon: "🛏️", unitPrice: 450, max: 6 },
      { key: "sofa", label: "Sofa Set / Dining", icon: "🛋️", unitPrice: 400, max: 4 },
      { key: "appliance", label: "Fridge / Washing Machine", icon: "🧊", unitPrice: 350, max: 5 },
      { key: "carton", label: "Packed Cartons", icon: "📦", unitPrice: 90, max: 40 },
    ],
    routeConfig: { showVehicleRec: true, showFloors: true, vehicleOptions: ["Tata Ace (1BHK)", "Bolero Pickup (1-2BHK)", "14ft Eicher (2-3BHK)"] },
  },
  "auto-tempo-loader": {
    archetype: "MOBILITY",
    scopeMatrixTitle: "Goods / Load Estimate",
    scopeMatrixItems: [
      { key: "bags", label: "Sacks / Cartons", icon: "📦", unitPrice: 40, max: 50 },
      { key: "furniture", label: "Heavy Furniture / Drum", icon: "🪑", unitPrice: 150, max: 10 },
    ],
    routeConfig: { showVehicleRec: true, showFloors: true, vehicleOptions: ["E-Rickshaw Loader", "Tata Ace (Chota Hathi)", "Tractor Trolley"] },
  },
  "local-cabs-outstation": {
    archetype: "MOBILITY",
    modules: { scopeMatrix: false },
    photoPrompt: "Attach flight/train ticket or pickup landmark photo (optional)",
    routeConfig: { showVehicleRec: true, showFloors: false, vehicleOptions: ["Hatchback (WagonR)", "AC Sedan (Dzire/Etios)", "7-Seater SUV (Ertiga/Innova)"] },
    sopReadings: [
      { key: "startKm", label: "Start Odometer (km)", placeholder: "e.g. 42,110" },
      { key: "endKm", label: "End Odometer (km)", placeholder: "e.g. 42,195" },
    ],
  },
  "laundry-dry-cleaning": {
    archetype: "MOBILITY",
    routeConfig: { showVehicleRec: false, showFloors: false },
    photoPrompt: "Attach photo of delicate stain or embroidery garment",
    scopeMatrixTitle: "Select Garments for Pickup",
    scopeMatrixItems: [
      { key: "dailyKg", label: "Wash & Fold (Kg)", icon: "👕", unitPrice: 65, max: 25 },
      { key: "suit", label: "Suit / Blazer (Dry Clean)", icon: "🤵", unitPrice: 220, max: 10 },
      { key: "saree", label: "Saree / Lehenga", icon: "👘", unitPrice: 280, max: 10 },
      { key: "blanket", label: "Blanket / Quilt", icon: "🛌", unitPrice: 250, max: 8 },
    ],
    sopReadings: [
      { key: "pieceCount", label: "Garments Returned Count", placeholder: "e.g. 12 pieces sealed" },
    ],
  },
  "driver-on-demand": {
    archetype: "MOBILITY",
    modules: { scopeMatrix: false, schedulePlanner: true },
    scheduleMode: "recurring",
    routeConfig: { showVehicleRec: false, showFloors: false },
    photoPrompt: "Optional: Photo of car/route note",
    providerBrings: ["Verified driver with valid DL", "Live trip tracking"],
    customerArranges: ["Valid car RC, Insurance & PUC in vehicle", "Fuel for the trip"],
    sopReadings: [
      { key: "tripHours", label: "Total Trip Hours & KM", placeholder: "e.g. 6 hrs / 72 km" },
    ],
  },
  "water-tanker-jars": {
    archetype: "MOBILITY",
    modules: { schedulePlanner: true },
    scheduleMode: "recurring",
    routeConfig: { showVehicleRec: false, showFloors: true },
    photoPrompt: "Attach photo of storage tank inlet or jar rack",
    scopeMatrixTitle: "Select Jars / Tanker Volume",
    scopeMatrixItems: [
      { key: "jar20", label: "20L Sealed RO Jar", icon: "💧", unitPrice: 35, max: 30 },
      { key: "tanker3k", label: "3,000L Water Tanker", icon: "🚛", unitPrice: 900, max: 5 },
    ],
  },
  "scrap-kabadiwala-pickup": {
    archetype: "MOBILITY",
    modules: { itemizedQuote: false },
    routeConfig: { showVehicleRec: false, showFloors: true },
    photoPrompt: "Snap a photo of newspapers, iron, plastic, or e-waste pile",
    scopeMatrixTitle: "Approx Scrap Items (Estimated Value Paid to You)",
    scopeMatrixItems: [
      { key: "paperKg", label: "Newspaper / Books (kg)", icon: "📰", unitPrice: 0, max: 100 },
      { key: "ironKg", label: "Iron / Metal (kg)", icon: "🔩", unitPrice: 0, max: 100 },
      { key: "ewaste", label: "Old Fridge / AC / TV", icon: "📺", unitPrice: 0, max: 10 },
    ],
    providerBrings: ["Digital weighing scale", "Instant UPI / Cash payout for scrap"],
    customerArranges: ["Separate wet waste from dry scrap", "Keep items accessible for pickup"],
    sopReadings: [
      { key: "weightSlip", label: "Total Weight & Paid Amount", placeholder: "e.g. 24 kg · Paid ₹620 UPI" },
    ],
  },

  // ---- 4. PERSONAL STYLE & CUSTOM FIT (3 existing + 1 future) ----
  "salon-women": {
    archetype: "PERSONAL_STYLE",
    photoPrompt: "Attach reference makeup, mehndi, or hairstyle photo",
  },
  "mens-grooming": {
    archetype: "PERSONAL_STYLE",
    photoPrompt: "Attach reference haircut or beard style photo",
  },
  "tailoring-boutique": {
    archetype: "PERSONAL_STYLE",
    photoPrompt: "Attach fabric, neck design, or blouse reference photo",
    overlay: "tailoring_measurements",
    providerBrings: ["Measuring tape, chalk & sample catalog", "Home pickup & trial delivery"],
    customerArranges: ["Unstitched fabric & lining (astar) if not included", "Best-fitting sample garment if preferred"],
  },
  "mehndi-saree-draping": {
    archetype: "PERSONAL_STYLE",
    modules: { schedulePlanner: true },
    scheduleMode: "multi_day",
    photoPrompt: "Attach bridal mehndi design or saree draping style photo",
  },

  // ---- 5. RECURRING HOME & CARE (4 existing + 4 future) ----
  "tiffin-home-meals": {
    archetype: "RECURRING_CARE",
    overlay: "tiffin_menu",
    providerBrings: ["Freshly cooked hygienic hot tiffin", "Leak-proof food-grade containers"],
    customerArranges: ["Return previous tiffin box at next delivery", "Notify skip/pause before 8 AM"],
  },
  "maid-cook-babysitter": {
    archetype: "RECURRING_CARE",
    providerBrings: ["Aadhaar-verified helper", "Uniform / apron where applicable"],
    customerArranges: ["Cleaning supplies / groceries / kitchen tools", "Clear task list for first shift"],
  },
  "home-nursing-care": {
    archetype: "RECURRING_CARE",
    modules: { photoCapture: true },
    photoPrompt: "Attach doctor prescription or discharge summary (optional)",
    overlay: "nursing_brief",
    sopReadings: [
      { key: "vitals", label: "Vitals / Session Log", placeholder: "BP 120/80, Meds given on time" },
    ],
  },
  "home-tuition": {
    archetype: "RECURRING_CARE",
    overlay: "tuition_profile",
    sopReadings: [
      { key: "topics", label: "Topics Covered / Demo Feedback", placeholder: "Quadratic equations + weekly plan" },
    ],
  },
  "pet-grooming-vet": {
    archetype: "RECURRING_CARE",
    modules: { photoCapture: true },
    photoPrompt: "Attach photo of your pet or vaccination card",
    providerBrings: ["Pet-safe shampoo, clippers & sanitizer", "Leash / grooming table mat"],
    customerArranges: ["Warm water & quiet corner", "Vaccination record for vet visits"],
  },
  "yoga-fitness-trainer": {
    archetype: "RECURRING_CARE",
    overlay: "tuition_profile",
    providerBrings: ["Certified trainer & session plan", "Resistance bands / timer"],
    customerArranges: ["Yoga mat & ventilated space", "Any medical/knee/back restriction note"],
  },
  "home-lab-diagnostics": {
    archetype: "RECURRING_CARE",
    modules: { photoCapture: true, completionProof: true },
    photoPrompt: "Attach doctor test prescription photo",
    providerBrings: ["Sealed sterile vacutainers, gloves & ice-box", "Barcoded sample receipt"],
    customerArranges: ["8–12 hr overnight fasting if lipid/sugar test", "Aadhaar / patient age details"],
    sopReadings: [
      { key: "sampleBarcode", label: "Sample Barcode / Lab ID", placeholder: "e.g. LAB-2026-9941" },
    ],
  },
  "music-dance-hobby-tutor": {
    archetype: "RECURRING_CARE",
    overlay: "tuition_profile",
  },

  // ---- 6. EVENTS, RITUALS & HOSPITALITY (5 existing + 1 future) ----
  "catering-tiffin": {
    archetype: "EVENTS_HOSPITALITY",
    overlay: "tiffin_menu",
  },
  "catering-function-chefs": {
    archetype: "EVENTS_HOSPITALITY",
    overlay: "event_guest_builder",
    photoPrompt: "Attach menu list or event space photo",
  },
  "tent-dj-event-decor": {
    archetype: "EVENTS_HOSPITALITY",
    overlay: "event_guest_builder",
    photoPrompt: "Attach lawn/roof photo and mandap/stage inspiration",
  },
  "wedding-photography": {
    archetype: "EVENTS_HOSPITALITY",
    overlay: "event_guest_builder",
    photoPrompt: "Attach event itinerary or sample pose inspiration",
    sopReadings: [
      { key: "rawCount", label: "Photos / Clips Captured", placeholder: "e.g. 640 RAW + 18 reels" },
    ],
  },
  "pandit-puja": {
    archetype: "EVENTS_HOSPITALITY",
    overlay: "puja_samagri",
    photoPrompt: "Optional: Kundli / home altar photo",
    providerBrings: ["Vedic mantra vidhi & sankalp", "Havan / Puja samagri (if 'With Samagri' selected)"],
    customerArranges: ["Clean puja chauk / mat & fresh flowers/fruits", "Ghee, kalash & family members seated on time"],
  },
  "security-guards-bouncers": {
    archetype: "EVENTS_HOSPITALITY",
    overlay: "event_guest_builder",
    photoPrompt: "Attach venue entry map or event invite (optional)",
  },

  // ---- 7. ADVISORY & DOCS (1 future) ----
  "legal-notary-ca": {
    archetype: "ADVISORY_DOCS",
    photoPrompt: "Attach draft agreement, Form 16, or property document photo",
  },
};

function inferArchetype(hay: string): ServiceArchetype {
  if (/plumb|electr|ac|cool|repair|ro|purifier|inverter|solar|borewell|mechanic|laptop|mobile|dg|generator/.test(hay)) {
    return "REPAIR";
  }
  if (/clean|paint|pest|waterproof|carpent|cctv|car-wash|detail|garden|interior|weld|glass|agri/.test(hay)) {
    return "SPACE_ASSET";
  }
  if (/pack|mover|auto|tempo|cab|taxi|laundry|driver|tanker|scrap|kabadi/.test(hay)) {
    return "MOBILITY";
  }
  if (/salon|groom|tailor|boutique|mehndi|drap/.test(hay)) {
    return "PERSONAL_STYLE";
  }
  if (/tiffin|meal|maid|cook|nurs|tuition|pet|yoga|fitness|lab|blood|music|dance/.test(hay)) {
    return "RECURRING_CARE";
  }
  if (/cater|tent|dj|decor|photo|pandit|puja|security|bouncer/.test(hay)) {
    return "EVENTS_HOSPITALITY";
  }
  if (/legal|notary|tax|itr|ca/.test(hay)) {
    return "ADVISORY_DOCS";
  }
  return "REPAIR";
}

export function resolveServiceBlueprint(
  categorySlug?: string | null,
  categoryName?: string | null,
  dbUiConfig?: Record<string, unknown> | null
): ServiceBlueprint {
  const slug = categorySlug?.trim() || "";
  const override = slug ? SLUG_OVERRIDES[slug] : undefined;
  const archetype: ServiceArchetype =
    override?.archetype ?? inferArchetype(`${slug} ${categoryName ?? ""}`.toLowerCase());

  const base = ARCHETYPE_DEFAULTS[archetype];
  const merged: ServiceBlueprint = {
    archetype,
    ...base,
    ...override,
    modules: {
      ...base.modules,
      ...(override?.modules ?? {}),
    },
  };

  if (dbUiConfig && typeof dbUiConfig === "object") {
    const cfg = dbUiConfig as Record<string, unknown>;
    if (cfg.modules && typeof cfg.modules === "object") {
      merged.modules = {
        ...merged.modules,
        ...(cfg.modules as Partial<ModuleVisibilityConfig>),
      };
    }
    if (typeof cfg.overlay === "string") {
      merged.overlay = cfg.overlay as ServiceOverlayKey;
    }
    if (typeof cfg.photoPrompt === "string" && cfg.photoPrompt.trim()) {
      merged.photoPrompt = cfg.photoPrompt.trim();
    }
    if (Array.isArray(cfg.providerBrings)) {
      merged.providerBrings = cfg.providerBrings.map(String).filter(Boolean);
    }
    if (Array.isArray(cfg.customerArranges)) {
      merged.customerArranges = cfg.customerArranges.map(String).filter(Boolean);
    }
    if (Array.isArray(cfg.partsRates)) {
      merged.partsRates = cfg.partsRates as PartsRateItem[];
    }
    if (Array.isArray(cfg.scopeMatrixItems)) {
      merged.scopeMatrixItems = cfg.scopeMatrixItems as ScopeMatrixItem[];
    }
    if (Array.isArray(cfg.sopReadings)) {
      merged.sopReadings = cfg.sopReadings as SopReadingField[];
    }
  }

  return merged;
}

export function computeMatrixSubtotal(
  blueprint: ServiceBlueprint,
  matrixValues?: Record<string, number> | null
): number {
  if (!blueprint.modules.scopeMatrix || !matrixValues || typeof matrixValues !== "object") return 0;
  let sum = 0;
  for (const item of blueprint.scopeMatrixItems) {
    const qty = Math.max(0, Number(matrixValues[item.key] ?? 0) || 0);
    if (qty > 0 && item.unitPrice > 0) {
      sum += qty * item.unitPrice;
    }
  }
  return Math.round(sum);
}
