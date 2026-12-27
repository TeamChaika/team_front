import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_DISPLAY_TIME_ZONE,
  formatDisplayDate,
  formatDisplayTime,
  getDisplayTimeZone,
  normalizeDisplayTimeZone,
  setDisplayTimeZone,
} from "../src/displayTimeZone.ts";

test("display timezone defaults to Europe/Simferopol and rejects invalid values", () => {
  assert.equal(setDisplayTimeZone(undefined), DEFAULT_DISPLAY_TIME_ZONE);
  assert.equal(normalizeDisplayTimeZone("Not/A_Zone"), DEFAULT_DISPLAY_TIME_ZONE);
  assert.equal(setDisplayTimeZone("Asia/Vladivostok"), "Asia/Vladivostok");
  assert.equal(getDisplayTimeZone(), "Asia/Vladivostok");
  assert.equal(setDisplayTimeZone("bad-tz"), DEFAULT_DISPLAY_TIME_ZONE);
  assert.equal(getDisplayTimeZone(), DEFAULT_DISPLAY_TIME_ZONE);
});

test("display date and time formatters respect active tenant timezone", () => {
  const sample = new Date("2026-10-15T10:30:00Z");
  try {
    setDisplayTimeZone("Europe/Simferopol");
    assert.equal(formatDisplayTime(sample), "13:30");
    assert.equal(formatDisplayDate(sample, true), "15.10.2026, 13:30");

    setDisplayTimeZone("Asia/Yekaterinburg");
    assert.equal(formatDisplayTime(sample), "15:30");
    assert.equal(formatDisplayDate(sample, true), "15.10.2026, 15:30");
  } finally {
    setDisplayTimeZone(DEFAULT_DISPLAY_TIME_ZONE);
  }
});
