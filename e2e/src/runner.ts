import { CliError, formatHelpText, loadConfig } from "./config.js";
import { RunFixtures } from "./fixtures.js";
import { HttpClient } from "./http.js";
import { formatPreflightTable, runPreflight } from "./preflight.js";
import { formatReport, writeJsonReportIfRequested } from "./reporter.js";
import { runSelfTest } from "./self-test.js";
import { e1AuthTests } from "./suites/e1-auth.js";
import { e2CatalogTests } from "./suites/e2-catalog.js";
import { e3ProvidersTests } from "./suites/e3-providers.js";
import { e4OnboardingTests } from "./suites/e4-onboarding.js";
import { e5BookingsTests } from "./suites/e5-bookings.js";
import { e6ReviewsTests } from "./suites/e6-reviews.js";
import { e7PaymentsTests } from "./suites/e7-payments.js";
import { e8AdminTests } from "./suites/e8-admin.js";
import { e9WebAdminTests } from "./suites/e9-web-admin.js";
import { tier3PairwiseTests } from "./suites/tier3-pairwise.js";
import { tier4ScenarioTests } from "./suites/tier4-scenarios.js";
import type { E2EConfig } from "./config.js";
import type { RunSummary, TestDefinition, TestResult } from "./test-types.js";

const ALL_TESTS: TestDefinition[] = [
  ...e1AuthTests,
  ...e2CatalogTests,
  ...e3ProvidersTests,
  ...e4OnboardingTests,
  ...e5BookingsTests,
  ...e6ReviewsTests,
  ...e7PaymentsTests,
  ...e8AdminTests,
  ...e9WebAdminTests,
  ...tier3PairwiseTests,
  ...tier4ScenarioTests,
].sort((a, b) => {
  if (a.tier !== b.tier) return a.tier - b.tier;
  if (a.tier <= 2 && a.area !== b.area) return a.area.localeCompare(b.area);
  return a.id.localeCompare(b.id);
});

function filterTests(
  tests: readonly TestDefinition[],
  tiers: readonly number[],
  areas: readonly string[],
): TestDefinition[] {
  return tests.filter((t) => {
    if (!tiers.includes(t.tier)) return false;
    const involved = t.areasInvolved ?? [t.area];
    return involved.some((a) => areas.includes(a));
  });
}

function isTestSkipped(test: TestDefinition, config: E2EConfig): boolean {
  if (test.allowPartialSurface) {
    return Boolean(test.requiresWeb) && Boolean(test.requiresAdmin) && config.skipWeb && config.skipAdmin;
  }
  return Boolean((test.requiresWeb && config.skipWeb) || (test.requiresAdmin && config.skipAdmin));
}

function printTestList(tests: readonly TestDefinition[]): void {
  const byTier = new Map<number, number>();
  const byArea = new Map<string, number>();
  for (const t of tests) {
    byTier.set(t.tier, (byTier.get(t.tier) ?? 0) + 1);
    byArea.set(t.area, (byArea.get(t.area) ?? 0) + 1);
  }

  console.log(`Registered E2E Tests (${tests.length} matching):`);
  for (const t of tests) {
    const involved = t.areasInvolved ? t.areasInvolved.join(",") : t.area;
    console.log(`  [T${t.tier}] [${t.area}] (${involved}) ${t.id} — ${t.title}`);
  }
  console.log("");
  console.log(
    `By Tier: ${[...byTier.entries()].map(([k, v]) => `T${k}=${v}`).join(", ")}`,
  );
  console.log(
    `By Primary Area: ${[...byArea.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join(", ")}`,
  );
}

async function main(): Promise<number> {
  const config = loadConfig();

  if (config.helpMode) {
    console.log(formatHelpText());
    return 0;
  }

  const selected = filterTests(ALL_TESTS, config.tiers, config.areas);

  if (config.listMode) {
    printTestList(selected);
    return 0;
  }

  if (config.checkMode) {
    if (config.reportFormat === "pretty") {
      console.log(
        "SELF-TEST MODE: Verified E2E harness mechanics against ephemeral in-process HTTP server. Live services were NOT tested.",
      );
    } else {
      console.error(
        "SELF-TEST MODE: Verified E2E harness mechanics against ephemeral in-process HTTP server. Live services were NOT tested.",
      );
    }
    const summary = await runSelfTest(config);
    writeJsonReportIfRequested(summary, config.jsonOut);
    console.log(formatReport(summary, config.reportFormat));
    return summary.exitCode;
  }

  const startedAt = new Date().toISOString();
  const startedMs = performance.now();
  const http = new HttpClient(config);

  const activeTests = selected.filter((t) => !isTestSkipped(t, config));
  const needsWeb =
    !config.skipWeb && activeTests.some((t) => Boolean(t.requiresWeb || t.usesWeb));
  const needsAdmin =
    !config.skipAdmin && activeTests.some((t) => Boolean(t.requiresAdmin || t.usesAdmin));

  const preflight = await runPreflight(config, http, { needsWeb, needsAdmin });
  const preflightText = formatPreflightTable(preflight);
  if (config.reportFormat === "pretty") {
    console.log(preflightText);
  } else {
    console.error(preflightText);
  }

  if (!preflight.ok) {
    const failedPreflightSummary: RunSummary = {
      mode: "live",
      startedAt,
      finishedAt: new Date().toISOString(),
      durationMs: Math.round(performance.now() - startedMs),
      exitCode: 2,
      preflight,
      totals: { total: 0, passed: 0, failed: 0, skipped: 0 },
      results: [],
    };
    writeJsonReportIfRequested(failedPreflightSummary, config.jsonOut);
    if (config.reportFormat !== "pretty") {
      console.log(formatReport(failedPreflightSummary, config.reportFormat));
    }
    return 2;
  }

  const fixtures = new RunFixtures(config, http);
  const results: TestResult[] = [];

  for (const test of selected) {
    if (isTestSkipped(test, config)) {
      results.push({
        id: test.id,
        tier: test.tier,
        area: test.area,
        areasInvolved: test.areasInvolved ?? [test.area],
        title: test.title,
        status: "skipped",
        durationMs: 0,
      });
      continue;
    }

    const t0 = performance.now();
    try {
      await test.run({ config, http, fixtures });
      results.push({
        id: test.id,
        tier: test.tier,
        area: test.area,
        areasInvolved: test.areasInvolved ?? [test.area],
        title: test.title,
        status: "passed",
        durationMs: Math.round(performance.now() - t0),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      results.push({
        id: test.id,
        tier: test.tier,
        area: test.area,
        areasInvolved: test.areasInvolved ?? [test.area],
        title: test.title,
        status: "failed",
        durationMs: Math.round(performance.now() - t0),
        error: msg,
        stack: err instanceof Error ? err.stack : undefined,
      });
      if (config.failFast) break;
    }
  }

  const passed = results.filter((r) => r.status === "passed").length;
  const failed = results.filter((r) => r.status === "failed").length;
  const skipped = results.filter((r) => r.status === "skipped").length;

  const summary: RunSummary = {
    mode: "live",
    startedAt,
    finishedAt: new Date().toISOString(),
    durationMs: Math.round(performance.now() - startedMs),
    exitCode: failed > 0 ? 1 : 0,
    preflight,
    totals: {
      total: results.length,
      passed,
      failed,
      skipped,
    },
    results,
  };

  writeJsonReportIfRequested(summary, config.jsonOut);
  console.log(formatReport(summary, config.reportFormat));
  return summary.exitCode;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((err) => {
    if (err instanceof CliError) {
      console.error(`CLI Error: ${err.message}`);
      process.exitCode = 3;
      return;
    }
    console.error("Unexpected E2E runner error:", err);
    process.exitCode = 3;
  });
