import "dotenv/config";
import { prisma } from "../src/utils/db";

export { prisma };

interface SeedCategory {
  name: string;
  slug: string;
  icon: string;
  requiresLocation?: boolean;
  requiresCertificate?: boolean;
  services: { name: string; basePrice: number; unit: string }[];
}

const BAREILLY_CATEGORIES: SeedCategory[] = [
  {
    name: "Plumbing & Water",
    slug: "plumbing-water",
    icon: "🔧",
    services: [
      { name: "Tap & Mixer Repair", basePrice: 199, unit: "visit" },
      { name: "Pipe Leakage Fix", basePrice: 299, unit: "visit" },
      { name: "Overhead Tank Cleaning", basePrice: 599, unit: "tank" },
    ],
  },
  {
    name: "Electrician & Wiring",
    slug: "electrician-wiring",
    icon: "⚡",
    services: [
      { name: "Switchboard & Socket Fix", basePrice: 179, unit: "visit" },
      { name: "Ceiling Fan Installation", basePrice: 249, unit: "unit" },
      { name: "MCB & Short-Circuit Repair", basePrice: 349, unit: "visit" },
    ],
  },
  {
    name: "AC Service & Repair",
    slug: "ac-service-repair",
    icon: "❄️",
    services: [
      { name: "Split AC Foam Jet Service", basePrice: 549, unit: "unit" },
      { name: "AC Gas Refill & Leak Check", basePrice: 1899, unit: "unit" },
      { name: "AC Installation / Uninstallation", basePrice: 1199, unit: "unit" },
    ],
  },
  {
    name: "Home Deep Cleaning",
    slug: "home-deep-cleaning",
    icon: "🧹",
    services: [
      { name: "Full 2BHK Deep Cleaning", basePrice: 2499, unit: "home" },
      { name: "Bathroom & Tile Scrubbing", basePrice: 449, unit: "bathroom" },
      { name: "Sofa & Carpet Shampooing", basePrice: 699, unit: "set" },
    ],
  },
  {
    name: "Pest Control",
    slug: "pest-control",
    icon: "🦟",
    services: [
      { name: "Cockroach & Ant Gel Treatment", basePrice: 799, unit: "home" },
      { name: "Termite Control (Deemak)", basePrice: 2999, unit: "home" },
      { name: "Mosquito & Dengue Fogging", basePrice: 599, unit: "visit" },
    ],
  },
  {
    name: "Salon for Women",
    slug: "salon-women",
    icon: "💆‍♀️",
    requiresLocation: true,
    services: [
      { name: "Glow Facial & Cleanup", basePrice: 799, unit: "session" },
      { name: "Full Arms & Legs Waxing", basePrice: 499, unit: "session" },
      { name: "Bridal & Party Makeup", basePrice: 3499, unit: "session" },
    ],
  },
  {
    name: "Men's Grooming & Salon",
    slug: "mens-grooming",
    icon: "💈",
    requiresLocation: true,
    services: [
      { name: "Haircut & Beard Styling", basePrice: 249, unit: "session" },
      { name: "De-Tan & Grooming Facial", basePrice: 599, unit: "session" },
      { name: "Head & Shoulder Relax Massage", basePrice: 349, unit: "session" },
    ],
  },
  {
    name: "Appliance Repair",
    slug: "appliance-repair",
    icon: "🧺",
    services: [
      { name: "Washing Machine Repair", basePrice: 349, unit: "visit" },
      { name: "Refrigerator Cooling Fix", basePrice: 349, unit: "visit" },
      { name: "Geyser & Microwave Repair", basePrice: 299, unit: "visit" },
    ],
  },
  {
    name: "RO & Water Purifier",
    slug: "ro-water-purifier",
    icon: "💧",
    services: [
      { name: "RO Filter & Membrane Service", basePrice: 449, unit: "service" },
      { name: "Full RO Annual Kit Replacement", basePrice: 1499, unit: "kit" },
    ],
  },
  {
    name: "Carpentry & Furniture",
    slug: "carpentry-furniture",
    icon: "🪚",
    services: [
      { name: "Door Lock & Hinge Repair", basePrice: 249, unit: "visit" },
      { name: "Bed & Wardrobe Assembly", basePrice: 599, unit: "unit" },
      { name: "Modular Kitchen Hinge Fix", basePrice: 399, unit: "visit" },
    ],
  },
  {
    name: "House Painting & Polish",
    slug: "house-painting",
    icon: "🎨",
    services: [
      { name: "1 Room Fresh Wall Painting", basePrice: 2299, unit: "room" },
      { name: "Wood & Door Melamine Polish", basePrice: 1499, unit: "door" },
    ],
  },
  {
    name: "Home Nursing & Elder Care",
    slug: "home-nursing-care",
    icon: "🩺",
    requiresCertificate: true,
    services: [
      { name: "12-Hr Patient Caretaker", basePrice: 899, unit: "shift" },
      { name: "Home Nurse Injection & Dressing", basePrice: 349, unit: "visit" },
      { name: "Physiotherapy Home Session", basePrice: 499, unit: "session" },
    ],
  },
  {
    name: "Maid, Cook & Babysitter",
    slug: "maid-cook-babysitter",
    icon: "🍳",
    services: [
      { name: "Home Cook (Trial / Day)", basePrice: 399, unit: "day" },
      { name: "Full-Day House Help", basePrice: 499, unit: "day" },
      { name: "Verified Babysitter / Nanny", basePrice: 599, unit: "shift" },
    ],
  },
  {
    name: "Packers & Movers",
    slug: "packers-movers",
    icon: "🚚",
    services: [
      { name: "Local Bareilly 1BHK Shifting", basePrice: 3499, unit: "move" },
      { name: "2BHK Packing & Loading", basePrice: 5499, unit: "move" },
    ],
  },
  {
    name: "CCTV & Smart Security",
    slug: "cctv-security",
    icon: "📹",
    services: [
      { name: "CCTV Camera Installation (4-Cam)", basePrice: 1499, unit: "setup" },
      { name: "DVR / Hard Disk Troubleshooting", basePrice: 399, unit: "visit" },
    ],
  },
  {
    name: "Inverter, Battery & Solar",
    slug: "inverter-battery-solar",
    icon: "🔋",
    services: [
      { name: "Inverter & Battery Setup", basePrice: 399, unit: "visit" },
      { name: "Rooftop Solar Panel Cleaning", basePrice: 699, unit: "kW" },
    ],
  },
  {
    name: "Borewell & Submersible Pump",
    slug: "borewell-submersible",
    icon: "🚰",
    services: [
      { name: "Submersible Motor Winding Check", basePrice: 499, unit: "visit" },
      { name: "Tullu / Booster Pump Repair", basePrice: 299, unit: "visit" },
    ],
  },
  {
    name: "Car Wash & Detailing",
    slug: "car-wash-detailing",
    icon: "🚗",
    services: [
      { name: "Doorstep Foam Wash & Vacuum", basePrice: 399, unit: "car" },
      { name: "Interior Deep Detailing", basePrice: 999, unit: "car" },
    ],
  },
  {
    name: "Two-Wheeler Mechanic",
    slug: "two-wheeler-mechanic",
    icon: "🛵",
    services: [
      { name: "Doorstep Bike / Scooty Service", basePrice: 449, unit: "bike" },
      { name: "Puncture & Battery Jumpstart", basePrice: 199, unit: "visit" },
    ],
  },
  {
    name: "Laptop & Computer Repair",
    slug: "laptop-computer-repair",
    icon: "💻",
    services: [
      { name: "Windows / SSD Upgrade & Tuneup", basePrice: 499, unit: "visit" },
      { name: "Printer & Wi-Fi Router Setup", basePrice: 299, unit: "visit" },
    ],
  },
  {
    name: "Mobile & Tablet Repair",
    slug: "mobile-tablet-repair",
    icon: "📱",
    services: [
      { name: "Screen / Battery Replacement Check", basePrice: 249, unit: "visit" },
      { name: "Software & Charging Port Fix", basePrice: 299, unit: "visit" },
    ],
  },
  {
    name: "Home Tuition & Coaching",
    slug: "home-tuition",
    icon: "📚",
    services: [
      { name: "Class 6-10 Maths & Science Trial", basePrice: 299, unit: "session" },
      { name: "Class 11-12 Physics / Accounts", basePrice: 499, unit: "session" },
    ],
  },
  {
    name: "Wedding & Event Photography",
    slug: "wedding-photography",
    icon: "📸",
    services: [
      { name: "Birthday / Ring Ceremony Shoot", basePrice: 3999, unit: "event" },
      { name: "Pre-Wedding & Candid Package", basePrice: 7999, unit: "day" },
    ],
  },
  {
    name: "Catering & Tiffin Service",
    slug: "catering-tiffin",
    icon: "🍱",
    services: [
      { name: "Home-Style Veg Tiffin (Trial)", basePrice: 120, unit: "meal" },
      { name: "Small House Party Catering (20 Pax)", basePrice: 4999, unit: "event" },
    ],
  },
  {
    name: "Laundry & Dry Cleaning",
    slug: "laundry-dry-cleaning",
    icon: "👔",
    services: [
      { name: "Suit / Lehenga Dry Clean Pickup", basePrice: 299, unit: "item" },
      { name: "Wash & Steam Iron (5 Kg)", basePrice: 249, unit: "bundle" },
    ],
  },
  {
    name: "Tailoring & Boutique",
    slug: "tailoring-boutique",
    icon: "🧵",
    requiresLocation: true,
    services: [
      { name: "Blouse / Suit Stitching Pickup", basePrice: 499, unit: "piece" },
      { name: "Instant Alteration & Zip Fix", basePrice: 149, unit: "visit" },
    ],
  },
  {
    name: "Waterproofing & Civil Masonry",
    slug: "waterproofing-masonry",
    icon: "🧱",
    services: [
      { name: "Roof Seepage & Damp Inspection", basePrice: 399, unit: "visit" },
      { name: "Tile Grouting & Crack Filling", basePrice: 699, unit: "visit" },
    ],
  },
  {
    name: "Pandit & Puja Services",
    slug: "pandit-puja",
    icon: "🪔",
    services: [
      { name: "Griha Pravesh / Satyanarayan Puja", basePrice: 1500, unit: "puja" },
      { name: "Vastu & Muhurat Consultation", basePrice: 501, unit: "session" },
    ],
  },
  {
    name: "Tiffin & Home Meals",
    slug: "tiffin-home-meals",
    icon: "🍱",
    services: [
      { name: "Monthly Veg Tiffin (2 Meals/Day)", basePrice: 2800, unit: "month" },
      { name: "Single Day Home Thali", basePrice: 120, unit: "meal" },
      { name: "Office Lunch Tiffin (Monthly)", basePrice: 1600, unit: "month" },
    ],
  },
  {
    name: "Catering & Function Chefs",
    slug: "catering-function-chefs",
    icon: "🍛",
    services: [
      { name: "Halwai & Party Cook (Full Day)", basePrice: 1800, unit: "day" },
      { name: "Home Event Catering (25 Guests)", basePrice: 6500, unit: "event" },
      { name: "Puja / Bhandara Prasad Cook", basePrice: 1500, unit: "event" },
    ],
  },
  {
    name: "Tent, DJ & Event Decor",
    slug: "tent-dj-event-decor",
    icon: "🎪",
    services: [
      { name: "Function Tent & Seating (50 Guests)", basePrice: 4500, unit: "event" },
      { name: "DJ & Sound System Package", basePrice: 3500, unit: "event" },
      { name: "Stage & Flower Decoration", basePrice: 2800, unit: "event" },
    ],
  },
  {
    name: "Auto, Tempo & Loader",
    slug: "auto-tempo-loader",
    icon: "🛺",
    services: [
      { name: "Local Auto / E-Rickshaw Hire", basePrice: 150, unit: "trip" },
      { name: "Chota Hathi / Tata Ace Shifting", basePrice: 750, unit: "trip" },
      { name: "Tractor Trolley / Material Loader", basePrice: 1200, unit: "trip" },
    ],
  },
  {
    name: "Local Cabs & Outstation",
    slug: "local-cabs-outstation",
    icon: "🚕",
    services: [
      { name: "Half-Day City Cab (4 hrs / 40 km)", basePrice: 999, unit: "trip" },
      { name: "Full-Day District Cab (8 hrs / 80 km)", basePrice: 1799, unit: "day" },
      { name: "Bareilly–Delhi / Lucknow Cab Drop", basePrice: 3499, unit: "trip" },
    ],
  },
  // ---- 16 Future High-Demand District Categories (indices 33..48) ----
  {
    name: "Car Mechanic & Roadside Rescue",
    slug: "car-mechanic-roadside",
    icon: "🚘",
    services: [
      { name: "Car Battery Jumpstart & Rescue", basePrice: 399, unit: "visit" },
      { name: "Doorstep Car Oil & Filter Service", basePrice: 1499, unit: "car" },
      { name: "Flat Tyre & Emergency Check", basePrice: 299, unit: "visit" },
    ],
  },
  {
    name: "Driver on Demand",
    slug: "driver-on-demand",
    icon: "🧑‍✈️",
    services: [
      { name: "City Driver Shift (4 Hrs)", basePrice: 449, unit: "shift" },
      { name: "Full-Day Personal Driver (10 Hrs)", basePrice: 899, unit: "day" },
      { name: "Outstation Driver (Per Day)", basePrice: 1199, unit: "day" },
    ],
  },
  {
    name: "Gardening & Lawn Care",
    slug: "gardening-lawn-care",
    icon: "🌿",
    services: [
      { name: "Terrace / Balcony Garden Cleanup", basePrice: 499, unit: "visit" },
      { name: "Lawn Mowing & Hedge Trim", basePrice: 699, unit: "visit" },
    ],
  },
  {
    name: "Pet Grooming & Vet Visit",
    slug: "pet-grooming-vet",
    icon: "🐾",
    services: [
      { name: "Doorstep Dog Bath & Nail Trim", basePrice: 699, unit: "pet" },
      { name: "Home Vet Checkup & Vaccination", basePrice: 599, unit: "visit" },
    ],
  },
  {
    name: "Yoga & Fitness Trainer",
    slug: "yoga-fitness-trainer",
    icon: "🧘",
    services: [
      { name: "1-on-1 Home Yoga Trial Session", basePrice: 349, unit: "session" },
      { name: "Monthly Morning Yoga (20 Sessions)", basePrice: 3999, unit: "month" },
    ],
  },
  {
    name: "Home Lab & Blood Sample Pickup",
    slug: "home-lab-diagnostics",
    icon: "🧪",
    requiresCertificate: true,
    services: [
      { name: "Full Body Health Checkup (CBC+Sugar+Lipid)", basePrice: 799, unit: "person" },
      { name: "Thyroid / HbA1c Home Sample Pickup", basePrice: 399, unit: "person" },
    ],
  },
  {
    name: "Interior & False Ceiling",
    slug: "interior-false-ceiling",
    icon: "🏛️",
    services: [
      { name: "Interior Site Measurement & Estimate", basePrice: 299, unit: "visit" },
      { name: "POP / Gypsum False Ceiling (100 sq.ft)", basePrice: 4500, unit: "100sqft" },
    ],
  },
  {
    name: "Welding, Grill & Glass Work",
    slug: "welding-glass-fabrication",
    icon: "🔥",
    services: [
      { name: "Gate Hinge / Grill On-Site Welding", basePrice: 399, unit: "visit" },
      { name: "Balcony Safety Mesh / Glass Fit", basePrice: 699, unit: "visit" },
    ],
  },
  {
    name: "Generator & DG Repair",
    slug: "generator-dg-repair",
    icon: "⚙️",
    services: [
      { name: "DG Set Troubleshooting & AVR Check", basePrice: 599, unit: "visit" },
      { name: "Periodic Diesel Generator Service", basePrice: 1299, unit: "unit" },
    ],
  },
  {
    name: "Agri Equipment & Farm Spray",
    slug: "agri-equipment-spray",
    icon: "🌾",
    services: [
      { name: "Power Sprayer Crop Service (Per Bigha)", basePrice: 250, unit: "bigha" },
      { name: "Tractor Rotavator / Tilling (Per Hour)", basePrice: 700, unit: "hour" },
    ],
  },
  {
    name: "Mehndi & Saree Draping",
    slug: "mehndi-saree-draping",
    icon: "🌺",
    requiresLocation: true,
    services: [
      { name: "Guest Mehndi (Per Hand)", basePrice: 299, unit: "hand" },
      { name: "Bridal Full Mehndi + Saree Draping", basePrice: 2499, unit: "session" },
    ],
  },
  {
    name: "Water Tanker & Bulk RO Jars",
    slug: "water-tanker-jars",
    icon: "🚛",
    services: [
      { name: "20L Sealed RO Jar Delivery (Min 2)", basePrice: 70, unit: "order" },
      { name: "3,000L Emergency Water Tanker", basePrice: 900, unit: "tanker" },
    ],
  },
  {
    name: "Notary, Property Docs & CA/ITR",
    slug: "legal-notary-ca",
    icon: "⚖️",
    requiresCertificate: true,
    services: [
      { name: "Rent Agreement / Affidavit Drafting", basePrice: 499, unit: "doc" },
      { name: "ITR / GST Filing Consultation", basePrice: 799, unit: "filing" },
    ],
  },
  {
    name: "Security Guards & Event Bouncers",
    slug: "security-guards-bouncers",
    icon: "🛡️",
    services: [
      { name: "Uniformed Security Guard (12h Shift)", basePrice: 899, unit: "shift" },
      { name: "Event Bouncer Team (2 Guards)", basePrice: 2499, unit: "event" },
    ],
  },
  {
    name: "Music, Dance & Hobby Tutor",
    slug: "music-dance-hobby-tutor",
    icon: "🎸",
    services: [
      { name: "Home Guitar / Vocal Trial Class", basePrice: 349, unit: "session" },
      { name: "Kids Dance / Drawing Home Session", basePrice: 399, unit: "session" },
    ],
  },
  {
    name: "Kabadiwala, Scrap & E-Waste Pickup",
    slug: "scrap-kabadiwala-pickup",
    icon: "♻️",
    services: [
      { name: "Doorstep Scrap Pickup (Zero Visit Fee)", basePrice: 0, unit: "pickup" },
      { name: "Bulk Office / E-Waste Clearance", basePrice: 0, unit: "pickup" },
    ],
  },
];

const BAREILLY_AREAS = [
  { code: "243001", area: "Civil Lines, Bareilly", lat: 28.367, lng: 79.4304 },
  { code: "243002", area: "Subhash Nagar, Bareilly", lat: 28.352, lng: 79.418 },
  { code: "243003", area: "Izatnagar, Bareilly", lat: 28.399, lng: 79.424 },
  { code: "243005", area: "Rajendra Nagar, Bareilly", lat: 28.374, lng: 79.442 },
  { code: "243006", area: "Pilibhit Bypass, Bareilly", lat: 28.383, lng: 79.461 },
  { code: "243122", area: "DD Puram, Bareilly", lat: 28.379, lng: 79.449 },
];

const BAREILLY_PROVIDERS = [
  { phone: "9837010001", owner: "Suresh Sharma", biz: "Sharma Plumbing & Pipe Care", catIdx: 0, tier: "CERTIFIED_PRO", exp: 11, rating: 4.9, reviews: 64, urgent: true, cred: "ITI Plumber Trade Certificate" },
  { phone: "9837010002", owner: "Arif Khan", biz: "Bareilly Rapid Plumbers", catIdx: 0, tier: "WORK_VERIFIED", exp: 7, rating: 4.6, reviews: 31, urgent: true, cred: "Civil Lines Apartment Pipeline" },
  { phone: "9837010003", owner: "Vikram Verma", biz: "Verma Electricals & Wiring", catIdx: 1, tier: "CERTIFIED_PRO", exp: 14, rating: 4.9, reviews: 82, urgent: true, cred: "UPPCL Licensed Wireman" },
  { phone: "9837010004", owner: "Deepak Gangwar", biz: "Rohilkhand Power Solutions", catIdx: 1, tier: "WORK_VERIFIED", exp: 6, rating: 4.5, reviews: 27, urgent: false, cred: "3-Phase Panel Wiring Work" },
  { phone: "9837010005", owner: "Imran Cooling", biz: "CoolZone AC & Fridge Care", catIdx: 2, tier: "CERTIFIED_PRO", exp: 9, rating: 4.8, reviews: 73, urgent: true, cred: "Daikin & Voltas Inverter Cert" },
  { phone: "9837010006", owner: "Rohit Saxena", biz: "Saxena AC & HVAC Services", catIdx: 2, tier: "WORK_VERIFIED", exp: 5, rating: 4.4, reviews: 19, urgent: false, cred: "Rajendra Nagar Split AC Install" },
  { phone: "9837010007", owner: "Neha Gupta", biz: "ShinePro Home Cleaning", catIdx: 3, tier: "CERTIFIED_PRO", exp: 8, rating: 4.9, reviews: 58, urgent: false, cred: "Commercial Hygiene Certified" },
  { phone: "9837010008", owner: "Manoj Kumar", biz: "CleanSweep Bareilly", catIdx: 3, tier: "WORK_VERIFIED", exp: 4, rating: 4.3, reviews: 22, urgent: false, cred: "DD Puram 3BHK Deep Clean" },
  { phone: "9837010009", owner: "Rakesh Tiwari", biz: "Suraksha Pest Control", catIdx: 4, tier: "CERTIFIED_PRO", exp: 12, rating: 4.8, reviews: 45, urgent: true, cred: "Govt Approved Pest Operator" },
  { phone: "9837010010", owner: "Pooja Agarwal", biz: "Glamour Studio At Home", catIdx: 5, tier: "CERTIFIED_PRO", exp: 9, rating: 4.9, reviews: 91, urgent: false, cred: "VLCC Beauty & Bridal Diploma" },
  { phone: "9837010011", owner: "Ritu Malhotra", biz: "Blush & Glow Doorstep", catIdx: 5, tier: "WORK_VERIFIED", exp: 5, rating: 4.6, reviews: 34, urgent: false, cred: "Bridal Makeup Portfolio" },
  { phone: "9837010012", owner: "Salman Raza", biz: "Royal Cut Men's Grooming", catIdx: 6, tier: "WORK_VERIFIED", exp: 6, rating: 4.7, reviews: 41, urgent: false, cred: "Classic Styling Portfolio" },
  { phone: "9837010013", owner: "Anil Kashyap", biz: "Kashyap Appliance Clinic", catIdx: 7, tier: "CERTIFIED_PRO", exp: 10, rating: 4.8, reviews: 52, urgent: true, cred: "LG & IFB Service Training" },
  { phone: "9837010014", owner: "Pankaj Maurya", biz: "PureDrop RO Care Bareilly", catIdx: 8, tier: "CERTIFIED_PRO", exp: 7, rating: 4.8, reviews: 48, urgent: false, cred: "Kent & Aquaguard Technician" },
  { phone: "9837010015", owner: "Harish Mistri", biz: "Vishwakarma Carpentry Works", catIdx: 9, tier: "WORK_VERIFIED", exp: 15, rating: 4.9, reviews: 67, urgent: false, cred: "Modular Wardrobe Installation" },
  { phone: "9837010016", owner: "Javed Painter", biz: "RangMahal Painting & Polish", catIdx: 10, tier: "WORK_VERIFIED", exp: 11, rating: 4.6, reviews: 29, urgent: false, cred: "Asian Paints Royal Finish" },
  { phone: "9837010017", owner: "Sunita Devi", biz: "Arogya Home Nursing Bareilly", catIdx: 11, tier: "CERTIFIED_PRO", exp: 10, rating: 5.0, reviews: 44, urgent: true, cred: "ANM / GNM Nursing Diploma" },
  { phone: "9837010018", owner: "Dr. Gaurav Joshi", biz: "Joshi Home Physio & Care", catIdx: 11, tier: "CERTIFIED_PRO", exp: 8, rating: 4.9, reviews: 37, urgent: true, cred: "BPT Physiotherapy Degree" },
  { phone: "9837010019", owner: "Kamla Home Help", biz: "Bareilly Grihini Care", catIdx: 12, tier: "BASIC", exp: 5, rating: 4.5, reviews: 26, urgent: false, cred: "" },
  { phone: "9837010020", owner: "Sanjay Yadav", biz: "Rohilkhand Packers & Movers", catIdx: 13, tier: "WORK_VERIFIED", exp: 13, rating: 4.7, reviews: 53, urgent: false, cred: "Inter-City 2BHK Shifting" },
  { phone: "9837010021", owner: "Nitin Agarwal", biz: "Netra CCTV & Smart Locks", catIdx: 14, tier: "CERTIFIED_PRO", exp: 7, rating: 4.8, reviews: 38, urgent: false, cred: "Hikvision & CP Plus Certified" },
  { phone: "9837010022", owner: "Vivek Patel", biz: "Surya Inverter & Solar Hub", catIdx: 15, tier: "CERTIFIED_PRO", exp: 9, rating: 4.7, reviews: 33, urgent: true, cred: "Luminous & Solar Installer" },
  { phone: "9837010023", owner: "Rameshwar Pal", biz: "Pal Submersible & Borewell", catIdx: 16, tier: "WORK_VERIFIED", exp: 16, rating: 4.8, reviews: 41, urgent: true, cred: "Submersible Winding Work" },
  { phone: "9837010024", owner: "Karan Gill", biz: "AutoSpa Bareilly Doorstep", catIdx: 17, tier: "WORK_VERIFIED", exp: 4, rating: 4.6, reviews: 24, urgent: false, cred: "Ceramic & Foam Wash" },
  { phone: "9837010025", owner: "Faizan Auto", biz: "QuickFix Two-Wheeler Care", catIdx: 18, tier: "WORK_VERIFIED", exp: 8, rating: 4.7, reviews: 49, urgent: true, cred: "BS6 Scooter & Bike Service" },
  { phone: "9837010026", owner: "Tarun Mishra", biz: "TechCare Laptop & Network", catIdx: 19, tier: "CERTIFIED_PRO", exp: 9, rating: 4.9, reviews: 61, urgent: false, cred: "CompTIA Hardware Certified" },
  { phone: "9837010027", owner: "Shubham Mobile", biz: "FixIt Mobile & Tablet Lab", catIdx: 20, tier: "WORK_VERIFIED", exp: 6, rating: 4.5, reviews: 28, urgent: false, cred: "OLED Screen Replacement" },
  { phone: "9837010028", owner: "Anjali Srivastava", biz: "Vidya Home Tutors Bareilly", catIdx: 21, tier: "CERTIFIED_PRO", exp: 10, rating: 4.9, reviews: 46, urgent: false, cred: "M.Sc. B.Ed. Mathematics" },
  { phone: "9837010029", owner: "Aakash Studio", biz: "KalaKriti Wedding Films", catIdx: 22, tier: "WORK_VERIFIED", exp: 8, rating: 4.8, reviews: 39, urgent: false, cred: "Bareilly Wedding Portfolio" },
  { phone: "9837010030", owner: "Meena Rasoi", biz: "Maa Annapurna Tiffin & Caterers", catIdx: 23, tier: "CERTIFIED_PRO", exp: 12, rating: 4.9, reviews: 77, urgent: false, cred: "FSSAI Registered Kitchen" },
  { phone: "9837010031", owner: "WashBox Express", biz: "SnowWhite Dry Clean Bareilly", catIdx: 24, tier: "WORK_VERIFIED", exp: 7, rating: 4.6, reviews: 35, urgent: false, cred: "Steam Press & Bridal Care" },
  { phone: "9837010032", owner: "Farida Boutique", biz: "Zari & Stitch Ladies Tailor", catIdx: 25, tier: "WORK_VERIFIED", exp: 11, rating: 4.8, reviews: 42, urgent: false, cred: "Designer Bridal Blouse" },
  { phone: "9837010033", owner: "Satpal Contractor", biz: "Dr. Seal Waterproofing Bareilly", catIdx: 26, tier: "CERTIFIED_PRO", exp: 13, rating: 4.7, reviews: 31, urgent: false, cred: "Dr. Fixit Certified Applicator" },
  { phone: "9837010034", owner: "Acharya R. Shastri", biz: "Vedic Puja & Vastu Kendra", catIdx: 27, tier: "CERTIFIED_PRO", exp: 18, rating: 5.0, reviews: 55, urgent: false, cred: "Acharya Sanskrit Vidyapeeth" },
  { phone: "9837010035", owner: "Gopal Repairs", biz: "24x7 Civil Lines Handyman", catIdx: 0, tier: "BASIC", exp: 3, rating: 4.2, reviews: 11, urgent: true, cred: "" },
  { phone: "9837010036", owner: "Aman CoolTech", biz: "Izatnagar AC & Geyser Point", catIdx: 2, tier: "BASIC", exp: 4, rating: 4.4, reviews: 15, urgent: true, cred: "" },
  { phone: "9800001001", owner: "Annapurna Rasoi", biz: "Annapurna Home Tiffin & Catering", catIdx: 28, tier: "WORK_VERIFIED", exp: 9, rating: 4.8, reviews: 42, urgent: false, cred: "FSSAI Home Kitchen" },
  { phone: "9800001002", owner: "Shubham Tent House", biz: "Shubham Tent, DJ & Decor", catIdx: 30, tier: "WORK_VERIFIED", exp: 10, rating: 4.7, reviews: 31, urgent: false, cred: "Civil Lines Wedding Setup" },
  { phone: "9800001003", owner: "Ramesh Yadav", biz: "Ramesh Tempo & Tata Ace Shifting", catIdx: 31, tier: "WORK_VERIFIED", exp: 7, rating: 4.6, reviews: 28, urgent: true, cred: "Commercial Loader Permit" },
  { phone: "9800001004", owner: "Rohilkhand Travels", biz: "Rohilkhand Local & Outstation Cabs", catIdx: 32, tier: "CERTIFIED_PRO", exp: 12, rating: 4.9, reviews: 56, urgent: true, cred: "All-India Tourist Permit Fleet" },
  { phone: "9800001005", owner: "Harpreet Auto", biz: "Highway Car Rescue & Mechanic", catIdx: 33, tier: "CERTIFIED_PRO", exp: 10, rating: 4.8, reviews: 38, urgent: true, cred: "Bosch Car Diagnostic Certified" },
  { phone: "9800001006", owner: "Mahesh Driver", biz: "SafeRide Personal Drivers Bareilly", catIdx: 34, tier: "WORK_VERIFIED", exp: 11, rating: 4.9, reviews: 44, urgent: true, cred: "LMV/Commercial Verified DL" },
  { phone: "9800001007", owner: "GreenThumb Mali", biz: "Harit Vatika Lawn & Terrace Care", catIdx: 35, tier: "WORK_VERIFIED", exp: 8, rating: 4.7, reviews: 21, urgent: false, cred: "Bareilly Nursery Guild" },
  { phone: "9800001008", owner: "Dr. Paws Care", biz: "PawPrints Pet Grooming & Vet", catIdx: 36, tier: "CERTIFIED_PRO", exp: 6, rating: 4.9, reviews: 33, urgent: false, cred: "IVRI Bareilly Pet Care" },
  { phone: "9800001009", owner: "Asha PathLab", biz: "Swasthya Home Lab Diagnostics", catIdx: 38, tier: "CERTIFIED_PRO", exp: 9, rating: 4.9, reviews: 62, urgent: true, cred: "NABL Sample Collection Cert" },
  { phone: "9800001010", owner: "EcoScrap Bareilly", biz: "GreenBin Digital Kabadiwala", catIdx: 48, tier: "WORK_VERIFIED", exp: 5, rating: 4.8, reviews: 47, urgent: false, cred: "Certified Digital Scale Pickup" },
];

export async function seed() {
  // Deactivate legacy E2E-generated test categories & districts so UI stays clean
  const realCatSlugs = BAREILLY_CATEGORIES.map((c) => c.slug);
  await prisma.serviceCategory.updateMany({
    where: { slug: { notIn: realCatSlugs } },
    data: { active: false },
  });
  await prisma.district.updateMany({
    where: { slug: { notIn: ["bareilly", "demo-district"] } },
    data: { active: false },
  });

  // 1. Default District: Bareilly
  const bareilly = await prisma.district.upsert({
    where: { slug: "bareilly" },
    update: { active: true },
    create: { name: "Bareilly", state: "Uttar Pradesh", slug: "bareilly", active: true },
  });
  for (const area of BAREILLY_AREAS) {
    await prisma.pincode.upsert({
      where: { code: area.code },
      update: { districtId: bareilly.id },
      create: { code: area.code, districtId: bareilly.id },
    });
  }

  // Keep demo-district for E2E compatibility
  const district = await prisma.district.upsert({
    where: { slug: "demo-district" },
    update: {},
    create: { name: "Demo District", state: "Demo State", slug: "demo-district" },
  });
  await prisma.pincode.upsert({
    where: { code: "123456" },
    update: {},
    create: { code: "123456", districtId: district.id },
  });

  // 2. Seed 28 real categories & services
  const seededCategoryServices: { categoryId: string; services: { id: string; basePrice: number }[] }[] = [];
  for (const cat of BAREILLY_CATEGORIES) {
    const dbCat = await prisma.serviceCategory.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        icon: cat.icon,
        requiresLocation: Boolean(cat.requiresLocation),
        requiresCertificate: Boolean(cat.requiresCertificate),
        active: true,
      },
      create: {
        name: cat.name,
        slug: cat.slug,
        icon: cat.icon,
        requiresLocation: Boolean(cat.requiresLocation),
        requiresCertificate: Boolean(cat.requiresCertificate),
        active: true,
      },
    });
    const svcs: { id: string; basePrice: number }[] = [];
    for (const s of cat.services) {
      const existing = await prisma.service.findFirst({
        where: { categoryId: dbCat.id, name: s.name },
      });
      const dbSvc = existing
        ? await prisma.service.update({
            where: { id: existing.id },
            data: { basePrice: s.basePrice, unit: s.unit, active: true },
          })
        : await prisma.service.create({
            data: { name: s.name, categoryId: dbCat.id, basePrice: s.basePrice, unit: s.unit, active: true },
          });
      svcs.push({ id: dbSvc.id, basePrice: dbSvc.basePrice });
    }
    seededCategoryServices.push({ categoryId: dbCat.id, services: svcs });
  }

  // 3. Super Admin, Onboarding Manager & Legacy Demo Provider (for E2E compatibility)
  await prisma.user.upsert({
    where: { phone: "9999999999" },
    update: { role: "SUPER_ADMIN", phoneVerified: true },
    create: { phone: "9999999999", name: "Super Admin", role: "SUPER_ADMIN", phoneVerified: true },
  });

  await prisma.user.upsert({
    where: { phone: "7777777777" },
    update: { role: "ONBOARDING_MANAGER", phoneVerified: true },
    create: { phone: "7777777777", name: "Onboarding Manager", role: "ONBOARDING_MANAGER", phoneVerified: true },
  });

  await prisma.user.upsert({
    where: { phone: "7777777771" },
    update: { role: "EVENT_MANAGER", phoneVerified: true },
    create: { phone: "7777777771", name: "Event Manager", role: "EVENT_MANAGER", phoneVerified: true },
  });

  await prisma.user.upsert({
    where: { phone: "7777777772" },
    update: { role: "SUPPORT_AGENT", phoneVerified: true },
    create: { phone: "7777777772", name: "Support Agent", role: "SUPPORT_AGENT", phoneVerified: true },
  });

  const firstPlumber = seededCategoryServices[0]?.services[0];
  const demoProviderUser = await prisma.user.upsert({
    where: { phone: "8888888888" },
    update: { role: "PROVIDER", phoneVerified: true },
    create: { phone: "8888888888", name: "Ramesh Kumar", role: "PROVIDER", phoneVerified: true },
  });
  const demoProfile = await prisma.providerProfile.upsert({
    where: { userId: demoProviderUser.id },
    update: { verificationStatus: "APPROVED" },
    create: {
      userId: demoProviderUser.id,
      displayName: "Ramesh Plumbing & Repairs",
      bio: "10+ years experience in home plumbing, pipe leaks, and bathroom fittings.",
      addressLine: "14 Main Market, Demo District",
      pincodeCode: "123456",
      districtId: district.id,
      verificationStatus: "APPROVED",
      avgRating: 4.8,
      totalReviews: 12,
      skillCardNumber: "MD-PRO-DEMO01",
      skillTier: "WORK_VERIFIED",
      experienceYears: 10,
      skillHeadline: "Master Home Plumber",
    },
  });
  if (firstPlumber) {
    await prisma.providerService.upsert({
      where: { providerId_serviceId: { providerId: demoProfile.id, serviceId: firstPlumber.id } },
      update: { active: true, price: 299 },
      create: { providerId: demoProfile.id, serviceId: firstPlumber.id, price: 299, active: true },
    });
  }

  // 4. Seed 36 Bareilly Providers across all 28 categories
  for (let i = 0; i < BAREILLY_PROVIDERS.length; i++) {
    const p = BAREILLY_PROVIDERS[i];
    const area = BAREILLY_AREAS[i % BAREILLY_AREAS.length];
    const cardNo = `MD-PRO-BRL${String(i + 1).padStart(3, "0")}`;
    const u = await prisma.user.upsert({
      where: { phone: p.phone },
      update: { name: p.owner, role: "PROVIDER", phoneVerified: true },
      create: { phone: p.phone, name: p.owner, role: "PROVIDER", phoneVerified: true },
    });
    const profile = await prisma.providerProfile.upsert({
      where: { userId: u.id },
      update: {
        displayName: p.biz,
        districtId: bareilly.id,
        pincodeCode: area.code,
        verificationStatus: "APPROVED",
        avgRating: p.rating,
        totalReviews: p.reviews,
        isAvailable: true,
        isEmergencyReady: p.urgent,
        skillCardNumber: cardNo,
        skillTier: p.tier as never,
        experienceYears: p.exp,
        skillHeadline: `${BAREILLY_CATEGORIES[p.catIdx].name} Specialist`,
      },
      create: {
        userId: u.id,
        displayName: p.biz,
        bio: `${p.exp}+ years serving ${area.area}. Transparent pricing & 7-day warranty.`,
        addressLine: `Shop ${10 + i}, ${area.area}`,
        pincodeCode: area.code,
        districtId: bareilly.id,
        lat: area.lat,
        lng: area.lng,
        showLocation: true,
        verificationStatus: "APPROVED",
        avgRating: p.rating,
        totalReviews: p.reviews,
        isAvailable: true,
        isEmergencyReady: p.urgent,
        skillCardNumber: cardNo,
        skillTier: p.tier as never,
        experienceYears: p.exp,
        skillHeadline: `${BAREILLY_CATEGORIES[p.catIdx].name} Specialist`,
      },
    });

    const catSvcs = seededCategoryServices[p.catIdx]?.services ?? [];
    for (const svc of catSvcs) {
      await prisma.providerService.upsert({
        where: { providerId_serviceId: { providerId: profile.id, serviceId: svc.id } },
        update: { active: true, price: svc.basePrice },
        create: { providerId: profile.id, serviceId: svc.id, price: svc.basePrice, active: true },
      });
    }

    if (p.cred) {
      const existingCred = await prisma.providerCredential.findFirst({
        where: { providerId: profile.id, title: p.cred },
      });
      if (!existingCred) {
        await prisma.providerCredential.create({
          data: {
            providerId: profile.id,
            type: p.tier === "CERTIFIED_PRO" ? "CERTIFICATE" : "PRIOR_WORK",
            title: p.cred,
            issuer: "MyDistrict Bareilly Verification",
            year: 2024,
            status: "APPROVED",
          },
        });
      }
    }
  }

  // 5. Seed Bareilly Community Notices
  const superAdmin = await prisma.user.findUnique({ where: { phone: "9999999999" } });
  if (superAdmin) {
    const sampleNotices = [
      {
        category: "POWER_WATER",
        title: "Civil Lines Feeder Maintenance (10 AM - 1 PM)",
        body: "Scheduled transformer maintenance near Choupla & Civil Lines on Sunday morning. Backup water storage advised.",
        contactInfo: "UPPCL Bareilly: 1912",
      },
      {
        category: "BLOOD_HELP",
        title: "O+ Blood Donor Needed at SRMS / Clara Swain Hospital",
        body: "Urgent requirement for 2 units O+ blood for surgery at Clara Swain Mission Hospital, Civil Lines.",
        contactInfo: "Contact Blood Bank Desk: 108",
      },
      {
        category: "CIVIC",
        title: "Free Dengue & Health Camp in Rajendra Nagar",
        body: "Bareilly Nagar Nigam health camp and fogging drive this Saturday from 9 AM to 2 PM near Ekta Nagar Park.",
        contactInfo: "Nagar Nigam: 1916",
      },
    ];
    for (const n of sampleNotices) {
      const exists = await prisma.districtNotice.findFirst({ where: { title: n.title } });
      if (!exists) {
        await prisma.districtNotice.create({
          data: {
            districtId: bareilly.id,
            authorId: superAdmin.id,
            category: n.category,
            title: n.title,
            body: n.body,
            contactInfo: n.contactInfo,
            status: "APPROVED",
          },
        });
      }
    }
  }

  // 6. Seed sample sub-services & tiffin subscription plan so detail UI is rich
  const sharmaPlumbing = await prisma.providerProfile.findFirst({ where: { skillCardNumber: "MD-PRO-BRL001" } });
  if (sharmaPlumbing) {
    const subCount = await prisma.providerSubService.count({ where: { providerId: sharmaPlumbing.id } });
    if (subCount === 0) {
      await prisma.providerSubService.createMany({
        data: [
          { providerId: sharmaPlumbing.id, name: "Angle Valve / Cock Replacement", price: 149, unit: "piece", description: "Includes PTFE tape & leak test" },
          { providerId: sharmaPlumbing.id, name: "Wash Basin Waste Pipe Fitment", price: 199, unit: "unit", description: "Flexible PVC waste pipe included" },
        ],
      });
    }
  }
  const annapurna = await prisma.providerProfile.findFirst({ where: { user: { phone: "9800001001" } } });
  if (annapurna) {
    const planCount = await prisma.subscriptionPlan.count({ where: { providerId: annapurna.id } });
    if (planCount === 0) {
      await prisma.subscriptionPlan.create({
        data: {
          providerId: annapurna.id,
          title: "Monthly Pure Veg Home Tiffin (Lunch + Dinner)",
          description: "4 Phulka, Dal, Seasonal Sabzi, Rice & Salad delivered hot.",
          cadence: "MONTHLY",
          price: 2800,
          mealType: "VEG",
        },
      });
    }
  }

  // 7. Seed sample coupons & event promo code
  await prisma.coupon.upsert({
    where: { code: "WELCOME100" },
    update: { active: true },
    create: {
      code: "WELCOME100",
      description: "₹100 off on bookings above ₹200",
      flatOff: 100,
      minOrder: 200,
      active: true,
    },
  });
  await prisma.coupon.upsert({
    where: { code: "BAREILLY15" },
    update: { active: true },
    create: {
      code: "BAREILLY15",
      description: "15% off up to ₹250 across Bareilly",
      discountPct: 15,
      maxDiscount: 250,
      minOrder: 150,
      districtId: bareilly.id,
      active: true,
    },
  });

  const firstEvent = await prisma.cityEvent.findFirst({ where: { status: "APPROVED" } });
  if (firstEvent) {
    await prisma.eventPromoCode.upsert({
      where: { eventId_code: { eventId: firstEvent.id, code: "MELA20" } },
      update: { active: true },
      create: {
        eventId: firstEvent.id,
        code: "MELA20",
        discountPct: 20,
        maxUses: 200,
        active: true,
      },
    });
  }

  console.log("Seed done: bareilly (33 categories, 40 providers, staff roles, coupons) + demo-district");
}

if (require.main === module) {
  seed().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
}
