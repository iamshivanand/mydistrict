import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import type { E2EConfig } from "./config.js";
import type { HttpClient, HttpResponse } from "./http.js";

export const PUBLIC_PROVIDER_FORBIDDEN_KEYS: readonly string[] = [
  "idNumber",
  "idFrontUrl",
  "idBackUrl",
  "addressProofUrl",
  "selfieUrl",
  "certificateUrls",
  "bankUpiId",
  "addressLine",
  "rejectionReason",
  "reviewedById",
  "phone",
  "email",
] as const;

// Valid 1x1 transparent PNG (67 bytes)
const PNG_1X1_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

// Valid minimal PDF document
const MINIMAL_PDF_TEXT = [
  "%PDF-1.4",
  "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj",
  "2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj",
  "3 0 obj<</Type/Page/MediaBox[0 0 1 1]/Parent 2 0 R>>endobj",
  "xref",
  "0 4",
  "0000000000 65535 f ",
  "0000000009 00000 n ",
  "0000000052 00000 n ",
  "0000000101 00000 n ",
  "trailer<</Size 4/Root 1 0 R>>",
  "startxref",
  "160",
  "%%EOF",
].join("\n");

export function createPngBytes(): Buffer {
  return Buffer.from(PNG_1X1_BASE64, "base64");
}

export function createPdfBytes(): Buffer {
  return Buffer.from(MINIMAL_PDF_TEXT, "utf8");
}

export function createPngBlob(): Blob {
  return new Blob([Uint8Array.from(createPngBytes())], { type: "image/png" });
}

export function createPdfBlob(): Blob {
  return new Blob([Uint8Array.from(createPdfBytes())], { type: "application/pdf" });
}

export function hmacSha256Hex(secret: string, payload: string | Uint8Array): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function scanForbiddenKeys(
  value: unknown,
  forbiddenKeys: readonly string[] = PUBLIC_PROVIDER_FORBIDDEN_KEYS,
  currentPath = "$",
): string[] {
  const hits: string[] = [];
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      hits.push(...scanForbiddenKeys(value[i], forbiddenKeys, `${currentPath}[${i}]`));
    }
    return hits;
  }
  if (value !== null && typeof value === "object") {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      const nextPath = `${currentPath}.${key}`;
      if (forbiddenKeys.includes(key)) {
        hits.push(nextPath);
      }
      hits.push(...scanForbiddenKeys(child, forbiddenKeys, nextPath));
    }
  }
  return hits;
}

export function assertSecurityHeaders(
  res: HttpResponse<unknown>,
  strictProd: boolean,
  label: string,
): void {
  const h: Record<string, string> = {};
  for (const [k, v] of Object.entries(res.headers)) {
    h[k.toLowerCase()] = v;
  }

  const xfo = h["x-frame-options"];
  assert.ok(xfo, `${label}: missing X-Frame-Options header`);
  const xfoUpper = xfo.trim().toUpperCase();
  assert.ok(
    xfoUpper === "DENY" || xfoUpper === "SAMEORIGIN",
    `${label}: expected X-Frame-Options to be DENY or SAMEORIGIN, got "${xfo}"`,
  );

  const xcto = h["x-content-type-options"];
  assert.ok(xcto, `${label}: missing X-Content-Type-Options header`);
  assert.equal(
    xcto.trim().toLowerCase(),
    "nosniff",
    `${label}: expected X-Content-Type-Options=nosniff, got "${xcto}"`,
  );

  const rp = h["referrer-policy"];
  assert.ok(rp && rp.trim().length > 0, `${label}: missing Referrer-Policy header`);
  const safeReferrerPolicies = new Set([
    "no-referrer",
    "same-origin",
    "strict-origin",
    "strict-origin-when-cross-origin",
    "no-referrer-when-downgrade",
  ]);
  assert.ok(
    safeReferrerPolicies.has(rp.trim().toLowerCase()),
    `${label}: unsafe Referrer-Policy "${rp}"`,
  );

  const csp = h["content-security-policy"];
  assert.ok(csp && csp.trim().length > 0, `${label}: missing Content-Security-Policy header`);
  assert.ok(
    /\bdefault-src\b/i.test(csp),
    `${label}: Content-Security-Policy must define default-src, got "${csp}"`,
  );
  const directives = csp
    .split(";")
    .map((d) => d.trim())
    .filter(Boolean);
  for (const directive of directives) {
    assert.ok(
      !/(^|\s)\*(\s|$)/.test(directive),
      `${label}: Content-Security-Policy directive "${directive}" must not use standalone wildcard * (got "${csp}")`,
    );
  }
  if (strictProd) {
    assert.ok(
      !/'unsafe-eval'/i.test(csp),
      `${label}: strictProd forbids 'unsafe-eval' in CSP, got "${csp}"`,
    );
    const scriptDirectives = directives.filter((d) => /^script-src(?:-elem)?(?:\s|$)/i.test(d));
    for (const sd of scriptDirectives) {
      assert.ok(
        !/'unsafe-inline'/i.test(sd),
        `${label}: strictProd forbids 'unsafe-inline' in script-src, got "${csp}"`,
      );
    }
  }
}

export function assertNoUnescapedXss(
  html: string,
  xssProbe: string,
  label: string,
): void {
  assert.ok(
    !html.includes(xssProbe),
    `${label}: unescaped XSS payload "${xssProbe}" reflected in HTML response`,
  );
}

export function assertNoInternalErrorLeak(
  res: HttpResponse<unknown>,
  label: string,
): void {
  const body = res.rawText;
  const leakPatterns = [
    /PrismaClient/i,
    /Invalid `prisma\./i,
    /\bSELECT\s+(?:\*|[a-z_"][\w."]*)(?:\s*,\s*(?:[a-z_"][\w."]*|\*)){1,20}\s+FROM\s+[a-z_"][\w."]*/is,
    /\bSELECT\s+\*\s+FROM\s+[a-z_"][\w."]*/is,
    /\bSELECT\s+[a-z_"][\w."]*\s+FROM\s+[a-z_"][\w."]*\s+(?:WHERE|JOIN|INNER\s+JOIN|LEFT\s+JOIN|ORDER\s+BY|GROUP\s+BY|LIMIT)\b/is,
    /\bSELECT\s+[A-Za-z_"][\w."]*\s+FROM\s+[A-Za-z_"][\w."]*/,
    /\bINSERT\s+INTO\b/i,
    /node_modules[\\/]/i,
    /\bat\s+(?:async\s+)?[\w$.<>]+\s+\([^)]+:\d+:\d+\)/,
  ];
  for (const pat of leakPatterns) {
    assert.ok(
      !pat.test(body),
      `${label}: internal error/stack/SQL leak detected matching ${pat}: ${body.slice(0, 300)}`,
    );
  }
}

export function assertValidationErrorEnvelope(
  res: HttpResponse<Record<string, unknown>>,
  label: string,
): void {
  assert.equal(res.status, 400, `${label}: expected HTTP 400, got ${res.status} (${res.rawText})`);
  assert.ok(res.json && typeof res.json === "object", `${label}: expected JSON error body`);
  const errMsg = res.json.error;
  assert.equal(typeof errMsg, "string", `${label}: expected error string in response`);
  assert.ok(
    typeof errMsg === "string" && errMsg.trim().length > 0,
    `${label}: expected non-empty error string in response`,
  );
}

export interface AuthSession {
  phone: string;
  user: {
    id: string;
    phone: string;
    name: string | null;
    role: string;
    status: string;
  };
  accessToken: string;
  refreshToken: string;
  adminToken?: string;
}

export interface RunCatalog {
  district: { id: string; name: string; slug: string; state: string };
  pincode: { id: string; code: string; districtId: string };
  category: { id: string; name: string; slug: string };
  service: { id: string; name: string; categoryId: string; basePrice: number; unit: string };
}

export interface ApprovedProviderFixture {
  userId: string;
  profileId: string;
  phone: string;
  accessToken: string;
  refreshToken: string;
  displayName: string;
  districtId: string;
  pincode: string;
  serviceId: string;
  price: number;
  profile: Record<string, unknown>;
}

export interface OnboardOptions {
  displayName?: string;
  bio?: string;
  addressLine?: string;
  pincode?: string;
  districtId?: string;
  lat?: number | string;
  lng?: number | string;
  showLocation?: boolean | string;
  idType?: string;
  idNumber?: string;
  bankUpiId?: string;
  serviceIds?: string[];
  consentAccepted?: boolean | string;
  includeCertificate?: boolean;
  includeIdFront?: boolean;
  includeIdBack?: boolean;
  includeAddressProof?: boolean;
  includeSelfie?: boolean;
}

export function buildOnboardFormData(opts: OnboardOptions): FormData {
  const fd = new FormData();
  if (opts.displayName !== undefined) fd.append("displayName", opts.displayName);
  if (opts.bio !== undefined) fd.append("bio", opts.bio);
  if (opts.addressLine !== undefined) fd.append("addressLine", opts.addressLine);
  if (opts.pincode !== undefined) fd.append("pincode", opts.pincode);
  if (opts.districtId !== undefined) fd.append("districtId", opts.districtId);
  if (opts.lat !== undefined) fd.append("lat", String(opts.lat));
  if (opts.lng !== undefined) fd.append("lng", String(opts.lng));
  if (opts.showLocation !== undefined) fd.append("showLocation", String(opts.showLocation));
  if (opts.idType !== undefined) fd.append("idType", opts.idType);
  if (opts.idNumber !== undefined) fd.append("idNumber", opts.idNumber);
  if (opts.bankUpiId !== undefined) fd.append("bankUpiId", opts.bankUpiId);
  if (opts.consentAccepted !== undefined) fd.append("consentAccepted", String(opts.consentAccepted));
  for (const sid of opts.serviceIds ?? []) {
    fd.append("serviceIds", sid);
  }

  if (opts.includeIdFront !== false) {
    fd.append("idFront", createPngBlob(), "id-front.png");
  }
  if (opts.includeIdBack !== false) {
    fd.append("idBack", createPngBlob(), "id-back.png");
  }
  if (opts.includeAddressProof !== false) {
    fd.append("addressProof", createPdfBlob(), "address-proof.pdf");
  }
  if (opts.includeSelfie !== false) {
    fd.append("selfie", createPngBlob(), "selfie.png");
  }
  if (opts.includeCertificate) {
    fd.append("certificates", createPdfBlob(), "cert.pdf");
  }
  return fd;
}

export class RunFixtures {
  readonly runTag: string;
  private phoneCounter = 0;
  private slugCounter = 0;
  private pincodeCounter = 0;
  private readonly baseSeed = Date.now();
  private cachedAdmin: AuthSession | null = null;
  private cachedConsumer: AuthSession | null = null;
  private cachedSecondaryConsumer: AuthSession | null = null;
  private cachedCatalog: RunCatalog | null = null;

  constructor(
    private readonly config: E2EConfig,
    private readonly http: HttpClient,
  ) {
    this.runTag = `${this.baseSeed.toString(36)}-${process.pid.toString(36)}`;
  }

  uniquePhone(prefixDigit: "6" | "7" | "8" | "9" = "7"): string {
    this.phoneCounter += 1;
    const suffixNum = (this.baseSeed % 100_000_000) * 10 + (this.phoneCounter % 10);
    const body = String(suffixNum + this.phoneCounter * 97).slice(-9).padStart(9, "0");
    const candidate = `${prefixDigit}${body}`;
    if (candidate === "9999999999" || candidate === "8888888888" || candidate === this.config.adminPhone) {
      return this.uniquePhone(prefixDigit === "7" ? "6" : "7");
    }
    return candidate;
  }

  uniqueSlug(prefix: string): string {
    this.slugCounter += 1;
    return `${prefix}-${this.runTag}-${this.slugCounter}`.toLowerCase();
  }

  uniquePincode(): string {
    this.pincodeCounter += 1;
    const raw = 200000 + ((this.baseSeed + this.pincodeCounter * 7919) % 799999);
    const code = String(raw);
    return code === "123456" ? "234567" : code;
  }

  async sendOtp(phone: string): Promise<HttpResponse<{ ok: boolean; mockHint?: string }>> {
    return this.http.api<{ ok: boolean; mockHint?: string }>("/auth/send-otp", {
      method: "POST",
      json: { phone },
    });
  }

  async sendOtpRespectingCooldown(
    phone: string,
    maxWaitSec = 65,
  ): Promise<HttpResponse<{ ok: boolean; mockHint?: string }>> {
    const first = await this.sendOtp(phone);
    if (first.status !== 429) {
      assert.equal(
        first.status,
        200,
        `send-otp for ${phone} failed with ${first.status}: ${first.rawText}`,
      );
      return first;
    }

    const rawRetryAfter = first.headers["retry-after"];
    const parsedRetry = rawRetryAfter ? Number.parseInt(rawRetryAfter, 10) : Number.NaN;
    const retryAfterSec =
      Number.isFinite(parsedRetry) && parsedRetry > 0 ? parsedRetry : 61;
    assert.ok(
      retryAfterSec <= maxWaitSec,
      `send-otp cooldown Retry-After=${retryAfterSec}s exceeds cap ${maxWaitSec}s for ${phone}`,
    );

    await new Promise((resolve) => setTimeout(resolve, retryAfterSec * 1000 + 250));
    const retry = await this.sendOtp(phone);
    assert.equal(
      retry.status,
      200,
      `send-otp retry after ${retryAfterSec}s cooldown for ${phone} failed with ${retry.status}: ${retry.rawText}`,
    );
    return retry;
  }

  async verifyOtp(
    phone: string,
    otp = this.config.mockOtp,
    name?: string,
  ): Promise<HttpResponse<{
    user: AuthSession["user"];
    accessToken: string;
    refreshToken: string;
    adminToken?: string;
  }>> {
    return this.http.api("/auth/verify-otp", {
      method: "POST",
      json: { phone, otp, ...(name !== undefined ? { name } : {}) },
    });
  }

  async authenticatePhone(phone: string, name?: string): Promise<AuthSession> {
    const sendRes = await this.sendOtp(phone);
    assert.equal(
      sendRes.status,
      200,
      `send-otp for ${phone} failed with ${sendRes.status}: ${sendRes.rawText}`,
    );

    return this.completeOtpLogin(phone, name);
  }

  async authenticatePhoneRespectingCooldown(phone: string, name?: string): Promise<AuthSession> {
    await this.sendOtpRespectingCooldown(phone);
    return this.completeOtpLogin(phone, name);
  }

  private async completeOtpLogin(phone: string, name?: string): Promise<AuthSession> {
    const verifyRes = await this.verifyOtp(phone, this.config.mockOtp, name);
    assert.equal(
      verifyRes.status,
      200,
      `verify-otp for ${phone} failed with ${verifyRes.status}: ${verifyRes.rawText}`,
    );
    assert.ok(verifyRes.json?.user?.id, "verify-otp response missing user.id");
    assert.ok(verifyRes.json?.accessToken, "verify-otp response missing accessToken");
    assert.ok(verifyRes.json?.refreshToken, "verify-otp response missing refreshToken");

    return {
      phone,
      user: verifyRes.json.user,
      accessToken: verifyRes.json.accessToken,
      refreshToken: verifyRes.json.refreshToken,
      adminToken: verifyRes.json.adminToken,
    };
  }

  async createUser(name = "E2E User"): Promise<AuthSession> {
    return this.authenticatePhone(this.uniquePhone("7"), name);
  }

  async getAdminSession(): Promise<AuthSession> {
    if (this.cachedAdmin) return this.cachedAdmin;
    const session = await this.authenticatePhone(this.config.adminPhone);
    assert.ok(
      session.adminToken,
      `Expected adminToken for adminPhone=${this.config.adminPhone}`,
    );
    this.cachedAdmin = session;
    return session;
  }

  async getSharedConsumer(): Promise<AuthSession> {
    if (this.cachedConsumer) return this.cachedConsumer;
    this.cachedConsumer = await this.createUser("E2E Shared Consumer");
    return this.cachedConsumer;
  }

  async getSharedSecondaryConsumer(): Promise<AuthSession> {
    if (this.cachedSecondaryConsumer) return this.cachedSecondaryConsumer;
    this.cachedSecondaryConsumer = await this.createUser("E2E Secondary Consumer");
    return this.cachedSecondaryConsumer;
  }

  async createDistrictAndPincode(prefix = "e2e"): Promise<{
    district: RunCatalog["district"];
    pincode: RunCatalog["pincode"];
  }> {
    const admin = await this.getAdminSession();
    const slug = this.uniqueSlug(`${prefix}-dist`);
    const sampleDistricts = ["Bareilly North", "Bareilly Cantt", "Rampur Road", "Nainital Highway", "Pilibhit Road"];
    const distName = `${sampleDistricts[Math.floor(Math.random() * sampleDistricts.length)]} (${slug.slice(-4)})`;
    const distRes = await this.http.api<{ district: RunCatalog["district"] }>("/catalog/districts", {
      method: "POST",
      token: admin.adminToken,
      json: { name: distName, state: "Uttar Pradesh", slug },
    });
    assert.equal(
      distRes.status,
      201,
      `Create district failed (${distRes.status}): ${distRes.rawText}`,
    );
    const district = distRes.json!.district;

    let pincode: RunCatalog["pincode"] | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = this.uniquePincode();
      const pinRes = await this.http.api<{ pincode: RunCatalog["pincode"] }>("/catalog/pincodes", {
        method: "POST",
        token: admin.adminToken,
        json: { code, districtId: district.id },
      });
      if (pinRes.status === 201 && pinRes.json?.pincode) {
        pincode = pinRes.json.pincode;
        break;
      }
      if (pinRes.status !== 409) {
        assert.equal(
          pinRes.status,
          201,
          `Create pincode failed (${pinRes.status}): ${pinRes.rawText}`,
        );
      }
    }
    assert.ok(pincode, "Failed to allocate unique 6-digit pincode after 5 attempts");
    return { district, pincode };
  }

  async createCategoryAndService(opts?: {
    prefix?: string;
    requiresLocation?: boolean;
    requiresCertificate?: boolean;
    basePrice?: number;
  }): Promise<{
    category: RunCatalog["category"];
    service: RunCatalog["service"];
  }> {
    const admin = await this.getAdminSession();
    const slug = this.uniqueSlug(`${opts?.prefix ?? "e2e"}-cat`);
    const sampleCats = [
      { name: "Garden & Terrace Care", icon: "🌿" },
      { name: "Home Security & Locks", icon: "🔒" },
      { name: "Modular Kitchen Repair", icon: "🪵" },
      { name: "Solar & Inverter Care", icon: "☀️" },
    ];
    const picked = sampleCats[Math.floor(Math.random() * sampleCats.length)] ?? sampleCats[0]!;
    const catRes = await this.http.api<{ category: RunCatalog["category"] }>("/catalog/categories", {
      method: "POST",
      token: admin.adminToken,
      json: {
        name: `${picked.name} (${slug.slice(-4)})`,
        slug,
        icon: picked.icon,
        requiresLocation: opts?.requiresLocation ?? false,
        requiresCertificate: opts?.requiresCertificate ?? false,
      },
    });
    assert.equal(
      catRes.status,
      201,
      `Create category failed (${catRes.status}): ${catRes.rawText}`,
    );
    const category = catRes.json!.category;

    const sampleSvcs = [
      "Inspection & General Service",
      "Standard Repair Service",
      "Annual Maintenance Service",
      "Express Visit Service",
    ];
    const svcLabel = sampleSvcs[Math.floor(Math.random() * sampleSvcs.length)];
    const svcRes = await this.http.api<{ service: RunCatalog["service"] }>("/catalog/services", {
      method: "POST",
      token: admin.adminToken,
      json: {
        name: `${svcLabel} (${this.uniqueSlug("s").slice(-4)})`,
        categoryId: category.id,
        description: "Verified doorstep service",
        basePrice: opts?.basePrice ?? 500,
        unit: "visit",
      },
    });
    assert.equal(
      svcRes.status,
      201,
      `Create service failed (${svcRes.status}): ${svcRes.rawText}`,
    );
    return { category, service: svcRes.json!.service };
  }

  async getRunCatalog(): Promise<RunCatalog> {
    if (this.cachedCatalog) return this.cachedCatalog;
    const { district, pincode } = await this.createDistrictAndPincode("run");
    const { category, service } = await this.createCategoryAndService({
      prefix: "run",
      basePrice: 500,
    });
    this.cachedCatalog = { district, pincode, category, service };
    return this.cachedCatalog;
  }

  async createApprovedProvider(opts?: {
    displayName?: string;
    showLocation?: boolean;
    lat?: number;
    lng?: number;
    districtId?: string;
    pincode?: string;
    serviceIds?: string[];
    price?: number;
    includeCertificate?: boolean;
  }): Promise<ApprovedProviderFixture> {
    const catalog = await this.getRunCatalog();
    const admin = await this.getAdminSession();
    const session = await this.createUser("E2E Provider");
    const districtId = opts?.districtId ?? catalog.district.id;
    const pincode = opts?.pincode ?? catalog.pincode.code;
    const serviceIds = opts?.serviceIds ?? [catalog.service.id];
    const displayName = opts?.displayName ?? `E2E Provider ${this.uniqueSlug("prov")}`;

    const fd = buildOnboardFormData({
      displayName,
      bio: "Experienced verified technician",
      addressLine: "42 Market Road, E2E Nagar",
      pincode,
      districtId,
      lat: opts?.lat ?? 28.6139,
      lng: opts?.lng ?? 77.209,
      showLocation: opts?.showLocation ?? true,
      idType: "PAN",
      idNumber: "ABCDE1234F",
      bankUpiId: "e2eprovider@upi",
      serviceIds,
      consentAccepted: true,
      includeCertificate: opts?.includeCertificate ?? false,
    });

    const onboardRes = await this.http.api<{ profile: Record<string, unknown> }>(
      "/providers/onboard",
      {
        method: "POST",
        token: session.accessToken,
        formData: fd,
      },
    );
    assert.equal(
      onboardRes.status,
      201,
      `Provider onboard failed (${onboardRes.status}): ${onboardRes.rawText}`,
    );
    const profileId = onboardRes.json?.profile?.id as string;
    assert.ok(profileId, "Onboard response missing profile.id");

    const reviewRes = await this.http.api<{ profile: Record<string, unknown> }>(
      `/admin/providers/${profileId}/review`,
      {
        method: "POST",
        token: admin.adminToken,
        json: { action: "APPROVE" },
      },
    );
    assert.equal(
      reviewRes.status,
      200,
      `Admin approve failed (${reviewRes.status}): ${reviewRes.rawText}`,
    );

    let price = catalog.service.basePrice;
    if (opts?.price !== undefined && serviceIds[0]) {
      price = opts.price;
      const pricingRes = await this.http.api("/providers/me/pricing", {
        method: "PUT",
        token: session.accessToken,
        json: {
          items: [{ serviceId: serviceIds[0], price, active: true }],
        },
      });
      assert.equal(
        pricingRes.status,
        200,
        `Pricing update failed (${pricingRes.status}): ${pricingRes.rawText}`,
      );
    }

    return {
      userId: session.user.id,
      profileId,
      phone: session.phone,
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      displayName,
      districtId,
      pincode,
      serviceId: serviceIds[0]!,
      price,
      profile: reviewRes.json!.profile,
    };
  }
}
