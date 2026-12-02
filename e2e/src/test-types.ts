import type { E2EConfig } from "./config.js";
import type { HttpClient } from "./http.js";
import type { RunFixtures } from "./fixtures.js";

export type Tier = 1 | 2 | 3 | 4;

export type Area = "E1" | "E2" | "E3" | "E4" | "E5" | "E6" | "E7" | "E8" | "E9";

export const ALL_TIERS: readonly Tier[] = [1, 2, 3, 4] as const;

export const ALL_AREAS: readonly Area[] = [
  "E1",
  "E2",
  "E3",
  "E4",
  "E5",
  "E6",
  "E7",
  "E8",
  "E9",
] as const;

export interface TestContext {
  config: E2EConfig;
  http: HttpClient;
  fixtures: RunFixtures;
}

export interface TestDefinition {
  id: string;
  tier: Tier;
  area: Area;
  areasInvolved?: readonly Area[];
  title: string;
  requiresWeb?: boolean;
  requiresAdmin?: boolean;
  allowPartialSurface?: boolean;
  usesWeb?: boolean;
  usesAdmin?: boolean;
  run: (ctx: TestContext) => Promise<void>;
}

export type TestStatus = "passed" | "failed" | "skipped";

export interface TestResult {
  id: string;
  tier: Tier;
  area: Area;
  areasInvolved: readonly Area[];
  title: string;
  status: TestStatus;
  durationMs: number;
  error?: string;
  stack?: string;
}

export interface PreflightTargetResult {
  name: string;
  url: string;
  status: "UP" | "DOWN" | "UNSEEDED" | "SKIPPED";
  httpStatus?: number;
  detail: string;
}

export interface PreflightReport {
  ok: boolean;
  targets: PreflightTargetResult[];
}

export interface RunSummary {
  mode: "live" | "check";
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  exitCode: 0 | 1 | 2 | 3;
  preflight?: PreflightReport;
  totals: {
    total: number;
    passed: number;
    failed: number;
    skipped: number;
  };
  results: TestResult[];
}
