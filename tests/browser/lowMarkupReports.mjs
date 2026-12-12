// Built primary Dashboard only. Every network request is intercepted with synthetic data.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({
  headless: true,
  ...(process.env.BROWSER_CHANNEL
    ? { channel: process.env.BROWSER_CHANNEL }
    : {}),
});
const origin = "https://dashboard.chaika.team";
const dist = path.resolve(process.env.DASHBOARD_DIST || "dist");
const first = {
  id: "99180c83-901a-42d3-84b0-ddc63cff7ca2",
  name: "Тестовый ресторан",
  revision: 0,
  enabled: false,
  sync_enabled: true,
  chat_id: null,
  chat_title: null,
  delivery: {
    business_date: "2026-10-22",
    updated_at: "2026-10-23T09:05:00+03:00",
    state: "unknown",
    error_code: null,
  },
};
const second = {
  id: "ea4567bf-24cc-4cd7-9efd-409f8ccfcaaa",
  name: "Второй ресторан",
  revision: 0,
  enabled: false,
  sync_enabled: true,
  chat_id: null,
  chat_title: null,
  delivery: null,
};
const archivedOff = {
  id: "9bec680b-dcd1-4f6c-bd7f-030e0c96aeeb",
  name: "Архив без подписки",
  revision: 0,
  enabled: false,
  sync_enabled: true,
  chat_id: null,
  chat_title: null,
  delivery: null,
};
const archivedOn = {
  id: "26e0a526-2c2d-46c8-bdcb-51b0cf64ae84",
  name: "Архив с подпиской",
  revision: 1,
  enabled: true,
  sync_enabled: true,
  chat_id: "-100333333333",
  chat_title: "Канал архивной точки",
  delivery: null,
};
const settings = {
  send_time: "09:00",
  timezone: "Europe/Simferopol",
  bot_username: "example_bot",
  bot_configured: true,
  departments: [first, second, archivedOff, archivedOn],
};
const purchaseSettings = {
  send_time: "09:00",
  timezone: "Europe/Moscow",
  bot_configured: true,
  bot_username: "example_bot",
  departments: [
    { id: first.id, name: first.name, chat_id: "-100111111111", chat_title: "Закупки первого" },
    { id: second.id, name: second.name, chat_id: "-100222222222", chat_title: "Закупки второго" },
  ],
};
let markupAvailable = true;
let purchaseAvailable = false;
let canManage = true;
let markupReads = 0;
let purchaseReads = 0;
const writes = [];
const unexpected = [];
const pageErrors = [];

try {
  const page = await browser.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      "access-control-allow-origin": origin,
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "content-type,x-csrf-token",
    };
    if (url.origin === origin && !url.pathname.startsWith("/api/")) {
      const asset = url.pathname.startsWith("/assets/")
        ? url.pathname.slice(1)
        : "index.html";
      return route.fulfill({
        body: await readFile(path.join(dist, asset)),
        contentType: asset.endsWith(".js")
          ? "text/javascript"
          : asset.endsWith(".css")
            ? "text/css"
            : "text/html",
      });
    }
    const json = (body, status = 200) =>
      route.fulfill({ json: body, status, headers });
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    if (![origin, "https://xx.chaika.team"].includes(url.origin)) {
      unexpected.push(`${request.method()} ${url.origin}${url.pathname}`);
      return json({}, 404);
    }
    switch (url.pathname) {
      case "/api/me":
        return json({
          user: { id: "owner", display_name: "Администратор", role: "owner" },
          can_manage: canManage,
          low_markup_reports_enabled: markupAvailable,
          purchase_digest_enabled: purchaseAvailable,
          sections: canManage ? ["management"] : [],
          departments: [],
          sales_dates: [],
          balance_dates: [],
        });
      case "/api/management/accounts":
        return json({ users: [], sections: [], departments: [], venues: [] });
      case "/api/management/venues":
        return json({ venues: [], terminals: [] });
      case "/api/management/venue-archives":
        assert.equal(request.method(), "GET");
        return json({
          revision: 0,
          archived_department_ids: [archivedOff.id, archivedOn.id],
          departments: [first, second, archivedOff, archivedOn].map(({ id, name }) => ({ id, name })),
          updated_at: null,
        });
      case "/api/management/operation-settings":
        return json({
          revision: 0,
          sync: { mode: "all", department_ids: [] },
          writeoff: { mode: "all", store_ids: [] },
          waybill: { mode: "all", store_ids: [] },
          departments: [],
          stores: [],
        });
      case "/api/assistant/status":
        return json({ enabled: false, available: false });
      case "/api/management/low-markup-reports":
        markupReads++;
        assert.equal(request.method(), "GET");
        assert.equal(markupAvailable && canManage, true);
        return json(settings);
      case "/api/management/purchase-digest":
        purchaseReads++;
        assert.equal(purchaseAvailable && canManage, true);
        return json(purchaseSettings);
      default: {
        const venue = settings.departments.find(
          (item) => url.pathname === `/api/management/low-markup-reports/${item.id}`,
        );
        if (venue) {
          assert.equal(request.method(), "POST");
          const body = request.postDataJSON();
          assert.deepEqual(Object.keys(body).sort(), ["chat_id", "enabled", "revision"]);
          assert.equal(typeof body.chat_id, "string");
          assert.equal(typeof body.enabled, "boolean");
          assert.equal(typeof body.revision, "number");
          if (body.revision !== venue.revision)
            return json({ detail: "Настройки уже изменены" }, 409);
          writes.push({ id: venue.id, ...body });
          Object.assign(venue, body, {
            revision: venue.revision + 1,
            chat_title: `Канал ${venue.name}`,
          });
          return json(settings);
        }
        unexpected.push(`${request.method()} ${url.origin}${url.pathname}`);
        return json({}, 404);
      }
    }
  });

  const url = `${origin}/management?tab=low-markup-reports`;
  await page.goto(url);
  const tab = page.getByRole("tab", { name: "Отчёты по наценкам" });
  await tab.waitFor({ timeout: 5000 });
  assert.equal(await tab.getAttribute("aria-selected"), "true");
  assert.equal(markupReads, 1);
  assert.equal(purchaseReads, 0);
  await page.getByText("Нужно проверить доставку в Telegram", { exact: true }).waitFor();
  await page.getByText("В архиве", { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Настроить рассылку для Архив без подписки" }).count(), 0);
  const archivedEdit = page.getByRole("button", {
    name: "Настроить рассылку для Архив с подпиской",
  });
  await archivedEdit.waitFor();
  const firstEdit = page.getByRole("button", {
    name: "Настроить рассылку для Тестовый ресторан",
  });
  const secondEdit = page.getByRole("button", {
    name: "Настроить рассылку для Второй ресторан",
  });
  await firstEdit.click();
  const chat = page.getByRole("textbox", { name: "ID чата или ссылка на сообщение" });
  const enabled = page.getByLabel("Отправлять Excel в 09:00 МСК");
  const save = page.getByRole("button", { name: "Сохранить", exact: true });
  await chat.fill("https://t.me/c/1234567890123456/77");
  await enabled.check();
  await save.click();
  await page.getByText("Канал Тестовый ресторан", { exact: true }).waitFor();
  assert.deepEqual(writes, [{
    id: first.id,
    revision: 0,
    chat_id: "-1001234567890123456",
    enabled: true,
  }]);
  assert.equal(second.revision, 0);
  assert.equal(second.enabled, false);

  await secondEdit.click();
  await chat.fill("-100987654321");
  await enabled.check();
  await save.click();
  await page.getByText("Канал Второй ресторан", { exact: true }).waitFor();
  assert.deepEqual(writes[1], {
    id: second.id,
    revision: 0,
    chat_id: "-100987654321",
    enabled: true,
  });
  assert.equal(first.revision, 1);
  assert.equal(first.enabled, true);

  await firstEdit.click();
  first.revision++; // Another administrator changed this destination.
  await enabled.uncheck();
  await save.click();
  await page.getByRole("button", { name: "Обновить настройки" }).waitFor();
  assert.equal(writes.length, 2);
  assert.equal(first.enabled, true);
  await page.getByRole("button", { name: "Обновить настройки" }).click();
  await firstEdit.click();
  await enabled.uncheck();
  await save.click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.deepEqual(writes[2], {
    id: first.id,
    revision: 2,
    chat_id: "-1001234567890123456",
    enabled: false,
  });
  await archivedEdit.click();
  await enabled.uncheck();
  await save.click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.deepEqual(writes[3], {
    id: archivedOn.id,
    revision: 1,
    chat_id: "-100333333333",
    enabled: false,
  });
  await archivedEdit.waitFor({ state: "hidden" });
  await page.getByRole("tab", { name: "Сотрудники и доступы" }).click();
  await page.waitForURL((current) => !current.searchParams.has("tab"));
  await tab.click();
  await page.waitForURL(url);
  assert.equal(await tab.getAttribute("aria-selected"), "true");

  purchaseAvailable = true;
  await page.reload();
  await firstEdit.click();
  await page.getByRole("button", { name: /Использовать чат закупок.*Закупки первого/ }).click();
  assert.equal(await chat.inputValue(), "-100111111111");
  await page.getByRole("button", { name: "Отмена" }).click();
  await secondEdit.click();
  await page.getByRole("button", { name: /Использовать чат закупок.*Закупки второго/ }).click();
  assert.equal(await chat.inputValue(), "-100222222222");
  assert.equal(await page.getByRole("button", { name: /Использовать чат закупок.*Закупки первого/ }).count(), 0);
  await page.getByRole("button", { name: "Отмена" }).click();
  assert.ok(purchaseReads >= 1);
  assert.equal(writes.length, 4); // Selecting a suggestion must not save either destination.

  markupAvailable = false;
  const readsBeforeGate = markupReads;
  await page.reload();
  await page.getByRole("tab", { name: "Рассылка закупок" }).waitFor();
  assert.equal(await tab.count(), 0);
  assert.equal(markupReads, readsBeforeGate);
  purchaseAvailable = false;
  markupAvailable = true;
  await page.reload();
  await tab.waitFor();
  assert.equal(await page.getByRole("tab", { name: "Рассылка закупок" }).count(), 0);
  canManage = false;
  const readsBeforeRights = markupReads;
  await page.reload();
  await page.waitForLoadState("networkidle");
  assert.equal(await tab.count(), 0);
  assert.equal(markupReads, readsBeforeRights);
  assert.deepEqual(unexpected, []);
  assert.deepEqual(pageErrors, []);
  console.log("PASS: markup tab, delivery status, separate destinations, POST/revision, conflict, deep link and independent gates");
} finally {
  await browser.close();
}
