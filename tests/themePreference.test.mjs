import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeColorScheme,
  readColorScheme,
  writeColorScheme,
} from "../src/themePreference.ts";

test("themePreference defaults to dark and persists valid light/dark values", () => {
  const store = new Map();
  const storage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  };
  assert.equal(normalizeColorScheme(null), "dark");
  assert.equal(normalizeColorScheme("invalid"), "dark");
  assert.equal(readColorScheme(storage), "dark");
  writeColorScheme("light", storage);
  assert.equal(readColorScheme(storage), "light");
  writeColorScheme("dark", storage);
  assert.equal(readColorScheme(storage), "dark");
});
