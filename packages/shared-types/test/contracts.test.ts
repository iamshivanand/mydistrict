import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as shared from "../src/index";
import type {
  Role,
  UserStatus,
  VerificationStatus,
  BookingStatus,
  PaymentMode,
  PaymentStatus,
  IdType,
  ApiErrorResponse,
  PaginatedResponse,
  PublicProviderDTO,
  ProviderDetailPublicDTO,
  AuthTokensResponse,
  BookingDTO,
  ReviewDTO,
  AdminDashboardDTO,
} from "../src/index";

const CUID_1 = "ckx123456000001abcd123456";
const CUID_2 = "ckx123456000002abcd123456";
const CUID_3 = "ckx123456000003abcd123456";

describe("@mydistrict/shared-types — Enums & Backwards Compatibility", () => {
  it("exports all 7 Prisma-aligned enum schemas and TS types", () => {
    const role: Role = "SUPER_ADMIN";
    const userStatus: UserStatus = "SUSPENDED";
    const verificationStatus: VerificationStatus = "APPROVED";
    const bookingStatus: BookingStatus = "IN_PROGRESS";
    const paymentMode: PaymentMode = "ONLINE";
    const paymentStatus: PaymentStatus = "CASH_COLLECTED";
    const idType: IdType = "AADHAAR";

    assert.equal(shared.RoleSchema.parse(role), "SUPER_ADMIN");
    assert.equal(shared.UserStatusSchema.parse(userStatus), "SUSPENDED");
    assert.equal(shared.VerificationStatusSchema.parse(verificationStatus), "APPROVED");
    assert.equal(shared.BookingStatusSchema.parse(bookingStatus), "IN_PROGRESS");
    assert.equal(shared.PaymentModeSchema.parse(paymentMode), "ONLINE");
    assert.equal(shared.PaymentStatusSchema.parse(paymentStatus), "CASH_COLLECTED");
    assert.equal(shared.IdTypeSchema.parse(idType), "AADHAAR");
  });

  it("preserves all legacy request schemas consumed by services/api", () => {
    assert.ok(shared.SendOtpSchema.parse({ phone: "9876543210" }));
    assert.ok(shared.VerifyOtpSchema.parse({ phone: "9876543210", otp: "123456", name: "Asha" }));
    assert.ok(shared.CreateCategorySchema.parse({ name: "Plumbing", slug: "plumbing" }));
    assert.ok(shared.CreateServiceSchema.parse({ name: "Tap Repair", categoryId: CUID_1, basePrice: 299 }));
    assert.ok(shared.CreateDistrictSchema.parse({ name: "Jaipur", state: "Rajasthan", slug: "jaipur" }));
    assert.ok(shared.CreatePincodeSchema.parse({ code: "302001", districtId: CUID_1 }));
    assert.ok(
      shared.CreateBookingSchema.parse({
        providerId: CUID_1,
        serviceId: CUID_2,
        scheduledAt: "2026-12-01T10:00:00.000Z",
        addressText: "12 MG Road, Jaipur",
        paymentMode: "ONLINE",
      })
    );
    assert.ok(shared.ReviewSchema.parse({ rating: 5, comment: "Prompt work" }));
    assert.ok(shared.ReviewProviderSchema.parse({ action: "APPROVE" }));
    assert.ok(shared.BlockUserSchema.parse({ reason: "Fraudulent activity" }));
  });
});

describe("@mydistrict/shared-types — OnboardProviderSchema Edge Cases", () => {
  const basePayload = {
    displayName: "Ramesh Electric",
    addressLine: "42 Station Road, Jaipur",
    pincode: "302001",
    districtId: CUID_1,
    idType: "AADHAAR" as const,
    serviceIds: [CUID_2],
    consentAccepted: true as const,
  };

  it("preprocesses empty and whitespace-only idNumber/bio/bankUpiId to undefined", () => {
    const res = shared.OnboardProviderSchema.parse({
      ...basePayload,
      idNumber: "",
      bio: "   ",
      bankUpiId: "",
    });
    assert.equal(res.idNumber, undefined);
    assert.equal(res.bio, undefined);
    assert.equal(res.bankUpiId, undefined);

    const wsOnly = shared.OnboardProviderSchema.parse({
      ...basePayload,
      idNumber: "   \t ",
    });
    assert.equal(wsOnly.idNumber, undefined);
  });

  it("enforces min(4) on non-empty idNumber while accepting valid >=4 char values", () => {
    const tooShort = shared.OnboardProviderSchema.safeParse({
      ...basePayload,
      idNumber: "abc",
    });
    assert.equal(tooShort.success, false);

    const valid = shared.OnboardProviderSchema.parse({
      ...basePayload,
      idNumber: "1234",
    });
    assert.equal(valid.idNumber, "1234");
  });

  it("preserves numeric 0 and string '0' for lat/lng and rejects out-of-range coordinates", () => {
    const numZero = shared.OnboardProviderSchema.parse({
      ...basePayload,
      lat: 0,
      lng: 0,
    });
    assert.equal(numZero.lat, 0);
    assert.equal(numZero.lng, 0);

    const strZero = shared.OnboardProviderSchema.parse({
      ...basePayload,
      lat: "0",
      lng: "0",
    });
    assert.equal(strZero.lat, 0);
    assert.equal(strZero.lng, 0);

    const invalidLat = shared.OnboardProviderSchema.safeParse({
      ...basePayload,
      lat: 91,
    });
    assert.equal(invalidLat.success, false);

    const invalidTextLat = shared.OnboardProviderSchema.safeParse({
      ...basePayload,
      lat: "not-a-number",
    });
    assert.equal(invalidTextLat.success, false);
  });

  it("coerces string 'true'/'false' for consentAccepted and showLocation", () => {
    const coerced = shared.OnboardProviderSchema.parse({
      ...basePayload,
      consentAccepted: "true",
      showLocation: "true",
    });
    assert.equal(coerced.consentAccepted, true);
    assert.equal(coerced.showLocation, true);

    const rejectedFalse = shared.OnboardProviderSchema.safeParse({
      ...basePayload,
      consentAccepted: false,
    });
    assert.equal(rejectedFalse.success, false);

    const rejectedStringFalse = shared.OnboardProviderSchema.safeParse({
      ...basePayload,
      consentAccepted: "false",
    });
    assert.equal(rejectedStringFalse.success, false);
  });

  it("wraps single string serviceIds into an array and deduplicates serviceIds", () => {
    const single = shared.OnboardProviderSchema.parse({
      ...basePayload,
      serviceIds: CUID_2,
    });
    assert.deepEqual(single.serviceIds, [CUID_2]);

    const deduped = shared.OnboardProviderSchema.parse({
      ...basePayload,
      serviceIds: [CUID_2, CUID_3, CUID_2],
    });
    assert.deepEqual(deduped.serviceIds, [CUID_2, CUID_3]);
  });
});

describe("@mydistrict/shared-types — New Request, Query, Param & Envelope Schemas", () => {
  it("exports and validates all F02 request, query, and param schemas", () => {
    assert.equal(typeof shared.RefreshTokenSchema?.parse, "function");
    assert.deepEqual(shared.RefreshTokenSchema.parse({ refreshToken: "rt-123" }), {
      refreshToken: "rt-123",
    });
    assert.equal(shared.RefreshTokenSchema.safeParse({ refreshToken: "" }).success, false);

    assert.equal(typeof shared.IdParamSchema?.parse, "function");
    assert.deepEqual(shared.IdParamSchema.parse({ id: CUID_1 }), { id: CUID_1 });
    assert.equal(shared.IdParamSchema.safeParse({ id: "bad-id" }).success, false);

    assert.equal(typeof shared.UpdateServiceSchema?.parse, "function");
    assert.deepEqual(shared.UpdateServiceSchema.parse({ basePrice: 450, active: false }), {
      basePrice: 450,
      active: false,
    });
    assert.equal(shared.UpdateServiceSchema.safeParse({}).success, false);
    assert.equal(shared.UpdateServiceSchema.safeParse({ name: undefined }).success, false);
    assert.equal(
      shared.UpdateServiceSchema.safeParse({ basePrice: undefined, active: undefined }).success,
      false
    );

    assert.equal(typeof shared.ServiceQuerySchema?.parse, "function");
    assert.deepEqual(shared.ServiceQuerySchema.parse({ categoryId: "", q: "  tap " }), {
      categoryId: undefined,
      q: "tap",
    });

    assert.equal(typeof shared.ProviderQuerySchema?.parse, "function");
    assert.deepEqual(
      shared.ProviderQuerySchema.parse({
        serviceId: CUID_1,
        pincode: "302001",
        minRating: "4.5",
        q: "",
      }),
      {
        serviceId: CUID_1,
        pincode: "302001",
        minRating: 4.5,
        q: undefined,
      }
    );

    assert.equal(typeof shared.UpdatePricingSchema?.parse, "function");
    assert.ok(
      shared.UpdatePricingSchema.parse({
        items: [{ serviceId: CUID_1, price: 500, active: true }],
      })
    );
    assert.equal(shared.UpdatePricingSchema.safeParse({ items: [] }).success, false);

    assert.equal(typeof shared.BookingsQuerySchema?.parse, "function");
    assert.deepEqual(shared.BookingsQuerySchema.parse({}), { as: "consumer" });
    assert.deepEqual(shared.BookingsQuerySchema.parse({ as: "provider", status: "CONFIRMED" }), {
      as: "provider",
      status: "CONFIRMED",
    });

    assert.equal(typeof shared.UpdateBookingStatusSchema?.parse, "function");
    assert.equal(
      shared.UpdateBookingStatusSchema.safeParse({ status: "COMPLETED" }).success,
      false
    );
    assert.ok(
      shared.UpdateBookingStatusSchema.parse({
        status: "COMPLETED",
        otp: "123456",
        priceFinal: 550,
      })
    );

    assert.equal(typeof shared.RazorpayOrderSchema?.parse, "function");
    assert.deepEqual(shared.RazorpayOrderSchema.parse({ bookingId: CUID_1 }), {
      bookingId: CUID_1,
    });

    assert.equal(typeof shared.RazorpayVerifySchema?.parse, "function");
    assert.ok(
      shared.RazorpayVerifySchema.parse({
        bookingId: CUID_1,
        razorpay_payment_id: "pay_123",
        razorpay_signature: "sig_abc",
      })
    );

    assert.equal(typeof shared.AdminProvidersQuerySchema?.parse, "function");
    assert.deepEqual(shared.AdminProvidersQuerySchema.parse({ status: "" }), { status: undefined });

    assert.equal(typeof shared.AdminUsersQuerySchema?.parse, "function");
    assert.deepEqual(shared.AdminUsersQuerySchema.parse({ q: "9876", role: "PROVIDER" }), {
      q: "9876",
      role: "PROVIDER",
    });

    assert.equal(typeof shared.AdminBookingsQuerySchema?.parse, "function");
    assert.deepEqual(shared.AdminBookingsQuerySchema.parse({ status: "REQUESTED" }), {
      status: "REQUESTED",
    });

    assert.equal(typeof shared.AdminAuditLogsQuerySchema?.parse, "function");
    assert.deepEqual(shared.AdminAuditLogsQuerySchema.parse({ limit: "25" }), {
      limit: 25,
    });
    assert.equal(shared.AdminAuditLogsQuerySchema.parse({ limit: "" }).limit, undefined);
    assert.equal(shared.AdminAuditLogsQuerySchema.safeParse({ limit: true }).success, false);

    assert.equal(typeof shared.PaginationQuerySchema?.parse, "function");
    assert.deepEqual(shared.PaginationQuerySchema.parse({ page: "", limit: "" }), {
      page: 1,
      limit: 20,
    });
    assert.equal(shared.PaginationQuerySchema.safeParse({ page: true }).success, false);
    assert.equal(shared.PaginationQuerySchema.safeParse({ limit: false }).success, false);
  });

  it("defaults showLocation: '' to false while still rejecting consentAccepted: ''", () => {
    const parsed = shared.OnboardProviderSchema.parse({
      displayName: "Ramesh Electric",
      addressLine: "42 Station Road, Jaipur",
      pincode: "302001",
      districtId: CUID_1,
      idType: "AADHAAR",
      serviceIds: [CUID_2],
      showLocation: "",
      consentAccepted: true,
    });
    assert.equal(parsed.showLocation, false);

    const emptyConsent = shared.OnboardProviderSchema.safeParse({
      displayName: "Ramesh Electric",
      addressLine: "42 Station Road, Jaipur",
      pincode: "302001",
      districtId: CUID_1,
      idType: "AADHAAR",
      serviceIds: [CUID_2],
      consentAccepted: "",
    });
    assert.equal(emptyConsent.success, false);
  });

  it("validates ApiErrorResponseSchema and DTO/PaginatedResponse shapes", () => {
    assert.equal(typeof shared.ApiErrorResponseSchema?.parse, "function");
    const errPayload: ApiErrorResponse = shared.ApiErrorResponseSchema.parse({
      error: "Validation failed",
      code: "VALIDATION_ERROR",
      details: {
        fieldErrors: { idNumber: ["String must contain at least 4 character(s)"] },
        formErrors: [],
      },
    });
    assert.equal(errPayload.code, "VALIDATION_ERROR");

    assert.equal(typeof shared.PublicProviderDTOSchema?.parse, "function");
    const publicProvider: PublicProviderDTO = shared.PublicProviderDTOSchema.parse({
      id: CUID_1,
      userId: CUID_2,
      displayName: "Ramesh Electric",
      bio: null,
      pincodeCode: "302001",
      districtId: CUID_3,
      lat: null,
      lng: null,
      showLocation: false,
      verificationStatus: "APPROVED",
      avgRating: 4.8,
      totalReviews: 12,
      services: [],
    });
    assert.equal("idNumber" in publicProvider, false);
    assert.equal("bankUpiId" in publicProvider, false);
    assert.equal("selfieUrl" in publicProvider, false);

    // Stripping KYC PII even if accidentally present in input object
    const stripped = shared.PublicProviderDTOSchema.parse({
      ...publicProvider,
      idNumber: "SECRET-1234",
      idFrontUrl: "/uploads/kyc/secret.png",
      bankUpiId: "secret@upi",
      selfieUrl: "/uploads/kyc/selfie.png",
      addressLine: "Private Home",
    });
    assert.equal("idNumber" in stripped, false);
    assert.equal("idFrontUrl" in stripped, false);
    assert.equal("bankUpiId" in stripped, false);
    assert.equal("selfieUrl" in stripped, false);
    assert.equal("addressLine" in stripped, false);

    const paginated: PaginatedResponse<PublicProviderDTO> = {
      items: [publicProvider],
      total: 1,
      page: 1,
      limit: 20,
      totalPages: 1,
    };
    const paginatedSchema = shared.createPaginatedResponseSchema(shared.PublicProviderDTOSchema);
    assert.equal(paginatedSchema.parse(paginated).total, 1);

    // Type-level smoke verification for exported DTO types
    const _tokens: AuthTokensResponse = {
      user: {
        id: CUID_1,
        phone: "9876543210",
        phoneVerified: true,
        name: "Asha",
        email: null,
        avatarUrl: null,
        role: "CONSUMER",
        status: "ACTIVE",
        createdAt: "2026-11-30T00:00:00.000Z",
      },
      accessToken: "at",
      refreshToken: "rt",
    };
    const _detail: ProviderDetailPublicDTO = {
      provider: publicProvider,
      reviews: [] satisfies ReviewDTO[],
    };
    const _booking: BookingDTO = {
      id: CUID_1,
      consumerId: CUID_2,
      providerId: CUID_3,
      serviceId: CUID_1,
      districtId: CUID_2,
      scheduledAt: "2026-12-01T10:00:00.000Z",
      addressText: "12 MG Road",
      lat: null,
      lng: null,
      status: "REQUESTED",
      paymentMode: "OFFLINE",
      paymentStatus: "CASH_DUE",
      razorpayOrderId: null,
      priceQuoted: 299,
      priceFinal: null,
      createdAt: "2026-11-30T00:00:00.000Z",
    };
    const _dashboard: AdminDashboardDTO = {
      kpis: { users: 10, pendingProviders: 2, bookings: 5, revenue: 1500 },
    };
    assert.ok(_tokens && _detail && _booking && _dashboard);
  });

  it("validates ONBOARDING_MANAGER role, custom service, staff creation, and booking serviceDetails", () => {
    assert.equal(shared.RoleSchema.parse("ONBOARDING_MANAGER"), "ONBOARDING_MANAGER");

    const customWithExistingCat = shared.CreateCustomServiceSchema.parse({
      categoryId: CUID_1,
      name: "Solar Inverter Deep Check",
      basePrice: "499",
      unit: "visit",
    });
    assert.equal(customWithExistingCat.basePrice, 499);

    const customWithNewCat = shared.CreateCustomServiceSchema.parse({
      newCategoryName: "Drone Photography",
      newCategoryIcon: "🚁",
      name: "Wedding Drone Shoot",
      basePrice: 2500,
    });
    assert.equal(customWithNewCat.newCategoryName, "Drone Photography");
    assert.equal(customWithNewCat.unit, "visit");

    assert.equal(
      shared.CreateCustomServiceSchema.safeParse({
        name: "Missing Category",
        basePrice: 200,
      }).success,
      false
    );

    assert.deepEqual(
      shared.CreateStaffUserSchema.parse({
        phone: "7777777777",
        name: "Onboarding Lead",
        role: "ONBOARDING_MANAGER",
      }),
      {
        phone: "7777777777",
        name: "Onboarding Lead",
        role: "ONBOARDING_MANAGER",
      }
    );

    assert.deepEqual(shared.UpdateUserRoleSchema.parse({ role: "ONBOARDING_MANAGER" }), {
      role: "ONBOARDING_MANAGER",
    });

    const bookingWithDetails = shared.CreateBookingSchema.parse({
      providerId: CUID_1,
      serviceId: CUID_2,
      scheduledAt: "2026-12-01T10:00:00.000Z",
      addressText: "12 MG Road, Bareilly",
      paymentMode: "OFFLINE",
      serviceDetails: { acType: "Split AC", units: 2, tonnage: "1.5 Ton" },
    });
    assert.deepEqual(bookingWithDetails.serviceDetails, {
      acType: "Split AC",
      units: 2,
      tonnage: "1.5 Ton",
    });

    assert.equal(shared.RoleSchema.parse("EVENT_MANAGER"), "EVENT_MANAGER");
    assert.equal(shared.RoleSchema.parse("SUPPORT_AGENT"), "SUPPORT_AGENT");
    assert.equal(shared.RoleSchema.parse("TECHNICIAN"), "TECHNICIAN");
    assert.equal(shared.BookingsQuerySchema.parse({ as: "technician" }).as, "technician");
    const bookingWithLandmark = shared.CreateBookingSchema.parse({
      providerId: CUID_1,
      serviceId: CUID_2,
      scheduledAt: "2026-12-01T10:00:00.000Z",
      addressText: "12 MG Road, Bareilly",
      landmark: "Near Hanuman Mandir",
      paymentMode: "OFFLINE",
    });
    assert.equal(bookingWithLandmark.landmark, "Near Hanuman Mandir");
    assert.equal("recipientPhone" in bookingWithLandmark, false);
    const acProfile = shared.resolveServiceProfile("ac-service-repair", "AC Service & Repair");
    assert.equal(acProfile.slug, "ac-service-repair");
    assert.ok(shared.computeEstimatedTotal(549, acProfile, { units: 2 }) > 549);

    assert.equal(
      shared.CreateCouponSchema.parse({ code: "welcome100", flatOff: 100, minOrder: 200 }).code,
      "WELCOME100"
    );
    assert.equal(
      shared.CreateEventPromoSchema.parse({ code: "mela20", discountPct: 20 }).code,
      "MELA20"
    );
    assert.equal(
      shared.VerifyOtpSchema.parse({ phone: "9999999999", otp: "123456", totpCode: "654321" }).totpCode,
      "654321"
    );

    // Service Blueprints & Admin uiConfig overrides
    const all49Slugs = [
      "plumbing-water", "electrician-wiring", "ac-service-repair", "home-deep-cleaning", "pest-control",
      "salon-women", "mens-grooming", "appliance-repair", "ro-water-purifier", "carpentry-furniture",
      "house-painting", "home-nursing-care", "maid-cook-babysitter", "packers-movers", "cctv-security",
      "inverter-battery-solar", "borewell-submersible", "car-wash-detailing", "two-wheeler-mechanic",
      "laptop-computer-repair", "mobile-tablet-repair", "home-tuition", "wedding-photography",
      "catering-tiffin", "tiffin-home-meals", "catering-function-chefs", "tent-dj-event-decor",
      "auto-tempo-loader", "local-cabs-outstation", "laundry-dry-cleaning", "tailoring-boutique",
      "waterproofing-masonry", "pandit-puja",
      "car-mechanic-roadside", "driver-on-demand", "gardening-lawn-care", "pet-grooming-vet",
      "yoga-fitness-trainer", "home-lab-diagnostics", "interior-false-ceiling", "welding-glass-fabrication",
      "generator-dg-repair", "agri-equipment-spray", "mehndi-saree-draping", "water-tanker-jars",
      "legal-notary-ca", "security-guards-bouncers", "music-dance-hobby-tutor", "scrap-kabadiwala-pickup",
    ];
    for (const slug of all49Slugs) {
      const bp = shared.resolveServiceBlueprint(slug, slug);
      assert.ok(bp.archetype, `Missing archetype for ${slug}`);
      assert.ok(bp.modules, `Missing modules for ${slug}`);
    }

    const acDefault = shared.resolveServiceBlueprint("ac-service-repair", "AC Service");
    assert.equal(acDefault.modules.partsRateSheet, true);
    const acAdminDisabled = shared.resolveServiceBlueprint("ac-service-repair", "AC Service", {
      modules: { partsRateSheet: false, requireCompletionProof: true },
      photoPrompt: "Custom AC photo prompt",
    });
    assert.equal(acAdminDisabled.modules.partsRateSheet, false);
    assert.equal(acAdminDisabled.modules.requireCompletionProof, true);
    assert.equal(acAdminDisabled.photoPrompt, "Custom AC photo prompt");

    const cleanBp = shared.resolveServiceBlueprint("home-deep-cleaning", "Home Deep Cleaning");
    assert.equal(cleanBp.modules.scopeMatrix, true);
    assert.equal(shared.computeMatrixSubtotal(cleanBp, { bedroom: 2, kitchen: 1 }), 1550);

    const interiorProfile = shared.resolveServiceProfile("interior-false-ceiling", "Interior");
    assert.ok(shared.computeEstimatedTotal(499, interiorProfile, { dimensions: "10x10" }) > 499);

    // 6 Super-Categories grouping
    assert.equal(shared.SUPER_CATEGORIES.length, 6);
    const validIds = new Set(shared.SUPER_CATEGORIES.map((g) => g.id));
    for (const slug of all49Slugs) {
      const superId = shared.resolveSuperCategoryId(slug, slug);
      assert.ok(validIds.has(superId), `Invalid super-category for ${slug}`);
    }
    const grouped = shared.groupCategoriesBySuper(all49Slugs.map((slug) => ({ slug, name: slug })));
    const totalGrouped = grouped.reduce((sum, g) => sum + g.items.length, 0);
    assert.equal(totalGrouped, all49Slugs.length);
    assert.equal(shared.resolveSuperCategoryId("custom-solar-cleaning", "Solar Panel Repair"), "home-repairs");
    assert.equal(shared.resolveSuperCategoryId("unknown-cat", "Wedding Band"), "events-pro");

    // Bilingual EN/HI UI strings
    assert.deepEqual(Object.keys(shared.UI_STRINGS.en).sort(), Object.keys(shared.UI_STRINGS.hi).sort());
    assert.ok(shared.UI_STRINGS.en.quickReplies.length >= 3);
    assert.ok(shared.UI_STRINGS.hi.quickReplies.length >= 3);

    // Popular services & Voice Hinglish/Hindi intent resolver
    assert.equal(shared.POPULAR_SERVICES.length, 6);
    const nalIntent = shared.resolveVoiceIntent("नल टपक रहा है तुरंत भेजो");
    assert.equal(nalIntent.categorySlug, "plumbing-water");
    assert.equal(nalIntent.urgent, true);
    const acIntent = shared.resolveVoiceIntent("AC service chahiye");
    assert.equal(acIntent.categorySlug, "ac-service-repair");
    assert.equal(acIntent.urgent, false);
    const bijliIntent = shared.resolveVoiceIntent("urgent electrician bhejo");
    assert.equal(bijliIntent.categorySlug, "electrician-wiring");
    assert.equal(bijliIntent.urgent, true);
    const fallbackIntent = shared.resolveVoiceIntent("custom gazebo");
    assert.equal(fallbackIntent.categorySlug, undefined);
    assert.equal(fallbackIntent.searchQuery, "custom gazebo");

    // Growth & Governance contracts
    const singleCart = shared.computeCartBundlePricing([{ price: 500, qty: 1 }], 10);
    assert.equal(singleCart.comboEligible, false);
    assert.equal(singleCart.bundleDiscount, 0);
    assert.equal(singleCart.totalAfterBundle, 500);

    const multiCart = shared.computeCartBundlePricing(
      [
        { price: 500, qty: 1 },
        { price: 300, qty: 1 },
      ],
      10
    );
    assert.equal(multiCart.comboEligible, true);
    assert.equal(multiCart.bundleDiscount, 80);
    assert.equal(multiCart.totalAfterBundle, 720);

    assert.ok(shared.UpdatePlatformConfigSchema.parse({ referralRewardAmount: 150, maskedCallEnabled: false }));
    assert.equal(shared.UpdatePlatformConfigSchema.safeParse({}).success, false);
    assert.ok(
      shared.CarePassPlanSchema.parse({
        code: "QUARTERLY_299",
        name: "Family Care Quarterly",
        price: 299,
        durationDays: 90,
      })
    );

    // Home Maintenance Logbook
    const now = new Date("2026-12-18T00:00:00Z");
    const logbook = shared.computeMaintenanceLogbook(
      [
        {
          id: "b-old-ac",
          scheduledAt: "2026-01-01T10:00:00Z",
          serviceName: "Split AC Foam Jet",
          categorySlug: "ac-service-repair",
          providerId: "prov-1",
          providerName: "CoolZone AC",
        },
        {
          id: "b-new-ro",
          scheduledAt: "2026-08-28T10:00:00Z",
          serviceName: "RO Filter Service",
          categorySlug: "ro-water-purifier",
          providerId: "prov-2",
          providerName: "PureWater Tech",
        },
      ],
      now
    );
    assert.equal(logbook.length, 2);
    assert.equal(logbook[0].categorySlug, "ac-service-repair");
    assert.equal(logbook[0].urgency, "OVERDUE");
    assert.equal(logbook[1].categorySlug, "ro-water-purifier");
    assert.equal(logbook[1].urgency, "DUE_SOON");
  });
});
