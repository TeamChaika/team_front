import assert from "node:assert/strict";
import { verifyPriceComparison, withPriceComparison } from "./purchasePriceHistory.mjs";

const cutoff = "2026-09-09";
const reportUrl = "https://client.example.test/purchase-prices";
const receipt = (date, price, supplier = "Тестовый поставщик") => ({
  date, price, amount: "1", sum: price,
  lines: [{
    document_id: "invoice-" + date, document_number: date, num: 1, num_occurrence: 1,
    supplier, store: "Тестовый склад", department: null, receipt_route: "direct",
    amount: "1", sum: price, price, last_seen_at: date,
  }],
});
const missingSupplierName = "92000000-0000-4000-8000-000000000001";
const earlier = receipt("2026-07-15", "100", missingSupplierName);
const rows = Array.from({ length: 54 }, (_, i) => {
  const date = ["2026-09-08", cutoff][i] ?? (i === 53 ? "2026-10-09" : "2026-10-08");
  const row = {
    product_id: `90000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    product: "Ингредиент " + i,
    unit_id: "91000000-0000-4000-8000-000000000001",
    unit: "кг",
    scope_label: "Вся сеть",
    linked: false,
    current: receipt(date, "120.12345"),
    previous: { ...earlier, date_from: earlier.date, count: 1, receipts: [earlier] },
    delta: "20.12345",
    percent: "20.12345",
  };
  return i === 53 ? withPriceComparison(row) : row;
});

export async function verifyPurchasePrices(context, meta) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let stage = "pending";
  let preparing = true;
  try {
    await page.clock.install({ time: new Date("2026-10-09T12:00:00Z") });
    await page.route("**/api/me", (route) => route.fulfill({
      json: {
        ...meta,
        user: { ...meta.user, role: "manager" },
        departments: meta.departments.slice(0, 1),
        sections: ["purchase-prices", "invoices", "products"],
        warehouse_scope: { mode: "all", warehouse_ids: [] },
        warehouse_purchases_enabled: false,
      },
    }));
    await page.route("**/api/saas-tenant/*/support/events", (route) => route.fulfill({ status: 204 }));
    await page.route("**/api/purchase-prices?*", (route) => {
      const params = new URL(route.request().url()).searchParams;
      assert.equal(params.get("kind"), "receipts");
      const recent = params.get("recent_only") === "true";
      if (recent) assert.equal(params.get("recent_period"), "month");
      assert.equal(params.get("include_impact"), "true");
      for (const key of ["sort", "page", "product", "threshold", "direction", "department_id"]) {
        assert.equal(params.has(key), false, key);
      }
      if (preparing) {
        preparing = false;
        return route.fulfill({
          status: 503,
          headers: { "Retry-After": "15" },
          json: { detail: "Обновляем закупочные цены. Повторите через несколько секунд." },
        });
      }
      const reported = rows.filter((row) => !recent || row.current.date >= cutoff);
      return route.fulfill({ json: {
        kind: params.get("kind"), exclude_household: params.get("exclude_household") === "true",
        recent_only: recent, recent_since: cutoff, rows: reported, history_size: 6,
        stats: { observations: reported.length, no_previous: 0, invalid: 0, unchanged: 0, short_history: reported.length },
        impact_period: stage === "pending" ? { status: "pending" } : {
          status: "ready", target_end: "2026-10-08",
          start: stage === "fallback" ? "2026-09-08" : "2026-09-09",
          end: stage === "fallback" ? "2026-10-07" : "2026-10-08",
          coverage: { complete: true, loaded_days: 30, days: 30, missing_dates: [], partial_dates: [], mismatch_dates: [] },
        },
      } });
    });
    await page.route("**/api/purchase-prices/history?*", (route) => {
      const params = new URL(route.request().url()).searchParams;
      const row = rows.find((candidate) => candidate.product_id === params.get("product_id"));
      assert.ok(row);
      assert.equal(params.get("unit_id"), row.unit_id);
      assert.equal(params.get("linked"), "false");
      assert.equal(params.get("kind"), "receipts");
      assert.equal(params.has("recent_only") || params.has("recent_period"), false);
      return route.fulfill({ json: row });
    });
    await page.route("**/api/resources/products/**", (route) => {
      const id = new URL(route.request().url()).pathname.split("/").at(-1);
      const row = rows.find((candidate) => candidate.product_id === id);
      assert.ok(row);
      return route.fulfill({ json: { header: { id, name: row.product }, items: [], columns: [], provenance: null } });
    });

    await page.goto(reportUrl);
    const recent = page.getByRole("checkbox", { name: /Были поступления за последний месяц/ });
    const heading = (count) => page.getByRole("heading", { name: "Закупочные цены · " + count, exact: true });
    const firstItem = page.locator("table tbody tr").first();
    await page.getByRole("alert").getByText("Обновляем закупочные цены. Повторите через несколько секунд.").waitFor();
    await page.getByRole("button", { name: "Повторить", exact: true }).waitFor();
    await page.clock.fastForward(15_100);
    await heading(53).waitFor();
    assert.equal(await recent.isChecked(), true);
    await firstItem.getByRole("link", { name: "Ингредиент 53", exact: true }).waitFor();
    await verifyPriceComparison(page, "Ингредиент 53");
    await page.getByRole("button", { name: "Сначала ранние поступления" }).click();
    await firstItem.getByRole("link", { name: "Ингредиент 1", exact: true }).waitFor();
    await recent.click();
    await heading(54).waitFor();
    assert.equal(await recent.isChecked(), false);
    await firstItem.getByRole("link", { name: "Ингредиент 0", exact: true }).waitFor();
    await recent.click();
    await heading(53).waitFor();
    assert.equal(await recent.isChecked(), true);
    await firstItem.getByRole("button", { name: /Сравнение за один день закупок/ }).click();
    const dialog = page.getByRole("dialog");
    const earlierRow = dialog.getByRole("row").filter({
      has: page.getByRole("cell", { name: "15.07.2026", exact: true }),
    });
    await earlierRow.getByText("Название не найдено", { exact: true }).waitFor();
    assert.ok(!(await earlierRow.innerText()).includes(missingSupplierName));
    await dialog.getByRole("link", {name: "Накладная №2026-07-15", exact: true}).waitFor();
    await dialog.getByRole("link", {name: "Накладная №2026-09-09", exact: true}).waitFor();
    await dialog.getByRole("button", { name: "Закрыть сравнение накладных" }).click();
    await dialog.waitFor({ state: "hidden" });

    await page.getByRole("combobox", { name: "Направление", exact: true }).click();
    await page.getByRole("option", { name: "Подорожало", exact: true }).click();
    await page.getByRole("button", { name: "Далее", exact: true }).click();
    const secondPage = page.getByText("51–53 из 53", { exact: true });
    await secondPage.waitFor();
    const saved = page.url();
    assert.equal(new URL(saved).searchParams.get("direction"), "rise");
    assert.equal(new URL(saved).searchParams.get("sort"), "date_asc");
    const productName = await firstItem.getByRole("link").innerText();
    const savedProduct = firstItem.getByRole("link", { name: productName, exact: true });
    for (const browserBack of [false, true]) {
      await savedProduct.click();
      const back = page.getByRole("link", { name: "Назад к закупочным ценам" });
      await back.waitFor();
      if (browserBack) await page.goBack();
      else await back.click();
      await secondPage.waitFor();
      await savedProduct.waitFor();
      assert.equal(page.url(), saved);
    }
    await page.reload();
    await secondPage.waitFor();
    await page.getByText("Расчёт обновляется", { exact: true }).waitFor();
    await page.bringToFront();
    assert.equal(await page.evaluate(() => document.hidden), false);
    for (const [nextStage, displayedEnd] of [["fallback", "07.10.2026"], ["ready", "08.10.2026"]]) {
      stage = nextStage;
      const refreshed = page.waitForResponse((res) => new URL(res.url()).pathname === "/api/purchase-prices");
      await page.clock.fastForward(121_000);
      await refreshed;
      await page.getByText(/Влияние за неделю — оценка по техкартам и продажам/).filter({ hasText: displayedEnd }).waitFor();
      await secondPage.waitFor();
      await savedProduct.waitFor();
      assert.equal(page.url(), saved);
    }

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: /CSV · все найденные/ }).click(),
    ]);
    const stream = await download.createReadStream();
    stream.setEncoding("utf8");
    let csv = "";
    for await (const chunk of stream) csv += chunk;
    const lines = csv.trim().split("\r\n");
    assert.equal(lines.length, 54);
    assert.match(lines[1], /"Ингредиент 1"/);
    assert.match(lines.at(-1), /"Ингредиент 53"/);
    assert.match(csv, /"120,12345"/);
    assert.doesNotMatch(csv, /"Ингредиент 0"/);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}

export async function verifyWarehousePrices(context, meta, artifacts) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const today = "2026-10-09", past = "2026-10-04", earlierDate = "2026-10-02";
  const product = "Тестовая крупа", store = "Склад горячего цеха";
  let enabled = true;
  let awaitingStock = false;
  const warehouse = {
    ...rows[0], store, store_id: "store1", supplier: "Учебная ферма", product,
    document_number: past, document_id: "invoice-" + past,
    current: receipt(past, "115", "Учебная ферма"),
    previous: { ...receipt(earlierDate, "100"), count: 1, date_from: earlierDate, receipts: [receipt(earlierDate, "100")] },
    stock_price: "125", stock_percent: "-8", stock_reason: null, stock_as_of: "2026-10-03T23:59:59",
    morning_at: today + "T06:00:00Z", morning_amount: "0", morning_reason: null,
    delta: "15", percent: "15", lot_delta: "15",
  };
  warehouse.current.lines[0].store = store;
  warehouse.previous.receipts[0].lines[0].store = store;
  const earlierPurchase = {
    ...warehouse, current: receipt(earlierDate, "100"), document_id: "invoice-" + earlierDate,
    document_number: earlierDate, previous: { price: null, date:null, count:0, receipts:[] },
    stock_price: null, stock_percent:null, stock_reason:"missing", stock_as_of:null, percent:null, delta:null,lot_delta:null,
  };
  try {
    await page.route("**/api/me", (route) => route.fulfill({ json: {
      ...meta, user: { ...meta.user, role:"manager" }, departments:meta.departments.slice(0,1),
      warehouse_purchases_enabled: enabled,
      sections:["purchase-prices","balances","invoices"],warehouse_scope:{ mode:"selected",warehouse_ids:["store1"] },
    }}));
    await page.route("**/api/purchase-prices?*", (route) => {
      const params = new URL(route.request().url()).searchParams;
      if (!enabled) {
        assert.equal(params.get("kind"), "receipts");
        return route.fulfill({ json: {
          kind: "receipts", rows:[rows[3]], recent_only:true, recent_since:cutoff,
          exclude_household:true, history_size:6, stats:{ observations:1 },
        }});
      }
      assert.equal(params.get("kind"),"warehouse");
      assert.equal(params.has("include_impact"),false);
      return route.fulfill({ json: {
        kind:"warehouse", rows:[awaitingStock
          ? { ...warehouse, morning_amount: null, morning_reason: "missing" }
          : warehouse], recent_only:true, recent_since:cutoff, exclude_household:true,
        history_size:6, stats:{ observations:1 }, comparison_method:"warehouse_previous",
      }});
    });
    await page.route("**/api/purchase-prices/history?*", (route) => {
      const params = new URL(route.request().url()).searchParams;
      assert.equal(params.get("store_id"),warehouse.store_id);
      assert.equal(params.get("kind"),"warehouse");
      assert.equal(params.has("linked"), false);
      assert.equal(params.get("product_id"), warehouse.product_id);
      assert.equal(params.get("unit_id"), warehouse.unit_id);
      assert.ok([warehouse.document_id, earlierPurchase.document_id].includes(params.get("document_id")));
      return route.fulfill({ json: params.get("document_id") === earlierPurchase.document_id ? earlierPurchase : warehouse });
    });
    await page.goto("https://dashboard.chaika.team/purchase-prices");
    await page.getByRole("heading",{name:"Закупочные цены · 1"}).waitFor();
    for (const width of [1440,390]) {
      await page.setViewportSize({width,height:860});
      const row = page.locator(".warehouse-price-table tbody tr").first();
      const content = (await row.innerText()).replace(/\s+/g," ");
      for (const expected of [store, "Учебная ферма", "+15%", "-8%", "0 кг", "09.10.2026", "04.10.2026", "02.10.2026"]) {
        assert.ok(content.includes(expected), expected + " in " + content);
      }
      // Returning focus to the desktop row can leave the page scrolled below the sticky header.
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth + 1));
      const actions = await page.locator(".topbar-actions").boundingBox();
      const trigger = page.locator(".restaurant-picker-trigger");
      const venue = page.locator(".mobile-filter-pill-venue");
      const picker = await (width < 700 ? venue : trigger).boundingBox();
      if (width < 700) {
        assert.match(await venue.innerText(), /Все рестораны/);
        assert.equal(await page.locator(".mobile-filter-pill").count(), 1);
        await venue.click();
        await trigger.click();
        await page.getByLabel("Поиск ресторанов").waitFor();
        await page.keyboard.press("Escape");
        await page.locator(".mobile-filter-sheet-done").click();
      }
      assert.ok(actions.y + actions.height <= picker.y, "header actions overlap the restaurant picker");
      if (width < 700) assert.ok(await row.evaluate((r) => r.scrollWidth <= r.clientWidth + 1));
      if (artifacts) await page.screenshot({path: artifacts + "/warehouse-" + width + ".png", fullPage:true, animations:"disabled"});
      await row.getByRole("button",{name:/Динамика цены/}).click();
      const dialog=page.getByRole("dialog");
      const summary=dialog.getByRole("region",{name:"Сравнение закупочной цены"});
      await summary.getByText("Остаток в 09:00 МСК").waitFor();
      assert.ok((await summary.innerText()).includes("09.10.2026"));
      if (artifacts) await page.screenshot({path: artifacts + "/warehouse-detail-" + width + ".png", animations:"disabled"});
      await dialog.getByRole("button",{name:"Сравнить закупку по накладной " + earlierDate}).click();
      await summary.getByText("Нет данных об остатке").waitFor();
      await dialog.getByRole("button",{name:"К последней закупке"}).click();
      await summary.getByText("-8%", {exact:true}).waitFor();
      await dialog.getByRole("button",{name:"Закрыть сравнение накладных"}).click();
      await dialog.waitFor({state:"hidden"});
    }
    // The report opened as the 09:00 snapshot was still being read. A real
    // zero becomes visible without a manual reload, even on an already open tab.
    await page.clock.install({ time: new Date(today + "T09:00:02+03:00") });
    awaitingStock = true;
    await page.goto("https://dashboard.chaika.team/purchase-prices");
    const table = page.locator(".warehouse-price-table");
    await table.getByText("Нет данных об остатке").waitFor();
    awaitingStock = false;
    await page.clock.fastForward(121_000);
    await table.getByText(/0 кг/).waitFor({ timeout: 5000 });
    enabled = false;
    await page.goto("https://dashboard.chaika.team/purchase-prices?kind=warehouse");
    const network = page.locator(".mobile-filter-pill-venue");
    await network.waitFor();
    assert.match(await network.innerText(), /Вся сеть/);
    await network.click();
    await page.getByText("Закупочные цены по сети · все доступные заведения").waitFor();
    assert.equal(await page.locator(".restaurant-picker-trigger").count(), 0);
    await page.locator(".mobile-filter-sheet-done").click();
    await page.getByRole("heading",{name:"Закупочные цены · 1"}).waitFor();
    assert.equal(await page.locator(".warehouse-price-table").count(), 0);
    assert.deepEqual(errors,[]);
  } finally {
    await page.close();
  }
}
