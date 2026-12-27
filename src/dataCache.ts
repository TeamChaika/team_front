const MAX_ENTRIES = 80;
export const DATA_CACHE_FRESH_MS = 20_000;
export const DATA_CACHE_MAX_AGE_MS = 180_000;

type CacheEntry = {
  value: unknown;
  storedAt: number;
};

const entries = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

export function reportCacheKey(scope: string | null, path: string | null, version?: string) {
  // Keep mutable ledgers, customer details and permissions out of the report cache.
  if (!scope || !path || !/^\/(overview|sales|charts|purchase-prices|balances)(?:[/?]|$)/.test(path))
    return null;
  return JSON.stringify([scope, version, path]);
}

export function getCachedData<T>(
  key: string,
  now = Date.now(),
  maxAgeMs = DATA_CACHE_MAX_AGE_MS,
): { value: T; fresh: boolean } | null {
  const entry = entries.get(key);
  if (!entry) return null;
  const age = now - entry.storedAt;
  if (age > maxAgeMs) {
    entries.delete(key);
    return null;
  }
  entries.delete(key);
  entries.set(key, entry);
  return {
    value: entry.value as T,
    fresh: age <= DATA_CACHE_FRESH_MS,
  };
}

export function setCachedData<T>(key: string, value: T, now = Date.now()): void {
  entries.delete(key);
  entries.set(key, { value, storedAt: now });
  while (entries.size > MAX_ENTRIES) {
    const oldest = entries.keys().next().value;
    if (oldest === undefined) break;
    entries.delete(oldest);
  }
}

export function clearDataCache(): void {
  entries.clear();
  inflight.clear();
}

export function deduplicatedDataFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  force = false,
): Promise<T> {
  if (!force) {
    const existing = inflight.get(key);
    if (existing) return existing as Promise<T>;
  }
  const request = fetcher().then(
    (result) => {
      // Logging out, changing access or forcing a reload supersedes this read.
      if (inflight.get(key) === tracked) setCachedData(key, result);
      return result;
    },
  );
  const tracked = request.finally(() => {
    if (inflight.get(key) === tracked) inflight.delete(key);
  });
  inflight.set(key, tracked);
  return tracked;
}
