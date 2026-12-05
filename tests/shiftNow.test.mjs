import assert from "node:assert/strict";
import { test } from "node:test";
import { allShiftOrders, canViewShiftNow, groupShiftOrders, searchShiftOrder, shiftLastKnown, shiftNeedsWaitingPoll, shiftSnapshot, shiftTotals, visibleShiftDiscount } from "../src/shiftNowModel.ts";

const venue = { source: "sample-pos", id: "sample", name: "Учебная точка" };
const sample = {
  venues: [venue], intervalMs: 15000,
  snapshots: [{ source: venue.source, asOf: "2026-11-30T11:00:00+03:00", complete: true,
    orders: [{ id: "a", number: 15, table: "2", hall: "Основной", waiter: "Ирина", total: 450, discount: 30, openedAt: "2026-11-30T10:00:00+03:00" }] }],
  sources: { [venue.source]: { state: "ready" } },
  closedDay: { day: "2026-11-30", sources: { [venue.source]: { state: "ready" } },
    snapshots: [{ source: venue.source, day: "2026-11-30", asOf: "2026-11-30T10:50:00+03:00", complete: true,
      orders: [
        { id: "a", number: 15, table: "2", total: 450, closedAt: "2026-11-30T10:30:00+03:00" },
        { id: "b", number: 16, table: "3", total: 200, discount: 10, closedAt: "2026-11-30T10:40:00+03:00" },
      ] }] },
};

test("cold waiting sources need another read even with historical last known values", () => {
  const waiting = {
    ...sample,
    snapshots: [],
    sources: { [venue.source]: {
      state: "waiting", lastKnown: { asOf: sample.snapshots[0].asOf, count: 1, total: 450 },
    } },
    closedDay: { ...sample.closedDay, snapshots: [], sources: { [venue.source]: { state: "waiting" } } },
  };
  assert.equal(shiftNeedsWaitingPoll(waiting), true);
  assert.deepEqual(shiftLastKnown(waiting.sources[venue.source], false), waiting.sources[venue.source].lastKnown);
  assert.equal(shiftTotals(waiting, [venue.source]).open, null);
  assert.equal(shiftNeedsWaitingPoll(sample), false);
  assert.equal(shiftNeedsWaitingPoll({ ...waiting, sources: { [venue.source]: { state: "error" } }, closedDay: null }), false);
  assert.equal(shiftNeedsWaitingPoll({ ...waiting, sources: { [venue.source]: { state: "cash_shift_closed" } }, closedDay: null }), false);
});

test("newer complete snapshot wins duplicate order identity", () => {
  const orders = allShiftOrders(sample);
  assert.equal(orders.length, 2);
  assert.equal(orders.filter((order) => order.id === "a").length, 1);
  assert.equal(orders.find((order) => order.id === "a")?.mode, "open");
});

test("closed snapshot wins a duplicate when source timestamps tie", () => {
  const tie = { ...sample, closedDay: { ...sample.closedDay,
    snapshots: [{ ...sample.closedDay.snapshots[0], asOf: sample.snapshots[0].asOf }] } };
  const orders = allShiftOrders(tie);
  assert.equal(orders.filter((order) => order.id === "a").length, 1);
  assert.equal(orders.find((order) => order.id === "a")?.mode, "closed");
});

test("grouping and search keep table and receipt number meanings", () => {
  const orders = allShiftOrders(sample);
  assert.deepEqual(groupShiftOrders(orders, "table").map((group) => group.name), ["Стол 2", "Стол 3"]);
  assert.equal(orders.filter((order) => searchShiftOrder(order, "стол 2")).length, 1);
  assert.equal(orders.filter((order) => searchShiftOrder(order, "заказ 16")).length, 1);
  assert.equal(groupShiftOrders(orders, "waiter").at(-1)?.name, "Официант не указан");
});

test("rollover and expiry discard the prior closed day", () => {
  const next = { ...sample, closedDay: { ...sample.closedDay, day: "2026-12-01" } };
  assert.equal(shiftSnapshot(next, venue.source, "closed"), undefined);
  assert.equal(allShiftOrders(next).filter((order) => order.mode === "closed").length, 0);
  assert.equal(shiftTotals(next, [venue.source]).closed, null);
  const expired = { ...sample, sources: { [venue.source]: { expired: true } } };
  assert.equal(shiftSnapshot(expired, venue.source, "open"), undefined);
});

test("incomplete snapshots never produce authoritative totals", () => {
  const partial = { ...sample, snapshots: [{ ...sample.snapshots[0], complete: false }] };
  assert.equal(shiftTotals(partial, [venue.source]).open, null);
});

test("confirmed cash shift closure cannot show earlier orders as open", () => {
  const closed = { ...sample, sources: { [venue.source]: {
    state: "cash_shift_closed", lastKnown: { asOf: sample.snapshots[0].asOf, count: 1, total: 450 },
  } } };
  assert.equal(shiftSnapshot(closed, venue.source, "open"), undefined);
  assert.deepEqual(shiftTotals(closed, [venue.source]).open, { count: 0, total: 0, discount: 0 });
  assert.equal(shiftTotals(closed, [venue.source]).openPartial, false);
  assert.equal(shiftTotals(closed, [venue.source]).closed.total, 650);
  assert.deepEqual(allShiftOrders(closed).map((order) => order.mode), ["closed", "closed"]);

  const confirmedEmpty = { ...closed, snapshots: [{ ...sample.snapshots[0], orders: [] }] };
  assert.deepEqual(shiftTotals(confirmedEmpty, [venue.source]).open, { count: 0, total: 0, discount: 0 });
});

test("last known open data is shown for a missing or disconnected source, except a closed shift", () => {
  const lastKnown = { asOf: sample.snapshots[0].asOf, count: 1, total: 450 };
  const source = { state: "error", lastKnown };
  assert.deepEqual(shiftLastKnown(source, false), lastKnown);
  assert.deepEqual(shiftLastKnown(source, true), lastKnown);
  assert.equal(shiftLastKnown({ state: "ok", lastKnown }, true), undefined);
  assert.equal(shiftLastKnown({ state: "cash_shift_closed", lastKnown }, false), undefined);
  assert.equal(shiftLastKnown({ ...source, lastKnown: { ...lastKnown, asOf: "invalid" } }, false), undefined);
});

test("disconnected open orders retained by the server do not enter current totals or hide closed orders", () => {
  const offline = { ...sample, sources: { [venue.source]: {
    state: "error", lastKnown: { asOf: sample.snapshots[0].asOf, count: 1, total: 450 },
  } } };
  assert.equal(shiftTotals(offline, [venue.source]).open, null);
  assert.equal(shiftTotals(offline, [venue.source]).openPartial, false);
  assert.equal(shiftTotals(offline, [venue.source]).closed.total, 650);

  const live = { source: "live-pos", id: "live", name: "Открытая точка" };
  const mixed = { ...offline, venues: [venue, live],
    snapshots: [...offline.snapshots, { ...sample.snapshots[0], source: live.source,
      orders: [{ id: "c", total: 237, discount: 0 }] }],
    closedDay: { ...sample.closedDay, snapshots: [...sample.closedDay.snapshots,
      { ...sample.closedDay.snapshots[0], source: live.source, orders: [] }] },
  };
  const totals = shiftTotals(mixed, [venue.source, live.source]);
  assert.deepEqual(totals.open, { count: 1, total: 237, discount: 0 });
  assert.equal(totals.openPartial, true);
  assert.equal(totals.closed.count, 2);
});

test("missing optional discount stays unknown while reported zero stays zero", () => {
  const unknown = { ...sample, snapshots: [{ ...sample.snapshots[0],
    orders: [{ ...sample.snapshots[0].orders[0], discount: undefined }] }] };
  assert.equal(shiftTotals(unknown, [venue.source]).open.discount, null);
  const zero = { ...unknown, snapshots: [{ ...unknown.snapshots[0], discountTotal: 0 }] };
  assert.equal(shiftTotals(zero, [venue.source]).open.discount, 0);
  assert.deepEqual(visibleShiftDiscount(shiftTotals(unknown, [venue.source])),
    { label: "Скидки по закрытым", value: 10 });
  assert.deepEqual(visibleShiftDiscount(shiftTotals(zero, [venue.source])),
    { label: "Сумма скидок", value: 10 });
});

test("missing order total cannot understate revenue while count remains known", () => {
  const unknown = { ...sample, snapshots: [{ ...sample.snapshots[0],
    orders: [{ ...sample.snapshots[0].orders[0], total: null }] }] };
  assert.equal(shiftTotals(unknown, [venue.source]).open.count, 1);
  assert.equal(shiftTotals(unknown, [venue.source]).open.total, null);
  const zero = { ...unknown, snapshots: [{ ...unknown.snapshots[0],
    orders: [{ ...unknown.snapshots[0].orders[0], total: 0 }] }] };
  assert.equal(shiftTotals(zero, [venue.source]).open.total, 0);
});

test("navigation requires primary sales access and server capability", () => {
  assert.equal(canViewShiftNow(false, true, ["sales"]), true);
  assert.equal(canViewShiftNow(true, true, ["sales"]), false);
  assert.equal(canViewShiftNow(false, false, ["sales"]), false);
  assert.equal(canViewShiftNow(false, undefined, ["sales"]), false);
  assert.equal(canViewShiftNow(false, true, ["overview"]), false);
});
