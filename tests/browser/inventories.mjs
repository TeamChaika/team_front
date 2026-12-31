// Primary Dashboard. All requests use synthetic fixtures, including settings reads.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { salesDepartments } from "./salesScope.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = "https://dashboard.chaika.team";
const dist = path.resolve(process.env.DASHBOARD_DIST || "dist");
const today = "2026-10-09",
  yesterday = "2026-10-08";
const venues = salesDepartments.slice(0, 2);

const s = "a0000000-0000-4000-8000-000000000001";
const ids = [s, "b0000000-0000-4000-8000-000000000002"];
const stores = ids.map((id, i) => ({
  id,
  name: "Река " + (i ? "Кухня" : "Бар"),
  venue: venues[0].name,
  venue_id: venues[0].id,
  side: i ? "Кухня" : "Бар",
}));
const product = {
  id: "10000000-0000-4000-8000-000000000004",
  unit: "л",
  code: "111",
  name: "Сок яблочный",
  dq: 5000,
  dv: 80000,
  sq: 2000,
  sv: 30000,
  q: 3000,
  v: 50000,
  loss: 50000,
  matched: 30000,
  residual: 0,
  months: ["2026-01", "2026-02", "2026-03"],
  count: 3,
  streak: 3,
  recent: 3,
};
const docs = [["2026-01-03", "15", "Река Бар"]];
const months = [
  {
    month: "2026-01",
    dv: 80000,
    sv: 60000,
    regular: 80000,
    lack: 1,
    documents: docs,
  },
  { month: "2026-02", dv: 0, sv: 0, regular: 0, lack: 0, documents: [] },
];
const groups = stores.map((st) => ({
  ...st,
  stores: [st.id],
  docs: 1,
  products: 2,
  dv: 80000,
  sv: 60000,
  loss: 50000,
  regular: 50000,
  matched: 30000,
  repeated: 1,
  remaining: 1,
  residual: 0,
  months,
  items: [
    product,
    {
      ...product,
      id: ids[1],
      code: "222",
      name: "Сок яблочный густой",
      dv: 0,
      dq: 0,
      q: -2000,
      v: -30000,
      count: 0,
      loss: 0,
    },
  ],
  pairs: [{ a: 0, b: 1, docs, reason: "Похожие названия" }],
}));
const browser = await chromium.launch({
  headless: true,
  ...(process.env.BROWSER_CHANNEL
    ? { channel: process.env.BROWSER_CHANNEL }
    : {}),
});
const errors = [],
  requests = [];
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 975 },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(7500);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (e) => {
    if (e.type() === "error" && !e.text().includes("Failed to load resource"))
      errors.push(e.text());
  });
  let restricted = false,
    fail = false;
  await page.route("**/*", async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      { pathname, searchParams } = url;
    if (url.origin === origin && !pathname.startsWith("/api/")) {
      const file = pathname.startsWith("/assets/")
        ? pathname.slice(1)
        : "index.html";
      if (file.includes("..")) return route.abort();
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
      "access-control-allow-methods": "GET,OPTIONS",
      "access-control-allow-headers": "content-type",
    };
    if (request.method() === "OPTIONS")
      return route.fulfill({ headers, status: 204 });
    if (request.method() !== "GET") return route.abort();
    const json = (body) => route.fulfill({ headers, json: body });
    requests.push(url);
    if (pathname === "/api/me")
      return json({
        user: {
          id: "owner",
          role: restricted ? "manager" : "owner",
          display_name: "Тест",
        },
        sections: [
          "balances",
          "charts",
          "purchase-prices",
          "writeoffs",
          "sales",
          "invoices",
        ],
        warehouse_scope: { mode: "all", warehouse_ids: [] },
        departments: venues,
        can_manage: false,
        today,
        sales_dates: [yesterday],
        balance_dates: [],
      });
    if (pathname === "/api/assistant/status") return json({ configured: true });
    if (pathname === "/api/inventories") {
      if (fail)
        return route.fulfill({
          status: 503,
          headers,
          json: { detail: "Инвентаризации временно недоступны" },
        });
      return json({
        start: searchParams.get("start"),
        end: searchParams.get("end"),
        oldest: "2026-10-09T10:00:00+03:00",
        latest: "2026-10-09T10:00:00+03:00",
        stores,
        groups,
      });
    }
    if (pathname === "/api/inventories/expense")
      return json(
        Object.fromEntries(
          ids.map((id) => [
            id,
            { write: 100000, sale: 400000, observed: true },
          ]),
        ),
      );
    if (pathname === "/api/inventories/product")
      return json(
        searchParams.has("check_movement")
          ? {
              ledger: {
                status: "matched",
                inferred: false,
                opening: 5,
                in: 1,
                out: 3,
                short: 3,
                surplus: 0,
                closing: 0,
                variance: 0,
                components: [],
              },
              charts: [
                {
                  id: s,
                  date_from: "2026-01-01",
                  name: "Фруктовый коктейль",
                  amount_in: 1,
                  amount_middle: 1,
                  amount_out: 1,
                },
              ],
            }
          : [
              {
                doc: "15",
                day: "2026-01-03",
                qty: 3000,
                value: 50000,
                store: "Река Бар",
              },
            ],
      );
    if (pathname === "/api/inventories/export")
      return route.fulfill({
        headers,
        contentType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        body: "synthetic",
      });
    return json({});
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const location = origin + "/inventories?start=2026-01-01&end=" + today;
  const view = page.locator(".iv").first();
  await page.goto(location);
  try {
    await view.getByText("По заведениям и отделам", { exact: true }).waitFor();
    assert.equal(await page.locator("input[type=date]").count(), 2);
    assert.equal(
      requests
        .find((r) => r.pathname === "/api/inventories")
        .searchParams.get("start"),
      "2026-01-01",
    );
    await page
      .getByText(/^10,00\s*%$/)
      .first()
      .waitFor();
    await button("Бар ↗").first().click();
    await button("Сок яблочный").first().waitFor();
    await page
      .getByText(/^500,00\s*₽$/)
      .first()
      .waitFor();
    await button("По месяцам").click();
    await view.getByText("Нет корректировок", { exact: true }).waitFor();
    await view.getByText(/№15/).first().waitFor();
    await button("Пересортица").click();
    await button("Сок яблочный густой").waitFor();
    await button("Товары").click();
    await button("От 3 месяцев").click();
    await page.getByRole("searchbox", { name: "Найти товар" }).fill("111");
    await button("Сок яблочный").click();
    await button("Проверить движения и техкарты").click();
    await page.getByText("Движения · баланс сходится").waitFor();
    await page.getByRole("link", { name: /Фруктовый коктейль/ }).waitFor();
    await button("Закрыть карточку").click();
    const saved = page.waitForEvent("download");
    await button("Скачать Excel").click();
    const download = await saved;
    assert.match(download.suggestedFilename(), /Бар.*xlsx$/);
    const excel = requests.find(
      (r) => r.pathname === "/api/inventories/export",
    ).searchParams;
    assert.equal(excel.get("venue"), venues[0].id);
    assert.equal(excel.get("side"), "Бар");
    await button("Разобрать с ИИ").click();
    await page.getByText("Что проверить в инвентаризациях?").waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(location + "&side=Бар&venue=" + venues[0].id);
    await button("Сок яблочный").waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "mobile width",
    );
    await button("Сок яблочный").click();
    await button("Закрыть карточку").click();
    fail = true;
    await page.reload();
    await page.getByText(/Инвентаризации временно недоступны/).waitFor();
    assert.equal(await page.locator(".iv-metric").count(), 0);
    restricted = true;
    const before = requests.filter(
      (r) => r.pathname === "/api/inventories",
    ).length;
    await page.reload();
    await page.waitForURL((u) => !u.pathname.includes("inventories"));
    assert.equal(
      requests.filter((r) => r.pathname === "/api/inventories").length,
      before,
    );
    assert.deepEqual(errors, []);
    console.log(
      "Inventory desktop/mobile, filters, monthly coverage, pairs, movement, export, assistant and denied route OK",
    );
  } catch (e) {
    console.error(
      errors.slice(0, 2),
      (await page.locator("body").innerText()).slice(-900),
    );
    throw e;
  }
} finally {
  await browser.close();
}
