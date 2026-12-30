// Primary Dashboard. All requests use synthetic fixtures, including settings reads.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { overviewResponse } from "./overviewScope.mjs";
import { salesDepartments } from "./salesScope.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = "https://dashboard.chaika.team";
const dist = path.resolve(process.env.DASHBOARD_DIST || "dist");
const today = "2026-10-09", yesterday = "2026-10-08";
const venues = salesDepartments.slice(0, 2);
const progress = {
  revenue_target: "125000", food_cost_pct_target: null, avg_check_target: null,
  actual_food_cost_pct: null, actual_avg_check: null, forecast_pct: null,
  actual_revenue: null, revenue_pct: null, forecast_revenue: null,
  days_in_month: 31, elapsed_days: 9, loaded_days: 0,
};
let restricted = false, alerts = true;
const requests = [], unexpected = [], errors = [];
const browser = await chromium.launch({
  headless: true,
  ...(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {}),
});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, serviceWorkers: "block" });
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.setFixedTime(new Date(today + "T12:00:00Z"));
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const { pathname, searchParams } = url;
    if (url.origin === origin && !pathname.startsWith("/api/")) {
      const file = pathname.startsWith("/assets/") ? pathname.slice(1) : "index.html";
      if (file.includes("..")) return route.abort();
      return route.fulfill({
        body: await readFile(path.join(dist, file)),
        contentType: file.endsWith(".js") ? "text/javascript" : file.endsWith(".css") ? "text/css" : "text/html",
      });
    }
    const headers = {
      "access-control-allow-origin": origin,
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET,OPTIONS",
      "access-control-allow-headers": "content-type",
    };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (![origin, "https://xx.chaika.team"].includes(url.origin) || request.method() !== "GET") {
      unexpected.push(request.method() + " " + url);
      return route.abort();
    }
    requests.push(url);
    const json = (body) => route.fulfill({ headers, json: body });
    switch (pathname) {
      case "/api/me":
        return json({
          user: { id: "owner", display_name: "Тест", role: "owner" },
          sections: ["overview", "sales", "writeoffs"], departments: venues,
          warehouse_scope: { mode: restricted ? "selected" : "all", warehouse_ids: ["store"] },
          can_manage: true, anomaly_alerts_enabled: alerts, documents_enabled: true,
          sales_dates: [yesterday], balance_dates: [], today, live_sales_enabled: true,
        });
      case "/api/overview": return json(overviewResponse(searchParams, venues));
      case "/api/assistant/status": return json({ configured: false });
      case "/api/action-center":
        return json({
          pending_documents: { available: true, transfers_available: false, writeoffs_available: true, transfers: 0, writeoffs: 2, total: 2 },
          top_price_increases: [], negative_stock: { count: 0, items: [] }, sync_failures: [],
        });
      case "/api/plans":
        return json({
          month: searchParams.get("month"),
          totals: { ...progress, planned_departments: 1, department_count: 2 },
          departments: venues.map((v, i) => ({
            ...progress, department_id: v.id, department: v.name, revenue_target: i ? null : "125000",
          })),
        });
      case "/api/menu-engineering": {
        const start = searchParams.get("start"), end = searchParams.get("end");
        const loaded = end === yesterday;
        return json({
          start, end, complete: loaded, loaded_days: Number(loaded), expected_days: 1,
          missing_dates: loaded ? [] : [today],
          summary: { dish_count: loaded ? 2 : 0, avg_unit_profit: "100", quadrants: { star: loaded ? 2 : 0, dog: 0, plowhorse: 0, puzzle: 0 } },
          rows: loaded ? [{
            dish_id: "one", dish_name: "Суп", quantity: "3", revenue: "450", cost: "150",
            gross_profit: "300", margin_pct: "66.7", markup_pct: "200",
            quadrant: "star", abc_revenue: "A", abc_profit: "A", xyz: "X",
          }, {
            dish_id: "two", dish_name: "Рис", quantity: "5", revenue: "350", cost: "140",
            gross_profit: "210", margin_pct: "60", markup_pct: "150",
            quadrant: "star", abc_revenue: "B", abc_profit: "B", xyz: "Z",
          }] : [],
        });
      }
      case "/api/management/accounts": return json({ users: [], sections: [], departments: venues, venues: [] });
      case "/api/management/venues": return json({ venues: [], terminals: [] });
      case "/api/management/operation-settings": return json({
        revision: 0, sync: { mode: "all", department_ids: [] },
        writeoff: { mode: "all", store_ids: [] }, waybill: { mode: "all", store_ids: [] },
        departments: venues, stores: [],
      });
      case "/api/management/anomaly-alerts": return json({ schedule: "Раз в час", bot_configured: false, departments: [] });
      default:
        unexpected.push(request.method() + " " + url);
        return route.abort();
    }
  });

  const count = (path) => requests.filter((url) => url.pathname === "/api/" + path).length;
  const menu = page.getByRole("link", { name: /Анализ меню/ });
  async function compareYear() {
    const before = requests.length;
    await page.getByRole("combobox", { name: "Сравнить с", exact: true }).click();
    await page.getByRole("option", { name: /Прошлый год/ }).click();
    await page.locator(".overview-kpis [title^='Прошлый год']").first().waitFor();
    await page.locator(".overview-chart-legend").getByText("Прошлый год", { exact: true }).waitFor();
    const yoy = requests.slice(before).filter((url) => url.pathname === "/api/overview" && url.searchParams.get("compare") === "yoy");
    assert.ok(yoy.some((url) => url.searchParams.get("view") === "trend"));
    assert.ok(yoy.some((url) => !url.searchParams.has("view")));
  }
  await page.goto(origin);
  const card = page.getByRole("region", { name: "План и факт месяца" });
  await card.getByText(/Фактическая выручка пока недоступна/).waitFor();
  assert.match(await card.innerText(), /1 из 2/);
  assert.equal(await card.getByRole("progressbar").count(), 0);
  await page.locator(".action-center").getByRole("link", { name: /Списания/ }).waitFor();
  await menu.waitFor();
  const desktop = page.viewportSize();
  const closeAssistant = page.getByRole("button", { name: "Свернуть чат" });
  if (await closeAssistant.isVisible()) await closeAssistant.click();
  await page.setViewportSize({ width: 390, height: 844 });
  const glass = page.locator(".topbar-glass-btn");
  const originalStyle = await glass.getAttribute("aria-pressed");
  await glass.click();
  assert.equal(await page.locator(".app-shell.ui-glass").count(), Number(originalStyle === "false"));
  await glass.click();
  assert.equal(await glass.getAttribute("aria-pressed"), originalStyle);
  await page.locator(".topbar .mobile-menu").click();
  const search = page.getByRole("searchbox", { name: "Поиск по разделам меню" });
  await search.fill("АНАЛИЗ МЕНЮ");
  await menu.waitFor();
  assert.equal(await page.locator(".sidebar nav a").count(), 1);
  await search.clear();
  await page.locator(".sidebar-close-btn").click();
  await page.locator(".mobile-filter-pill").last().click();
  const filters = page.locator(".filterbar.is-mobile-open");
  await filters.getByRole("button", { name: "Вчера", exact: true }).waitFor();
  await filters.getByRole("button", { name: "Готово" }).click();
  await filters.waitFor({ state: "hidden" });
  await page.setViewportSize(desktop);
  await compareYear();
  await card.getByRole("link", { name: "Изменить планы" }).click();
  await page.getByLabel("Месяц плана").waitFor();
  assert.equal(await page.getByLabel("Месяц плана").inputValue(), "2026-10");
  await page.getByLabel("План выручки, ₽").first().waitFor();
  await page.getByRole("tab", { name: "Алерты Telegram" }).click();
  await page.getByText(/Предпросмотр аномалий доступен/).waitFor();
  assert.equal(count("management/anomaly-alerts"), 1);
  await page.goto(origin + "/menu-engineering");
  await page.getByText(/Продажи блюд за этот период ещё не загружены/).waitFor();
  const excel = page.getByRole("button", { name: /Скачать Excel/ });
  assert.ok(await excel.isDisabled());
  await page.getByRole("button", { name: "Вчера", exact: true }).click();
  await page.getByRole("cell", { name: "Суп", exact: true }).waitFor();
  for (const width of [1024, 768, 390, 320, 375]) {
    await page.setViewportSize({ width, height: 812 });
    assert.ok(await page.locator(".topbar").evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "Toolbar width " + width);
  }
  const cards = page.locator(".menu-mobile-card");
  await cards.first().waitFor();
  assert.equal(await cards.count(), 2);
  assert.match(await cards.first().innerText(), /Суп/);
  assert.match(await cards.first().innerText(), /A \/ —/);
  assert.match(await cards.first().innerText(), /Прибыль\s+300/);
  assert.match(await cards.first().innerText(), /Наценка\s+200%/);
  await page.getByLabel("Сортировка блюд").selectOption("quantity");
  assert.match(await cards.first().innerText(), /Рис/);
  await page.getByRole("button", { name: /По убыванию/ }).click();
  assert.match(await cards.first().innerText(), /Суп/);
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth + 1));
  if (process.env.BROWSER_ARTIFACTS) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({path: path.join(process.env.BROWSER_ARTIFACTS, "menu-card.png"), fullPage: true, animations: "disabled"});
  }
  await page.setViewportSize(desktop);
  const [download] = await Promise.all([page.waitForEvent("download"), excel.click()]);
  assert.equal(download.suggestedFilename(), "menu-engineering-2026-10-08-2026-10-08.xlsx");
  restricted = true;
  alerts = false;
  requests.length = 0;
  await page.goto(origin + "/menu-engineering");
  await page.locator(".overview-kpis").waitFor();
  assert.equal(await menu.count(), 0);
  assert.equal(await card.count(), 0);
  await compareYear();
  await page.goto(origin + "/management?tab=plans");
  await page.getByRole("tab", { name: "Сотрудники и доступы" }).waitFor();
  assert.equal(await page.getByRole("tab", { name: /Планы|Алерты Telegram/ }).count(), 0);
  assert.equal(count("plans") + count("menu-engineering") + count("management/anomaly-alerts"), 0);
  assert.deepEqual(unexpected, []);
  assert.deepEqual(errors, []);
  console.log("PASS primary Dashboard reports, YoY, warehouse restrictions, settings, XLSX");
} finally {
  await browser.close();
}
