import test from "node:test";
import assert from "node:assert/strict";
import {
  folderIndex,
  folderPath,
  matchFolders,
  listParams,
  selectionFrom,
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
