// Real built Dashboard in a browser. No request leaves this fixture.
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
const venue = "10000000-0000-4000-8000-000000000001";
const store = "10000000-0000-4000-8000-000000000002";
const product = "10000000-0000-4000-8000-000000000003";
const query = new URLSearchParams({
  kind: "warehouse",
  store,
  product,
  sort: "date",
  threshold: "5",
  direction: "rise",
});
const errors = [];
try {
  for (const owner of [true, false]) {
    const role = owner ? "owner" : "manager";
    const page = await browser.newPage({
      viewport: { width: owner ? 1440 : 390, height: 900 },
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(7500);
    page.on("pageerror", (e) => errors.push(e.message));
    const questions = [];
    let briefs = 0;
    await page.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (
        url.origin === origin &&
        req.method() === "GET" &&
        !url.pathname.startsWith("/api/")
      ) {
        const file = url.pathname.startsWith("/assets/")
          ? url.pathname.slice(1)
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
      const json = (data) => route.fulfill({ json: data, headers });
      if ([origin, "https://xx.chaika.team"].includes(url.origin)) {
        if (req.method() === "GET") {
          switch (url.pathname) {
            case "/api/me":
              return json({
                user: { id: "fixture", role, display_name: "Тест" },
                profit_loss_access: owner ? "owner" : "manager",
                warehouse_purchases_enabled: true,
                shift_now_enabled: true,
                documents_enabled: true,
                sections: [
                  "purchase-prices",
                  "overview",
                  "sales",
                  "transfers",
                  ...(owner ? ["writeoffs"] : []),
                  "profit-loss",
                ],
                departments: [{ id: venue, name: "Кафе", sync_enabled: true }],
                warehouse_scope: { mode: "all", warehouse_ids: [] },
                today: "2026-10-09",
                sales_dates: ["2026-10-09"],
                balance_dates: [],
              });
            case "/api/purchase-prices":
              return json({
                kind: "warehouse",
                rows: [],
                recent_only: true,
                exclude_household: true,
                history_size: 6,
                stats: { observations: 0 },
              });
            case "/api/assistant/status":
              return json({
                configured: true,
                provider: "timeweb",
                requests_per_hour: 20,
              });
            case "/api/assistant/briefing":
              briefs++;
              return json({
                day: "2026-10-08",
                generated_at: "2026-10-09T09:00:00+03:00",
                items: [
                  {
                    text: "Учебная выручка 300 ₽",
                    href: "/?start=2026-10-08",
                    priority: true,
                  },
                  { text: "Нет доступа", href: "/balances", priority: false },
                ],
              });
          }
        }
        if (
          req.method() === "POST" &&
          url.pathname === "/api/assistant/messages"
        ) {
          const body = req.postDataJSON();
          questions.push(body);
          return json({
            id: "test",
            context: body.context,
            turns: [
              {
                id: "one",
                question: body.question,
                answer: "Ответ по отчёту",
                sources:
                  body.context.mode === "analytics"
                    ? [
                        {
                          kind: "link",
                          label: "Списания iiko",
                          href: "/writeoffs?view=analytics&start=2026-10-03&end=2026-10-09",
                        },
                      ]
                    : [],
              },
            ],
          });
        }
      }
      errors.push(req.method() + " " + url.pathname);
      return route.abort();
    });
    await page.goto(origin + "/purchase-prices?" + query);
    await page.locator(".price-assistant-launch button").waitFor();
    await page
      .locator(
        owner ? "#site-assistant-trigger" : ".price-assistant-launch button",
      )
      .click();
    const rail = page.locator("#site-assistant");
    await rail.getByText("Закупки по складам", { exact: true }).waitFor();
    assert.equal(questions.length, 0);
    assert.equal(briefs, 0);
    await rail.getByRole("button", { name: /Где партия/ }).click();
    await rail.getByText("Ответ по отчёту").waitFor();
    const ctx = questions[0].context;
    assert.deepEqual(
      [
        ctx.mode,
        ctx.kind,
        ctx.warehouse_store,
        ctx.warehouse_product,
        ctx.warehouse_sort,
        ctx.threshold,
        ctx.direction,
      ],
      ["purchases", "warehouse", store, product, "date", 5, "rise"],
    );
    assert.ok(!("explicitReport" in ctx));
    await rail.getByRole("button", { name: "Новый диалог" }).click();
    await rail.getByText("Весь бизнес", { exact: true }).click();
    await rail
      .getByRole("button", { name: /Сколько открытых заказов/ })
      .waitFor();
    const writeoffs = rail.getByRole("button", {
      name: "Какие списания были за последние 7 дней?",
      exact: true,
    });
    assert.equal(await writeoffs.count(), owner ? 1 : 0);
    if (owner) {
      await rail.getByRole("link", { name: /Учебная выручка/ }).waitFor();
      assert.equal(await rail.getByText("Нет доступа").count(), 0);
      assert.ok(briefs > 0);
      assert.equal(questions.length, 1);
      await writeoffs.click();
      await rail.getByText("Ответ по отчёту").waitFor();
      assert.equal(questions[1].context.mode, "analytics");
      await rail.getByText("Источники · 1").click();
      const source = rail.getByRole("link", { name: "Списания iiko" });
      assert.equal(await source.getAttribute("target"), "_blank");
      assert.match(
        await source.getAttribute("href"),
        /view=analytics&start=2026-10-03&end=2026-10-09/,
      );
    } else {
      assert.equal(await rail.getByText("Сегодня в фокусе").count(), 0);
      assert.equal(
        await rail
          .getByRole("button", { name: /операционная прибыль/ })
          .count(),
        0,
      );
      assert.equal(briefs, 0);
      assert.ok(
        await rail.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS: warehouse filters via header and report, explicit question, owner briefing, manager mobile",
  );
} finally {
  await browser.close();
}
