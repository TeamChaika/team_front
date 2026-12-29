import assert from "node:assert/strict";

export const salesDepartments = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    name: "Север",
    sync_enabled: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    name: "Юг",
    sync_enabled: true,
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    name: "Запад",
    sync_enabled: false,
  },
];

export function salesResponse(params, available = salesDepartments) {
  const start = params.get("start");
  const end = params.get("end");
  const ids = params.getAll("department_id");
  const venues = available.filter((v) => ids.length
    ? ids.includes(v.id)
    : (params.get("sync_only") !== "true" || v.sync_enabled) &&
      (params.get("include_archived") !== "false" || !v.archived));
  const paused = end === "2026-10-09" && venues.some((v) => !v.sync_enabled);
  const rows = paused
    ? []
    : venues.map(({ id, name }, ordinal) => ({
        business_date: start,
        department_id: id,
        department: name,
        report_id: "20000000-0000-4000-8000-000000000001",
        ordinal,
        dimensions: {},
        revenue: 150,
        cost: 40,
        checks: 2,
        guests: 3,
        reviewed: end !== "2026-10-09",
      }));
  return {
    start,
    end,
    rows,
    complete: !paused,
    loaded_dates: paused ? [] : [start],
    missing_dates: paused ? [start] : [],
    totals: {
      revenue: paused ? null : 150 * rows.length,
      cost: paused ? null : 40 * rows.length,
      gross_profit: paused ? null : 110 * rows.length,
      average_check: paused ? null : 75,
      checks: paused ? null : 2 * rows.length,
      guests: paused ? null : 3 * rows.length,
    },
    live:
      end === "2026-10-09"
        ? paused
          ? { source: "stored", status: "sync_paused", stale: true }
          : { source: "iiko_api", stale: false }
        : undefined,
  };
}

export async function verifySalesScopes(page) {
  const picker = page.getByRole("button", { name: /Выбор ресторанов/ });
  const cards = [
    "Выручка",
    "Себестоимость продаж",
    "Валовая прибыль",
    "Средний чек",
  ].map((name) =>
    page
      .getByRole("link", { name: `${name} — открыть расшифровку` })
      .locator("strong"),
  );
  await page.getByRole("link", { name: "Продажи", exact: true }).click();
  await cards[0].waitFor();
  assert.deepEqual(await Promise.all(cards.map((c) => c.innerText())), [
    "300,00 ₽",
    "80,00 ₽",
    "220,00 ₽",
    "75,00 ₽",
  ]);
  assert.equal(await page.locator(".page-title p").count(), 0);
  assert.equal(await page.locator(".report-summary").count(), 0);
  const tableHeading = page.locator(".panel-heading").filter({
    has: page.getByRole("heading", { name: "По ресторанам", exact: true }),
  });
  assert.equal(await tableHeading.locator("small").innerText(), "2 строки");
  assert.match(await picker.innerText(), /2 из 3/);
  assert.doesNotMatch(
    await page.locator("main").innerText(),
    /Контрольные суммы совпадают|Сверка с вашими отчётами iiko ожидается|Дней с данными:/,
  );
  const rows = page.locator("section.panel").getByRole("row");
  assert.deepEqual(await rows.getByRole("link").allTextContents(), [
    "Север",
    "Юг",
  ]);
  const [dl] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Excel", exact: true }).click(),
  ]);
  const stream = await dl.createReadStream();
  assert.match(dl.suggestedFilename(), /\.xlsx$/);
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  // The local XLSX writer stores the worksheet as an uncompressed ZIP member.
  const workbook = Buffer.concat(chunks).toString("utf8");
  assert.match(workbook, /^PK\x03\x04/);
  assert.match(workbook, /Север/);
  assert.match(workbook, /Юг/);
  assert.doesNotMatch(workbook, /Запад/);
  assert.match(workbook, /<c r="C2" t="n"><v>150<\/v>/);

  await rows.getByRole("link", { name: "Север" }).click();
  const detail = page.getByRole("dialog");
  await detail.getByRole("cell", { name: "Север" }).waitFor();
  assert.equal(await detail.getByRole("cell", { name: "Запад" }).count(), 0);
  await detail.getByRole("button", { name: "Закрыть строку отчёта" }).click();

  // Explicitly requesting all venues must not silently continue showing two.
  await picker.click();
  await page.getByRole("checkbox", { name: "Все рестораны (3)" }).check();
  await page.getByRole("button", { name: "Применить" }).click();
  await page.getByRole("heading", { name: "Ничего не найдено" }).waitFor();
  assert.equal(await cards[0].innerText(), "—");
  await picker.click();
  await page.getByRole("checkbox", { name: /С синхронизацией/ }).check();
  await page.getByRole("button", { name: "Применить" }).click();
  await rows.getByRole("link", { name: "Север" }).waitFor();

  await page.getByRole("button", { name: "Последний день OLAP" }).click();
  await rows.getByRole("link", { name: "Запад" }).waitFor();
  assert.match(await picker.innerText(), /Все рестораны \(3\)/);
  assert.equal(await cards[0].innerText(), "450,00 ₽");

  // An explicit venue stays selected across period changes, including a paused venue.
  await picker.click();
  await page.getByLabel("Запад", { exact: true }).check();
  await page.getByRole("button", { name: "Применить" }).click();
  await page.getByText("150,00 ₽", { exact: true }).first().waitFor();
  await page.getByRole("button", { name: "Сегодня · iiko" }).click();
  await page.getByRole("heading", { name: "Ничего не найдено" }).waitFor();
  assert.match(await picker.innerText(), /Запад/);
  assert.equal(await cards[0].innerText(), "—");
  assert.doesNotMatch(
    await page.locator("main").innerText(),
    /Недостаточно данных за выбранный период|Сохранённые строки доступны|Сегодня · сохранённые данные|Синхронизация с iiko приостановлена/,
  );

  // Each complete-report KPI can have an independent zero or missing value.
  const cases = [
    {
      totals: { revenue: null, cost: 12, gross_profit: null, average_check: 0 },
      expected: ["—", "12,00 ₽", "—", "0,00 ₽"],
    },
    {
      totals: { revenue: 0, cost: null, gross_profit: 0, average_check: null },
      expected: ["0,00 ₽", "—", "0,00 ₽", "—"],
    },
  ];
  const reportUrl = "**/api/sales/daily?*";
  for (const { totals, expected } of cases) {
    const handler = (route) => {
      const report = salesResponse(new URL(route.request().url()).searchParams);
      return route.fulfill({
        json: { ...report, totals: { ...report.totals, ...totals } },
      });
    };
    await page.route(reportUrl, handler);
    await page.reload();
    await cards[0].waitFor();
    assert.deepEqual(
      await Promise.all(cards.map((c) => c.innerText())),
      expected,
    );
    await page.unroute(reportUrl, handler);
  }

  const withDiscrepancy = (route) => {
    const report = salesResponse(new URL(route.request().url()).searchParams);
    const [venue] = report.rows;
    return route.fulfill({
      json: {
        ...report,
        reconciliation_issues: [{
          date: report.start,
          department_id: venue.department_id,
          department: venue.department,
          report: "hours",
          field: "DishDiscountSumInt",
          daily: "150",
          actual: "140",
          delta: "-10",
        }],
      },
    });
  };
  await page.route(reportUrl, withDiscrepancy);
  await page.reload();
  await page.getByText("Есть расхождения между отчётами", { exact: true }).waitFor();
  await page.getByText("Показать расхождения", { exact: true }).click();
  await page.getByText(/Север.*Выручка.*разница -10/).waitFor();
  await page.unroute(reportUrl, withDiscrepancy);
}
