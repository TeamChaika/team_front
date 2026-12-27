import { test } from "node:test";
import assert from "node:assert/strict";
import { tryRecoverChunkLoad } from "../src/chunkRecovery.ts";

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, String(value));
    },
  };
}

test("chunk recovery reloads once and suppresses loops within cooldown", () => {
  const storage = memoryStorage();
  let reloads = 0;
  const reload = () => {
    reloads += 1;
  };
  assert.equal(tryRecoverChunkLoad(storage, reload, 10_000), true);
  assert.equal(reloads, 1);
  assert.equal(tryRecoverChunkLoad(storage, reload, 20_000), false);
  assert.equal(reloads, 1);
  assert.equal(tryRecoverChunkLoad(storage, reload, 70_001), true);
  assert.equal(reloads, 2);
});

test("chunk recovery fails closed when storage throws", () => {
  let reloads = 0;
  const broken = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  assert.equal(
    tryRecoverChunkLoad(broken, () => {
      reloads += 1;
    }),
    false,
  );
  assert.equal(reloads, 0);
});
