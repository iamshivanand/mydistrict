import assert from "node:assert/strict";
import {
  assertValidationErrorEnvelope,
  buildOnboardFormData,
  scanForbiddenKeys,
} from "../fixtures.js";
import type { TestDefinition } from "../test-types.js";

export const e3ProvidersTests: TestDefinition[] = [
  {
    id: "T1-E3-01",
    tier: 1,
    area: "E3",
    title: "GET /providers returns only APPROVED providers sorted by avgRating desc",
    run: async ({ http }) => {
      const res = await http.api<{
        providers: Array<{ id: string; verificationStatus: string; avgRating: number }>;
      }>("/providers", { method: "GET" });
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.json?.providers));
      assert.ok(res.json.providers.length >= 1, "Expected at least seeded approved provider");

      let prevRating = Infinity;
      for (const p of res.json.providers) {
        assert.equal(
          p.verificationStatus,
          "APPROVED",
          `Public GET /providers leaked non-APPROVED provider ${p.id} (${p.verificationStatus})`,
        );
        assert.ok(
          p.avgRating <= prevRating,
          `Providers not sorted by avgRating desc (${p.avgRating} > ${prevRating})`,
        );
        prevRating = p.avgRating;
      }
    },
  },
  {
    id: "T1-E3-02",
    tier: 1,
    area: "E3",
    title: "GET /providers supports districtId, pincode, serviceId, minRating, and q filters",
    run: async ({ http, fixtures }) => {
      const { district, pincode } = await fixtures.createDistrictAndPincode("disc");
      const { service } = await fixtures.createCategoryAndService({ prefix: "disc", basePrice: 400 });
      const uniqueName = `UniqueFilterProv ${fixtures.uniqueSlug("flt")}`;
      const prov = await fixtures.createApprovedProvider({
        displayName: uniqueName,
        districtId: district.id,
        pincode: pincode.code,
        serviceIds: [service.id],
      });

      const query = new URLSearchParams({
        districtId: district.id,
        pincode: pincode.code,
        serviceId: service.id,
        minRating: "0",
        q: uniqueName.slice(0, 18),
      });
      const res = await http.api<{ providers: Array<{ id: string; displayName: string }> }>(
        `/providers?${query.toString()}`,
        { method: "GET" },
      );
      assert.equal(res.status, 200);
      assert.ok(
        res.json?.providers.some((p) => p.id === prov.profileId),
        "Expected approved provider in combined filter response",
      );
    },
  },
  {
    id: "T1-E3-03",
    tier: 1,
    area: "E3",
    title: "GET /providers/:id returns APPROVED provider details, reviews, and active services only",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider();
      const res = await http.api<{
        provider: {
          id: string;
          displayName: string;
          verificationStatus: string;
          services: Array<{ active: boolean; serviceId: string }>;
        };
        reviews: unknown[];
      }>(`/providers/${prov.profileId}`, { method: "GET" });
      assert.equal(res.status, 200, `Expected 200, got ${res.status}: ${res.rawText}`);
      assert.equal(res.json?.provider.id, prov.profileId);
      assert.equal(res.json?.provider.verificationStatus, "APPROVED");
      assert.ok(Array.isArray(res.json?.reviews));
      assert.ok(res.json.provider.services.every((s) => s.active === true));
    },
  },
  {
    id: "T1-E3-04",
    tier: 1,
    area: "E3",
    title: "GET /providers and GET /providers/:id strictly strip all KYC & internal PII fields",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider();
      const listRes = await http.api<{ providers: Array<{ id: string }> }>(
        `/providers?districtId=${encodeURIComponent(prov.districtId)}`,
        { method: "GET" },
      );
      assert.equal(listRes.status, 200);
      const listHits = scanForbiddenKeys(listRes.json);
      assert.deepEqual(
        listHits,
        [],
        `GET /providers leaked forbidden PII/KYC keys: ${listHits.join(", ")}`,
      );

      const detailRes = await http.api(`/providers/${prov.profileId}`, { method: "GET" });
      assert.equal(detailRes.status, 200);
      const detailHits = scanForbiddenKeys(detailRes.json);
      assert.deepEqual(
        detailHits,
        [],
        `GET /providers/:id leaked forbidden PII/KYC keys: ${detailHits.join(", ")}`,
      );
    },
  },
  {
    id: "T1-E3-05",
    tier: 1,
    area: "E3",
    title: "showLocation=true exposes numeric lat/lng while showLocation=false masks lat/lng to null",
    run: async ({ http, fixtures }) => {
      const visible = await fixtures.createApprovedProvider({
        showLocation: true,
        lat: 19.076,
        lng: 72.8777,
      });
      const hidden = await fixtures.createApprovedProvider({
        showLocation: false,
        lat: 19.076,
        lng: 72.8777,
      });

      const visDetail = await http.api<{ provider: { lat: number | null; lng: number | null } }>(
        `/providers/${visible.profileId}`,
        { method: "GET" },
      );
      assert.equal(visDetail.status, 200);
      assert.equal(typeof visDetail.json?.provider.lat, "number");
      assert.equal(typeof visDetail.json?.provider.lng, "number");

      const hidDetail = await http.api<{ provider: { lat: number | null; lng: number | null } }>(
        `/providers/${hidden.profileId}`,
        { method: "GET" },
      );
      assert.equal(hidDetail.status, 200);
      assert.equal(hidDetail.json?.provider.lat, null);
      assert.equal(hidDetail.json?.provider.lng, null);
    },
  },
  {
    id: "T2-E3-01",
    tier: 2,
    area: "E3",
    title: "GET /providers/:id returns 404 for PENDING, REJECTED, SUSPENDED, or nonexistent provider",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const cat = await fixtures.getRunCatalog();

      const pendingUser = await fixtures.createUser("Pending Prov");
      const onboardRes = await http.api<{ profile: { id: string } }>("/providers/onboard", {
        method: "POST",
        token: pendingUser.accessToken,
        formData: buildOnboardFormData({
          displayName: "Pending Provider",
          addressLine: "123 Pending Lane, City",
          pincode: cat.pincode.code,
          districtId: cat.district.id,
          idType: "PAN",
          serviceIds: [cat.service.id],
          consentAccepted: true,
        }),
      });
      assert.equal(onboardRes.status, 201);
      const pid = onboardRes.json!.profile.id;

      // PENDING -> 404
      assert.equal((await http.api(`/providers/${pid}`, { method: "GET" })).status, 404);

      // REJECTED -> 404
      await http.api(`/admin/providers/${pid}/review`, {
        method: "POST",
        token: admin.adminToken,
        json: { action: "REJECT", reason: "Incomplete docs" },
      });
      assert.equal((await http.api(`/providers/${pid}`, { method: "GET" })).status, 404);

      // SUSPENDED -> 404
      await http.api(`/admin/providers/${pid}/review`, {
        method: "POST",
        token: admin.adminToken,
        json: { action: "SUSPEND", reason: "Policy review" },
      });
      assert.equal((await http.api(`/providers/${pid}`, { method: "GET" })).status, 404);

      // Nonexistent -> 404
      assert.equal(
        (await http.api("/providers/clxxxxxxxxxxxxxxxxxxxxxxxxx", { method: "GET" })).status,
        404,
      );
    },
  },
  {
    id: "T2-E3-02",
    tier: 2,
    area: "E3",
    title: "GET /providers validates query params (minRating bounds and 6-digit pincode)",
    run: async ({ http }) => {
      const badRatingHigh = await http.api("/providers?minRating=5.1", { method: "GET" });
      assertValidationErrorEnvelope(badRatingHigh, "minRating=5.1");

      const badRatingNeg = await http.api("/providers?minRating=-1", { method: "GET" });
      assertValidationErrorEnvelope(badRatingNeg, "minRating=-1");

      const badPincode = await http.api("/providers?pincode=abc", { method: "GET" });
      assertValidationErrorEnvelope(badPincode, "pincode=abc");
    },
  },
  {
    id: "T2-E3-03",
    tier: 2,
    area: "E3",
    title: "GET /providers list response also masks lat/lng to null when showLocation=false",
    run: async ({ http, fixtures }) => {
      const hidden = await fixtures.createApprovedProvider({
        displayName: `MaskedList ${fixtures.uniqueSlug("mask")}`,
        showLocation: false,
        lat: 28.6,
        lng: 77.2,
      });

      const listRes = await http.api<{
        providers: Array<{ id: string; lat: number | null; lng: number | null; showLocation: boolean }>;
      }>(`/providers?q=${encodeURIComponent(hidden.displayName)}`, { method: "GET" });
      assert.equal(listRes.status, 200);
      const match = listRes.json?.providers.find((p) => p.id === hidden.profileId);
      assert.ok(match, "Expected provider in list response");
      assert.equal(match.lat, null, "lat must be null in GET /providers list when showLocation=false");
      assert.equal(match.lng, null, "lng must be null in GET /providers list when showLocation=false");
    },
  },
  {
    id: "T2-E3-04",
    tier: 2,
    area: "E3",
    title: "Inactive ProviderService is excluded from GET /providers/:id and ?serviceId filter",
    run: async ({ http, fixtures }) => {
      const { category, service: activeSvc } = await fixtures.createCategoryAndService({
        prefix: "ps-act",
      });
      const admin = await fixtures.getAdminSession();
      const inactiveSvcRes = await http.api<{ service: { id: string } }>("/catalog/services", {
        method: "POST",
        token: admin.adminToken,
        json: {
          name: `InactivePS ${fixtures.uniqueSlug("inact")}`,
          categoryId: category.id,
          basePrice: 250,
          unit: "visit",
        },
      });
      assert.equal(inactiveSvcRes.status, 201);
      const inactiveSvcId = inactiveSvcRes.json!.service.id;

      const prov = await fixtures.createApprovedProvider({
        serviceIds: [activeSvc.id, inactiveSvcId],
      });

      const updRes = await http.api("/providers/me/pricing", {
        method: "PUT",
        token: prov.accessToken,
        json: {
          items: [{ serviceId: inactiveSvcId, price: 250, active: false }],
        },
      });
      assert.equal(updRes.status, 200);

      const detailRes = await http.api<{
        provider: { services: Array<{ serviceId: string; active: boolean }> };
      }>(`/providers/${prov.profileId}`, { method: "GET" });
      assert.equal(detailRes.status, 200);
      assert.ok(
        detailRes.json?.provider.services.some((s) => s.serviceId === activeSvc.id),
        "Active service should remain in detail response",
      );
      assert.ok(
        !detailRes.json?.provider.services.some((s) => s.serviceId === inactiveSvcId),
        "Inactive service must be excluded from GET /providers/:id",
      );

      const filteredList = await http.api<{ providers: Array<{ id: string }> }>(
        `/providers?serviceId=${encodeURIComponent(inactiveSvcId)}`,
        { method: "GET" },
      );
      assert.equal(filteredList.status, 200);
      assert.ok(
        !filteredList.json?.providers.some((p) => p.id === prov.profileId),
        "Provider with inactive service must be excluded from ?serviceId filter",
      );
    },
  },
  {
    id: "T2-E3-05",
    tier: 2,
    area: "E3",
    title: "Deep key scan confirms zero KYC/phone/bankUpiId/addressLine keys anywhere in discovery JSON",
    run: async ({ http, fixtures }) => {
      const prov = await fixtures.createApprovedProvider();
      const listRes = await http.api(`/providers?pincode=${encodeURIComponent(prov.pincode)}`, {
        method: "GET",
      });
      assert.equal(listRes.status, 200);
      assert.deepEqual(scanForbiddenKeys(listRes.json), []);

      const detailRes = await http.api(`/providers/${prov.profileId}`, { method: "GET" });
      assert.equal(detailRes.status, 200);
      assert.deepEqual(scanForbiddenKeys(detailRes.json), []);
    },
  },
];
