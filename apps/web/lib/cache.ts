const CACHE_PREFIX = "md_cache:";
const DISTRICT_KEY = "md_district_id";

interface CacheEntry<T> {
  ts: number;
  ttlMs: number;
  data: T;
}

export function getCached<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (!parsed || typeof parsed.ts !== "number" || Date.now() - parsed.ts > parsed.ttlMs) {
      localStorage.removeItem(`${CACHE_PREFIX}${key}`);
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function setCached<T>(key: string, data: T, ttlMs = 120_000): void {
  if (typeof window === "undefined") return;
  try {
    const entry: CacheEntry<T> = { ts: Date.now(), ttlMs, data };
    localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(entry));
  } catch {
    // ignore storage quota errors
  }
}

export function invalidateCachePrefix(prefix: string): void {
  if (typeof window === "undefined") return;
  try {
    const full = `${CACHE_PREFIX}${prefix}`;
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith(full)) {
        localStorage.removeItem(k);
      }
    }
  } catch {
    // ignore
  }
}

export function getPreferredDistrictId(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(DISTRICT_KEY);
}

export function setPreferredDistrictId(id: string): void {
  if (typeof window === "undefined") return;
  if (id) {
    localStorage.setItem(DISTRICT_KEY, id);
    document.cookie = `md_district=${encodeURIComponent(id)}; path=/; max-age=2592000; SameSite=Lax`;
  } else {
    localStorage.removeItem(DISTRICT_KEY);
    document.cookie = "md_district=; path=/; max-age=0";
  }
}
