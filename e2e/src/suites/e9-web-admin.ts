import assert from "node:assert/strict";
import {
  assertNoInternalErrorLeak,
  assertNoUnescapedXss,
  assertSecurityHeaders,
} from "../fixtures.js";
import type { TestDefinition } from "../test-types.js";

function assertHealthyHtml(html: string, marker: string, route: string): void {
  assert.ok(html.includes(marker), `${route}: expected marker "${marker}" in HTML`);
  assert.ok(
    !html.includes("Application error: a client-side exception"),
    `${route}: Next.js client exception banner found`,
  );
  assert.ok(
    !/Internal Server Error/i.test(html),
    `${route}: Internal Server Error text found`,
  );
}

export const e9WebAdminTests: TestDefinition[] = [
  {
    id: "T1-E9-01",
    tier: 1,
    area: "E9",
    title: "GET /health on API_ORIGIN returns 200 healthy status payload",
    run: async ({ http }) => {
      const res = await http.origin<{ ok: boolean; service: string; time: string }>("/health", {
        method: "GET",
      });
      assert.equal(res.status, 200);
      assert.equal(res.json?.ok, true);
      assert.equal(res.json?.service, "mydistrict-api");
      assert.ok(typeof res.json?.time === "string" && res.json.time.length > 0);
    },
  },
  {
    id: "T1-E9-02",
    tier: 1,
    area: "E9",
    title: "Web SSR routes (/, /login, /providers, /become-provider, /bookings) return 200 HTML",
    requiresWeb: true,
    run: async ({ http }) => {
      const routes: Array<{ path: string; marker: string }> = [
        { path: "/", marker: "MyDistrict" },
        { path: "/login", marker: "Login" },
        { path: "/providers", marker: "Providers" },
        { path: "/become-provider", marker: "Become" },
        { path: "/bookings", marker: "Bookings" },
      ];
      for (const route of routes) {
        const res = await http.web(route.path, { method: "GET" });
        assert.equal(res.status, 200, `Web ${route.path} expected 200, got ${res.status}`);
        assert.ok(
          (res.headers["content-type"] ?? "").includes("text/html"),
          `Web ${route.path} expected text/html`,
        );
        assertHealthyHtml(res.rawText, route.marker, `Web ${route.path}`);
      }
    },
  },
  {
    id: "T1-E9-03",
    tier: 1,
    area: "E9",
    title: "Admin SSR routes (/, /login, /providers, /users, /catalog, /bookings, /audit-logs) return 200 HTML",
    requiresAdmin: true,
    run: async ({ http }) => {
      const routes: Array<{ path: string; marker: string }> = [
        { path: "/", marker: "MyDistrict Admin" },
        { path: "/login", marker: "Admin Login" },
        { path: "/providers", marker: "Provider" },
        { path: "/users", marker: "Users" },
        { path: "/catalog", marker: "Category" },
        { path: "/bookings", marker: "Bookings" },
        { path: "/audit-logs", marker: "Audit" },
      ];
      for (const route of routes) {
        const res = await http.admin(route.path, { method: "GET" });
        assert.equal(res.status, 200, `Admin ${route.path} expected 200, got ${res.status}`);
        assert.ok(
          (res.headers["content-type"] ?? "").includes("text/html"),
          `Admin ${route.path} expected text/html`,
        );
        assertHealthyHtml(res.rawText, route.marker, `Admin ${route.path}`);
      }
    },
  },
  {
    id: "T1-E9-04",
    tier: 1,
    area: "E9",
    title: "Web and Admin HTTP responses include CSP, X-Frame-Options, X-Content-Type-Options, and Referrer-Policy",
    requiresWeb: true,
    requiresAdmin: true,
    allowPartialSurface: true,
    run: async ({ http, config }) => {
      for (const route of ["/", "/login", "/providers"]) {
        if (!config.skipWeb) {
          const webRes = await http.web(route, { method: "GET" });
          assert.equal(webRes.status, 200);
          assertSecurityHeaders(webRes, config.strictProd, `Web ${route}`);
        }

        if (!config.skipAdmin) {
          const adminRes = await http.admin(route, { method: "GET" });
          assert.equal(adminRes.status, 200);
          assertSecurityHeaders(adminRes, config.strictProd, `Admin ${route}`);
        }
      }
    },
  },
  {
    id: "T1-E9-05",
    tier: 1,
    area: "E9",
    title: "Web provider detail route renders cleanly for approved provider and API CORS allows Web/Admin origins",
    requiresWeb: true,
    run: async ({ http, fixtures, config }) => {
      const prov = await fixtures.createApprovedProvider();
      const detailHtml = await http.web(`/providers/${prov.profileId}`, { method: "GET" });
      assert.equal(detailHtml.status, 200);
      assert.ok(detailHtml.rawText.includes("MyDistrict"));

      const origins = [config.webBaseUrl];
      if (!config.skipAdmin) origins.push(config.adminBaseUrl);
      for (const origin of origins) {
        const preflight = await http.api("/catalog/categories", {
          method: "OPTIONS",
          headers: {
            Origin: origin,
            "Access-Control-Request-Method": "GET",
          },
        });
        assert.ok(
          preflight.status === 200 || preflight.status === 204,
          `CORS OPTIONS for ${origin} failed with ${preflight.status}`,
        );
        assert.equal(
          preflight.headers["access-control-allow-origin"],
          origin,
          `Expected Access-Control-Allow-Origin=${origin}, got ${preflight.headers["access-control-allow-origin"]}`,
        );
      }
    },
  },
  {
    id: "T2-E9-01",
    tier: 2,
    area: "E9",
    title: "CORS lockdown (S-06): untrusted Origin https://evil.com is NOT reflected with credentials",
    run: async ({ http }) => {
      const evilOrigin = "https://evil.com";
      const optRes = await http.api("/catalog/districts", {
        method: "OPTIONS",
        headers: {
          Origin: evilOrigin,
          "Access-Control-Request-Method": "GET",
        },
      });
      const acaoOpt = optRes.headers["access-control-allow-origin"];
      assert.notEqual(
        acaoOpt,
        evilOrigin,
        `CORS reflected untrusted Origin ${evilOrigin} on OPTIONS preflight (S-06 violation)`,
      );

      const getRes = await http.api("/catalog/districts", {
        method: "GET",
        headers: { Origin: evilOrigin },
      });
      const acaoGet = getRes.headers["access-control-allow-origin"];
      assert.notEqual(
        acaoGet,
        evilOrigin,
        `CORS reflected untrusted Origin ${evilOrigin} on GET request (S-06 violation)`,
      );
    },
  },
  {
    id: "T2-E9-02",
    tier: 2,
    area: "E9",
    title: "API returns clean 404 on unknown routes and 400 on malformed JSON without stack traces",
    run: async ({ http }) => {
      const notFound = await http.api("/does-not-exist-e2e", { method: "GET" });
      assert.equal(notFound.status, 404);
      assertNoInternalErrorLeak(notFound, "API 404");

      const badJson = await http.api("/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        rawBody: "{invalid-json",
      });
      assert.equal(badJson.status, 400, `Expected 400 on malformed JSON, got ${badJson.status}`);
      assertNoInternalErrorLeak(badJson, "API malformed JSON");
    },
  },
  {
    id: "T2-E9-03",
    tier: 2,
    area: "E9",
    title: "Web & Admin return clean 404 on unknown routes and escape reflected XSS query params",
    requiresWeb: true,
    requiresAdmin: true,
    allowPartialSurface: true,
    run: async ({ http, config }) => {
      if (!config.skipWeb) {
        const web404 = await http.web("/__e2e_unknown_route__", { method: "GET" });
        assert.equal(web404.status, 404, `Web unknown route expected 404, got ${web404.status}`);

        const xssProbe = "<script>alert(1)</script>";
        const xssRes = await http.web(`/providers?q=${encodeURIComponent(xssProbe)}`, {
          method: "GET",
        });
        assert.equal(xssRes.status, 200);
        assertNoUnescapedXss(xssRes.rawText, xssProbe, "Web /providers?q=");
      }

      if (!config.skipAdmin) {
        const admin404 = await http.admin("/__e2e_unknown_route__", { method: "GET" });
        assert.equal(admin404.status, 404, `Admin unknown route expected 404, got ${admin404.status}`);
      }
    },
  },
  {
    id: "T2-E9-04",
    tier: 2,
    area: "E9",
    title: "API error responses sanitize Prisma/SQL/stack internals across error paths",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const res1 = await http.api("/providers/not_a_real_id_value", { method: "GET" });
      assertNoInternalErrorLeak(res1, "GET /providers/:id");
      assert.equal(
        res1.status,
        404,
        `Expected 404 on GET /providers/not_a_real_id_value, got ${res1.status}: ${res1.rawText}`,
      );
      assert.ok(
        typeof res1.json?.error === "string" && res1.json.error.trim().length > 0,
        `GET /providers/:id expected non-empty error string, got ${res1.rawText}`,
      );

      const res2 = await http.api("/catalog/services/not_a_real_id", {
        method: "PATCH",
        token: admin.adminToken,
        json: { basePrice: 100 },
      });
      assertNoInternalErrorLeak(res2, "PATCH /catalog/services/:id");
      assert.ok(
        res2.status === 400 || res2.status === 404,
        `Expected 400 or 404 on PATCH /catalog/services/not_a_real_id, got ${res2.status}: ${res2.rawText}`,
      );
      assert.ok(
        typeof res2.json?.error === "string" && res2.json.error.trim().length > 0,
        `PATCH /catalog/services/:id expected non-empty error string, got ${res2.rawText}`,
      );

      const res3 = await http.api("/admin/users/not_a_real_id/block", {
        method: "POST",
        token: admin.adminToken,
        json: { reason: "Sanitization check" },
      });
      assertNoInternalErrorLeak(res3, "POST /admin/users/:id/block");
      assert.ok(
        res3.status === 400 || res3.status === 404,
        `Expected 400 or 404 on POST /admin/users/not_a_real_id/block, got ${res3.status}: ${res3.rawText}`,
      );
      assert.ok(
        typeof res3.json?.error === "string" && res3.json.error.trim().length > 0,
        `POST /admin/users/:id/block expected non-empty error string, got ${res3.rawText}`,
      );
    },
  },
  {
    id: "T2-E9-05",
    tier: 2,
    area: "E9",
    title: "Server secrets never leak in HTML and prod mode suppresses mockHint & hardcoded dev login credentials",
    usesWeb: true,
    usesAdmin: true,
    run: async ({ http, fixtures, config }) => {
      const sendRes = await fixtures.sendOtp(fixtures.uniquePhone("9"));
      assert.equal(sendRes.status, 200);

      if (config.strictProd) {
        assert.equal(
          sendRes.json?.mockHint,
          undefined,
          "E2E_STRICT_PROD: /auth/send-otp must NOT return mockHint in production",
        );
      }

      if (!config.skipWeb) {
        const webLogin = await http.web("/login", { method: "GET" });
        assert.equal(webLogin.status, 200);
        assert.ok(!webLogin.rawText.includes("JWT_ACCESS_SECRET"));
        assert.ok(!webLogin.rawText.includes("RAZORPAY_KEY_SECRET"));
        if (config.strictProd) {
          assert.ok(
            !webLogin.rawText.includes("123456"),
            "E2E_STRICT_PROD: Web /login must not contain dev OTP hint 123456",
          );
        }
      }

      if (!config.skipAdmin) {
        const adminLogin = await http.admin("/login", { method: "GET" });
        assert.equal(adminLogin.status, 200);
        assert.ok(!adminLogin.rawText.includes("JWT_ADMIN_SECRET"));
        if (config.strictProd) {
          assert.ok(
            !adminLogin.rawText.includes("9999999999") && !adminLogin.rawText.includes("123456"),
            "E2E_STRICT_PROD: Admin /login must not expose hardcoded admin phone or dev OTP",
          );
        }
      }
    },
  },
];
