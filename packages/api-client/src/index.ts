import type {
  AdminAuditLogsQueryInput,
  AdminAuditLogsResponse,
  AdminBookingsQueryInput,
  AdminBookingsResponse,
  AdminDashboardDTO,
  AdminProviderReviewResponse,
  AdminProvidersQueryInput,
  AdminProvidersResponse,
  AdminUserResponse,
  AdminUsersQueryInput,
  AdminUsersResponse,
  ApiErrorDetails,
  AuthTokensResponse,
  BlockUserInput,
  BookingResponse,
  BookingsQueryInput,
  BookingsResponse,
  CategoriesResponse,
  CategoryDTO,
  CompletionCodeResponse,
  CreateBookingInput,
  CreateCategoryInput,
  CreateDistrictInput,
  CreatePincodeInput,
  CreateServiceInput,
  DistrictDTO,
  DistrictsResponse,
  MeResponse,
  OkResponse,
  PaymentVerifyResponse,
  PincodeDTO,
  ProviderDetailPublicDTO,
  ProviderOnboardResponse,
  ProviderQueryInput,
  ProvidersResponse,
  ProviderStatusResponse,
  RazorpayOrderInput,
  RazorpayOrderResponse,
  RazorpayVerifyInput,
  RefreshTokenInput,
  RefreshTokenResponse,
  ReviewInput,
  ReviewProviderInput,
  ReviewResponse,
  SendOtpInput,
  SendOtpResponse,
  ServiceDTO,
  ServiceQueryInput,
  ServicesResponse,
  UpdateBookingStatusInput,
  UpdatePricingInput,
  UpdateServiceInput,
  VerifyOtpInput,
} from "@mydistrict/shared-types";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: ApiErrorDetails;

  constructor(message: string, status: number, code?: string, details?: ApiErrorDetails) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  getToken?: () => string | null | Promise<string | null>;
  timeoutMs?: number;
  credentials?: RequestCredentials;
  headers?: Record<string, string>;
  fetch?: typeof fetch;
  refreshPath?: string;
  onUnauthorized?: () => string | null | Promise<string | null>;
  refreshTokens?: () => string | null | Promise<string | null>;
}

export interface RequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  headers?: Record<string, string>;
  credentials?: RequestCredentials;
  skipAuthRefresh?: boolean;
}

function buildQuery(params?: Record<string, unknown>): string {
  if (!params) return "";
  const search = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (val === undefined || val === null || val === "") continue;
    search.set(key, String(val));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

function normalizePath(path: string): string {
  return path.startsWith("/") ? path : `/${path}`;
}

function stripQuery(path: string): string {
  const idx = path.indexOf("?");
  return idx === -1 ? path : path.slice(0, idx);
}

export function createApiClient(options: ApiClientOptions) {
  const normalizedBaseUrl = options.baseUrl.replace(/\/+$/, "");
  const refreshPath = normalizePath(options.refreshPath ?? "/auth/refresh");
  const refreshHandler = options.onUnauthorized ?? options.refreshTokens;
  let inflightRefresh: Promise<string | null> | null = null;

  async function runSingleFlightRefresh(): Promise<string | null> {
    if (!refreshHandler) return null;
    if (!inflightRefresh) {
      inflightRefresh = Promise.resolve(refreshHandler()).finally(() => {
        inflightRefresh = null;
      });
    }
    return inflightRefresh;
  }

  async function executeRequest<T>(
    path: string,
    method: HttpMethod = "GET",
    body?: unknown,
    isForm = false,
    opts?: RequestOptions,
    hasRetried = false,
    overrideToken?: string | null
  ): Promise<T> {
    const fetchImpl = options.fetch ?? fetch;
    const normalizedPath = normalizePath(path);
    const url = `${normalizedBaseUrl}${normalizedPath}`;
    const token =
      overrideToken !== undefined
        ? overrideToken
        : options.getToken
          ? await options.getToken()
          : null;

    const headers: Record<string, string> = {};
    const setHeaderCaseInsensitive = (key: string, val: string) => {
      const lower = key.toLowerCase();
      for (const existing of Object.keys(headers)) {
        if (existing.toLowerCase() === lower) {
          delete headers[existing];
        }
      }
      headers[key] = val;
    };
    for (const [k, v] of Object.entries(options.headers ?? {})) {
      setHeaderCaseInsensitive(k, v);
    }
    for (const [k, v] of Object.entries(opts?.headers ?? {})) {
      setHeaderCaseInsensitive(k, v);
    }
    if (isForm) {
      for (const existing of Object.keys(headers)) {
        if (existing.toLowerCase() === "content-type") {
          delete headers[existing];
        }
      }
    } else if (
      body !== undefined &&
      !Object.keys(headers).some((k) => k.toLowerCase() === "content-type")
    ) {
      headers["Content-Type"] = "application/json";
    }
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const controller = new AbortController();
    const effectiveTimeoutMs = opts?.timeoutMs ?? options.timeoutMs;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const onExternalAbort = () => controller.abort();

    if (opts?.signal) {
      if (opts.signal.aborted) {
        controller.abort();
      } else {
        opts.signal.addEventListener("abort", onExternalAbort, { once: true });
      }
    }

    if (effectiveTimeoutMs !== undefined && effectiveTimeoutMs > 0) {
      timeoutId = setTimeout(() => {
        controller.abort();
      }, effectiveTimeoutMs);
    }

    try {
      const res = await fetchImpl(url, {
        method,
        headers,
        body:
          body === undefined
            ? undefined
            : isForm
              ? (body as BodyInit)
              : JSON.stringify(body),
        signal: controller.signal,
        credentials: opts?.credentials ?? options.credentials,
      });

      if (
        res.status === 401 &&
        !hasRetried &&
        !opts?.skipAuthRefresh &&
        stripQuery(normalizedPath) !== refreshPath &&
        refreshHandler
      ) {
        const nextToken = await runSingleFlightRefresh();
        if (nextToken && nextToken.trim().length > 0) {
          return executeRequest<T>(path, method, body, isForm, opts, true, nextToken);
        }
      }

      if (!res.ok) {
        let msg = `HTTP ${res.status}`;
        let code: string | undefined;
        let details: ApiErrorDetails | undefined;
        try {
          const rawText = await res.text();
          if (rawText && rawText.trim() !== "") {
            const parsed = JSON.parse(rawText) as {
              error?: unknown;
              code?: unknown;
              details?: unknown;
            };
            if (typeof parsed.error === "string" && parsed.error.length > 0) {
              msg = parsed.error;
            }
            if (typeof parsed.code === "string") {
              code = parsed.code;
            }
            if (parsed.details && typeof parsed.details === "object") {
              details = parsed.details as ApiErrorDetails;
            }
          }
        } catch {
          /* keep default HTTP status message for non-JSON responses */
        }
        throw new ApiError(msg, res.status, code, details);
      }

      if (res.status === 204 || res.status === 205) {
        return undefined as T;
      }

      const text = await res.text();
      if (!text || text.trim() === "") {
        return undefined as T;
      }
      return JSON.parse(text) as T;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      const e = err as { name?: string };
      if (e?.name === "AbortError") throw err;
      throw new ApiError(
        "Unable to connect to the server. Please check your internet connection and try again.",
        0,
        "NETWORK_ERROR"
      );
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      if (opts?.signal) opts.signal.removeEventListener("abort", onExternalAbort);
    }
  }

  function request<T>(
    path: string,
    method: HttpMethod = "GET",
    body?: unknown,
    isForm = false,
    opts?: RequestOptions
  ): Promise<T> {
    return executeRequest<T>(path, method, body, isForm, opts);
  }

  const get = <T>(p: string, opts?: RequestOptions) =>
    request<T>(p, "GET", undefined, false, opts);
  const post = <T>(p: string, b?: unknown, opts?: RequestOptions) =>
    request<T>(p, "POST", b, false, opts);
  const put = <T>(p: string, b?: unknown, opts?: RequestOptions) =>
    request<T>(p, "PUT", b, false, opts);
  const patch = <T>(p: string, b?: unknown, opts?: RequestOptions) =>
    request<T>(p, "PATCH", b, false, opts);
  const del = <T>(p: string, opts?: RequestOptions) =>
    request<T>(p, "DELETE", undefined, false, opts);
  const postForm = <T>(p: string, f: FormData, opts?: RequestOptions) =>
    request<T>(p, "POST", f, true, opts);

  return {
    request,
    get,
    post,
    put,
    patch,
    del,
    postForm,
    auth: {
      sendOtp: (body: SendOtpInput, opts?: RequestOptions) =>
        post<SendOtpResponse>("/auth/send-otp", body, opts),
      verifyOtp: (body: VerifyOtpInput, opts?: RequestOptions) =>
        post<AuthTokensResponse>("/auth/verify-otp", body, opts),
      refresh: (body: RefreshTokenInput, opts?: RequestOptions) =>
        post<RefreshTokenResponse>(refreshPath, body, { ...opts, skipAuthRefresh: true }),
      me: (opts?: RequestOptions) => get<MeResponse>("/auth/me", opts),
    },
    catalog: {
      listDistricts: (opts?: RequestOptions) =>
        get<DistrictsResponse>("/catalog/districts", opts),
      listCategories: (opts?: RequestOptions) =>
        get<CategoriesResponse>("/catalog/categories", opts),
      listServices: (query?: ServiceQueryInput, opts?: RequestOptions) =>
        get<ServicesResponse>(`/catalog/services${buildQuery(query)}`, opts),
      createCategory: (body: CreateCategoryInput, opts?: RequestOptions) =>
        post<{ category: CategoryDTO }>("/catalog/categories", body, opts),
      createService: (body: CreateServiceInput, opts?: RequestOptions) =>
        post<{ service: ServiceDTO }>("/catalog/services", body, opts),
      updateService: (id: string, body: UpdateServiceInput, opts?: RequestOptions) =>
        patch<{ service: ServiceDTO }>(`/catalog/services/${encodeURIComponent(id)}`, body, opts),
      createDistrict: (body: CreateDistrictInput, opts?: RequestOptions) =>
        post<{ district: DistrictDTO }>("/catalog/districts", body, opts),
      createPincode: (body: CreatePincodeInput, opts?: RequestOptions) =>
        post<{ pincode: PincodeDTO }>("/catalog/pincodes", body, opts),
    },
    providers: {
      list: (query?: ProviderQueryInput, opts?: RequestOptions) =>
        get<ProvidersResponse>(`/providers${buildQuery(query)}`, opts),
      get: (id: string, opts?: RequestOptions) =>
        get<ProviderDetailPublicDTO>(`/providers/${encodeURIComponent(id)}`, opts),
      onboard: (formData: FormData, opts?: RequestOptions) =>
        postForm<ProviderOnboardResponse>("/providers/onboard", formData, opts),
      meStatus: (opts?: RequestOptions) =>
        get<ProviderStatusResponse>("/providers/me/status", opts),
      updatePricing: (body: UpdatePricingInput, opts?: RequestOptions) =>
        put<OkResponse>("/providers/me/pricing", body, opts),
    },
    bookings: {
      create: (body: CreateBookingInput, opts?: RequestOptions) =>
        post<BookingResponse>("/bookings", body, opts),
      mine: (query?: Partial<BookingsQueryInput>, opts?: RequestOptions) =>
        get<BookingsResponse>(`/bookings/mine${buildQuery(query)}`, opts),
      updateStatus: (id: string, body: UpdateBookingStatusInput, opts?: RequestOptions) =>
        patch<BookingResponse>(`/bookings/${encodeURIComponent(id)}/status`, body, opts),
      completionCode: (id: string, opts?: RequestOptions) =>
        get<CompletionCodeResponse>(`/bookings/${encodeURIComponent(id)}/completion-code`, opts),
      review: (id: string, body: ReviewInput, opts?: RequestOptions) =>
        post<ReviewResponse>(`/bookings/${encodeURIComponent(id)}/review`, body, opts),
    },
    payments: {
      createRazorpayOrder: (body: RazorpayOrderInput, opts?: RequestOptions) =>
        post<RazorpayOrderResponse>("/payments/razorpay/order", body, opts),
      verifyRazorpayPayment: (body: RazorpayVerifyInput, opts?: RequestOptions) =>
        post<PaymentVerifyResponse>("/payments/razorpay/verify", body, opts),
    },
    admin: {
      pendingProviders: (opts?: RequestOptions) =>
        get<AdminProvidersResponse>("/admin/providers/pending", opts),
      listProviders: (query?: AdminProvidersQueryInput, opts?: RequestOptions) =>
        get<AdminProvidersResponse>(`/admin/providers${buildQuery(query)}`, opts),
      reviewProvider: (id: string, body: ReviewProviderInput, opts?: RequestOptions) =>
        post<AdminProviderReviewResponse>(
          `/admin/providers/${encodeURIComponent(id)}/review`,
          body,
          opts
        ),
      listUsers: (query?: AdminUsersQueryInput, opts?: RequestOptions) =>
        get<AdminUsersResponse>(`/admin/users${buildQuery(query)}`, opts),
      blockUser: (id: string, body: BlockUserInput, opts?: RequestOptions) =>
        post<AdminUserResponse>(`/admin/users/${encodeURIComponent(id)}/block`, body, opts),
      unblockUser: (id: string, opts?: RequestOptions) =>
        post<AdminUserResponse>(`/admin/users/${encodeURIComponent(id)}/unblock`, {}, opts),
      dashboard: (opts?: RequestOptions) =>
        get<AdminDashboardDTO>("/admin/dashboard", opts),
      listBookings: (query?: AdminBookingsQueryInput, opts?: RequestOptions) =>
        get<AdminBookingsResponse>(`/admin/bookings${buildQuery(query)}`, opts),
      auditLogs: (query?: AdminAuditLogsQueryInput, opts?: RequestOptions) =>
        get<AdminAuditLogsResponse>(`/admin/audit-logs${buildQuery(query)}`, opts),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
