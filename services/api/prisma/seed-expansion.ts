import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL ?? "postgresql://mydistrict:mydistrict@localhost:5433/mydistrict",
});
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const NEW_CATEGORIES = [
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
];

async function main() {
  const bareilly = await prisma.district.findFirst({ where: { slug: "bareilly" } });
  if (!bareilly) {
    throw new Error("Bareilly district not found. Run main seed first.");
  }

  const createdServices: Record<string, Array<{ id: string; basePrice: number }>> = {};
  for (const cat of NEW_CATEGORIES) {
    const category = await prisma.serviceCategory.upsert({
      where: { slug: cat.slug },
      update: { name: cat.name, icon: cat.icon, active: true },
      create: { name: cat.name, slug: cat.slug, icon: cat.icon, active: true },
    });
    createdServices[cat.slug] = [];
    for (const svc of cat.services) {
      const existing = await prisma.service.findFirst({
        where: { categoryId: category.id, name: svc.name },
      });
      const service =
        existing ??
        (await prisma.service.create({
          data: {
            categoryId: category.id,
            name: svc.name,
            basePrice: svc.basePrice,
            unit: svc.unit,
            active: true,
          },
        }));
      createdServices[cat.slug].push({ id: service.id, basePrice: service.basePrice });
    }
  }

  // Seed sample providers for the new categories
  const sampleProviders = [
    {
      phone: "9800001001",
      name: "Annapurna Rasoi",
      displayName: "Annapurna Home Tiffin & Catering",
      providerType: "SHOP" as const,
      shopName: "Annapurna Rasoi Civil Lines",
      pincodeCode: "243001",
      lat: 28.367,
      lng: 79.4304,
      skillHeadline: "Hygienic Home-Style Tiffin & Party Catering",
      serviceSlug: "tiffin-home-meals",
    },
    {
      phone: "9800001002",
      name: "Shubham Tent House",
      displayName: "Shubham Tent, DJ & Decor",
      providerType: "SHOP" as const,
      shopName: "Shubham Tent & Sound",
      pincodeCode: "243005",
      lat: 28.374,
      lng: 79.442,
      skillHeadline: "Complete Wedding & Function Setup",
      serviceSlug: "tent-dj-event-decor",
    },
    {
      phone: "9800001003",
      name: "Ramesh Yadav",
      displayName: "Ramesh Tempo & Tata Ace Shifting",
      providerType: "INDIVIDUAL" as const,
      shopName: null,
      pincodeCode: "243006",
      lat: 28.383,
      lng: 79.461,
      skillHeadline: "Fast Local Shifting & Material Loader",
      serviceSlug: "auto-tempo-loader",
    },
    {
      phone: "9800001004",
      name: "Rohilkhand Travels",
      displayName: "Rohilkhand Local & Outstation Cabs",
      providerType: "SHOP" as const,
      shopName: "Rohilkhand Cab Fleet",
      pincodeCode: "243001",
      lat: 28.364,
      lng: 79.425,
      skillHeadline: "AC Sedan & Ertiga Cabs with Verified Drivers",
      serviceSlug: "local-cabs-outstation",
    },
  ];

  for (const p of sampleProviders) {
    const user = await prisma.user.upsert({
      where: { phone: p.phone },
      update: { name: p.name, role: "PROVIDER", phoneVerified: true },
      create: { phone: p.phone, name: p.name, role: "PROVIDER", phoneVerified: true },
    });
    const existingProfile = await prisma.providerProfile.findUnique({ where: { userId: user.id } });
    if (!existingProfile) {
      await prisma.providerProfile.create({
        data: {
          userId: user.id,
          displayName: p.displayName,
          providerType: p.providerType,
          shopName: p.shopName,
          districtId: bareilly.id,
          addressLine: "Bareilly",
          pincodeCode: p.pincodeCode,
          lat: p.lat,
          lng: p.lng,
          skillHeadline: p.skillHeadline,
          verificationStatus: "APPROVED",
          skillTier: "WORK_VERIFIED",
          avgRating: 4.8,
          totalReviews: 14,
          services: {
            create: (createdServices[p.serviceSlug] ?? []).map((svc) => ({
              serviceId: svc.id,
              price: svc.basePrice,
            })),
          },
        },
      });
    }
  }

  // Seed Organizer + City Events
  const organizer = await prisma.user.upsert({
    where: { phone: "9800002001" },
    update: { name: "Bareilly Cultural Events" },
    create: { phone: "9800002001", name: "Bareilly Cultural Events", role: "CONSUMER", phoneVerified: true },
  });

  const existingEvents = await prisma.cityEvent.count({ where: { districtId: bareilly.id } });
  if (existingEvents === 0) {
    const now = Date.now();
    await prisma.cityEvent.create({
      data: {
        organizerId: organizer.id,
        districtId: bareilly.id,
        title: "Bareilly Jhumka Mahotsav & Craft Mela",
        category: "MELA",
        description: "3-day district cultural fair featuring local artisans, street food stalls, folk performances, and kids rides.",
        venueName: "Civil Lines Exhibition Ground",
        addressText: "Near Patel Chowk, Civil Lines, Bareilly",
        lat: 28.367,
        lng: 79.4304,
        startsAt: new Date(now + 3 * 86400_000),
        endsAt: new Date(now + 5 * 86400_000),
        status: "APPROVED",
        tiers: {
          create: [
            { name: "General Entry", price: 99, totalSeats: 500 },
            { name: "Family Pack (4)", price: 299, totalSeats: 150 },
            { name: "VIP Stage Seating", price: 499, totalSeats: 80 },
          ],
        },
      },
    });

    await prisma.cityEvent.create({
      data: {
        organizerId: organizer.id,
        districtId: bareilly.id,
        title: "Rohilkhand Sufi & Folk Evening",
        category: "CONCERT",
        description: "Live Sufi Qawwali and acoustic folk night under the stars at Bareilly Club Lawns.",
        venueName: "Bareilly Club Lawns",
        addressText: "Cantt Road, Bareilly",
        lat: 28.352,
        lng: 79.419,
        startsAt: new Date(now + 7 * 86400_000),
        status: "APPROVED",
        tiers: {
          create: [
            { name: "Silver Lawn Pass", price: 199, totalSeats: 300 },
            { name: "Gold Front Row", price: 499, totalSeats: 100 },
          ],
        },
      },
    });

    await prisma.cityEvent.create({
      data: {
        organizerId: organizer.id,
        districtId: bareilly.id,
        title: "Weekend Flea Market & Food Carnival",
        category: "EXHIBITION",
        description: "Local startups, handmade crafts, and evening acoustic music.",
        venueName: "Pilibhit Bypass Carnival Ground",
        addressText: "Pilibhit Bypass Road, Bareilly",
        lat: 28.384,
        lng: 79.462,
        startsAt: new Date(now + 10 * 86400_000),
        status: "PENDING",
        tiers: {
          create: [{ name: "Entry Pass", price: 50, totalSeats: 400 }],
        },
      },
    });
  }

  console.log("Expansion seed complete: 5 categories, 4 sample providers, 3 city events.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
