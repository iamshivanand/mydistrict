import type { E2EConfig } from "./config.js";
import type { HttpClient } from "./http.js";
import type { PreflightReport, PreflightTargetResult } from "./test-types.js";

export interface PreflightRequirements {
  needsWeb?: boolean;
  needsAdmin?: boolean;
}

export async function runPreflight(
  config: E2EConfig,
  http: HttpClient,
  requirements?: PreflightRequirements,
): Promise<PreflightReport> {
  const targets: PreflightTargetResult[] = [];

  // 1. API /health
  try {
    const res = await http.origin<{ ok?: boolean }>("/health", { method: "GET" });
    if (res.status === 200 && res.json?.ok === true) {
      targets.push({
        name: "API Health",
        url: `${config.apiOrigin}/health`,
        status: "UP",
        httpStatus: res.status,
        detail: "ok=true",
      });
    } else {
      targets.push({
        name: "API Health",
        url: `${config.apiOrigin}/health`,
        status: "DOWN",
        httpStatus: res.status,
        detail: `Unexpected status=${res.status} body=${res.rawText.slice(0, 120)}`,
      });
    }
  } catch (err) {
    targets.push({
      name: "API Health",
      url: `${config.apiOrigin}/health`,
      status: "DOWN",
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  // 2. Seeded Catalog: Districts
  try {
    const res = await http.api<{ districts?: unknown[] }>("/catalog/districts", {
      method: "GET",
    });
    const count = Array.isArray(res.json?.districts) ? res.json.districts.length : -1;
    if (res.status === 200 && count > 0) {
      targets.push({
        name: "Catalog Districts (Seed)",
        url: `${config.apiBaseUrl}/catalog/districts`,
        status: "UP",
        httpStatus: res.status,
        detail: `${count} district(s)`,
      });
    } else if (res.status === 200 && count === 0) {
      targets.push({
        name: "Catalog Districts (Seed)",
        url: `${config.apiBaseUrl}/catalog/districts`,
        status: "UNSEEDED",
        httpStatus: res.status,
        detail: "0 districts found (database not seeded)",
      });
    } else {
      targets.push({
        name: "Catalog Districts (Seed)",
        url: `${config.apiBaseUrl}/catalog/districts`,
        status: "DOWN",
        httpStatus: res.status,
        detail: `HTTP ${res.status}`,
      });
    }
  } catch (err) {
    targets.push({
      name: "Catalog Districts (Seed)",
      url: `${config.apiBaseUrl}/catalog/districts`,
      status: "DOWN",
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  // 3. Seeded Catalog: Categories
  try {
    const res = await http.api<{ categories?: unknown[] }>("/catalog/categories", {
      method: "GET",
    });
    const count = Array.isArray(res.json?.categories) ? res.json.categories.length : -1;
    if (res.status === 200 && count > 0) {
      targets.push({
        name: "Catalog Categories (Seed)",
        url: `${config.apiBaseUrl}/catalog/categories`,
        status: "UP",
        httpStatus: res.status,
        detail: `${count} category(ies)`,
      });
    } else if (res.status === 200 && count === 0) {
      targets.push({
        name: "Catalog Categories (Seed)",
        url: `${config.apiBaseUrl}/catalog/categories`,
        status: "UNSEEDED",
        httpStatus: res.status,
        detail: "0 categories found (database not seeded)",
      });
    } else {
      targets.push({
        name: "Catalog Categories (Seed)",
        url: `${config.apiBaseUrl}/catalog/categories`,
        status: "DOWN",
        httpStatus: res.status,
        detail: `HTTP ${res.status}`,
      });
    }
  } catch (err) {
    targets.push({
      name: "Catalog Categories (Seed)",
      url: `${config.apiBaseUrl}/catalog/categories`,
      status: "DOWN",
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  const defaultE9 = config.areas.includes("E9");
  const needsWeb = !config.skipWeb && (requirements?.needsWeb ?? defaultE9);
  const needsAdmin = !config.skipAdmin && (requirements?.needsAdmin ?? defaultE9);

  // 4. Web App
  if (!needsWeb) {
    targets.push({
      name: "Web SSR",
      url: `${config.webBaseUrl}/`,
      status: "SKIPPED",
      detail: config.skipWeb ? "--skip-web specified" : "No selected tests require Web",
    });
  } else {
    try {
      const res = await http.web("/", { method: "GET" });
      const ct = res.headers["content-type"] ?? "";
      if (res.status === 200 && ct.includes("text/html") && res.rawText.includes("MyDistrict")) {
        targets.push({
          name: "Web SSR",
          url: `${config.webBaseUrl}/`,
          status: "UP",
          httpStatus: res.status,
          detail: "200 text/html",
        });
      } else {
        targets.push({
          name: "Web SSR",
          url: `${config.webBaseUrl}/`,
          status: "DOWN",
          httpStatus: res.status,
          detail: `Unexpected status=${res.status} ct=${ct}`,
        });
      }
    } catch (err) {
      targets.push({
        name: "Web SSR",
        url: `${config.webBaseUrl}/`,
        status: "DOWN",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // 5. Admin App
  if (!needsAdmin) {
    targets.push({
      name: "Admin SSR",
      url: `${config.adminBaseUrl}/`,
      status: "SKIPPED",
      detail: config.skipAdmin ? "--skip-admin specified" : "No selected tests require Admin",
    });
  } else {
    try {
      const res = await http.admin("/", { method: "GET" });
      const ct = res.headers["content-type"] ?? "";
      if (
        res.status === 200 &&
        ct.includes("text/html") &&
        res.rawText.includes("MyDistrict Admin")
      ) {
        targets.push({
          name: "Admin SSR",
          url: `${config.adminBaseUrl}/`,
          status: "UP",
          httpStatus: res.status,
          detail: "200 text/html",
        });
      } else {
        targets.push({
          name: "Admin SSR",
          url: `${config.adminBaseUrl}/`,
          status: "DOWN",
          httpStatus: res.status,
          detail: `Unexpected status=${res.status} ct=${ct}`,
        });
      }
    } catch (err) {
      targets.push({
        name: "Admin SSR",
        url: `${config.adminBaseUrl}/`,
        status: "DOWN",
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const ok = targets.every((t) => t.status === "UP" || t.status === "SKIPPED");
  return { ok, targets };
}

export function formatPreflightTable(report: PreflightReport): string {
  const lines = ["=== Preflight Health & Seed Readiness ==="];
  for (const t of report.targets) {
    const code = t.httpStatus !== undefined ? ` (HTTP ${t.httpStatus})` : "";
    lines.push(
      `  [${t.status.padEnd(8)}] ${t.name.padEnd(26)} ${t.url}${code} — ${t.detail}`,
    );
  }
  lines.push(
    report.ok
      ? "Preflight Result: READY"
      : "Preflight Result: FAILED (live targets unreachable or unseeded; exit code 2)",
  );
  return lines.join("\n");
}
