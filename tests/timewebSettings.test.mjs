import test from "node:test";
import assert from "node:assert/strict";
import { timewebWrite } from "../src/timewebSettingsModel.ts";

const id = "77777777-1111-2222-3333-444444444444";
const settings = {
  revision: 3,
  agent_id: id,
  key_configured: true,
  active_provider: "timeweb",
};

test("Timeweb saves just the revision, agent ID and an optional replacement", () => {
  assert.deepEqual(timewebWrite(settings, " " + id + " ", ""), {
    agent_id: id,
    revision: 3,
  });
  assert.deepEqual(timewebWrite(settings, id, " fixture-key "), {
    agent_id: id,
    revision: 3,
    api_key: "fixture-key",
  });
});

test("Timeweb requires a valid ID and never sends an absent, malformed or masked first key", () => {
  for (const bad of [
    "123",
    "",
    "00000000-0000-0000-0000-000000000000",
    "https://example.invalid/",
  ])
    assert.throws(() => timewebWrite(settings, bad, "fixture"), /Access ID/);
  for (const key of [
    "",
    "  ",
    "Bearer fixture",
    "********",
    "••••••••",
    "a\nfixture",
  ])
    assert.throws(
      () => timewebWrite({ ...settings, key_configured: false }, id, key),
      /ключ/i,
    );
  assert.throws(() => timewebWrite(settings, id, " ".repeat(2)), /ключ/i);
});
