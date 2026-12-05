// Synthetic primary Dashboard Shift Now smoke. No external traffic or credentials.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const build = path.resolve(process.env.DASHBOARD_DIST || "dist");
const browser = await chromium.launch({
  headless: true,
  ...(process.env.BROWSER_CHANNEL
    ? { channel: process.env.BROWSER_CHANNEL }
    : {}),
});
const source = "Italiaof2";
const venueId = "10000000-0000-4000-8000-000000000001";
const at = "2026-12-05T12:00:00+03:00";
const waiting = {
  venues: [{ source, id: venueId, name: "Учебная точка" }],
  snapshots: [],
  sources: {
    [source]: { state: "waiting", expired: false, lastAttemptAt: at },
  },
  closedDay: {
    day: "2026-12-05",
    snapshots: [],
    sources: {
      [source]: { state: "waiting", expired: false, lastAttemptAt: at },
    },
  },
  intervalMs: 15000,
};
const ready = {
  ...waiting,
  snapshots: [
    {
      source,
      asOf: at,
      complete: true,
      orders: [
        {
          id: "20000000-0000-4000-8000-000000000001",
          number: 12,
          status: "New",
          total: 450,
          discount: 0,
        },
      ],
    },
  ],
  sources: { [source]: { state: "ok", expired: false, lastSuccessAt: at } },
  closedDay: {
    ...waiting.closedDay,
    snapshots: [
      { source, day: "2026-12-05", asOf: at, complete: true, orders: [] },
    ],
    sources: { [source]: { state: "ok", expired: false, lastSuccessAt: at } },
  },
};
const unexpected = [];
let shiftCalls = 0;
let scenario = "cold";
try {
  const context = await browser.newContext();
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      url.origin === "https://dashboard.chaika.team" &&
      !url.pathname.startsWith("/api/")
    ) {
      const asset = url.pathname.startsWith("/assets/")
        ? url.pathname.slice(1)
        : "index.html";
      if (asset.includes("..")) return route.abort();
      return route.fulfill({
        body: await readFile(path.join(build, asset)),
        contentType: asset.endsWith(".js")
          ? "text/javascript"
          : asset.endsWith(".css")
            ? "text/css"
            : "text/html",
      });
    }
    if (url.origin === "https://xx.chaika.team" && url.pathname === "/api/me") {
      return route.fulfill({
        json: {
          user: {
            id: "30000000-0000-4000-8000-000000000001",
            display_name: "Тестовый владелец",
            role: "owner",
          },
          departments: [
            {
              id: venueId,
              name: "Учебная точка",
              code: "sample",
              sync_enabled: true,
            },
          ],
          sales_dates: ["2026-12-05"],
          balance_dates: [],
          today: "2026-12-05",
          sections: ["sales"],
          shift_now_enabled: true,
        },
      });
    }
    if (
      url.origin === "https://xx.chaika.team" &&
      url.pathname === "/api/shift-now"
    ) {
      shiftCalls++;
      if (scenario === "always-waiting")
        return route.fulfill({ json: waiting });
      if (scenario === "waiting-history")
        return route.fulfill({
          json: {
            ...waiting,
            sources: {
              [source]: {
                ...waiting.sources[source],
                lastKnown: {
                  asOf: "2026-12-03T15:22:00+03:00",
                  count: 2,
                  total: 700,
                },
              },
            },
          },
        });
      if (scenario === "source-error")
        return route.fulfill({
          json: {
            ...ready,
            sources: { [source]: { state: "error", expired: false } },
          },
        });
      if (scenario === "source-expired")
        return route.fulfill({
          json: {
            ...ready,
            sources: { [source]: { state: "error", expired: true } },
          },
        });
      if (scenario === "warm") return route.fulfill({ json: ready });
      if (shiftCalls === 3)
        return route.fulfill({
          status: 503,
          json: { detail: "Временно недоступно" },
        });
      if (shiftCalls === 5)
        return route.fulfill({ status: 403, json: { detail: "Нет доступа" } });
      return route.fulfill({ json: shiftCalls === 1 ? waiting : ready });
    }
    if (
      url.origin === "https://xx.chaika.team" &&
      url.pathname === "/api/support/events"
    ) {
      return route.fulfill({ status: 204 });
    }
    unexpected.push(request.url());
    return route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("https://dashboard.chaika.team/shift-now");
  await page.getByRole("heading", { name: "Смена сейчас" }).waitFor();
  await page.getByText("Ожидаем обновление").first().waitFor();
  assert.equal(shiftCalls, 1);
  await page.waitForTimeout(3100);
  assert.equal(
    shiftCalls,
    2,
    "cold waiting state should poll without a manual click",
  );
  await page.getByText("450 ₽").first().waitFor();
  await page.locator(".shift-venue").first().click();
  await page
    .locator(".shift-toolbar")
    .getByText("Открытые", { exact: true })
    .click();
  assert.equal(
    await page.locator(".shift-venue").first().getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(
    await page.getByRole("radio", { name: "Открытые" }).isChecked(),
    true,
  );
  await page.getByRole("button", { name: "Обновить", exact: true }).click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Не удалось обновить смену" })
    .waitFor();
  assert.equal(shiftCalls, 3);
  assert.equal(await page.locator(".shift-venue").count(), 1);
  assert.equal(
    await page.locator(".shift-summary").count(),
    0,
    "old totals are not current",
  );
  assert.equal(
    await page.locator(".shift-order").count(),
    0,
    "old orders are not current",
  );
  assert.match(
    await page.locator(".shift-freshness").innerText(),
    /Последняя полученная сводка/,
  );
  await page.getByRole("button", { name: "Обновить", exact: true }).click();
  await page.locator(".shift-summary").waitFor();
  assert.equal(shiftCalls, 4);
  assert.equal(
    await page.locator(".shift-venue").first().getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(
    await page.getByRole("radio", { name: "Открытые" }).isChecked(),
    true,
  );
  assert.match(
    await page.locator(".shift-freshness").innerText(),
    /2026-12-05/,
  );
  assert.equal(
    await page
      .getByRole("alert")
      .filter({ hasText: "Не удалось обновить смену" })
      .count(),
    0,
  );
  await page.getByRole("button", { name: "Обновить", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Нет доступа" }).waitFor();
  assert.equal(shiftCalls, 5);
  assert.equal(
    await page.locator(".shift-venue").count(),
    0,
    "permission failure clears retained data",
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
  await page.close();

  scenario = "waiting-history";
  shiftCalls = 0;
  const historyPage = await context.newPage();
  await historyPage.goto("https://dashboard.chaika.team/shift-now");
  await historyPage.getByText("Последние данные").first().waitFor();
  assert.equal(
    shiftCalls,
    1,
    "cold historical aggregate is visible on the first response",
  );
  assert.equal(await historyPage.locator(".shift-order").count(), 0);
  assert.match(await historyPage.locator(".shift-venue").innerText(), /700 ₽/);
  assert.equal(
    await historyPage.locator(".shift-summary-main dd").innerText(),
    "—",
  );
  await historyPage.close();

  for (const [mode, label] of [
    ["source-error", "Не удалось обновить"],
    ["source-expired", "Данные устарели"],
  ]) {
    scenario = mode;
    shiftCalls = 0;
    const sourcePage = await context.newPage();
    await sourcePage.goto("https://dashboard.chaika.team/shift-now");
    await sourcePage.getByText(label).first().waitFor();
    assert.equal(shiftCalls, 1);
    assert.match(
      await sourcePage.locator(".shift-venue").innerText(),
      /Нет данных/,
    );
    assert.equal(await sourcePage.locator(".shift-order").count(), 0);
    assert.equal(
      await sourcePage.locator(".shift-summary-main dd").innerText(),
      "—",
    );
    await sourcePage.close();
  }

  scenario = "warm";
  shiftCalls = 0;
  const warmPage = await context.newPage();
  await warmPage.goto("https://dashboard.chaika.team/shift-now");
  await warmPage.getByText("450 ₽").first().waitFor();
  assert.equal(
    shiftCalls,
    1,
    "warm cached response renders without another poll",
  );
  await warmPage.close();

  scenario = "always-waiting";
  shiftCalls = 0;
  const boundedPage = await context.newPage();
  await boundedPage.goto("https://dashboard.chaika.team/shift-now");
  await boundedPage.getByText("Ожидаем обновление").first().waitFor();
  await boundedPage.waitForTimeout(16500);
  assert.equal(
    shiftCalls,
    6,
    "five short polls then normal interval, with no tight loop",
  );
  await boundedPage.close();

  shiftCalls = 0;
  const hiddenPage = await context.newPage();
  await hiddenPage.goto("https://dashboard.chaika.team/shift-now");
  await hiddenPage.getByText("Ожидаем обновление").first().waitFor();
  await hiddenPage.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await hiddenPage.waitForTimeout(3200);
  assert.equal(shiftCalls, 1, "hidden tab cancels the pending short poll");
  const resumed = hiddenPage.waitForResponse(
    (response) => new URL(response.url()).pathname === "/api/shift-now",
  );
  await hiddenPage.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await resumed;
  assert.equal(shiftCalls, 2, "returning to the tab checks once");
  await hiddenPage.close();
  await new Promise((resolve) => setTimeout(resolve, 3200));
  assert.equal(shiftCalls, 2, "unmount stops the pending poll");
  await context.close();
  console.log(
    "PASS: cold and warm Shift Now, bounded polls, historical fallback, error and permission handling",
  );
} finally {
  await browser.close();
}
