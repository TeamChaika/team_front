import test from "node:test";
import assert from "node:assert/strict";
import {
  folderIndex,
  folderPath,
  matchFolders,
  listParams,
  selectionFrom,
  selectedChart,
  chartParams,
  chartAmount,
  UNGROUPED,
} from "../src/chartFolders.ts";

const groups = [
  ["cold", "a", "Закуски", 1],
  ["cold-b", "b", "Закуски", 6],
  ["b", null, "Кухня 11", 6],
  ["a", null, "Кухня 2", 5],
  ["salad", "a", "Зелёные салаты", 4],
].map(([id, parent_id, name, count]) => ({ id, parent_id, name, count }));
const folders = folderIndex({ total: 18, ungrouped: 7, folders: groups });

test("recipe quantities keep tiny values and distinguish an absent norm from zero", () => {
  for (const value of ["0.0000007300", "7.3E-7", 7.3e-7])
    assert.equal(chartAmount(value), "0,00000073");
  assert.equal(chartAmount("0.35000"), "0,35");
  assert.equal(chartAmount("0.1234567890123456789"), "0,1234567890123456789");
  for (const value of ["0E-8", 0]) assert.equal(chartAmount(value), "0");
  for (const value of [null, undefined, ""])
    assert.equal(chartAmount(value), "—");
});

test("sort siblings naturally and keep identical names under their own iiko parents", () => {
  assert.deepEqual(folders.children.get(""), ["a", "b", UNGROUPED]);
  assert.deepEqual(
    folderPath(folders, "cold-b").map((x) => x.name),
    ["Кухня 11", "Закуски"],
  );
  assert.deepEqual(
    folderPath(folders, UNGROUPED).map((x) => x.count),
    [7],
  );
  assert.equal(folders.byId.get("a").count, 5);
  assert.deepEqual(folderPath(folders, "missing"), []);
});
test("selecting and replacing a chart keeps the same search, branch and page", () => {
  const id = "abcddcba-1234-1234-fedc-ab1234567890";
  const id2 = "abcddcba-1234-1234-fedc-ab1234567891";
  const page = listParams(UNGROUPED, "Борщ & сметана", 100);
  const chosen = chartParams(page, id);
  const next = chartParams(chosen, id2);
  assert.equal(selectedChart(page), "");
  assert.equal(selectedChart(chosen), id);
  assert.equal(selectedChart(next), id2);
  assert.deepEqual(selectionFrom(next), selectionFrom(page));
  assert.equal(chartParams(next, "").toString(), page.toString());
  assert.equal(
    selectedChart(new URLSearchParams({ chart: id.toUpperCase() })),
    id,
  );
  for (const invalid of ["../other", "a", id + "/1", "first", "null"])
    assert.equal(selectedChart(new URLSearchParams({ chart: invalid })), "");
});
test("folder lookup returns matches and their ancestors even for collapsed branches", () => {
  assert.deepEqual(
    matchFolders(folders, "ЗаКуСкИ"),
    new Set(["cold", "cold-b", "a", "b"]),
  );
  assert.deepEqual(matchFolders(folders, " зеленые "), new Set(["salad", "a"]));
  assert.equal(matchFolders(folders, "   "), null);
  assert.deepEqual(matchFolders(folders, "пицца"), new Set());
});
test("empty catalogue omits an empty virtual folder", () => {
  assert.equal(
    folderIndex({ total: 0, ungrouped: 0, folders: [] }).byId.size,
    0,
  );
});
test("URL round-trips branch, search and page, resets offset on navigation and rejects invalid offsets", () => {
  assert.deepEqual(selectionFrom(listParams("abc", "  сыр & соус  ", 100)), {
    folder: "abc",
    q: "сыр & соус",
    offset: 100,
  });
  assert.equal(listParams(UNGROUPED, "").toString(), "folder=ungrouped");
  assert.equal(listParams("", "").toString(), "");
  for (const bad of ["1.5", "-50", "1e2", "101000", "NaN"])
    assert.equal(selectionFrom(new URLSearchParams({ offset: bad })).offset, 0);
});
