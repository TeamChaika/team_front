import { test } from "node:test";
import assert from "node:assert/strict";
import { filterMenuRows } from "../src/menuEngineeringModel.ts";

const sample = [
  {
    dish_id: "1",
    dish_name: "Стейк Рибай",
    quantity: "10",
    revenue: "10000",
    cost: "3000",
    gross_profit: "7000",
    avg_price: "1000",
    unit_profit: "700",
    margin_pct: "70",
    markup_pct: "233",
    revenue_share_pct: "60",
    popularity_pct: "50",
    days_sold: 7,
    abc_revenue: "A",
    abc_profit: "A",
    xyz: "X",
    cv_pct: "8",
    quadrant: "star",
  },
  {
    dish_id: "2",
    dish_name: "Крем-брюле",
    quantity: "2",
    revenue: "800",
    cost: "500",
    gross_profit: "300",
    avg_price: "400",
    unit_profit: "150",
    margin_pct: "37.5",
    markup_pct: "60",
    revenue_share_pct: "5",
    popularity_pct: "10",
    days_sold: 2,
    abc_revenue: "C",
    abc_profit: "C",
    xyz: "Z",
    cv_pct: "45",
    quadrant: "dog",
  },
];

test("filterMenuRows filters by quadrant, ABC, XYZ and Russian search", () => {
  assert.equal(filterMenuRows(sample, "star", "all", "all", "").length, 1);
  assert.equal(filterMenuRows(sample, "all", "C", "Z", "").length, 1);
  assert.equal(filterMenuRows(sample, "all", "all", "all", "рибай").length, 1);
  assert.equal(filterMenuRows(sample, "puzzle", "all", "all", "").length, 0);
});
