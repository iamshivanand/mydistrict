import * as SecureStore from "expo-secure-store";
import { NativeModules, TurboModuleRegistry } from "react-native";
import { createApiClient } from "@mydistrict/api-client";

const TOKEN_KEY = "md_access_token";
const REFRESH_KEY = "md_refresh_token";

function resolveApiUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  const turboSourceCode = TurboModuleRegistry.get<{ getConstants?: () => { scriptURL?: string } }>("SourceCode");
  const scriptURL: string | undefined =
    turboSourceCode?.getConstants?.()?.scriptURL ??
    NativeModules?.SourceCode?.scriptURL ??
    NativeModules?.ExponentConstants?.experienceUrl;
  const match = scriptURL?.match(/^(?:https?|exp):\/\/([^/:]+)/i);
  const host = match?.[1];
  if (host && host !== "localhost" && host !== "127.0.0.1") {
    return `http://${host}:4000/api/v1`;
  }
  return "http://10.0.2.2:4000/api/v1";
}

export const API_URL = resolveApiUrl();
export const API_FILES = API_URL.replace(/\/api\/v1\/?$/, "");
export const WEB_BASE_URL = process.env.EXPO_PUBLIC_WEB_URL || API_FILES.replace(":4000", ":3000");

let cachedToken: string | null = null;
let cachedRefreshToken: string | null = null;

export async function loadStoredToken(): Promise<string | null> {
  try {
    cachedToken = await SecureStore.getItemAsync(TOKEN_KEY);
    cachedRefreshToken = await SecureStore.getItemAsync(REFRESH_KEY);
    return cachedToken;
  } catch {
    return null;
  }
}

export async function saveToken(token: string | null, refreshToken?: string | null): Promise<void> {
  cachedToken = token;
  if (refreshToken !== undefined) {
    cachedRefreshToken = refreshToken;
  } else if (token === null) {
    cachedRefreshToken = null;
  }
  try {
    if (token) {
      await SecureStore.setItemAsync(TOKEN_KEY, token);
    } else {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
    }
    if (refreshToken) {
      await SecureStore.setItemAsync(REFRESH_KEY, refreshToken);
    } else if (token === null) {
      await SecureStore.deleteItemAsync(REFRESH_KEY);
    }
  } catch {
    // Ignore secure store failures on unsupported environments
  }
}

export function getTokenSync(): string | null {
  return cachedToken;
}

export const api = createApiClient({
  baseUrl: API_URL,
  getToken: () => cachedToken,
  onUnauthorized: async () => {
    if (!cachedRefreshToken) {
      await saveToken(null);
      return null;
    }
    try {
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: cachedRefreshToken }),
      });
      if (!res.ok) {
        await saveToken(null);
        return null;
      }
      const data = (await res.json()) as { accessToken?: string; refreshToken?: string };
      if (!data.accessToken) {
        await saveToken(null);
        return null;
      }
      await saveToken(data.accessToken, data.refreshToken);
      return data.accessToken;
    } catch {
      return null;
    }
  },
});

export interface District {
  id: string;
  name: string;
}

export interface ProviderServiceItem {
  serviceId: string;
  price: number;
  durationMin?: number;
  subServices?: Array<{ name: string; price: number }>;
  service: {
    id: string;
    name: string;
    category?: { id: string; name: string; slug?: string; uiConfig?: Record<string, unknown> | null };
  };
}

export interface SkillCredential {
  id: string;
  type: string;
  title: string;
  issuer?: string | null;
  year?: number | null;
  description?: string | null;
  documentUrl?: string | null;
  status?: string;
}

export interface ProviderSummary {
  id: string;
  userId: string;
  displayName: string;
  bio?: string | null;
  avgRating: number;
  totalReviews: number;
  showLocation: boolean;
  lat?: number | null;
  lng?: number | null;
  skillCardNumber?: string | null;
  skillTier?: string;
  skillHeadline?: string | null;
  experienceYears?: number;
  reliabilityScore?: number;
  completedJobsCount?: number;
  nextAvailableLabel?: string;
  comboDiscountEnabled?: boolean;
  comboDiscountPct?: number;
  isEmergencyReady?: boolean;
  pincodeCode?: string | null;
  credentials?: SkillCredential[];
  district?: District;
  services: ProviderServiceItem[];
}

export interface ReviewItem {
  rating: number;
  comment?: string | null;
  photoUrls?: string[];
  providerReply?: string | null;
}

export interface BookingItem {
  id: string;
  status: string;
  paymentStatus: string;
  paymentMode: "ONLINE" | "OFFLINE";
  priceQuoted: number;
  scheduledAt: string;
  addressText: string;
  landmark?: string | null;
  providerCheckedInAt?: string | null;
  tokenAmount?: number;
  acceptDeadlineAt?: string | null;
  reassignedCount?: number;
  serviceDetails?: Record<string, unknown> | null;
  issuePhotoUrls?: string[];
  completionPhotoUrls?: string[];
  completionProof?: Record<string, unknown> | null;
  quoteItems?: Array<{ label: string; qty: number; unitPrice: number }> | null;
  service: {
    name: string;
    category?: { slug?: string; name?: string; uiConfig?: Record<string, unknown> | null } | null;
  };
}
