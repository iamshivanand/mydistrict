import type { E2EConfig } from "./config.js";

export class HttpTimeoutError extends Error {
  constructor(
    public readonly url: string,
    public readonly timeoutMs: number,
  ) {
    super(`HTTP request timed out after ${timeoutMs}ms: ${url}`);
    this.name = "HttpTimeoutError";
  }
}

export class HttpNetworkError extends Error {
  constructor(
    public readonly url: string,
    causeMessage: string,
  ) {
    super(`HTTP request failed for ${url}: ${causeMessage}`);
    this.name = "HttpNetworkError";
  }
}

export interface HttpRequestOptions {
  method?: string;
  headers?: Record<string, string>;
  token?: string | null;
  json?: unknown;
  formData?: FormData;
  rawBody?: string | Uint8Array;
  timeoutMs?: number;
}

export interface HttpResponse<T = Record<string, unknown>> {
  url: string;
  status: number;
  headers: Record<string, string>;
  rawText: string;
  json: T | null;
  durationMs: number;
}

function joinUrl(base: string, path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const cleanBase = base.replace(/\/+$/, "");
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${cleanBase}${cleanPath}`;
}

export async function httpRequest<T = Record<string, unknown>>(
  url: string,
  options: HttpRequestOptions = {},
): Promise<HttpResponse<T>> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = performance.now();

  const headers = new Headers();
  if (options.headers) {
    for (const [key, val] of Object.entries(options.headers)) {
      headers.set(key, val);
    }
  }
  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }

  let body: BodyInit | undefined;
  if (options.formData !== undefined) {
    body = options.formData;
  } else if (options.rawBody !== undefined) {
    if (typeof options.rawBody === "string") {
      body = options.rawBody;
    } else {
      body = Buffer.from(options.rawBody);
    }
  } else if (options.json !== undefined) {
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    body = JSON.stringify(options.json);
  }

  try {
    const res = await fetch(url, {
      method: options.method ?? (body !== undefined ? "POST" : "GET"),
      headers,
      body,
      signal: controller.signal,
      redirect: "manual",
    });

    const rawText = await res.text();
    const durationMs = Math.round(performance.now() - started);

    const normalizedHeaders: Record<string, string> = {};
    res.headers.forEach((value, key) => {
      normalizedHeaders[key.toLowerCase()] = value;
    });

    let parsed: T | null = null;
    const contentType = normalizedHeaders["content-type"] ?? "";
    if (
      rawText.length > 0 &&
      (contentType.includes("application/json") ||
        contentType.includes("+json") ||
        rawText.trimStart().startsWith("{") ||
        rawText.trimStart().startsWith("["))
    ) {
      try {
        parsed = JSON.parse(rawText) as T;
      } catch {
        parsed = null;
      }
    }

    return {
      url,
      status: res.status,
      headers: normalizedHeaders,
      rawText,
      json: parsed,
      durationMs,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new HttpTimeoutError(url, timeoutMs);
    }
    const baseMsg = err instanceof Error ? err.message : String(err);
    const cause = err instanceof Error ? (err as Error & { cause?: unknown }).cause : undefined;
    let detail = baseMsg;
    if (cause instanceof Error) {
      const code = (cause as Error & { code?: string }).code;
      detail = code ? `${baseMsg} (${code}: ${cause.message})` : `${baseMsg} (${cause.message})`;
    }
    throw new HttpNetworkError(url, detail);
  } finally {
    clearTimeout(timer);
  }
}

export class HttpClient {
  constructor(private readonly config: E2EConfig) {}

  async request<T = Record<string, unknown>>(
    url: string,
    options: HttpRequestOptions = {},
  ): Promise<HttpResponse<T>> {
    return httpRequest<T>(url, {
      ...options,
      timeoutMs: options.timeoutMs ?? this.config.timeoutMs,
    });
  }

  api<T = Record<string, unknown>>(
    path: string,
    options: HttpRequestOptions = {},
  ): Promise<HttpResponse<T>> {
    return this.request<T>(joinUrl(this.config.apiBaseUrl, path), options);
  }

  origin<T = Record<string, unknown>>(
    path: string,
    options: HttpRequestOptions = {},
  ): Promise<HttpResponse<T>> {
    return this.request<T>(joinUrl(this.config.apiOrigin, path), options);
  }

  web<T = Record<string, unknown>>(
    path: string,
    options: HttpRequestOptions = {},
  ): Promise<HttpResponse<T>> {
    return this.request<T>(joinUrl(this.config.webBaseUrl, path), options);
  }

  admin<T = Record<string, unknown>>(
    path: string,
    options: HttpRequestOptions = {},
  ): Promise<HttpResponse<T>> {
    return this.request<T>(joinUrl(this.config.adminBaseUrl, path), options);
  }
}
