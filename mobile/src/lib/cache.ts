/**
 * AsyncStorage-backed API cache with TTL.
 *
 * Offline-first strategy: every GET response is cached keyed by the request
 * URL (method + path + query). On the next request, the cached value is
 * returned immediately (even when offline), then a background refresh
 * attempts to fetch fresh data from the server.
 *
 * Keys are namespaced as `offline.cache:<method>:<url>`.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

const PREFIX = "offline.cache:";
const DEFAULT_TTL_MS = 5 * 60 * 1000; // 5 minutes

interface CacheEntry<T> {
  data: T;
  expiry: number; // epoch ms
}

function keyFor(method: string, url: string): string {
  return `${PREFIX}${method.toUpperCase()}:${url}`;
}

export async function cacheGet<T>(method: string, url: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(method, url));
    if (!raw) return null;
    const entry: CacheEntry<T> = JSON.parse(raw);
    if (Date.now() > entry.expiry) {
      await AsyncStorage.removeItem(keyFor(method, url));
      return null;
    }
    return entry.data;
  } catch {
    return null;
  }
}

export async function cacheSet<T>(
  method: string,
  url: string,
  data: T,
  ttlMs: number = DEFAULT_TTL_MS,
): Promise<void> {
  try {
    const entry: CacheEntry<T> = { data, expiry: Date.now() + ttlMs };
    await AsyncStorage.setItem(keyFor(method, url), JSON.stringify(entry));
  } catch {
    /* storage full or unavailable — cache is a best-effort optimization */
  }
}

export async function cacheInvalidate(method: string, url: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(keyFor(method, url));
  } catch {
    /* ignore */
  }
}

export async function cacheInvalidatePattern(method: string, pathPrefix: string): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const target = `${PREFIX}${method.toUpperCase()}:${pathPrefix}`;
    const toRemove = keys.filter((k) => k.startsWith(target));
    if (toRemove.length > 0) {
      await AsyncStorage.multiRemove(toRemove);
    }
  } catch {
    /* ignore */
  }
}

export async function cacheClear(): Promise<void> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const toRemove = keys.filter((k) => k.startsWith(PREFIX));
    if (toRemove.length > 0) {
      await AsyncStorage.multiRemove(toRemove);
    }
  } catch {
    /* ignore */
  }
}
