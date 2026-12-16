import { createApiClient } from "@mydistrict/api-client";

const baseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
export const API_FILES = baseUrl.replace(/\/api\/v1\/?$/, "");
const ACCESS_KEY = "md_token";
const REFRESH_KEY = "md_refresh_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ACCESS_KEY);
}

export function saveAuthTokens(accessToken: string, refreshToken?: string | null) {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACCESS_KEY, accessToken);
  if (refreshToken) {
    localStorage.setItem(REFRESH_KEY, refreshToken);
  }
  window.dispatchEvent(new Event("md-auth-change"));
}

export function clearAuthTokens() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  window.dispatchEvent(new Event("md-auth-change"));
}

let defaultClient: ReturnType<typeof createApiClient> | null = null;

export function api(token?: string | null) {
  if (token) {
    return createApiClient({
      baseUrl,
      getToken: () => token,
    });
  }
  if (!defaultClient) {
    defaultClient = createApiClient({
      baseUrl,
      getToken: () => getStoredToken(),
      onUnauthorized: async () => {
        if (typeof window === "undefined") return null;
        const rt = localStorage.getItem(REFRESH_KEY);
        if (!rt) {
          clearAuthTokens();
          return null;
        }
        try {
          const res = await fetch(`${baseUrl}/auth/refresh`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken: rt }),
          });
          if (!res.ok) {
            clearAuthTokens();
            return null;
          }
          const data = (await res.json()) as { accessToken?: string; refreshToken?: string };
          if (!data.accessToken) {
            clearAuthTokens();
            return null;
          }
          saveAuthTokens(data.accessToken, data.refreshToken);
          return data.accessToken;
        } catch {
          return null;
        }
      },
    });
  }
  return defaultClient;
}
