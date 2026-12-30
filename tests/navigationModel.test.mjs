import { test } from "node:test";
import assert from "node:assert/strict";
import {
  groupSections,
  readCollapsedNavGroups,
  writeCollapsedNavGroups,
} from "../src/navigationModel.ts";

test("groupSections organizes sections by domain and omits empty groups", () => {
  const groups = groupSections([
    { path: "/", title: "Обзор" },
    { path: "/sales", title: "Продажи" },
    { path: "/deposits", title: "Депозиты" },
    { path: "/management", title: "Управление" },
  ]);
  assert.deepEqual(
    groups.map((g) => ({
      id: g.id,
      paths: g.items.map((item) => item.path),
    })),
    [
      { id: "analytics", paths: ["/", "/sales"] },
      { id: "finance", paths: ["/deposits"] },
      { id: "system", paths: ["/management"] },
    ],
  );
});

test("groupSections preserves unknown routes under system group", () => {
  const groups = groupSections([{ path: "/custom", title: "Доп." }]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].items[0].path, "/custom");
});

test("collapsed nav groups default to system collapsed and persist changes", () => {
  const store = new Map();
  const storage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  };
  assert.deepEqual(readCollapsedNavGroups(storage), { system: true });
  writeCollapsedNavGroups({ system: false, finance: true }, storage);
  assert.deepEqual(readCollapsedNavGroups(storage), {
    system: false,
    finance: true,
  });
});
