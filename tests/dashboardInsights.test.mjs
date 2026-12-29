import { test } from "node:test";
import assert from "node:assert/strict";
import { planDisplay, plansPath, comparisonQuery, pendingLinks } from "../src/overviewModel.ts";
import { messageContext, sourceAllowed } from "../src/assistantModel.ts";

const targets = {
  revenue_target: "125000", food_cost_pct_target: null, avg_check_target: null,
  department_count: 3, planned_departments: 1,
  elapsed_days: 10, days_in_month: 31, loaded_days: 8,
  actual_revenue: "42500", revenue_pct: "34", forecast_revenue: "164687.50",
};

test("no observed sales cannot display as zero progress or a forecast", () => {
  const missing = planDisplay({
    ...targets, loaded_days: 0, actual_revenue: null, revenue_pct: null,
  });
  assert.equal(missing.revenuePct, null);
  assert.equal(missing.forecast, null);
  assert.equal(missing.partialDays, true);
  assert.equal(missing.actualRevenue, null);
  const observed = planDisplay({
    ...targets, actual_revenue: "0", revenue_pct: "0", forecast_revenue: "0",
  });
  assert.equal(observed.actualRevenue, "0");
  assert.equal(observed.revenuePct, 0);
});

test("plan coverage distinguishes missing targets, partial days and mixed departments", () => {
  const partial = planDisplay(targets);
  assert.equal(partial.partialDays, true);
  assert.equal(partial.partialTargets, true);
  assert.equal(partial.revenuePct, 34);
  const complete = planDisplay({ ...targets, loaded_days: 10, planned_departments: 3 });
  assert.equal(complete.partialDays, false);
  assert.equal(complete.partialTargets, false);
  const absent = planDisplay({ ...targets, revenue_target: null, planned_departments: 0 });
  assert.equal(absent.hasTarget, false);
  assert.equal(absent.revenuePct, null);
  assert.equal(absent.partialTargets, false);
  assert.equal(planDisplay({ ...targets, revenue_target: null, avg_check_target: "800" }).hasTarget, true);
});

test("plan loads keep venue scope and suppress invalid months", () => {
  assert.equal(plansPath(""), null);
  assert.equal(plansPath("2026-13"), null);
  assert.equal(plansPath("2026-12", "department_id=a&department_id=b&include_archived=true"),
    "/plans?department_id=a&department_id=b&include_archived=true&month=2026-12");
});

test("YoY is passed to the summary and trend only on the primary dashboard", () => {
  const q = "department_id=a&department_id=b&start=2026-01-01&end=2026-01-31";
  assert.equal(comparisonQuery(q, "yoy", false), q + "&compare=yoy");
  assert.equal(comparisonQuery(q + "&view=trend", "yoy", false), q + "&view=trend&compare=yoy");
  assert.equal(comparisonQuery(q, "yoy", true), q);
  assert.equal(comparisonQuery(q, "none", false), q);
});

test("unavailable document kinds never appear as pending or supply the link", () => {
  const counts = { available: true, transfers_available: false, transfers: 2, writeoffs_available: true, writeoffs: 4 };
  assert.deepEqual(pendingLinks(counts), [{ path: "/writeoffs", count: 4 }]);
  assert.deepEqual(pendingLinks({ ...counts, available: false }), []);
  assert.deepEqual(pendingLinks({ ...counts, writeoffs: 0 }), []);
});

const context = { kind: "receipts", product: null, recent_only: true, recent_period: "month", exclude_household: true };
const full = { analyticsAssistant: true, purchaseAssistant: true };
test("assistant keeps existing conversation context and the monthly purchase filters", () => {
  const chat = messageContext(context, null, "analytics", full);
  assert.deepEqual(chat, { ...context, mode: "analytics" });
  assert.deepEqual(messageContext(context, null, "analytics", { ...full, analyticsAssistant: false }), context);
  const product = { product_id: "one", unit_id: "unit", linked: false };
  assert.deepEqual(messageContext({ ...context, product }, null, "analytics", full),
    { ...context, product, mode: "purchases" });
  assert.deepEqual(messageContext(chat, context, "analytics", full), context);
  assert.equal(messageContext(context, null, "purchases", { ...full, purchaseAssistant: false }).mode, "analytics");
});

test("assistant links follow section and menu access", () => {
  const link = (href) => ({ kind: "link", href, label: "Источник" });
  assert.equal(sourceAllowed(link("/menu-engineering"), ["sales"], false), false);
  assert.equal(sourceAllowed(link("/menu-engineering"), ["sales"], true), true);
  assert.equal(sourceAllowed(link("/balances"), ["sales"], true), false);
  assert.equal(sourceAllowed(link("/"), ["overview"], false), true);
  assert.equal(sourceAllowed(link("//other.example"), ["overview"], true), false);
});
