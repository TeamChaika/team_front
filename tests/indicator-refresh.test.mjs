import { test } from "node:test";
import assert from "node:assert/strict";
import {
  indicatorCards,
  indicatorSharedNotice,
  updateIndicatorCard,
  startIndicatorBatchRefresh,
} from "../src/indicatorRefresh.ts";

const period = (totals, date) => ({
  start: date,
  end: date,
  date,
  partial: false,
  available: true,
  observed_at: "2026-10-19T09:00:00Z",
  totals,
});
const report = (revenue = 42, extra = {}) => ({
  status: "ready",
  source: "iiko_api",
  observed_at: "2026-10-19T09:00:00Z",
  current: period({ revenue, checks: 7, guests: null }, "2026-10-19"),
  previous: period({ revenue: 30, checks: 6, guests: null }, "2026-10-18"),
  ...extra,
});
const flush = () => new Promise((resolve) => setImmediate(resolve));
function harness(request, keys = ["revenue", "checks", "guests"]) {
  const visibility = new EventTarget();
  visibility.hidden = false;
  let snapshot = { queryKey: "scope-a", cards: {} };
  const refresh = startIndicatorBatchRefresh({
    keys,
    request,
    visibility,
    update: (key, patch) => {
      snapshot = updateIndicatorCard(snapshot, "scope-a", key, patch);
    },
    errorMessage: () => "Не удалось обновить",
  });
  return { refresh, visibility, cards: () => snapshot.cards };
}

test("one query populates all visible cards with period values and metadata", async () => {
  let calls = 0;
  const h = harness(async () => {
    calls++;
    return report();
  });
  await flush();
  assert.equal(calls, 1);
  assert.equal(h.cards().revenue.report.current.value, 42);
  assert.equal(h.cards().revenue.report.previous.value, 30);
  assert.equal(h.cards().checks.report.current.value, 7);
  assert.equal(h.cards().guests.report.current.value, null);
  assert.equal(h.cards().checks.report.current.start, "2026-10-19");
  assert.equal(h.cards().checks.report.previous.end, "2026-10-18");
  assert.equal(h.cards().checks.report.observed_at, "2026-10-19T09:00:00Z");
  h.refresh.stop();
});

test("manual and periodic refresh each make one query and retain last values", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const pending = [];
  const h = harness(() => new Promise((resolve) => pending.push(resolve)));
  assert.equal(pending.length, 1);
  pending.shift()(report(43));
  await flush();
  h.refresh.refresh();
  assert.equal(pending.length, 1);
  assert.equal(h.cards().revenue.report.current.value, 43);
  pending.shift()(report(44));
  await flush();
  t.mock.timers.tick(60_000);
  assert.equal(pending.length, 1);
  assert.equal(h.cards().revenue.report.current.value, 44);
  h.refresh.stop();
});

test("loading polls one aggregate query without concurrent duplicate", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  let calls = 0;
  const h = harness(async () => {
    calls++;
    return calls === 1 ? { status: "loading", retry_after: 2 } : report();
  });
  await flush();
  assert.equal(calls, 1);
  h.refresh.refresh();
  t.mock.timers.tick(1_999);
  await flush();
  assert.equal(calls, 1);
  t.mock.timers.tick(1);
  await flush();
  assert.equal(calls, 2);
  assert.equal(h.cards().checks.report.current.value, 7);
  h.refresh.stop();
});

test("selection change cannot expose the previous selection", () => {
  const snapshot = {
    queryKey: "scope-a",
    cards: { revenue: { report: { current: { value: 42 } } } },
  };
  for (const selection of ["restaurant-b", "period-b", "filter-b"]) {
    assert.deepEqual(indicatorCards(snapshot, selection), {});
    assert.equal(
      updateIndicatorCard(snapshot, selection, "revenue", { refreshing: true })
        .cards.revenue.report,
      undefined,
    );
  }
});

test("failed refresh keeps last values with a shared error and retry", async () => {
  let calls = 0;
  const h = harness(async () => {
    calls++;
    if (calls === 1) return report();
    if (calls === 2) throw new Error("offline");
    return report(55);
  });
  await flush();
  h.refresh.refresh();
  await flush();
  for (const key of ["revenue", "checks", "guests"]) {
    assert.equal(h.cards()[key].error, "Не удалось обновить");
    assert.equal(h.cards()[key].refreshing, false);
  }
  assert.equal(h.cards().revenue.report.current.value, 42);
  h.refresh.refresh();
  await flush();
  assert.equal(calls, 3);
  assert.equal(h.cards().revenue.report.current.value, 55);
  assert.equal(h.cards().revenue.error, undefined);
  h.refresh.stop();
});

test("stale ready response keeps values and marks every card delayed", async () => {
  const h = harness(async () =>
    report(50, { stale: true, refresh_error: "provider_unavailable" }),
  );
  await flush();
  for (const key of ["revenue", "checks", "guests"]) {
    assert.equal(h.cards()[key].report.stale, true);
    assert.match(h.cards()[key].error, /Обновление задерживается/);
    assert.doesNotMatch(h.cards()[key].error, /provider_unavailable/);
  }
  h.refresh.stop();
});

test("shared notice distinguishes stale values, failed refresh and missing data", () => {
  const keys = ["revenue", "checks"];
  const stale = {
    revenue: {
      report: report(42, {
        stale: true,
        refresh_error: "provider_unavailable",
      }),
      error: "Обновление задерживается. Показаны последние данные.",
    },
    checks: {
      report: report(42, {
        stale: true,
        refresh_error: "provider_unavailable",
      }),
      error: "Обновление задерживается. Показаны последние данные.",
    },
  };
  assert.deepEqual(indicatorSharedNotice(stale, keys), {
    text: "Обновление задерживается. Показаны последние данные.",
    sharedError: stale.revenue.error,
    error: false,
  });
  assert.equal(
    indicatorSharedNotice(
      { ...stale, checks: { ...stale.checks, error: "Только эта карточка" } },
      keys,
    )?.sharedError,
    stale.revenue.error,
  );
  const failed = Object.fromEntries(
    keys.map((key) => [key, { report: report(), error: "Сеть недоступна." }]),
  );
  assert.equal(
    indicatorSharedNotice(failed, keys)?.text,
    "Сеть недоступна. Показаны последние данные.",
  );
  const missing = Object.fromEntries(
    keys.map((key) => [key, { error: "Сеть недоступна." }]),
  );
  assert.equal(indicatorSharedNotice(missing, keys)?.text, "Сеть недоступна.");
  assert.equal(
    indicatorSharedNotice(
      { revenue: { report: report(42, { stale: true }) } },
      ["revenue"],
    )?.text,
    "Данные устарели. Ожидается обновление.",
  );
  assert.equal(
    indicatorSharedNotice({ revenue: { report: report() } }, ["revenue"]),
    null,
  );
  assert.equal(indicatorSharedNotice(stale, []), null);
  assert.equal(
    indicatorSharedNotice(
      indicatorCards({ queryKey: "old", cards: stale }, "new"),
      keys,
    ),
    null,
  );
});

test("all cards hidden makes no query, including retries and interval ticks", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let calls = 0;
  const h = harness(async () => {
    calls++;
    return report();
  }, []);
  h.refresh.refresh();
  t.mock.timers.tick(180_000);
  assert.equal(calls, 0);
  h.refresh.stop();
});

test("cleanup cancels a loading poll before its next request", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  let calls = 0;
  const h = harness(async () => {
    calls++;
    return { status: "loading", retry_after: 2 };
  });
  await flush();
  h.refresh.stop();
  t.mock.timers.tick(10_000);
  await flush();
  assert.equal(calls, 1);
});

test("hidden page pauses checks; cleanup aborts and blocks late updates", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let calls = 0,
    resolve,
    signal;
  const h = harness((requestSignal) => {
    calls++;
    signal = requestSignal;
    return new Promise((done) => {
      resolve = done;
    });
  });
  resolve(report());
  await flush();
  h.visibility.hidden = true;
  t.mock.timers.tick(120_000);
  assert.equal(calls, 1);
  h.visibility.hidden = false;
  h.visibility.dispatchEvent(new Event("visibilitychange"));
  assert.equal(calls, 2);
  h.refresh.stop();
  assert.equal(signal.aborted, true);
  resolve(report(999));
  await flush();
  assert.equal(h.cards().revenue.report.current.value, 42);
  t.mock.timers.tick(180_000);
  h.visibility.dispatchEvent(new Event("visibilitychange"));
  assert.equal(calls, 2);
});
