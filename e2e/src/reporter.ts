import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { ReportFormat } from "./config.js";
import type { RunSummary, TestResult } from "./test-types.js";

function tierLabel(tier: number): string {
  switch (tier) {
    case 1:
      return "Tier 1 — Category-Partition Equivalence Classes";
    case 2:
      return "Tier 2 — Boundary Value Analysis & Negative/Security";
    case 3:
      return "Tier 3 — Cross-Feature Pairwise Combinations";
    case 4:
      return "Tier 4 — Realistic End-to-End Journeys";
    default:
      return `Tier ${tier}`;
  }
}

export function formatPrettyReport(summary: RunSummary): string {
  const lines: string[] = [];
  lines.push(`=== E2E Execution Summary (${summary.mode.toUpperCase()}) ===`);

  const tiers = [...new Set(summary.results.map((r) => r.tier))].sort((a, b) => a - b);
  for (const tier of tiers) {
    lines.push("");
    lines.push(tierLabel(tier));
    const tierResults = summary.results.filter((r) => r.tier === tier);
    const areas = [...new Set(tierResults.map((r) => r.area))];

    for (const area of areas) {
      lines.push(`  [${area}]`);
      for (const r of tierResults.filter((x) => x.area === area)) {
        const icon =
          r.status === "passed" ? "PASS" : r.status === "skipped" ? "SKIP" : "FAIL";
        lines.push(`    ${icon} ${r.id} (${r.durationMs}ms) — ${r.title}`);
        if (r.error) {
          for (const errLine of r.error.split("\n")) {
            lines.push(`         -> ${errLine}`);
          }
        }
      }
    }
  }

  lines.push("");
  lines.push(
    `Totals: ${summary.totals.passed} passed, ${summary.totals.failed} failed, ${summary.totals.skipped} skipped / ${summary.totals.total} total (${summary.durationMs}ms)`,
  );
  lines.push(`Exit code: ${summary.exitCode}`);
  return lines.join("\n");
}

function escapeTap(text: string): string {
  return text.replace(/\r?\n/g, " ");
}

export function formatTapReport(summary: RunSummary): string {
  const lines: string[] = ["TAP version 13", `1..${summary.results.length}`];
  summary.results.forEach((r: TestResult, index: number) => {
    const n = index + 1;
    const directive = r.status === "skipped" ? " # SKIP" : "";
    const statusWord = r.status === "failed" ? "not ok" : "ok";
    lines.push(
      `${statusWord} ${n} - [${r.id}] [T${r.tier}/${r.area}] ${escapeTap(r.title)}${directive}`,
    );
    if (r.status === "failed" && r.error) {
      lines.push("  ---");
      lines.push(`  message: ${JSON.stringify(r.error)}`);
      lines.push(`  duration_ms: ${r.durationMs}`);
      lines.push("  ...");
    }
  });
  return lines.join("\n");
}

export function formatReport(summary: RunSummary, format: ReportFormat): string {
  switch (format) {
    case "json":
      return JSON.stringify(summary, null, 2);
    case "tap":
      return formatTapReport(summary);
    case "pretty":
    default:
      return formatPrettyReport(summary);
  }
}

export function writeJsonReportIfRequested(summary: RunSummary, jsonOut?: string): void {
  if (!jsonOut) return;
  mkdirSync(dirname(jsonOut), { recursive: true });
  writeFileSync(jsonOut, JSON.stringify(summary, null, 2), "utf8");
}
