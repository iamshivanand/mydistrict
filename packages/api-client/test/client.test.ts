import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as apiClientMod from "../src/index";
import type { ApiClientOptions } from "../src/index";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("@mydistrict/api-client — ApiError & Response Handling", () => {
  it("throws ApiError with status, code, and details from structured JSON error responses", async () => {
    const ApiError = (apiClientMod as Record<string, unknown>).ApiError as
      | (new (message: string, status: number, code?: string, details?: unknown) => Error & {
          status: number;
          code?: string;
          details?: unknown;
        })
      | undefined;
    assert.equal(typeof ApiError, "function", "ApiError class must be exported");

    const mockFetch: typeof fetch = async () =>
      jsonResponse(
        {
          error: "Validation failed",
          code: "VALIDATION_ERROR",
          details: { fieldErrors: { phone: ["Invalid phone"] } },
        },
        422
      );

    const client = apiClientMod.createApiClient({
      baseUrl: "http://localhost:4000/api/v1/",
      fetch: mockFetch,
    } as ApiClientOptions);

    await assert.rejects(
      () => client.post("/auth/send-otp", { phone: "123" }),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.ok(err instanceof ApiError!);
        assert.equal(err.message, "Validation failed");
        assert.equal(err.status, 422);
        assert.equal(err.code, "VALIDATION_ERROR");
        assert.deepEqual(err.details, { fieldErrors: { phone: ["Invalid phone"] } });
        return true;
      }
    );
  });

  it("falls back to HTTP status text on non-JSON error responses (e.g. HTML 502)", async () => {
    const ApiError = (apiClientMod as Record<string, unknown>).ApiError as
      | (new (message: string, status: number) => Error & { status: number })
      | undefined;
    assert.equal(typeof ApiError, "function");

    const mockFetch: typeof fetch = async () =>
      new Response("<html><body>Bad Gateway</body></html>", {
        status: 502,
        headers: { "content-type": "text/html" },
      });

    const client = apiClientMod.createApiClient({
      baseUrl: "http://localhost:4000/api/v1",
      fetch: mockFetch,
    } as ApiClientOptions);

    await assert.rejects(
      () => client.get("/catalog/districts"),
      (err: unknown) => {
        assert.ok(err instanceof ApiError!);
        assert.equal(err.status, 502);
        assert.equal(err.message, "HTTP 502");
        return true;
      }
    );
  });

  it("handles 204 No Content and empty 200 responses cleanly without crashing JSON.parse", async () => {
    const calls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.endsWith("/no-content")) {
        return new Response(null, { status: 204 });
      }
      return new Response("", { status: 200 });
    };

    const client = apiClientMod.createApiClient({
      baseUrl: "http://localhost:4000/api/v1",
      fetch: mockFetch,
    } as ApiClientOptions);

    const res204 = await client.del("/no-content");
    const res200Empty = await client.get("/empty-ok");
    assert.equal(res204, undefined);
    assert.equal(res200Empty, undefined);
    assert.equal(calls.length, 2);
  });
});

describe("@mydistrict/api-client — Request Options, Timeout, Credentials & postForm", () => {
  it("forwards credentials, merges custom headers, and sends FormData without overwriting Content-Type", async () => {
    let capturedInit: RequestInit | undefined;
    const mockFetch: typeof fetch = async (_input, init) => {
      capturedInit = init;
      return jsonResponse({ ok: true }, 201);
    };

    const client = apiClientMod.createApiClient({
      baseUrl: "http://localhost:4000/api/v1/",
      getToken: () => "tok-123",
      credentials: "include",
      fetch: mockFetch,
    } as ApiClientOptions);

    const fd = new FormData();
    fd.append("displayName", "Asha");
    await client.postForm("/providers/onboard", fd);

    assert.equal(capturedInit?.credentials, "include");
    const headers = capturedInit?.headers as Record<string, string>;
    assert.equal(headers["Authorization"], "Bearer tok-123");
    assert.equal(headers["Content-Type"], undefined);
  });

  it("aborts requests on timeoutMs and respects external AbortSignal", async () => {
    const mockFetch: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("Aborted");
          err.name = "AbortError";
          reject(err);
        });
      });

    const client = apiClientMod.createApiClient({
      baseUrl: "http://localhost:4000/api/v1",
      timeoutMs: 25,
      fetch: mockFetch,
    } as ApiClientOptions);

    await assert.rejects(() => client.get("/slow"), (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.equal(err.name, "AbortError");
      return true;
    });

    const external = new AbortController();
    const slowClient = apiClientMod.createApiClient({
      baseUrl: "http://localhost:4000/api/v1",
      timeoutMs: 5000,
      fetch: mockFetch,
    } as ApiClientOptions);

    const pending = slowClient.get("/external-abort", { signal: external.signal } as never);
    external.abort();
    await assert.rejects(() => pending, (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.equal(err.name, "AbortError");
      return true;
    });
  });

  it("handles case-insensitive Content-Type headers and strips Content-Type on postForm", async () => {
    const capturedHeaders: Array<Record<string, string>> = [];
    const mockFetch: typeof fetch = async (_input, init) => {
      capturedHeaders.push((init?.headers ?? {}) as Record<string, string>);
      return jsonResponse({ ok: true }, 200);
    };

    const client = apiClientMod.createApiClient({
      baseUrl: "http://localhost:4000/api/v1",
      headers: { "Content-Type": "application/json", "X-Client": "web" },
      fetch: mockFetch,
    } as ApiClientOptions);

    await client.post("/custom-text", "hello", {
      headers: { "content-type": "text/plain" },
    });
    assert.equal(capturedHeaders[0]["content-type"], "text/plain");
    assert.equal(capturedHeaders[0]["Content-Type"], undefined);
    assert.equal(
      Object.keys(capturedHeaders[0]).filter((k) => k.toLowerCase() === "content-type").length,
      1
    );

    const fd = new FormData();
    fd.append("file", "data");
    await client.postForm("/upload", fd, {
      headers: { "content-type": "multipart/form-data" },
    });
    assert.equal(
      Object.keys(capturedHeaders[1]).filter((k) => k.toLowerCase() === "content-type").length,
      0
    );
    assert.equal(capturedHeaders[1]["X-Client"], "web");
  });

  it("aborts via timeoutMs even when headers resolve quickly and res.text() stalls", async () => {
    const mockFetch: typeof fetch = async (_input, init) => {
      return {
        ok: true,
        status: 200,
        text: () =>
          new Promise<string>((resolve, reject) => {
            const fallback = setTimeout(() => resolve(JSON.stringify({ stalled: true })), 150);
            const onAbort = () => {
              clearTimeout(fallback);
              const err = new Error("Aborted");
              err.name = "AbortError";
              reject(err);
            };
            if (init?.signal?.aborted) {
              onAbort();
              return;
            }
            init?.signal?.addEventListener("abort", onAbort, { once: true });
          }),
      } as unknown as Response;
    };

    const client = apiClientMod.createApiClient({
      baseUrl: "http://localhost:4000/api/v1",
      timeoutMs: 25,
      fetch: mockFetch,
    } as ApiClientOptions);

    await assert.rejects(() => client.get("/stalled-body"), (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.equal(err.name, "AbortError");
      return true;
    });
  });
});

describe("@mydistrict/api-client — Single-Flight 401 Refresh & Retry", () => {
  it("deduplicates concurrent 401 refresh calls and retries each failed request once", async () => {
    let token = "expired-token";
    let refreshCalls = 0;
    const requestAuthHeaders: string[] = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      requestAuthHeaders.push(headers["Authorization"] ?? "");
      if (headers["Authorization"] === "Bearer expired-token") {
        return jsonResponse({ error: "Token expired", code: "TOKEN_EXPIRED" }, 401);
      }
      return jsonResponse({ url: String(input), ok: true }, 200);
    };

    const client = apiClientMod.createApiClient({
      baseUrl: "http://localhost:4000/api/v1",
      getToken: () => token,
      refreshTokens: async () => {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 15));
        token = "fresh-token";
        return token;
      },
      fetch: mockFetch,
    } as ApiClientOptions);

    const [a, b] = await Promise.all([
      client.get<{ ok: boolean }>("/bookings/mine"),
      client.get<{ ok: boolean }>("/auth/me"),
    ]);

    assert.equal(a.ok, true);
    assert.equal(b.ok, true);
    assert.equal(refreshCalls, 1, "concurrent 401s must trigger only 1 refresh call");
    assert.deepEqual(requestAuthHeaders, [
      "Bearer expired-token",
      "Bearer expired-token",
      "Bearer fresh-token",
      "Bearer fresh-token",
    ]);
  });

  it("skips refresh on /auth/refresh, caps retry at 1, and throws 401 ApiError when refresh returns null", async () => {
    let refreshCalls = 0;
    let fetchCalls = 0;

    const mockFetch: typeof fetch = async () => {
      fetchCalls += 1;
      return jsonResponse({ error: "Unauthorized" }, 401);
    };

    const client = apiClientMod.createApiClient({
      baseUrl: "http://localhost:4000/api/v1",
      getToken: () => "tok",
      onUnauthorized: async () => {
        refreshCalls += 1;
        return "still-bad-token";
      },
      fetch: mockFetch,
    } as ApiClientOptions);

    // 1. Even if refreshed token still gets 401, retry happens at most once (2 fetches total)
    await assert.rejects(() => client.get("/protected"), (err: unknown) => {
      assert.equal((err as { status?: number }).status, 401);
      return true;
    });
    assert.equal(refreshCalls, 1);
    assert.equal(fetchCalls, 2);

    // 2. /auth/refresh itself never triggers refresh handler
    refreshCalls = 0;
    fetchCalls = 0;
    await assert.rejects(() => client.post("/auth/refresh", { refreshToken: "rt" }), (err: unknown) => {
      assert.equal((err as { status?: number }).status, 401);
      return true;
    });
    assert.equal(refreshCalls, 0);
    assert.equal(fetchCalls, 1);

    // 3. Refresh returning null throws original 401 ApiError without retrying
    fetchCalls = 0;
    const nullRefreshClient = apiClientMod.createApiClient({
      baseUrl: "http://localhost:4000/api/v1",
      getToken: () => "tok",
      refreshTokens: async () => null,
      fetch: mockFetch,
    } as ApiClientOptions);

    await assert.rejects(() => nullRefreshClient.get("/protected"), (err: unknown) => {
      assert.equal((err as { status?: number }).status, 401);
      return true;
    });
    assert.equal(fetchCalls, 1);
  });
});

describe("@mydistrict/api-client — Typed Endpoint Helpers", () => {
  it("exposes auth, catalog, providers, bookings, payments, and admin resource namespaces", async () => {
    const requests: Array<{ method: string; url: string; body?: string }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      requests.push({
        method: init?.method ?? "GET",
        url: String(input),
        body: typeof init?.body === "string" ? init.body : undefined,
      });
      return jsonResponse({ ok: true }, 200);
    };

    const client = apiClientMod.createApiClient({
      baseUrl: "http://localhost:4000/api/v1",
      fetch: mockFetch,
    } as ApiClientOptions) as Record<string, unknown>;

    for (const ns of ["auth", "catalog", "providers", "bookings", "payments", "admin"]) {
      assert.equal(typeof client[ns], "object", `Missing namespace: ${ns}`);
    }

    const typed = apiClientMod.createApiClient({
      baseUrl: "http://localhost:4000/api/v1",
      fetch: mockFetch,
    }) as unknown as {
      auth: {
        sendOtp: (b: { phone: string }) => Promise<unknown>;
        refresh: (b: { refreshToken: string }) => Promise<unknown>;
        me: () => Promise<unknown>;
      };
      catalog: {
        listDistricts: () => Promise<unknown>;
        listServices: (q?: { categoryId?: string; q?: string }) => Promise<unknown>;
      };
      providers: {
        list: (q?: { districtId?: string; minRating?: number }) => Promise<unknown>;
        get: (id: string) => Promise<unknown>;
        updatePricing: (b: { items: Array<{ serviceId: string; price: number }> }) => Promise<unknown>;
      };
      bookings: {
        mine: (q?: { as?: "consumer" | "provider"; status?: string }) => Promise<unknown>;
        updateStatus: (id: string, b: { status: string; otp?: string }) => Promise<unknown>;
      };
      payments: {
        createRazorpayOrder: (b: { bookingId: string }) => Promise<unknown>;
        verifyRazorpayPayment: (b: {
          bookingId: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => Promise<unknown>;
      };
      admin: {
        dashboard: () => Promise<unknown>;
        reviewProvider: (id: string, b: { action: "APPROVE" | "REJECT" | "SUSPEND" }) => Promise<unknown>;
      };
    };

    await typed.auth.sendOtp({ phone: "9876543210" });
    await typed.auth.refresh({ refreshToken: "rt-1" });
    await typed.auth.me();
    await typed.catalog.listDistricts();
    await typed.catalog.listServices({ categoryId: "cat1", q: "tap" });
    await typed.providers.list({ districtId: "d1", minRating: 4 });
    await typed.providers.get("prov1");
    await typed.providers.updatePricing({ items: [{ serviceId: "s1", price: 500 }] });
    await typed.bookings.mine({ as: "provider", status: "CONFIRMED" });
    await typed.bookings.updateStatus("b1", { status: "COMPLETED", otp: "123456" });
    await typed.payments.createRazorpayOrder({ bookingId: "b1" });
    await typed.payments.verifyRazorpayPayment({
      bookingId: "b1",
      razorpay_payment_id: "pay_1",
      razorpay_signature: "sig_1",
    });
    await typed.admin.dashboard();
    await typed.admin.reviewProvider("p1", { action: "APPROVE" });

    assert.equal(requests[0].method, "POST");
    assert.equal(requests[0].url, "http://localhost:4000/api/v1/auth/send-otp");
    assert.equal(requests[1].url, "http://localhost:4000/api/v1/auth/refresh");
    assert.equal(requests[4].url, "http://localhost:4000/api/v1/catalog/services?categoryId=cat1&q=tap");
    assert.equal(requests[5].url, "http://localhost:4000/api/v1/providers?districtId=d1&minRating=4");
    assert.equal(requests[7].method, "PUT");
    assert.equal(requests[7].url, "http://localhost:4000/api/v1/providers/me/pricing");
    assert.equal(requests[8].url, "http://localhost:4000/api/v1/bookings/mine?as=provider&status=CONFIRMED");
    assert.equal(requests[9].method, "PATCH");
    assert.equal(requests[9].url, "http://localhost:4000/api/v1/bookings/b1/status");
    assert.equal(requests[10].url, "http://localhost:4000/api/v1/payments/razorpay/order");
    assert.equal(requests[12].url, "http://localhost:4000/api/v1/admin/dashboard");
    assert.equal(requests[13].url, "http://localhost:4000/api/v1/admin/providers/p1/review");
  });
});
