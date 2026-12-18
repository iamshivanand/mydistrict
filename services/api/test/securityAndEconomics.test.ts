import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { containsContactInfo } from "../src/utils/chatGuard";
import { getRolePermissions } from "../src/middleware/auth";
import { computeLeadFee } from "../src/routes/bookings";
import { computeCouponDiscount } from "../src/routes/coupons";
import { computeCartBundlePricing, computeMaintenanceLogbook } from "@mydistrict/shared-types";

describe("MyDistrict API Security, Privacy & Economics", () => {
  it("blocks phone numbers, WhatsApp links, and emails in chat messages while allowing normal text", () => {
    assert.equal(containsContactInfo("Call me on 9876543210").blocked, true);
    assert.equal(containsContactInfo("My number is +91 98765-43210").blocked, true);
    assert.equal(containsContactInfo("Message me at wa.me/919876543210").blocked, true);
    assert.equal(containsContactInfo("Email me at test.user@gmail.com").blocked, true);

    assert.equal(containsContactInfo("I am waiting at gate 2, AC rate is ₹499").blocked, false);
    assert.equal(containsContactInfo("Please bring 243001 invoice copy").blocked, false);
  });

  it("enforces SUPER_ADMIN-only permissions separately from ADMIN and staff roles", () => {
    const superPerms = getRolePermissions("SUPER_ADMIN");
    const adminPerms = getRolePermissions("ADMIN");
    const onbPerms = getRolePermissions("ONBOARDING_MANAGER");
    const supportPerms = getRolePermissions("SUPPORT_AGENT");
    const consumerPerms = getRolePermissions("CONSUMER");

    assert.ok(superPerms.includes("platform:config"));
    assert.ok(superPerms.includes("carepass:manage"));

    assert.equal(adminPerms.includes("platform:config"), false);
    assert.equal(adminPerms.includes("carepass:manage"), false);
    assert.equal(onbPerms.includes("platform:config"), false);
    assert.equal(supportPerms.includes("platform:config"), false);
    assert.equal(consumerPerms.length, 0);
  });

  it("computes lead fees and coupon discounts within Super Admin configured bounds", () => {
    assert.equal(computeLeadFee(100), 20);
    assert.equal(computeLeadFee(800), 80);
    assert.equal(computeLeadFee(5000), 150);

    const customCfg = { leadFeePct: 12, leadFeeMin: 30, leadFeeMax: 250 };
    assert.equal(computeLeadFee(100, customCfg), 30);
    assert.equal(computeLeadFee(1000, customCfg), 120);
    assert.equal(computeLeadFee(5000, customCfg), 250);

    assert.equal(computeCouponDiscount({ discountPct: 20, flatOff: 0, maxDiscount: 150 }, 1000), 150);
    assert.equal(computeCouponDiscount({ discountPct: 0, flatOff: 200, maxDiscount: null }, 150), 150);
  });

  it("computes Multi-Service Cart combo pricing and Home Maintenance Logbook urgency", () => {
    const combo = computeCartBundlePricing(
      [
        { price: 499, qty: 1 },
        { price: 299, qty: 1 },
      ],
      10
    );
    assert.equal(combo.comboEligible, true);
    assert.equal(combo.bundleDiscount, 80);
    assert.equal(combo.totalAfterBundle, 718);

    const now = new Date("2026-12-18T00:00:00Z");
    const log = computeMaintenanceLogbook(
      [
        {
          id: "bk-1",
          scheduledAt: "2026-04-01T10:00:00Z",
          serviceName: "Split AC Foam Jet",
          categorySlug: "ac-service-repair",
          providerId: "p1",
          providerName: "CoolZone",
        },
        {
          id: "bk-2",
          scheduledAt: "2026-09-01T10:00:00Z",
          serviceName: "Split AC Service",
          categorySlug: "ac-service-repair",
          providerId: "p1",
          providerName: "CoolZone",
        },
      ],
      now
    );
    assert.equal(log.length, 1);
    assert.equal(log[0].bookingId, "bk-2");
    assert.equal(log[0].urgency, "UPCOMING");
  });

  it("verifies live API contracts & RBAC when local API server is running", async (t) => {
    let healthy = false;
    try {
      const h = await fetch("http://localhost:4000/health");
      healthy = h.ok;
    } catch {
      healthy = false;
    }
    if (!healthy) {
      t.skip("Local API server on :4000 is not running");
      return;
    }

    const pub = await fetch("http://localhost:4000/api/v1/platform/public");
    assert.equal(pub.status, 200);
    const pubJson = (await pub.json()) as { carePassPlans: unknown[] };
    assert.ok(Array.isArray(pubJson.carePassPlans));

    const seo = await fetch("http://localhost:4000/api/v1/catalog/seo/bareilly/ac-service-repair");
    assert.equal(seo.status, 200);

    await fetch("http://localhost:4000/api/v1/auth/send-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "9876543210" }),
    });
    const ver = await fetch("http://localhost:4000/api/v1/auth/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "9876543210", otp: "123456" }),
    });
    const verJson = (await ver.json()) as { accessToken?: string };
    assert.ok(verJson.accessToken);

    const forbidden = await fetch("http://localhost:4000/api/v1/platform/admin", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${verJson.accessToken}`,
      },
      body: JSON.stringify({ referralRewardAmount: 150 }),
    });
    assert.equal(forbidden.status, 403);
  });
});
