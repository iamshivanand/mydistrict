import assert from "node:assert/strict";
import { assertNoInternalErrorLeak, assertValidationErrorEnvelope } from "../fixtures.js";
import type { TestDefinition } from "../test-types.js";

export const e2CatalogTests: TestDefinition[] = [
  {
    id: "T1-E2-01",
    tier: 1,
    area: "E2",
    title: "Public GET /catalog/districts and /catalog/categories return seeded baseline data",
    run: async ({ http }) => {
      const distRes = await http.api<{
        districts: Array<{ slug: string; pincodes: Array<{ code: string }> }>;
      }>("/catalog/districts", { method: "GET" });
      assert.equal(distRes.status, 200);
      assert.ok(Array.isArray(distRes.json?.districts));
      const demo = distRes.json.districts.find((d) => d.slug === "demo-district");
      assert.ok(demo, "Expected seeded demo-district");
      assert.ok(
        demo.pincodes.some((p) => p.code === "123456"),
        "Expected seeded pincode 123456 under demo-district",
      );

      const catRes = await http.api<{
        categories: Array<{ slug: string; services: Array<{ id: string }> }>;
      }>("/catalog/categories", { method: "GET" });
      assert.equal(catRes.status, 200);
      assert.ok(catRes.json?.categories.some((c) => c.slug === "home-services"));
      assert.ok(catRes.json?.categories.some((c) => c.slug === "beauty"));
    },
  },
  {
    id: "T1-E2-02",
    tier: 1,
    area: "E2",
    title: "Public GET /catalog/services filters by categoryId and case-insensitive q",
    run: async ({ http, fixtures }) => {
      const cat = await fixtures.getRunCatalog();
      const res = await http.api<{ services: Array<{ id: string; name: string; active: boolean }> }>(
        `/catalog/services?categoryId=${encodeURIComponent(cat.category.id)}&q=${encodeURIComponent("SERVICE")}`,
        { method: "GET" },
      );
      assert.equal(res.status, 200);
      assert.ok(Array.isArray(res.json?.services));
      assert.ok(
        res.json.services.some((s) => s.id === cat.service.id && s.active === true),
        "Expected run-scoped active service in filtered results",
      );
    },
  },
  {
    id: "T1-E2-03",
    tier: 1,
    area: "E2",
    title: "Admin POST /catalog/categories creates category with location & certificate flags",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const slug = fixtures.uniqueSlug("cat-flags");
      const createRes = await http.api<{
        category: { id: string; slug: string; requiresLocation: boolean; requiresCertificate: boolean };
      }>("/catalog/categories", {
        method: "POST",
        token: admin.adminToken,
        json: {
          name: `Medical & Home Nursing (${slug.slice(-4)})`,
          slug,
          icon: "🩺",
          requiresLocation: true,
          requiresCertificate: true,
        },
      });
      assert.equal(createRes.status, 201, `Expected 201, got ${createRes.status}: ${createRes.rawText}`);
      assert.equal(createRes.json?.category.requiresLocation, true);
      assert.equal(createRes.json?.category.requiresCertificate, true);

      const listRes = await http.api<{ categories: Array<{ id: string }> }>("/catalog/categories?page=1&limit=100", {
        method: "GET",
      });
      assert.equal(listRes.status, 200);
      assert.ok(listRes.json?.categories.some((c) => c.id === createRes.json?.category.id));
    },
  },
  {
    id: "T1-E2-04",
    tier: 1,
    area: "E2",
    title: "Admin POST /catalog/services and PATCH /catalog/services/:id update pricing & active flag",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const { service } = await fixtures.createCategoryAndService({
        prefix: "patch-svc",
        basePrice: 350,
      });

      const patchRes = await http.api<{
        service: { id: string; basePrice: number; unit: string; active: boolean };
      }>(`/catalog/services/${service.id}`, {
        method: "PATCH",
        token: admin.adminToken,
        json: { basePrice: 450, unit: "hour", active: false },
      });
      assert.equal(patchRes.status, 200, `Expected 200, got ${patchRes.status}: ${patchRes.rawText}`);
      assert.equal(patchRes.json?.service.basePrice, 450);
      assert.equal(patchRes.json?.service.unit, "hour");
      assert.equal(patchRes.json?.service.active, false);

      // Inactive service must not appear in public active service listing
      const listRes = await http.api<{ services: Array<{ id: string }> }>(
        `/catalog/services?categoryId=${encodeURIComponent(service.categoryId)}`,
        { method: "GET" },
      );
      assert.equal(listRes.status, 200);
      assert.ok(!listRes.json?.services.some((s) => s.id === service.id));
    },
  },
  {
    id: "T1-E2-05",
    tier: 1,
    area: "E2",
    title: "Admin POST /catalog/districts and /catalog/pincodes link new pincode to district",
    run: async ({ http, fixtures }) => {
      const { district, pincode } = await fixtures.createDistrictAndPincode("geo");
      const distRes = await http.api<{
        districts: Array<{ id: string; pincodes: Array<{ code: string }> }>;
      }>("/catalog/districts", { method: "GET" });
      assert.equal(distRes.status, 200);
      const found = distRes.json?.districts.find((d) => d.id === district.id);
      assert.ok(found, "Newly created district missing from GET /catalog/districts");
      assert.ok(
        found.pincodes.some((p) => p.code === pincode.code),
        "Newly created pincode missing from district.pincodes",
      );
    },
  },
  {
    id: "T2-E2-01",
    tier: 2,
    area: "E2",
    title: "Category & Service creation reject invalid length, negative/float price, and non-CUID categoryId",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const cat = await fixtures.getRunCatalog();

      const badCat1 = await http.api("/catalog/categories", {
        method: "POST",
        token: admin.adminToken,
        json: { name: "A", slug: "valid-slug" },
      });
      assertValidationErrorEnvelope(badCat1, "category name 1 char");

      const badCat2 = await http.api("/catalog/categories", {
        method: "POST",
        token: admin.adminToken,
        json: { name: "Valid Name", slug: "s".repeat(81) },
      });
      assertValidationErrorEnvelope(badCat2, "category slug 81 chars");

      const badSvcPriceNeg = await http.api("/catalog/services", {
        method: "POST",
        token: admin.adminToken,
        json: { name: "Bad Price", categoryId: cat.category.id, basePrice: -1 },
      });
      assertValidationErrorEnvelope(badSvcPriceNeg, "service basePrice=-1");

      const badSvcPriceFloat = await http.api("/catalog/services", {
        method: "POST",
        token: admin.adminToken,
        json: { name: "Float Price", categoryId: cat.category.id, basePrice: 12.5 },
      });
      assertValidationErrorEnvelope(badSvcPriceFloat, "service basePrice=12.5");

      const badSvcCatId = await http.api("/catalog/services", {
        method: "POST",
        token: admin.adminToken,
        json: { name: "Bad CUID", categoryId: "not-a-cuid", basePrice: 100 },
      });
      assertValidationErrorEnvelope(badSvcCatId, "service categoryId=not-a-cuid");
    },
  },
  {
    id: "T2-E2-02",
    tier: 2,
    area: "E2",
    title: "POST /catalog/pincodes rejects 5-digit, 7-digit, alphanumeric codes, and non-CUID districtId",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const cat = await fixtures.getRunCatalog();
      const badCases = [
        { code: "12345", districtId: cat.district.id },
        { code: "1234567", districtId: cat.district.id },
        { code: "12A456", districtId: cat.district.id },
        { code: "560001", districtId: "invalid-district-id" },
      ];
      for (const payload of badCases) {
        const res = await http.api("/catalog/pincodes", {
          method: "POST",
          token: admin.adminToken,
          json: payload,
        });
        assertValidationErrorEnvelope(res, `pincode payload=${JSON.stringify(payload)}`);
      }
    },
  },
  {
    id: "T2-E2-03",
    tier: 2,
    area: "E2",
    title: "Duplicate category slug or pincode code returns 409 Conflict without internal error leak",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const cat = await fixtures.getRunCatalog();

      const dupCat = await http.api("/catalog/categories", {
        method: "POST",
        token: admin.adminToken,
        json: { name: "Duplicate Cat", slug: cat.category.slug },
      });
      assertNoInternalErrorLeak(dupCat, "duplicate category slug");
      assert.equal(
        dupCat.status,
        409,
        `Expected 409 on duplicate category slug, got ${dupCat.status}: ${dupCat.rawText}`,
      );

      const dupPin = await http.api("/catalog/pincodes", {
        method: "POST",
        token: admin.adminToken,
        json: { code: cat.pincode.code, districtId: cat.district.id },
      });
      assertNoInternalErrorLeak(dupPin, "duplicate pincode");
      assert.equal(
        dupPin.status,
        409,
        `Expected 409 on duplicate pincode, got ${dupPin.status}: ${dupPin.rawText}`,
      );
    },
  },
  {
    id: "T2-E2-04",
    tier: 2,
    area: "E2",
    title: "PATCH /catalog/services/:id validates body with Zod and returns 404 on missing ID",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const cat = await fixtures.getRunCatalog();

      const badPatch = await http.api(`/catalog/services/${cat.service.id}`, {
        method: "PATCH",
        token: admin.adminToken,
        json: { basePrice: -50 },
      });
      assertValidationErrorEnvelope(badPatch, "PATCH service negative basePrice");

      const missingPatch = await http.api("/catalog/services/clxxxxxxxxxxxxxxxxxxxxxxxxx", {
        method: "PATCH",
        token: admin.adminToken,
        json: { basePrice: 300 },
      });
      assertNoInternalErrorLeak(missingPatch, "PATCH missing service id");
      assert.equal(
        missingPatch.status,
        404,
        `Expected 404 for nonexistent service ID, got ${missingPatch.status}: ${missingPatch.rawText}`,
      );
    },
  },
  {
    id: "T2-E2-05",
    tier: 2,
    area: "E2",
    title: "Consumer accessToken is forbidden (403) on admin catalog write endpoints",
    run: async ({ http, fixtures }) => {
      const consumer = await fixtures.getSharedConsumer();
      const cat = await fixtures.getRunCatalog();

      const createRes = await http.api("/catalog/services", {
        method: "POST",
        token: consumer.accessToken,
        json: { name: "Unauthorized Service", categoryId: cat.category.id, basePrice: 100 },
      });
      assert.equal(createRes.status, 403, `Expected 403, got ${createRes.status}`);

      const patchRes = await http.api(`/catalog/services/${cat.service.id}`, {
        method: "PATCH",
        token: consumer.accessToken,
        json: { basePrice: 1 },
      });
      assert.equal(patchRes.status, 403, `Expected 403, got ${patchRes.status}`);
    },
  },
];
