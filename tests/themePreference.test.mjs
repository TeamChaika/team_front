import { test } from "node:test";
import assert from "node:assert/strict";
import {
  metricLengthBucket,
  normalizeColorScheme,
  normalizeGlassStyle,
  readColorScheme,
  readGlassStyle,
  writeColorScheme,
  writeGlassStyle,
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

test("glass style defaults to glass and persists standard/glass values", () => {
  const store = new Map();
  const storage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  };
  assert.equal(normalizeGlassStyle(null), "glass");
  assert.equal(normalizeGlassStyle("unknown"), "glass");
  assert.equal(readGlassStyle(storage), "glass");
  writeGlassStyle("standard", storage);
  assert.equal(readGlassStyle(storage), "standard");
  writeGlassStyle("glass", storage);
  assert.equal(readGlassStyle(storage), "glass");
});

test("metricLengthBucket classifies value lengths for dynamic cqi font sizing", () => {
  assert.equal(metricLengthBucket("2 140 ₽"), "sm");
  assert.equal(metricLengthBucket("12 450 890 ₽"), "md");
  assert.equal(metricLengthBucket("124 890 450 ₽"), "lg");
  assert.equal(metricLengthBucket(null), "sm");
});
