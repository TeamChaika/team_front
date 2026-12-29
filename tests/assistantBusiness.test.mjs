import test from "node:test";
import assert from "node:assert/strict";
import {
  messageContext,
  priceAssistantContext,
  sourceAllowed,
} from "../src/assistantModel.ts";
import { purchasePriceFilters } from "../src/purchasePriceReport.ts";
import { reportAccess } from "../src/dashboardRuntime.ts";

const context = {
  product: null,
  kind: "unlinked",
  recent_only: true,
  exclude_household: true,
};
const grants = {
  analyticsAssistant: true,
  purchaseAssistant: true,
  warehouseAssistant: true,
};
test("use the warehouse reference by default on primary, respect explicit network and old chats", () => {
  assert.equal(
    messageContext(context, null, "analytics", grants).kind,
    "warehouse",
  );
  assert.equal(
    messageContext(context, null, "purchases", grants).kind,
    "warehouse",
  );
  assert.equal(
    messageContext(
      { ...context, kind: "receipts", explicitReport: true },
      null,
      "purchases",
      grants,
    ).kind,
    "receipts",
  );
  assert.equal(
    messageContext(context, context, "analytics", grants).kind,
    "unlinked",
  );
  assert.equal(
    messageContext(context, null, "purchases", {
      ...grants,
      warehouseAssistant: false,
    }).kind,
    "unlinked",
  );
});
test("warehouse filter values include every selected venue and preserve explicit false", () => {
  const filters = purchasePriceFilters(
    new URLSearchParams(
      "product=abc&store=kitchen&direction=fall&threshold=10&sort=lot_asc&recent_only=false&exclude_household=false",
    ),
    true,
  );
  const selection = priceAssistantContext(
    filters,
    "department_id=a&department_id=b",
  );
  const current = messageContext(selection, null, "purchases", grants);
  assert.deepEqual(current.warehouse_departments, ["a", "b"]);
  assert.equal(current.warehouse_store, "kitchen");
  assert.equal(current.warehouse_product, "abc");
  assert.equal(current.recent_only, false);
  assert.equal(current.exclude_household, false);
  assert.equal(current.warehouse_sort, "lot_asc");
  assert.equal(current.direction, "fall");
  assert.equal(current.threshold, 10);
  assert.ok(!("explicitReport" in current));
  const network = priceAssistantContext(
    purchasePriceFilters(
      new URLSearchParams("kind=receipts&store=kitchen"),
      true,
    ),
    "department_id=a",
  );
  assert.equal(network.kind, "receipts");
  assert.ok(!("warehouse_store" in network));
  assert.ok(!("warehouse_departments" in network));
});

test("assistant sources and permissions are limited to actual report sections", () => {
  for (const [path, section] of [
    ["/profit-loss", "profit-loss"],
    ["/transfers", "transfers"],
    ["/shift-now", "sales"],
    ["/purchase-prices?kind=warehouse", "purchase-prices"],
    ["/indicators", "indicators"],
  ]) {
    assert.equal(
      sourceAllowed(
        { kind: "link", label: "Отчёт", href: path },
        [section],
        false,
      ),
      true,
    );
    assert.equal(
      sourceAllowed({ kind: "link", label: "Отчёт", href: path }, [], false),
      false,
    );
  }
  assert.equal(reportAccess(false, {}, ["transfers"]).analyticsAssistant, true);
  assert.equal(reportAccess(true, {}, ["transfers"]).analyticsAssistant, false);
});
