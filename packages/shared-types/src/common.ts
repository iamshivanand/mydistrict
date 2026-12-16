import { z } from "zod";

// ---- Preprocessing helpers for FormData & Query Strings ----
export function emptyToUndefinedString(v: unknown): unknown {
  if (typeof v === "string") {
    const trimmed = v.trim();
    return trimmed === "" ? undefined : trimmed;
  }
  return v;
}

export function emptyToUndefinedNumber(v: unknown): unknown {
  if (v === undefined || v === null) return undefined;
  if (typeof v === "string") {
    const trimmed = v.trim();
    return trimmed === "" ? undefined : Number(trimmed);
  }
  return v;
}

export function coerceBoolean(v: unknown): unknown {
  if (v === "true") return true;
  if (v === "false") return false;
  return v;
}

export const optionalTrimmedString = (max?: number) => {
  const base = max !== undefined ? z.string().max(max) : z.string();
  return z.preprocess(emptyToUndefinedString, base.optional());
};

export const optionalCuid = z.preprocess(emptyToUndefinedString, z.string().cuid().optional());

// ---- Common Params, Pagination & Error Envelope ----
export const IdParamSchema = z.object({
  id: z.string().cuid(),
});
export type IdParam = z.infer<typeof IdParamSchema>;

export const PaginationQuerySchema = z.object({
  page: z.preprocess(emptyToUndefinedNumber, z.number().int().min(1).default(1)),
  limit: z.preprocess(emptyToUndefinedNumber, z.number().int().min(1).max(100).default(20)),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

export const ApiErrorDetailsSchema = z
  .object({
    fieldErrors: z.record(z.string(), z.array(z.string())).optional(),
    formErrors: z.array(z.string()).optional(),
  })
  .passthrough();
export type ApiErrorDetails = z.infer<typeof ApiErrorDetailsSchema>;

export const ApiErrorResponseSchema = z.object({
  error: z.string(),
  code: z.string().optional(),
  details: ApiErrorDetailsSchema.optional(),
});
export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;

export const PaginationMetaSchema = z.object({
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  totalPages: z.number().int().min(0),
});
export type PaginationMeta = z.infer<typeof PaginationMetaSchema>;

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function createPaginatedResponseSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return PaginationMetaSchema.extend({
    items: z.array(itemSchema),
  });
}
