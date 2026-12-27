import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clearDataCache,
  DATA_CACHE_FRESH_MS,
  DATA_CACHE_MAX_AGE_MS,
  deduplicatedDataFetch,
  getCachedData,
  setCachedData,
} from "../src/dataCache.ts";

test("dataCache returns fresh/stale entries and expires after maxAge", () => {
  clearDataCache();
  setCachedData("/overview?start=2026-10-01", { ok: 1 }, 1_000);
  assert.deepEqual(getCachedData("/overview?start=2026-10-01", 1_000 + 5_000), {
    value: { ok: 1 },
    fresh: true,
  });
  assert.deepEqual(
    getCachedData("/overview?start=2026-10-01", 1_000 + DATA_CACHE_FRESH_MS + 1),
    {
      value: { ok: 1 },
      fresh: false,
    },
  );
  assert.equal(
    getCachedData(
      "/overview?start=2026-10-01",
      1_000 + DATA_CACHE_MAX_AGE_MS + 1,
    ),
    null,
  );
});

test("deduplicatedDataFetch coalesces concurrent requests and force bypasses inflight", async () => {
  clearDataCache();
  let calls = 0;
  const fetcher = async () => {
    calls += 1;
    await new Promise((resolve) => setTimeout(resolve, 10));
    return { call: calls };
  };
  const [a, b] = await Promise.all([
    deduplicatedDataFetch("/sales/daily", fetcher),
    deduplicatedDataFetch("/sales/daily", fetcher),
  ]);
  assert.equal(calls, 1);
  assert.deepEqual(a, { call: 1 });
  assert.deepEqual(b, { call: 1 });
  const forced = await deduplicatedDataFetch("/sales/daily", fetcher, true);
  assert.equal(calls, 2);
  assert.deepEqual(forced, { call: 2 });
  clearDataCache();
  assert.equal(getCachedData("/sales/daily"), null);
});
