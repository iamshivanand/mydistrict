import assert from "node:assert/strict";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { E2EConfig } from "./config.js";
import {
  assertNoInternalErrorLeak,
  assertNoUnescapedXss,
  assertSecurityHeaders,
  assertValidationErrorEnvelope,
  createPdfBlob,
  createPdfBytes,
  createPngBlob,
  createPngBytes,
  hmacSha256Hex,
  scanForbiddenKeys,
} from "./fixtures.js";
import { HttpTimeoutError, httpRequest } from "./http.js";
import { formatReport } from "./reporter.js";
import type { RunSummary, TestResult } from "./test-types.js";

function readBodyBuffer(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function handleSelfTestRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = req.url ?? "/";

  if (url === "/json") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, msg: "ephemeral-json" }));
    return;
  }

  if (url === "/slow") {
    const timer = setTimeout(() => {
      if (!res.writableEnded) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
      }
    }, 500);
    timer.unref();
    req.on("close", () => clearTimeout(timer));
    return;
  }

  if (url === "/upload" && req.method === "POST") {
    const body = await readBodyBuffer(req);
    const ct = req.headers["content-type"] ?? "";
    const hasBoundary = ct.includes("multipart/form-data") && ct.includes("boundary=");
    const hasPng = body.includes(createPngBytes().subarray(0, 8));
    const hasPdf = body.includes(Buffer.from("%PDF-1.4", "utf8"));
    const hasField = body.toString("utf8").includes("E2E Harness Provider");
    res.writeHead(hasBoundary && hasPng && hasPdf && hasField ? 201 : 400, {
      "Content-Type": "application/json",
    });
    res.end(JSON.stringify({ hasBoundary, hasPng, hasPdf, hasField }));
    return;
  }

  if (url === "/hmac" && req.method === "POST") {
    const raw = (await readBodyBuffer(req)).toString("utf8");
    const sig = String(req.headers["x-razorpay-signature"] ?? "");
    const expected = createHmac("sha256", "self-test-secret").update(raw).digest("hex");
    const valid =
      sig.length === expected.length &&
      timingSafeEqual(Buffer.from(sig, "utf8"), Buffer.from(expected, "utf8"));
    res.writeHead(valid ? 200 : 400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ valid }));
    return;
  }

  if (url === "/secure-page") {
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'",
    });
    res.end("<html><body><h1>MyDistrict Escaped: &lt;script&gt;alert(1)&lt;/script&gt;</h1></body></html>");
    return;
  }

  if (url === "/insecure-page") {
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src *",
    });
    res.end("<html><body><script>alert(1)</script></body></html>");
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not found" }));
}

interface SelfTestCase {
  id: string;
  title: string;
  run: (baseUrl: string) => Promise<void>;
}

export async function runSelfTest(config: E2EConfig): Promise<RunSummary> {
  const startedAt = new Date().toISOString();
  const startedMs = performance.now();

  const server = createServer((req, res) => {
    void handleSelfTestRequest(req, res);
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });

  const addr = server.address();
  assert.ok(addr && typeof addr !== "string", "Failed to bind ephemeral self-test server");
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const checks: SelfTestCase[] = [
    {
      id: "SELF-01",
      title: "HTTP client parses JSON response and status",
      run: async (u) => {
        const res = await httpRequest<{ ok: boolean; msg: string }>(`${u}/json`, { method: "GET" });
        assert.equal(res.status, 200);
        assert.equal(res.json?.ok, true);
        assert.equal(res.json?.msg, "ephemeral-json");
      },
    },
    {
      id: "SELF-02",
      title: "HTTP client enforces AbortController request timeout",
      run: async (u) => {
        await assert.rejects(
          () => httpRequest(`${u}/slow`, { method: "GET", timeoutMs: 80 }),
          (err: unknown) => err instanceof HttpTimeoutError,
        );
      },
    },
    {
      id: "SELF-03",
      title: "Multipart FormData builder transmits valid PNG & PDF bytes",
      run: async (u) => {
        assert.ok(createPngBytes().length > 20);
        assert.ok(createPdfBytes().toString("utf8").startsWith("%PDF-1.4"));
        const fd = new FormData();
        fd.append("displayName", "E2E Harness Provider");
        fd.append("idFront", createPngBlob(), "id-front.png");
        fd.append("addressProof", createPdfBlob(), "address.pdf");
        const res = await httpRequest<{
          hasBoundary: boolean;
          hasPng: boolean;
          hasPdf: boolean;
          hasField: boolean;
        }>(`${u}/upload`, { method: "POST", formData: fd });
        assert.equal(res.status, 201);
        assert.equal(res.json?.hasBoundary, true);
        assert.equal(res.json?.hasPng, true);
        assert.equal(res.json?.hasPdf, true);
        assert.equal(res.json?.hasField, true);
      },
    },
    {
      id: "SELF-04",
      title: "HMAC-SHA256 helper passes valid signatures and rejects tampered payloads",
      run: async (u) => {
        const payload = JSON.stringify({ event: "payment.captured", id: "pay_123" });
        const sig = hmacSha256Hex("self-test-secret", payload);
        assert.match(sig, /^[0-9a-f]{64}$/);
        const okRes = await httpRequest<{ valid: boolean }>(`${u}/hmac`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Razorpay-Signature": sig },
          rawBody: payload,
        });
        assert.equal(okRes.status, 200);
        assert.equal(okRes.json?.valid, true);

        const badRes = await httpRequest<{ valid: boolean }>(`${u}/hmac`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Razorpay-Signature": "0".repeat(64) },
          rawBody: payload,
        });
        assert.equal(badRes.status, 400);
        assert.equal(badRes.json?.valid, false);
      },
    },
    {
      id: "SELF-05",
      title: "Security header & XSS assertions pass compliant pages and catch violations",
      run: async (u) => {
        const secure = await httpRequest(`${u}/secure-page`, { method: "GET" });
        assertSecurityHeaders(secure, true, "secure-page");
        assertNoUnescapedXss(secure.rawText, "<script>alert(1)</script>", "secure-page");

        const insecure = await httpRequest(`${u}/insecure-page`, { method: "GET" });
        assert.throws(() => assertSecurityHeaders(insecure, true, "insecure-page"));
        assert.throws(() =>
          assertNoUnescapedXss(insecure.rawText, "<script>alert(1)</script>", "insecure-page"),
        );
      },
    },
    {
      id: "SELF-06",
      title: "Deep PII scanner, error leak detector, CSP/header rules, and PDF xref integrity",
      run: async () => {
        const cleanObj = { provider: { id: "p1", displayName: "Safe", user: { id: "u1", name: "A" } } };
        assert.deepEqual(scanForbiddenKeys(cleanObj), []);

        const leakyObj = { provider: { id: "p1", user: { id: "u1", phone: "9876543210" }, idNumber: "ABC" } };
        const hits = scanForbiddenKeys(leakyObj);
        assert.equal(hits.length, 2);

        const syntheticRes = {
          url: "http://127.0.0.1/err",
          status: 500,
          headers: {},
          rawText: "PrismaClientKnownRequestError: Invalid `prisma.user.update()`",
          json: null,
          durationMs: 1,
        };
        assert.throws(() => assertNoInternalErrorLeak(syntheticRes, "synthetic"));

        // Async stack trace & multiline SQL must be caught
        assert.throws(() =>
          assertNoInternalErrorLeak(
            {
              url: "http://127.0.0.1/err",
              status: 500,
              headers: {},
              rawText: "Error: db\n    at async createBooking (e:\\app\\bookings.ts:42:11)",
              json: null,
              durationMs: 1,
            },
            "async-stack",
          ),
        );
        assert.throws(() =>
          assertNoInternalErrorLeak(
            {
              url: "http://127.0.0.1/err",
              status: 500,
              headers: {},
              rawText: "SELECT id, phone\nFROM users WHERE id='1'",
              json: null,
              durationMs: 1,
            },
            "multiline-sql",
          ),
        );

        // Normal validation text containing "select ... from ..." must NOT false-positive
        assertNoInternalErrorLeak(
          {
            url: "http://127.0.0.1/ok",
            status: 400,
            headers: {},
            rawText: JSON.stringify({ error: "Please select a category from the list" }),
            json: { error: "Please select a category from the list" },
            durationMs: 1,
          },
          "benign-select-a-category",
        );

        // Security header checks: mixed-case normalization, wildcard CSP tokens, strictProd script-src
        const baseHeaders = {
          "X-Frame-Options": "DENY",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "strict-origin-when-cross-origin",
        };
        assertSecurityHeaders(
          {
            url: "http://127.0.0.1/ok",
            status: 200,
            headers: {
              ...baseHeaders,
              "Content-Security-Policy":
                "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'",
            },
            rawText: "",
            json: null,
            durationMs: 1,
          },
          true,
          "mixed-case-valid",
        );

        for (const badCsp of [
          "default-src 'self' *",
          "default-src 'self'; script-src 'self' *",
          "default-src 'self'; script-src https: *",
          "default-src 'self'; style-src *",
        ]) {
          assert.throws(() =>
            assertSecurityHeaders(
              {
                url: "http://127.0.0.1/bad",
                status: 200,
                headers: { ...baseHeaders, "Content-Security-Policy": badCsp },
                rawText: "",
                json: null,
                durationMs: 1,
              },
              false,
              `bad-csp:${badCsp}`,
            ),
          );
        }

        const inlineScriptHeader = {
          ...baseHeaders,
          "Content-Security-Policy": "default-src 'self'; script-src 'self' 'unsafe-inline'",
        };
        assertSecurityHeaders(
          {
            url: "http://127.0.0.1/dev",
            status: 200,
            headers: inlineScriptHeader,
            rawText: "",
            json: null,
            durationMs: 1,
          },
          false,
          "non-strict-inline",
        );
        assert.throws(() =>
          assertSecurityHeaders(
            {
              url: "http://127.0.0.1/prod",
              status: 200,
              headers: inlineScriptHeader,
              rawText: "",
              json: null,
              durationMs: 1,
            },
            true,
            "strict-inline-script",
          ),
        );

        // Validation error envelope rejects empty error string
        assert.throws(() =>
          assertValidationErrorEnvelope(
            {
              url: "http://127.0.0.1/val",
              status: 400,
              headers: {},
              rawText: '{"error":""}',
              json: { error: "" },
              durationMs: 1,
            },
            "empty-error",
          ),
        );

        // Minimal PDF xref offsets match exact byte offsets
        const pdf = createPdfBytes().toString("utf8");
        const off1 = String(pdf.indexOf("1 0 obj")).padStart(10, "0");
        const off2 = String(pdf.indexOf("2 0 obj")).padStart(10, "0");
        const off3 = String(pdf.indexOf("3 0 obj")).padStart(10, "0");
        const xrefOff = String(pdf.indexOf("xref"));
        assert.ok(pdf.includes(`${off1} 00000 n `), "PDF xref offset 1 mismatch");
        assert.ok(pdf.includes(`${off2} 00000 n `), "PDF xref offset 2 mismatch");
        assert.ok(pdf.includes(`${off3} 00000 n `), "PDF xref offset 3 mismatch");
        assert.ok(pdf.includes(`startxref\n${xrefOff}\n`), "PDF startxref mismatch");
      },
    },
    {
      id: "SELF-07",
      title: "Reporter formats pretty, JSON, and TAP outputs cleanly",
      run: async () => {
        const mockSummary: RunSummary = {
          mode: "check",
          startedAt: new Date().toISOString(),
          finishedAt: new Date().toISOString(),
          durationMs: 12,
          exitCode: 1,
          totals: { total: 2, passed: 1, failed: 1, skipped: 0 },
          results: [
            {
              id: "T1-E1-01",
              tier: 1,
              area: "E1",
              areasInvolved: ["E1"],
              title: "Sample pass",
              status: "passed",
              durationMs: 5,
            },
            {
              id: "T2-E1-01",
              tier: 2,
              area: "E1",
              areasInvolved: ["E1"],
              title: "Sample fail",
              status: "failed",
              durationMs: 7,
              error: "Expected 400 got 200",
            },
          ],
        };
        const pretty = formatReport(mockSummary, "pretty");
        const json = formatReport(mockSummary, "json");
        const tap = formatReport(mockSummary, "tap");
        assert.ok(pretty.includes("FAIL T2-E1-01"));
        assert.equal(JSON.parse(json).totals.failed, 1);
        assert.ok(tap.includes("TAP version 13") && tap.includes("not ok 2"));
      },
    },
  ];

  const results: TestResult[] = [];
  try {
    for (const check of checks) {
      const t0 = performance.now();
      try {
        await check.run(baseUrl);
        results.push({
          id: check.id,
          tier: 1,
          area: "E9",
          areasInvolved: ["E9"],
          title: check.title,
          status: "passed",
          durationMs: Math.round(performance.now() - t0),
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        results.push({
          id: check.id,
          tier: 1,
          area: "E9",
          areasInvolved: ["E9"],
          title: check.title,
          status: "failed",
          durationMs: Math.round(performance.now() - t0),
          error: msg,
          stack: err instanceof Error ? err.stack : undefined,
        });
        if (config.failFast) break;
      }
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  const passed = results.filter((r) => r.status === "passed").length;
  const failed = results.filter((r) => r.status === "failed").length;
  const skipped = results.filter((r) => r.status === "skipped").length;

  return {
    mode: "check",
    startedAt,
    finishedAt: new Date().toISOString(),
    durationMs: Math.round(performance.now() - startedMs),
    exitCode: failed > 0 ? 1 : 0,
    totals: {
      total: results.length,
      passed,
      failed,
      skipped,
    },
    results,
  };
}
