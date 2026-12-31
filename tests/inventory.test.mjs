import assert from "node:assert/strict";
import test from "node:test";
import {
  combined,
  expense,
  inventoryContext,
  products,
  rate,
  timeline,
} from "../src/inventoryModel.ts";
import { messageContext, sourceAllowed } from "../src/assistantModel.ts";

test("inventory turnover uses individual warehouses once, no incomplete ratios", () => {
  const groups = [{ stores: ["a", "b"] }, { stores: ["a"] }];
  const a = { sale: 500, write: 100 };
  assert.equal(expense(groups, { a }), null);
  assert.equal(expense(groups, { a, b: { sale: null, write: 100 } }), null);
  assert.deepEqual(expense(groups, { a, b: { sale: 400, write: 0 } }), {
    total: 1000,
    sale: 900,
    write: 100,
  });
  assert.equal(rate(10, 0), "—");
  assert.match(rate(100, 1000), /^10,00/);
  const t = {
    dv: 500,
    sv: 0,
    loss: 500,
    matched: 0,
    residual: 0,
    products: 1,
    regular: 0,
    remaining: 0,
    repeated: 0,
  };
  assert.equal(combined([t, { ...t, loss: 0, sv: 500, dv: 0 }]).loss, 500);
});
test("top, regular, consecutive and excess filter per group without changing the order", () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({
    name: "Зелёный чай",
    code: String(i),
    count: i,
    streak: i === 3 ? 3 : 1,
    loss: 30 - i,
    q: 1,
    v: 30 - i,
  }));
  const g = {
    items: [
      ...rows,
      {
        name: "другое",
        code: "33",
        loss: 0,
        q: -1,
        v: -100,
        count: 0,
        streak: 0,
      },
    ],
  };
  assert.equal(products(g, "top", "").length, 20);
  assert.equal(products(g, "regular", "зеленый").length, 22);
  assert.equal(products(g, "streak", "")[0].code, "3");
  assert.equal(products(g, "excess", "")[0].code, "33");
  assert.equal(g.items[0].code, "0");
  const m = {
    month: "2026-03",
    dv: 100,
    sv: 700,
    regular: 0,
    lack: 1,
    documents: [["2026-03-01", "1", "Бар"]],
  };
  const months = timeline([
    { months: [m] },
    { months: [m, { ...m, month: "2026-04", documents: [] }] },
  ]);
  assert.equal(months[0].dv, 200);
  assert.equal(months[0].documents.length, 2);
  assert.equal(months[1].documents.length, 0);
});
test("assistant keeps inventory dates, warehouse, venue and product, never auto-selects purchases", () => {
  const w = {
    departments: [],
    includeArchived: false,
    meta: {
      today: "2026-12-31",
      departments: [{ id: "x" }, { id: "archive", archived: true }],
    },
  };
  const p = new URLSearchParams({
    side: "Бар",
    store_id: "s",
    start: "2026-07-01",
  });
  const ctx = messageContext(inventoryContext(w, p, "a"), null, "analytics", {
    analyticsAssistant: true,
    purchaseAssistant: true,
    warehouseAssistant: true,
  });
  assert.deepEqual(ctx.inventory, {
    start: "2026-07-01",
    end: "2026-12-31",
    side: "Бар",
  });
  assert.equal(ctx.warehouse_product, "a");
  assert.deepEqual(ctx.warehouse_departments, ["x"]);
  assert.equal(ctx.warehouse_store, "s");
  assert.equal(ctx.kind, "unlinked");
  assert.equal(
    sourceAllowed(
      { kind: "link", href: "/inventories?start=2026-01-01" },
      ["sales"],
      false,
    ),
    false,
  );
});
