import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildPeriodPreset,
  parsePeriodFromSearch,
  shiftPeriod,
} from "../src/periodFilter.ts";

test("parsePeriodFromSearch validates dates, range length and maxDate", () => {
  assert.deepEqual(
    parsePeriodFromSearch("?start=2026-10-01&end=2026-10-07", "2026-10-10"),
    { start: "2026-10-01", end: "2026-10-07" },
  );
  assert.equal(
    parsePeriodFromSearch("?start=2026-10-10&end=2026-10-01"),
    null,
  );
  assert.equal(
    parsePeriodFromSearch("?start=2026-08-01&end=2026-10-01"),
    null,
  );
  assert.equal(
    parsePeriodFromSearch("?start=2026-10-01&end=2026-10-12", "2026-10-10"),
    null,
  );
  assert.equal(parsePeriodFromSearch("?start=2026-02-30&end=2026-03-01"), null);
});

test("buildPeriodPreset computes yesterday, last7, thisMonth and prevMonth", () => {
  assert.deepEqual(buildPeriodPreset("yesterday", "2026-10-15"), {
    start: "2026-10-14",
    end: "2026-10-14",
  });
  assert.deepEqual(buildPeriodPreset("last7", "2026-10-15"), {
    start: "2026-10-09",
    end: "2026-10-15",
  });
  assert.deepEqual(buildPeriodPreset("thisMonth", "2026-10-15"), {
    start: "2026-10-01",
    end: "2026-10-15",
  });
  assert.deepEqual(buildPeriodPreset("prevMonth", "2026-10-15"), {
    start: "2026-09-01",
    end: "2026-09-30",
  });
});

test("shiftPeriod moves backward/forward by span and clamps to maxDate", () => {
  assert.deepEqual(shiftPeriod("2026-10-08", "2026-10-14", -1, "2026-10-15"), {
    start: "2026-10-01",
    end: "2026-10-07",
  });
  assert.deepEqual(shiftPeriod("2026-10-08", "2026-10-14", 1, "2026-10-15"), {
    start: "2026-10-09",
    end: "2026-10-15",
  });
});
