import { ALL_AREAS, ALL_TIERS, type Area, type Tier } from "./test-types.js";

export type ReportFormat = "pretty" | "json" | "tap";

export class CliError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CliError";
  }
}

export interface E2EConfig {
  apiBaseUrl: string;
  apiOrigin: string;
  webBaseUrl: string;
  adminBaseUrl: string;
  adminPhone: string;
  mockOtp: string;
  razorpayKeySecret: string;
  razorpayWebhookSecret: string;
  strictProd: boolean;
  testIpRateLimit: boolean;
  timeoutMs: number;
  tiers: Tier[];
  areas: Area[];
  checkMode: boolean;
  listMode: boolean;
  helpMode: boolean;
  skipWeb: boolean;
  skipAdmin: boolean;
  reportFormat: ReportFormat;
  jsonOut?: string;
  failFast: boolean;
}

function stripTrailingSlash(url: string): string {
  return url.replace(/\/+$/, "");
}

function parseUrl(raw: string, envName: string): string {
  const trimmed = raw.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new CliError(`Invalid URL for ${envName}: ${raw}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new CliError(`Unsupported protocol for ${envName}: ${parsed.protocol}`);
  }
  return stripTrailingSlash(parsed.toString());
}

function parseTiers(rawValues: string[]): Tier[] {
  if (rawValues.length === 0) return [...ALL_TIERS];
  const result = new Set<Tier>();
  for (const raw of rawValues) {
    for (const part of raw.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean)) {
      if (part === "all") {
        for (const t of ALL_TIERS) result.add(t);
      } else if (part === "1" || part === "2" || part === "3" || part === "4") {
        result.add(Number(part) as Tier);
      } else {
        throw new CliError(`Invalid --tier value "${part}". Expected 1, 2, 3, 4, or all.`);
      }
    }
  }
  if (result.size === 0) {
    throw new CliError("No valid tiers specified for --tier.");
  }
  return [...result].sort((a, b) => a - b);
}

function parseAreas(rawValues: string[]): Area[] {
  if (rawValues.length === 0) return [...ALL_AREAS];
  const result = new Set<Area>();
  for (const raw of rawValues) {
    for (const part of raw.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean)) {
      if (part === "ALL") {
        for (const a of ALL_AREAS) result.add(a);
      } else if ((ALL_AREAS as readonly string[]).includes(part)) {
        result.add(part as Area);
      } else {
        throw new CliError(`Invalid --area value "${part}". Expected E1..E9 or all.`);
      }
    }
  }
  if (result.size === 0) {
    throw new CliError("No valid areas specified for --area.");
  }
  return ALL_AREAS.filter((a) => result.has(a));
}

export function loadConfig(
  argv: string[] = process.argv.slice(2),
  env: NodeJS.ProcessEnv = process.env,
): E2EConfig {
  const tierArgs: string[] = [];
  const areaArgs: string[] = [];
  let checkMode = false;
  let listMode = false;
  let helpMode = false;
  let skipWeb = false;
  let skipAdmin = false;
  let reportFormat: ReportFormat = "pretty";
  let jsonOut: string | undefined;
  let failFast = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--help" || arg === "-h") {
      helpMode = true;
    } else if (arg === "--check") {
      checkMode = true;
    } else if (arg === "--list") {
      listMode = true;
    } else if (arg === "--skip-web") {
      skipWeb = true;
    } else if (arg === "--skip-admin") {
      skipAdmin = true;
    } else if (arg === "--fail-fast") {
      failFast = true;
    } else if (arg.startsWith("--tier=")) {
      tierArgs.push(arg.slice("--tier=".length));
    } else if (arg === "--tier") {
      const next = argv[++i];
      if (!next || next.startsWith("-")) throw new CliError("Missing value for --tier");
      tierArgs.push(next);
    } else if (arg.startsWith("--area=")) {
      areaArgs.push(arg.slice("--area=".length));
    } else if (arg === "--area") {
      const next = argv[++i];
      if (!next || next.startsWith("-")) throw new CliError("Missing value for --area");
      areaArgs.push(next);
    } else if (arg.startsWith("--report=")) {
      const val = arg.slice("--report=".length).toLowerCase();
      if (val !== "pretty" && val !== "json" && val !== "tap") {
        throw new CliError(`Invalid --report value "${val}". Expected pretty, json, or tap.`);
      }
      reportFormat = val;
    } else if (arg === "--report") {
      const next = argv[++i];
      if (!next || next.startsWith("-")) throw new CliError("Missing value for --report");
      const val = next.toLowerCase();
      if (val !== "pretty" && val !== "json" && val !== "tap") {
        throw new CliError(`Invalid --report value "${val}". Expected pretty, json, or tap.`);
      }
      reportFormat = val;
    } else if (arg.startsWith("--json-out=")) {
      const val = arg.slice("--json-out=".length).trim();
      if (!val) throw new CliError("Missing path for --json-out");
      jsonOut = val;
    } else if (arg === "--json-out") {
      const next = argv[++i];
      if (!next || !next.trim() || next.trim().startsWith("-")) {
        throw new CliError("Missing path for --json-out");
      }
      jsonOut = next.trim();
    } else {
      throw new CliError(`Unknown CLI argument: ${arg}`);
    }
  }

  const apiBaseUrl = parseUrl(
    env.API_BASE_URL?.trim() || "http://localhost:4000/api/v1",
    "API_BASE_URL",
  );
  const apiOrigin = parseUrl(
    env.API_ORIGIN?.trim() || new URL(apiBaseUrl).origin,
    "API_ORIGIN",
  );
  const webBaseUrl = parseUrl(
    env.WEB_BASE_URL?.trim() || "http://localhost:3000",
    "WEB_BASE_URL",
  );
  const adminBaseUrl = parseUrl(
    env.ADMIN_BASE_URL?.trim() || "http://localhost:3001",
    "ADMIN_BASE_URL",
  );

  const rawTimeout = env.E2E_TIMEOUT_MS?.trim() || "10000";
  const timeoutMs = Number(rawTimeout);
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new CliError(`Invalid E2E_TIMEOUT_MS: ${rawTimeout}`);
  }

  const adminPhone = env.E2E_ADMIN_PHONE?.trim() || "9999999999";
  const mockOtp = env.E2E_MOCK_OTP?.trim() || "123456";
  const razorpayKeySecret = env.RAZORPAY_KEY_SECRET?.trim() || "mock";
  const razorpayWebhookSecret = env.RAZORPAY_WEBHOOK_SECRET?.trim() || "e2e_webhook_secret";
  const strictProd = env.E2E_STRICT_PROD === "1" || env.E2E_STRICT_PROD === "true";
  const testIpRateLimit =
    env.E2E_TEST_IP_RATE_LIMIT === "1" || env.E2E_TEST_IP_RATE_LIMIT === "true";

  return {
    apiBaseUrl,
    apiOrigin,
    webBaseUrl,
    adminBaseUrl,
    adminPhone,
    mockOtp,
    razorpayKeySecret,
    razorpayWebhookSecret,
    strictProd,
    testIpRateLimit,
    timeoutMs,
    tiers: parseTiers(tierArgs),
    areas: parseAreas(areaArgs),
    checkMode,
    listMode,
    helpMode,
    skipWeb,
    skipAdmin,
    reportFormat,
    jsonOut,
    failFast,
  };
}

export function formatHelpText(): string {
  return [
    "MyDistrict Opaque-Box 4-Tier E2E Test Runner",
    "",
    "Usage: node dist/runner.js [options]",
    "",
    "Options:",
    "  --tier=1|2|3|4|all      Run selected tier(s) (repeatable or comma-separated)",
    "  --area=E1..E9|all       Run selected area(s) (repeatable or comma-separated)",
    "  --check                 Run offline self-test against ephemeral local HTTP server",
    "  --list                  List all registered tests matching filters",
    "  --skip-web              Skip Web SSR preflight & Web-specific checks",
    "  --skip-admin            Skip Admin SSR preflight & Admin-specific checks",
    "  --report=pretty|json|tap Output format (default: pretty)",
    "  --json-out=<path>       Write full JSON report to file",
    "  --fail-fast             Stop after the first failed test",
    "  --help, -h              Show help",
  ].join("\n");
}
