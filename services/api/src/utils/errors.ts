import type { FastifyRequest } from "fastify";

interface FormattedApiError {
  status: number;
  error: string;
  code: string;
}

const PRISMA_ERROR_MAP: Record<string, { status: number; message: string }> = {
  P2002: { status: 409, message: "This record already exists. Please use a different value." },
  P2003: { status: 400, message: "The selected reference is invalid or no longer exists." },
  P2025: { status: 404, message: "The requested item could not be found." },
  P2021: { status: 503, message: "The service is temporarily updating. Please try again in a moment." },
  P2022: { status: 503, message: "The service is temporarily updating. Please try again in a moment." },
  P1001: { status: 503, message: "Our service is temporarily unavailable. Please try again shortly." },
  P1002: { status: 503, message: "Our service is temporarily unavailable. Please try again shortly." },
};

const FASTIFY_CODE_MAP: Record<string, { status: number; message: string }> = {
  FST_ERR_CTP_BODY_TOO_LARGE: { status: 413, message: "The request is too large. Please upload smaller files." },
  FST_REQ_FILE_TOO_LARGE: { status: 413, message: "File is too large. Maximum allowed size is 5 MB per file." },
  FST_FILES_LIMIT: { status: 400, message: "Too many files uploaded at once (maximum 8 files)." },
  FST_ERR_CTP_INVALID_JSON: { status: 400, message: "Invalid request data. Please check your input and try again." },
  FST_ERR_CTP_EMPTY_JSON_BODY: { status: 400, message: "Missing request data. Please fill in the required fields." },
};

export function formatApiError(err: unknown): FormattedApiError {
  const e = err as {
    statusCode?: number;
    code?: string;
    message?: string;
  };

  const rawCode = typeof e?.code === "string" ? e.code : "";
  if (rawCode && PRISMA_ERROR_MAP[rawCode]) {
    const mapped = PRISMA_ERROR_MAP[rawCode];
    return { status: mapped.status, error: mapped.message, code: rawCode };
  }

  if (rawCode && FASTIFY_CODE_MAP[rawCode]) {
    const mapped = FASTIFY_CODE_MAP[rawCode];
    return { status: mapped.status, error: mapped.message, code: rawCode };
  }

  const status = typeof e?.statusCode === "number" && e.statusCode >= 400 ? e.statusCode : 500;

  if (status === 429) {
    return {
      status: 429,
      error: "Too many requests right now. Please wait a moment and try again.",
      code: rawCode || "RATE_LIMITED",
    };
  }

  if (status >= 500) {
    return {
      status,
      error: "Something went wrong on our side. Please try again in a moment.",
      code: rawCode || "INTERNAL_ERROR",
    };
  }

  return {
    status,
    error: e?.message || "Request could not be completed. Please check your input.",
    code: rawCode || "BAD_REQUEST",
  };
}

export function logDevError(err: unknown, req: FastifyRequest, formatted: FormattedApiError): void {
  if (process.env.NODE_ENV === "production") return;
  const e = err as {
    name?: string;
    code?: string;
    meta?: unknown;
    message?: string;
    stack?: string;
  };
  const stackLines = typeof e?.stack === "string" ? e.stack.split("\n").slice(0, 6).join("\n") : "";
  console.error(
    [
      `\n[API ERROR] ${req.method} ${req.url} -> ${formatted.status} (${formatted.code})`,
      `  Raw Message : ${e?.message ?? String(err)}`,
      e?.meta ? `  Meta        : ${JSON.stringify(e.meta)}` : "",
      `  UI Message  : ${formatted.error}`,
      stackLines ? `  Stack       :\n${stackLines}` : "",
    ]
      .filter(Boolean)
      .join("\n")
  );
}
