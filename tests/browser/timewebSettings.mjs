// Built primary Dashboard only. All browser requests are fulfilled from fixtures.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const { chromium } = createRequire(import.meta.url)(
  process.env.PLAYWRIGHT_MODULE || "playwright",
);
const browser = await chromium.launch({
  headless: true,
  ...(process.env.BROWSER_CHANNEL
    ? { channel: process.env.BROWSER_CHANNEL }
    : {}),
});
const origin = "https://dashboard.chaika.team";
const dist = path.resolve(process.env.DASHBOARD_DIST || "dist");
const url = origin + "/management?tab=integrations";
const first = "11111111-2222-3333-4444-555555555555";
const next = "77777777-2222-3333-4444-555555555555";
const errors = [],
  writes = [];
let role = "owner",
  available = true,
  reads = 0;
const settings = {
  revision: 0,
  agent_id: null,
  key_configured: false,
  active_provider: "openai",
};
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(7500);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*", async (route) => {
    const req = route.request();
    const u = new URL(req.url());
    if (
      u.origin === origin &&
      req.method() === "GET" &&
      !u.pathname.startsWith("/api/")
    ) {
      const file = u.pathname.startsWith("/assets/")
        ? u.pathname.slice(1)
        : "index.html";
      assert.ok(!file.includes(".."));
      return route.fulfill({
        body: await readFile(path.join(dist, file)),
        contentType: file.endsWith(".js")
          ? "text/javascript"
          : file.endsWith(".css")
            ? "text/css"
            : "text/html",
      });
    }
    const headers = {
      "access-control-allow-origin": origin,
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "content-type",
    };
    if (req.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    const json = (data, status = 200) =>
      route.fulfill({ json: data, status, headers });
    if (![origin, "https://xx.chaika.team"].includes(u.origin) || u.search) {
      errors.push("unexpected request");
      return route.abort();
    }
    if (u.pathname === "/api/management/integrations/timeweb") {
      if (req.method() === "GET") {
        reads++;
        return json(settings);
      }
      assert.equal(req.method(), "POST");
      const data = req.postDataJSON();
      writes.push(data);
      if (data.revision !== settings.revision)
        return json(
          { detail: "Настройки уже изменились. Обновите форму." },
          409,
        );
      settings.agent_id = data.agent_id;
      settings.revision++;
      settings.key_configured = true;
      settings.active_provider = "timeweb";
      return json(settings);
    }
    if (req.method() === "GET") {
      switch (u.pathname) {
        case "/api/me":
          return json({
            user: { id: "fixture", role, display_name: "Тест" },
            can_manage: true,
            can_manage_timeweb: available,
            sections: ["management"],
            departments: [],
            sales_dates: [],
            balance_dates: [],
          });
        case "/api/management/accounts":
          return json({ users: [], sections: [], departments: [], venues: [] });
        case "/api/management/venues":
          return json({ venues: [], terminals: [] });
        case "/api/management/operation-settings":
          return json({
            revision: 0,
            sync: { mode: "all", department_ids: [] },
            writeoff: { mode: "all", store_ids: [] },
            waybill: { mode: "all", store_ids: [] },
            departments: [],
            stores: [],
          });
      }
    }
    errors.push(req.method() + " " + u.pathname);
    return route.abort();
  });

  await page.goto(origin + "/management");
  const tab = page.getByRole("tab", { name: "Интеграции" });
  const accounts = page.getByRole("tab", { name: "Сотрудники и доступы" });
  await accounts.waitFor();
  assert.equal(await accounts.getAttribute("aria-selected"), "true");
  assert.equal(reads, 0);
  await tab.click();
  await page.waitForURL(url);
  const agent = page.getByLabel("ID агента Timeweb");
  const key = page.getByLabel(/^Ключ API/);
  const save = page.getByRole("button", { name: "Сохранить", exact: true });
  const success = page.getByText(/Настройки сохранены\. Они действуют/);
  await page.getByRole("heading", { name: "ИИ-помощник" }).waitFor();
  await page.getByText(/Сейчас используется OpenAI/).waitFor();
  assert.equal(await key.getAttribute("type"), "password");
  await agent.fill("1234");
  await key.fill("fixture-one");
  await save.click();
  await page.getByText(/в формате UUID/).waitFor();
  assert.equal(writes.length, 0);
  await agent.fill(first);
  await save.click();
  await success.waitFor();
  assert.equal(await key.inputValue(), "");
  assert.equal(await key.getAttribute("placeholder"), "Ключ сохранён");
  assert.deepEqual(writes[0], {
    agent_id: first,
    revision: 0,
    api_key: "fixture-one",
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await agent.waitFor();
  assert.equal(await agent.inputValue(), first);
  assert.equal(await key.inputValue(), "");
  assert.ok(
    await save.evaluate((el) => el.getBoundingClientRect().right <= innerWidth),
  );
  await agent.fill(next);
  await save.click();
  await success.waitFor();
  assert.deepEqual(writes[1], { agent_id: next, revision: 1 });
  await key.fill("fixture-two");
  await save.click();
  await success.waitFor();
  assert.deepEqual(writes[2], {
    agent_id: next,
    revision: 2,
    api_key: "fixture-two",
  });
  assert.equal(await key.inputValue(), "");
  assert.equal(
    await page.evaluate(() =>
      JSON.stringify([localStorage, sessionStorage]).includes("fixture-"),
    ),
    false,
  );

  settings.revision++;
  settings.agent_id = first;
  await key.fill("fixture-three");
  await save.click();
  await page.getByRole("button", { name: "Обновить форму" }).click();
  await page
    .getByRole("button", { name: "Обновить форму" })
    .waitFor({ state: "hidden" });
  await page.getByPlaceholder("Ключ сохранён").waitFor();
  assert.equal(await agent.inputValue(), first);
  assert.equal(await key.inputValue(), "");
  await accounts.click();
  await page.waitForURL(origin + "/management");
  const count = reads;
  for ([role, available] of [
    ["manager", true],
    ["owner", false],
  ]) {
    await page.goto(url);
    await accounts.waitFor();
    assert.equal(await tab.count(), 0);
    assert.equal(await agent.count(), 0);
    assert.equal(reads, count);
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS Timeweb owner settings, mobile, secret rotation, conflicts and access",
  );
} finally {
  await browser.close();
}
