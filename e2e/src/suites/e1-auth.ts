import assert from "node:assert/strict";
import { assertValidationErrorEnvelope } from "../fixtures.js";
import type { TestDefinition } from "../test-types.js";

export const e1AuthTests: TestDefinition[] = [
  {
    id: "T1-E1-01",
    tier: 1,
    area: "E1",
    title: "POST /auth/send-otp accepts valid 10-digit Indian mobile number",
    run: async ({ fixtures }) => {
      const phone = fixtures.uniquePhone("9");
      const res = await fixtures.sendOtp(phone);
      assert.equal(res.status, 200, `Expected 200, got ${res.status}: ${res.rawText}`);
      assert.equal(res.json?.ok, true);
    },
  },
  {
    id: "T1-E1-02",
    tier: 1,
    area: "E1",
    title: "POST /auth/verify-otp creates CONSUMER user with access & refresh tokens and no adminToken",
    run: async ({ fixtures }) => {
      const phone = fixtures.uniquePhone("8");
      const sendRes = await fixtures.sendOtp(phone);
      assert.equal(sendRes.status, 200);

      const verifyRes = await fixtures.verifyOtp(phone, undefined, "Asha Consumer");
      assert.equal(verifyRes.status, 200, `Expected 200, got ${verifyRes.status}: ${verifyRes.rawText}`);
      assert.equal(verifyRes.json?.user.phone, phone);
      assert.equal(verifyRes.json?.user.name, "Asha Consumer");
      assert.equal(verifyRes.json?.user.role, "CONSUMER");
      assert.equal(verifyRes.json?.user.status, "ACTIVE");
      assert.ok(verifyRes.json?.accessToken, "Expected accessToken");
      assert.ok(verifyRes.json?.refreshToken, "Expected refreshToken");
      assert.equal(verifyRes.json?.adminToken, undefined, "Consumer must NOT receive adminToken");
    },
  },
  {
    id: "T1-E1-03",
    tier: 1,
    area: "E1",
    title: "POST /auth/verify-otp for seeded SUPER_ADMIN issues adminToken alongside access & refresh tokens",
    run: async ({ fixtures }) => {
      const admin = await fixtures.getAdminSession();
      assert.ok(
        admin.user.role === "ADMIN" || admin.user.role === "SUPER_ADMIN",
        `Expected ADMIN/SUPER_ADMIN role, got ${admin.user.role}`,
      );
      assert.ok(admin.adminToken, "Expected adminToken");
      assert.ok(admin.accessToken, "Expected accessToken");
      assert.ok(admin.refreshToken, "Expected refreshToken");
    },
  },
  {
    id: "T1-E1-04",
    tier: 1,
    area: "E1",
    title: "POST /auth/refresh rotates refreshToken and returns fresh accessToken",
    run: async ({ http, fixtures }) => {
      const user = await fixtures.createUser("Refresh User");
      const res = await http.api<{ accessToken?: string; refreshToken?: string }>("/auth/refresh", {
        method: "POST",
        json: { refreshToken: user.refreshToken },
      });
      assert.equal(res.status, 200, `Expected 200, got ${res.status}: ${res.rawText}`);
      assert.ok(res.json?.accessToken, "Expected new accessToken");
      assert.ok(res.json?.refreshToken, "Expected rotated refreshToken (S-02)");
      assert.notEqual(
        res.json.refreshToken,
        user.refreshToken,
        "Rotated refreshToken should differ from original token",
      );

      // Verify new accessToken works on /auth/me
      const meRes = await http.api<{ user: { id: string } }>("/auth/me", {
        method: "GET",
        token: res.json.accessToken,
      });
      assert.equal(meRes.status, 200);
      assert.equal(meRes.json?.user.id, user.user.id);
    },
  },
  {
    id: "T1-E1-05",
    tier: 1,
    area: "E1",
    title: "GET /auth/me returns authenticated user profile",
    run: async ({ http, fixtures }) => {
      const user = await fixtures.createUser("Me Check User");
      const res = await http.api<{ user: { id: string; phone: string; role: string } }>("/auth/me", {
        method: "GET",
        token: user.accessToken,
      });
      assert.equal(res.status, 200, `Expected 200, got ${res.status}: ${res.rawText}`);
      assert.equal(res.json?.user.id, user.user.id);
      assert.equal(res.json?.user.phone, user.phone);
      assert.equal(res.json?.user.role, "CONSUMER");
    },
  },
  {
    id: "T2-E1-01",
    tier: 2,
    area: "E1",
    title: "POST /auth/send-otp rejects invalid Indian mobile phone boundaries with 400",
    run: async ({ http }) => {
      const invalidPhones = ["5999999999", "987654321", "98765432101", "", "abcdefghij"];
      for (const phone of invalidPhones) {
        const res = await http.api("/auth/send-otp", {
          method: "POST",
          json: { phone },
        });
        assertValidationErrorEnvelope(res, `send-otp invalid phone=${JSON.stringify(phone)}`);
      }
    },
  },
  {
    id: "T2-E1-02",
    tier: 2,
    area: "E1",
    title: "POST /auth/verify-otp rejects invalid OTP length and name length boundaries",
    run: async ({ http, fixtures }) => {
      const phone = fixtures.uniquePhone("6");
      const cases = [
        { phone, otp: "12345" },
        { phone, otp: "1234567" },
        { phone, otp: "123456", name: "A" },
        { phone, otp: "123456", name: "X".repeat(81) },
      ];
      for (const payload of cases) {
        const res = await http.api("/auth/verify-otp", {
          method: "POST",
          json: payload,
        });
        assertValidationErrorEnvelope(res, `verify-otp invalid payload=${JSON.stringify(payload)}`);
      }
    },
  },
  {
    id: "T2-E1-03",
    tier: 2,
    area: "E1",
    title: "OTP brute-force attempt cap and per-phone send-otp rate limit enforce lockout / 429",
    run: async ({ fixtures, config }) => {
      // 1. Per-phone /send-otp limit (>1/min same phone -> 429 with Retry-After)
      const ratePhone = fixtures.uniquePhone("8");
      const firstSend = await fixtures.sendOtp(ratePhone);
      assert.equal(firstSend.status, 200, `Expected 200 on initial send-otp, got ${firstSend.status}: ${firstSend.rawText}`);
      const secondSend = await fixtures.sendOtp(ratePhone);
      assert.equal(
        secondSend.status,
        429,
        `Expected 429 on immediate repeat /send-otp for same phone, got ${secondSend.status}: ${secondSend.rawText}`,
      );
      assert.ok(
        secondSend.headers["retry-after"],
        "Expected Retry-After header on 429 rate-limit response (S-04)",
      );

      // 2. OTP brute-force cap: 5 wrong OTP guesses lock out verification even for correct OTP
      const brutePhone = fixtures.uniquePhone("9");
      const bruteSend = await fixtures.sendOtp(brutePhone);
      assert.equal(
        bruteSend.status,
        200,
        `Expected 200 on send-otp for brutePhone, got ${bruteSend.status}: ${bruteSend.rawText}`,
      );
      for (let i = 0; i < 5; i++) {
        const wrongRes = await fixtures.verifyOtp(brutePhone, "000000");
        assert.ok(
          wrongRes.status === 400 || wrongRes.status === 429,
          `Expected 400 or 429 on wrong OTP attempt #${i + 1}, got ${wrongRes.status}: ${wrongRes.rawText}`,
        );
      }

      const afterCap = await fixtures.verifyOtp(brutePhone, config.mockOtp);
      assert.ok(
        afterCap.status === 400 || afterCap.status === 429,
        `Correct OTP must be rejected after exceeding MAX_OTP_ATTEMPTS, got ${afterCap.status}: ${afterCap.rawText}`,
      );

      // 3. Optional per-IP rate-limit burst check (opt-in via E2E_TEST_IP_RATE_LIMIT=1)
      if (config.testIpRateLimit) {
        let sawIp429 = false;
        for (let i = 0; i < 10; i++) {
          const burstRes = await fixtures.sendOtp(fixtures.uniquePhone("6"));
          if (burstRes.status === 429) {
            sawIp429 = true;
            assert.ok(
              burstRes.headers["retry-after"],
              "Expected Retry-After header on IP 429 rate-limit response (S-04)",
            );
            break;
          }
          assert.equal(burstRes.status, 200, `Unexpected IP burst send-otp status: ${burstRes.status}`);
        }
        assert.ok(sawIp429, "Expected per-IP 429 rate limit within 10 /auth/send-otp burst requests");
      }
    },
  },
  {
    id: "T2-E1-04",
    tier: 2,
    area: "E1",
    title: "BLOCKED user is rejected across verify-otp, /auth/refresh, and /auth/me",
    run: async ({ http, fixtures }) => {
      const admin = await fixtures.getAdminSession();
      const target = await fixtures.createUser("Block Target");

      const blockRes = await http.api(`/admin/users/${target.user.id}/block`, {
        method: "POST",
        token: admin.adminToken,
        json: { reason: "E2E auth block enforcement check" },
      });
      assert.equal(blockRes.status, 200, `Block failed: ${blockRes.rawText}`);

      // /auth/me must reject with 403 ACCOUNT_BLOCKED
      const meRes = await http.api<{ error?: string }>("/auth/me", {
        method: "GET",
        token: target.accessToken,
      });
      assert.equal(meRes.status, 403, `Expected 403 on /auth/me for blocked user, got ${meRes.status}`);

      // /auth/refresh must reject blocked user (401/403)
      const refreshRes = await http.api("/auth/refresh", {
        method: "POST",
        json: { refreshToken: target.refreshToken },
      });
      assert.ok(
        refreshRes.status === 401 || refreshRes.status === 403,
        `Expected 401/403 on /auth/refresh for blocked user, got ${refreshRes.status}`,
      );

      // Re-login via OTP must reject with 403 ACCOUNT_BLOCKED (respecting per-phone cooldown)
      await fixtures.sendOtpRespectingCooldown(target.phone);
      const loginRes = await fixtures.verifyOtp(target.phone);
      assert.equal(
        loginRes.status,
        403,
        `Expected 403 on /auth/verify-otp for blocked user, got ${loginRes.status}: ${loginRes.rawText}`,
      );
    },
  },
  {
    id: "T2-E1-05",
    tier: 2,
    area: "E1",
    title: "Refresh token replay after rotation and after /auth/logout returns 401",
    run: async ({ http, fixtures }) => {
      const user = await fixtures.createUser("Replay User");

      // First rotation succeeds
      const r1 = await http.api<{ accessToken: string; refreshToken: string }>("/auth/refresh", {
        method: "POST",
        json: { refreshToken: user.refreshToken },
      });
      assert.equal(r1.status, 200, `First refresh failed: ${r1.rawText}`);
      assert.ok(r1.json?.refreshToken, "Expected rotated refreshToken");

      // Replay of old refreshToken must fail with 401
      const replay = await http.api("/auth/refresh", {
        method: "POST",
        json: { refreshToken: user.refreshToken },
      });
      assert.equal(
        replay.status,
        401,
        `Replayed old refreshToken must return 401, got ${replay.status}: ${replay.rawText}`,
      );

      // Logout revokes current refreshToken
      const logoutRes = await http.api("/auth/logout", {
        method: "POST",
        token: r1.json.accessToken,
        json: { refreshToken: r1.json.refreshToken },
      });
      assert.ok(
        logoutRes.status === 200 || logoutRes.status === 204,
        `Expected 200/204 from /auth/logout, got ${logoutRes.status}: ${logoutRes.rawText}`,
      );

      const postLogoutRefresh = await http.api("/auth/refresh", {
        method: "POST",
        json: { refreshToken: r1.json.refreshToken },
      });
      assert.equal(
        postLogoutRefresh.status,
        401,
        `Refresh after logout must return 401, got ${postLogoutRefresh.status}`,
      );
    },
  },
];
