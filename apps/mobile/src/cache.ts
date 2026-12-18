import * as SecureStore from "expo-secure-store";

interface MemEntry<T> {
  ts: number;
  ttlMs: number;
  data: T;
}

const memCache = new Map<string, MemEntry<unknown>>();
const DISTRICT_KEY = "md_district_id";
const LOCATION_KEY = "md_user_location";
const ONBOARDED_KEY = "md_onboarded_v1";

export async function hasCompletedOnboarding(): Promise<boolean> {
  try {
    return (await SecureStore.getItemAsync(ONBOARDED_KEY)) === "1";
  } catch {
    return false;
  }
}

export async function setCompletedOnboarding(): Promise<void> {
  try {
    await SecureStore.setItemAsync(ONBOARDED_KEY, "1");
  } catch {
    // ignore
  }
}

export interface SavedPinLocation {
  lat: number;
  lng: number;
  addressText: string;
}

export async function getPreferredLocation(): Promise<SavedPinLocation | null> {
  try {
    const raw = await SecureStore.getItemAsync(LOCATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedPinLocation;
    if (typeof parsed.lat === "number" && typeof parsed.lng === "number") return parsed;
    return null;
  } catch {
    return null;
  }
}

export async function setPreferredLocation(loc: SavedPinLocation | null): Promise<void> {
  try {
    if (loc) await SecureStore.setItemAsync(LOCATION_KEY, JSON.stringify(loc));
    else await SecureStore.deleteItemAsync(LOCATION_KEY);
  } catch {
    // ignore
  }
}

export function getCached<T>(key: string): T | null {
  const entry = memCache.get(key) as MemEntry<T> | undefined;
  if (!entry) return null;
  if (Date.now() - entry.ts > entry.ttlMs) {
    memCache.delete(key);
    return null;
  }
  return entry.data;
}

export function setCached<T>(key: string, data: T, ttlMs = 120_000): void {
  memCache.set(key, { ts: Date.now(), ttlMs, data });
}

export function invalidateCachePrefix(prefix: string): void {
  for (const k of memCache.keys()) {
    if (k.startsWith(prefix)) memCache.delete(k);
  }
}

export async function getPreferredDistrictId(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(DISTRICT_KEY);
  } catch {
    return null;
  }
}

export async function setPreferredDistrictId(id: string): Promise<void> {
  try {
    if (id) await SecureStore.setItemAsync(DISTRICT_KEY, id);
    else await SecureStore.deleteItemAsync(DISTRICT_KEY);
  } catch {
    // ignore
  }
}

export async function saveOfflineSnapshot<T>(key: string, data: T): Promise<void> {
  try {
    const raw = JSON.stringify(data);
    if (raw.length <= 1900) {
      await SecureStore.setItemAsync(`snap_${key}`, raw);
    }
  } catch {
    // ignore SecureStore size/availability errors
  }
}

export async function loadOfflineSnapshot<T>(key: string): Promise<T | null> {
  try {
    const raw = await SecureStore.getItemAsync(`snap_${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
