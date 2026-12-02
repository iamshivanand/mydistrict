import assert from "node:assert/strict";
import {
  assertValidationErrorEnvelope,
  buildOnboardFormData,
} from "../fixtures.js";
import type { TestDefinition } from "../test-types.js";

export const e4OnboardingTests: TestDefinition[] = [
  {
    id: "T1-E4-01",
    tier: 1,
    area: "E4",
    title: "POST /providers/onboard creates PENDING profile and upgrades CONSUMER role to PROVIDER",
    run: async ({ http, fixtures }) => {
      const cat = await fixtures.getRunCatalog();
      const user = await fixtures.createUser("Onboard Happy");
      const fd = buildOnboardFormData({
        displayName: "Happy Hands Repairs",
        bio: "Plumbing and electrical",
        addressLine: "12 MG Road, Test District",
        pincode: cat.pincode.code,
        districtId: cat.district.id,
        lat: 12.9716,
        lng: 77.5946,
        showLocation: true,
        idType: "AADHAAR",
        idNumber: "123456789012",
        bankUpiId: "happy@upi",
        serviceIds: [cat.service.id],
        consentAccepted: true,
      });

      const res = await http.api<{
        profile: { id: string; verificationStatus: string; displayName: string };
        message: string;
      }>("/providers/onboard", {
        method: "POST",
        token: user.accessToken,
        formData: fd,
      });
      assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${res.rawText}`);
      assert.equal(res.json?.profile.verificationStatus, "PENDING");
      assert.equal(res.json?.profile.displayName, "Happy Hands Repairs");

      const meRes = await http.api<{ user: { role: string } }>("/auth/me", {
        method: "GET",
        token: user.accessToken,
      });
      assert.equal(meRes.status, 200);
      assert.equal(meRes.json?.user.role, "PROVIDER");
    },
  },
  {
    id: "T1-E4-02",
    tier: 1,
    area: "E4",
    title: "POST /providers/onboard accepts omitted or empty idNumber=\"\"",
    run: async ({ http, fixtures }) => {
      const cat = await fixtures.getRunCatalog();
      const user = await fixtures.createUser("Empty IdNumber");
      const fd = buildOnboardFormData({
        displayName: "No IdNumber Services",
        addressLine: "77 Station Road, District",
        pincode: cat.pincode.code,
        districtId: cat.district.id,
        idType: "OTHER",
        idNumber: "",
        serviceIds: [cat.service.id],
        consentAccepted: true,
      });

      const res = await http.api<{ profile: { id: string; idNumber?: string | null } }>(
        "/providers/onboard",
        {
          method: "POST",
          token: user.accessToken,
          formData: fd,
        },
      );
      assert.equal(
        res.status,
        201,
        `Empty idNumber="" must be coerced to omitted, got ${res.status}: ${res.rawText}`,
      );
    },
  },
  {
    id: "T1-E4-03",
    tier: 1,
    area: "E4",
    title: "POST /providers/onboard succeeds for requiresCertificate=true category when certificate provided",
    run: async ({ http, fixtures }) => {
      const cat = await fixtures.getRunCatalog();
      const { service } = await fixtures.createCategoryAndService({
        prefix: "cert-req",
        requiresCertificate: true,
      });
      const user = await fixtures.createUser("Certified Provider");
      const fd = buildOnboardFormData({
        displayName: "Certified Tech",
        addressLine: "88 Lake View, District",
        pincode: cat.pincode.code,
        districtId: cat.district.id,
        idType: "DL",
        serviceIds: [service.id],
        consentAccepted: true,
        includeCertificate: true,
      });

      const res = await http.api<{ profile: { certificateUrls: string[] } }>("/providers/onboard", {
        method: "POST",
        token: user.accessToken,
        formData: fd,
      });
      assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${res.rawText}`);
      assert.ok(Array.isArray(res.json?.profile.certificateUrls));
      assert.ok(res.json.profile.certificateUrls.length >= 1);
    },
  },
  {
    id: "T1-E4-04",
    tier: 1,
    area: "E4",
    title: "GET /providers/me/status reflects onboarding PENDING and subsequent REJECTED reason",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const cat = await fixtures.getRunCatalog();
      const user = await fixtures.createUser("Status Check Prov");

      const onboardRes = await http.api<{ profile: { id: string } }>("/providers/onboard", {
        method: "POST",
        token: user.accessToken,
        formData: buildOnboardFormData({
          displayName: "Status Check Co",
          addressLine: "99 River Road, District",
          pincode: cat.pincode.code,
          districtId: cat.district.id,
          idType: "PAN",
          serviceIds: [cat.service.id],
          consentAccepted: true,
        }),
      });
      assert.equal(onboardRes.status, 201);
      const profileId = onboardRes.json!.profile.id;

      const s1 = await http.api<{ profile: { verificationStatus: string } }>("/providers/me/status", {
        method: "GET",
        token: user.accessToken,
      });
      assert.equal(s1.status, 200);
      assert.equal(s1.json?.profile.verificationStatus, "PENDING");

      await http.api(`/admin/providers/${profileId}/review`, {
        method: "POST",
        token: admin.adminToken,
        json: { action: "REJECT", reason: "Selfie unclear" },
      });

      const s2 = await http.api<{
        profile: { verificationStatus: string; rejectionReason: string | null };
      }>("/providers/me/status", {
        method: "GET",
        token: user.accessToken,
      });
      assert.equal(s2.status, 200);
      assert.equal(s2.json?.profile.verificationStatus, "REJECTED");
      assert.equal(s2.json?.profile.rejectionReason, "Selfie unclear");
    },
  },
  {
    id: "T1-E4-05",
    tier: 1,
    area: "E4",
    title: "PUT /providers/me/pricing updates service price which propagates to new bookings",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider({ price: 500 });
      const consumer = await fixtures.getSharedConsumer();

      const priceRes = await http.api("/providers/me/pricing", {
        method: "PUT",
        token: prov.accessToken,
        json: { items: [{ serviceId: prov.serviceId, price: 675, active: true }] },
      });
      assert.equal(priceRes.status, 200);

      const bookRes = await http.api<{ booking: { priceQuoted: number } }>("/bookings", {
        method: "POST",
        token: consumer.accessToken,
        json: {
          providerId: prov.userId,
          serviceId: prov.serviceId,
          scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
          addressText: "101 Consumer Street, City",
          paymentMode: "OFFLINE",
        },
      });
      assert.equal(bookRes.status, 201, `Booking failed: ${bookRes.rawText}`);
      assert.equal(bookRes.json?.booking.priceQuoted, 675);
    },
  },
  {
    id: "T2-E4-01",
    tier: 2,
    area: "E4",
    title: "OnboardProviderSchema rejects consentAccepted=false, short fields, bad pincode, out-of-range lat/lng, and 3-char idNumber",
    run: async ({ http, fixtures }) => {
      const cat = await fixtures.getRunCatalog();
      const user = await fixtures.createUser("Invalid Onboard");

      const base = {
        displayName: "Valid Name",
        addressLine: "12345 Valid Address",
        pincode: cat.pincode.code,
        districtId: cat.district.id,
        idType: "PAN",
        serviceIds: [cat.service.id],
        consentAccepted: true,
      };

      const invalidPayloads = [
        { ...base, consentAccepted: false },
        { ...base, displayName: "A" },
        { ...base, addressLine: "1234" },
        { ...base, pincode: "12345" },
        { ...base, lat: 90.1, lng: 77 },
        { ...base, lat: 28, lng: -180.1 },
        { ...base, serviceIds: [] },
        { ...base, idNumber: "123" },
      ];

      for (const opts of invalidPayloads) {
        const res = await http.api("/providers/onboard", {
          method: "POST",
          token: user.accessToken,
          formData: buildOnboardFormData(opts),
        });
        assertValidationErrorEnvelope(res, `onboard invalid opts=${JSON.stringify(opts)}`);
      }
    },
  },
  {
    id: "T2-E4-02",
    tier: 2,
    area: "E4",
    title: "Boundary coordinates lat=0 and lng=0 are preserved as numeric 0 rather than dropped",
    run: async ({ http, fixtures }) => {
      const cat = await fixtures.getRunCatalog();
      const user = await fixtures.createUser("Zero Coord Prov");

      const res = await http.api<{ profile: { lat: number | null; lng: number | null } }>(
        "/providers/onboard",
        {
          method: "POST",
          token: user.accessToken,
          formData: buildOnboardFormData({
            displayName: "Equator Prime Meridian",
            addressLine: "00 Equator Road, District",
            pincode: cat.pincode.code,
            districtId: cat.district.id,
            lat: "0",
            lng: "0",
            showLocation: true,
            idType: "PAN",
            serviceIds: [cat.service.id],
            consentAccepted: true,
          }),
        },
      );
      assert.equal(res.status, 201, `Expected 201, got ${res.status}: ${res.rawText}`);
      assert.strictEqual(res.json?.profile.lat, 0, "lat=0 must be preserved as 0");
      assert.strictEqual(res.json?.profile.lng, 0, "lng=0 must be preserved as 0");
    },
  },
  {
    id: "T2-E4-03",
    tier: 2,
    area: "E4",
    title: "Onboarding rejects missing certificates for requiresCertificate=true and missing lat/lng for requiresLocation=true",
    run: async ({ http, fixtures }) => {
      const cat = await fixtures.getRunCatalog();
      const certSvc = (
        await fixtures.createCategoryAndService({ prefix: "req-cert", requiresCertificate: true })
      ).service;
      const locSvc = (
        await fixtures.createCategoryAndService({ prefix: "req-loc", requiresLocation: true })
      ).service;

      const user = await fixtures.createUser("Conditional Fail");

      const noCertRes = await http.api("/providers/onboard", {
        method: "POST",
        token: user.accessToken,
        formData: buildOnboardFormData({
          displayName: "Missing Cert Tech",
          addressLine: "10 Test Road, City",
          pincode: cat.pincode.code,
          districtId: cat.district.id,
          idType: "PAN",
          serviceIds: [certSvc.id],
          consentAccepted: true,
          includeCertificate: false,
        }),
      });
      assert.equal(
        noCertRes.status,
        400,
        `Expected 400 when certificate omitted for requiresCertificate=true, got ${noCertRes.status}`,
      );

      const noLocRes = await http.api("/providers/onboard", {
        method: "POST",
        token: user.accessToken,
        formData: buildOnboardFormData({
          displayName: "Missing Loc Tech",
          addressLine: "10 Test Road, City",
          pincode: cat.pincode.code,
          districtId: cat.district.id,
          idType: "PAN",
          serviceIds: [locSvc.id],
          consentAccepted: true,
        }),
      });
      assert.equal(
        noLocRes.status,
        400,
        `Expected 400 when lat/lng omitted for requiresLocation=true (F-14), got ${noLocRes.status}: ${noLocRes.rawText}`,
      );
    },
  },
  {
    id: "T2-E4-04",
    tier: 2,
    area: "E4",
    title: "Upload security rejects SVG/JS files (400) and blocks unauthenticated public GET /uploads/kyc/* (S-01)",
    run: async ({ http, fixtures }) => {
      const cat = await fixtures.getRunCatalog();
      const user = await fixtures.createUser("Upload Sec");

      // 1. Reject image/svg+xml
      const svgFd = buildOnboardFormData({
        displayName: "SVG Upload Test",
        addressLine: "10 Upload St, City",
        pincode: cat.pincode.code,
        districtId: cat.district.id,
        idType: "PAN",
        serviceIds: [cat.service.id],
        consentAccepted: true,
        includeIdFront: false,
      });
      svgFd.append(
        "idFront",
        new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], {
          type: "image/svg+xml",
        }),
        "xss.svg",
      );
      const svgRes = await http.api("/providers/onboard", {
        method: "POST",
        token: user.accessToken,
        formData: svgFd,
      });
      assert.equal(
        svgRes.status,
        400,
        `Expected 400 for image/svg+xml upload, got ${svgRes.status}: ${svgRes.rawText}`,
      );

      // 2. Reject application/javascript
      const jsFd = buildOnboardFormData({
        displayName: "JS Upload Test",
        addressLine: "10 Upload St, City",
        pincode: cat.pincode.code,
        districtId: cat.district.id,
        idType: "PAN",
        serviceIds: [cat.service.id],
        consentAccepted: true,
        includeIdFront: false,
      });
      jsFd.append(
        "idFront",
        new Blob(["console.log('pwn')"], { type: "application/javascript" }),
        "evil.js",
      );
      const jsRes = await http.api("/providers/onboard", {
        method: "POST",
        token: user.accessToken,
        formData: jsFd,
      });
      assert.equal(
        jsRes.status,
        400,
        `Expected 400 for application/javascript upload, got ${jsRes.status}: ${jsRes.rawText}`,
      );

      // 3. Always probe /uploads/kyc/* unauthenticated denial (S-01)
      const probeRes = await http.origin("/uploads/kyc/e2e-unauth-probe.png", { method: "GET" });
      assert.ok(
        probeRes.status === 401 || probeRes.status === 403 || probeRes.status === 404,
        `Unauthenticated GET /uploads/kyc/e2e-unauth-probe.png must be denied (401/403/404 per S-01), got ${probeRes.status}`,
      );

      // 4. Valid upload followed by unauthenticated GET check on returned idFrontUrl (S-01)
      const validUser = await fixtures.createUser("KYC File Privacy");
      const validRes = await http.api<{ profile: { idFrontUrl?: string | null } }>(
        "/providers/onboard",
        {
          method: "POST",
          token: validUser.accessToken,
          formData: buildOnboardFormData({
            displayName: "KYC Privacy Check",
            addressLine: "10 Privacy Rd, City",
            pincode: cat.pincode.code,
            districtId: cat.district.id,
            idType: "PAN",
            serviceIds: [cat.service.id],
            consentAccepted: true,
          }),
        },
      );
      assert.equal(validRes.status, 201);
      const kycUrl = validRes.json?.profile.idFrontUrl;
      assert.ok(kycUrl, "Expected idFrontUrl on onboarded profile");

      if (kycUrl.startsWith("/uploads/") || kycUrl.startsWith("/api/")) {
        const publicFetch = await http.origin(kycUrl, { method: "GET" });
        assert.ok(
          publicFetch.status === 401 || publicFetch.status === 403 || publicFetch.status === 404,
          `Unauthenticated GET ${kycUrl} must be denied (401/403/404 per S-01), got ${publicFetch.status}`,
        );
      }
    },
  },
  {
    id: "T2-E4-05",
    tier: 2,
    area: "E4",
    title: "PUT /providers/me/pricing rejects negative/float/non-CUID inputs, and ADMIN onboarding preserves ADMIN role",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider();
      const badPricingPayloads = [
        { items: [{ serviceId: prov.serviceId, price: -1 }] },
        { items: [{ serviceId: prov.serviceId, price: 99.5 }] },
        { items: [{ serviceId: "not-a-cuid", price: 100 }] },
      ];
      for (const payload of badPricingPayloads) {
        const res = await http.api("/providers/me/pricing", {
          method: "PUT",
          token: prov.accessToken,
          json: payload,
        });
        assertValidationErrorEnvelope(res, `pricing invalid payload=${JSON.stringify(payload)}`);
      }

      // ADMIN/SUPER_ADMIN onboarding preserves admin role
      const admin = await fixtures.getAdminSession();
      const originalRole = admin.user.role;
      const cat = await fixtures.getRunCatalog();
      const adminOnboard = await http.api<{ profile: { id: string } }>("/providers/onboard", {
        method: "POST",
        token: admin.accessToken,
        formData: buildOnboardFormData({
          displayName: "Admin Provider Profile",
          addressLine: "1 Admin Plaza, City",
          pincode: cat.pincode.code,
          districtId: cat.district.id,
          idType: "PAN",
          serviceIds: [cat.service.id],
          consentAccepted: true,
        }),
      });
      assert.equal(adminOnboard.status, 201, `Admin onboard failed: ${adminOnboard.rawText}`);

      const meRes = await http.api<{ user: { role: string } }>("/auth/me", {
        method: "GET",
        token: admin.accessToken,
      });
      assert.equal(meRes.status, 200);
      assert.equal(
        meRes.json?.user.role,
        originalRole,
        `Onboarding must preserve ${originalRole} role, got ${meRes.json?.user.role}`,
      );
    },
  },
];
