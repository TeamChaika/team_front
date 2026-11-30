import assert from "node:assert/strict";
import test from "node:test";
import { isTelegramShiftOverview, telegramShiftInterval, telegramShiftLatest, telegramShiftTotals } from "../src/telegramShiftModel.ts";

const mode = (count, total, discount, complete = true, expired = false) => ({
  count, total, discount, complete, expired, asOf: "2026-11-30T15:00:00+03:00", state: "",
});
const overview = {
  day: "2026-11-30", intervalMs: 15000,
  venues: [
    { source: "a", name: "А", open: mode(0, 0, 0), closed: mode(2, 800, 50) },
    { source: "b", name: "Б", open: mode(1, 300, 0), closed: mode(0, 0, 0) },
  ],
};

test("Telegram shift totals preserve known zero and aggregate both modes", () => {
  assert.equal(isTelegramShiftOverview(overview), true);
  const totals = telegramShiftTotals(overview, "all");
  assert.equal(totals.expected, 1100);
  assert.equal(totals.count, 3);
  assert.deepEqual(totals.discount, { label: "Сумма скидок", value: 50 });
  assert.equal(telegramShiftTotals(overview, "a").open?.total, 0);
});

test("incomplete or expired venues keep available open totals and unknown closed totals", () => {
  const partial = { ...overview, venues: [...overview.venues, {
    source: "c", name: "В", open: mode(0, 0, 0, false), closed: mode(null, null, null, false, true),
  }] };
  const totals = telegramShiftTotals(partial, "all");
  assert.deepEqual(totals.open, { count: 1, total: 300, discount: 0 });
  assert.equal(totals.openPartial, true);
  assert.equal(totals.closed, null);
  assert.equal(totals.expected, null);
  assert.equal(totals.count, null);
  assert.equal(totals.discount.value, 0);
  assert.equal(telegramShiftTotals(partial, "a").expected, 800);
  assert.equal(isTelegramShiftOverview({ ...overview, venues: [{ ...overview.venues[0], open: mode(0, NaN, 0) }] }), false);
});

test("confirmed cash shift closure keeps overall totals without counting carried-over orders", () => {
  const open = {
    ...mode(1, 300, 0), state: "cash_shift_closed", asOf: "2026-11-30T16:00:00+03:00",
    lastKnown: { asOf: "2026-11-30T14:00:00+03:00", count: 1, total: 300 },
  };
  const closed = { ...overview, venues: [overview.venues[1], { ...overview.venues[0], open }] };
  assert.equal(isTelegramShiftOverview(closed), true);
  const totals = telegramShiftTotals(closed, "all");
  assert.deepEqual(totals.open, { count: 1, total: 300, discount: 0 });
  assert.equal(totals.openPartial, false);
  assert.equal(totals.expected, 1100);
  assert.equal(totals.count, 3);
  assert.deepEqual(telegramShiftTotals(closed, "a").open, { count: 0, total: 0, discount: 0 });
  assert.equal(telegramShiftLatest(closed.venues), closed.venues[0].closed.asOf);

  const confirmedEmpty = { ...closed, venues: [{ ...closed.venues[1], open: { ...open, count: 0, total: 0 } }] };
  assert.equal(telegramShiftTotals(confirmedEmpty, "all").open.total, 0);
  assert.equal(telegramShiftLatest(confirmedEmpty.venues), open.asOf);
});

test("a disconnected register keeps historical amounts out of current totals and freshness", () => {
  const [first, second] = overview.venues;
  const asOf = "2026-11-30T16:00:00+03:00";
  const live = { ...first, open: mode(2, 450, 15) };
  const disconnected = { ...overview, venues: [live, { ...second, open: {
    ...second.open, state: "error", asOf, lastKnown: { asOf, count: 1, total: 300 },
  } }] };
  const totals = telegramShiftTotals(disconnected, "all");
  assert.deepEqual(totals.open, { count: 2, total: 450, discount: 15 });
  assert.equal(totals.openPartial, true);
  assert.equal(totals.expected, 1250);
  assert.equal(totals.count, 4);
  assert.equal(totals.closed.count, 2);
  assert.equal(telegramShiftTotals(disconnected, second.source).open, null);
  assert.equal(telegramShiftTotals(disconnected, second.source).openPartial, false);
  assert.equal(telegramShiftLatest(disconnected.venues), first.closed.asOf);
});

test("poll interval uses server value only when valid", () => {
  assert.equal(telegramShiftInterval(30000), 30000);
  assert.equal(telegramShiftInterval(0), 15000);
});

test("shift freshness uses the latest valid timestamp within the selected venues", () => {
  const initial = overview.venues[0];
  const observed = { ...initial, open: { ...initial.open, asOf: "2026-11-30T12:02:00Z" } };
  const expired = { ...initial, open: { ...initial.open, asOf: "2026-11-30T15:10:00+03:00", expired: true },
    closed: { ...initial.closed, asOf: "invalid" } };
  assert.equal(telegramShiftLatest([expired, observed]), observed.open.asOf);
  assert.equal(telegramShiftLatest([initial]), initial.closed.asOf);
  assert.equal(telegramShiftLatest([expired]), null);
});
