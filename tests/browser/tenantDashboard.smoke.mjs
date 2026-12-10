// Built application UI smoke. All hosts and API responses are synthetic;
// no real account, company, payment or external request is used.
import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import {
  salesDepartments,
  salesResponse,
  verifySalesScopes,
} from "./salesScope.mjs";
import { verifyOverviewScope } from "./overviewScope.mjs";
import { verifyPurchasePrices } from "./purchasePrices.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const build = path.resolve(process.env.DASHBOARD_DIST || "dist");
const entryHtml = process.env.DASHBOARD_HTML || "index.html";
const artifacts = path.resolve(
  process.env.BROWSER_ARTIFACTS || "/tmp/restcontrol-browser",
);
await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  ...(process.env.BROWSER_CHANNEL
    ? { channel: process.env.BROWSER_CHANNEL }
    : {}),
});
const company = {
  id: "66666666-6666-4666-8666-666666666666",
  slug: "test-customer",
  name: "Тестовый ресторан",
};
const user = {
  id: "77777777-7777-4777-8777-777777777777",
  username: "owner@example.test",
  display_name: "Владелец сервиса",
  role: "owner",
};
const sections = [
  "overview",
  "indicators",
  "sales",
  "deposits",
  "cash-shifts",
  "invoices",
  "purchase-prices",
  "outgoing",
  "transfers",
  "writeoffs",
  "products",
  "charts",
  "balances",
  "employees",
  "events",
  "status",
  "management",
];
const unexpected = [];
const pageErrors = [];
let indicatorQueries = 0;
let fullReady = true;
let available = true;
let setupAvailable = false;
let loggedIn = true;
let workingAvailable;
let contextWorkingOverride;
let canManage = true;
let assignedSections = sections;
let actorKind = "platform_owner";
let featureReadiness;
let paymentSurface = false;
let workspaceRequests = 0;
let dashboardSessionRequests = 0;
const guestCode = "S".repeat(32);
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      url.origin === "https://client.example.test" &&
      !url.pathname.startsWith("/api/")
    ) {
      const asset = url.pathname.startsWith("/assets/")
        ? url.pathname.slice(1)
        : entryHtml;
      if (asset.includes("..")) return route.abort();
      const contentType = asset.endsWith(".js")
        ? "text/javascript"
        : asset.endsWith(".css")
          ? "text/css"
          : "text/html";
      return route.fulfill({
        body: await readFile(path.join(build, asset)),
        contentType,
      });
    }
    if (url.origin !== "https://client.example.test") {
      unexpected.push(request.url());
      return route.abort();
    }
    const headers = {
      "access-control-allow-origin": "https://client.example.test",
      "access-control-allow-credentials": "true",
      "access-control-allow-headers": "content-type,x-csrf-token",
      "access-control-allow-methods": "GET,POST,OPTIONS",
    };
    const json = (body, status = 200) =>
      route.fulfill({ status, headers, json: body });
    if (request.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    switch (url.pathname) {
      case `/api/guest-links/${guestCode}`:
        assert.equal(request.method(), "GET");
        return json({
          id: "88888888-8888-4888-8888-888888888888",
          amount_minor: 10000,
          currency: "RUB",
          restaurant: "Тестовое заведение",
          status: "created",
        });
      case "/api/saas-context":
        return json({
          surface: paymentSurface ? "payment" : "tenant",
          ...(paymentSurface
            ? {
                payment_origin: "https://client.example.test",
                api_origin: "https://client.example.test",
              }
            : {}),
          company,
          platform_origin: "https://platform.example.test",
          full_dashboard_ready: fullReady,
          working_dashboard_available:
            contextWorkingOverride ?? workingAvailable,
          feature_readiness: featureReadiness,
          full_dashboard_available: available,
          setup_available: setupAvailable,
        });
      case "/api/saas-tenant/test-customer/auth/me":
        return loggedIn
          ? json({
              user,
              company,
              actor: {
                kind: actorKind,
                company_id: company.id,
                auth_user_id: user.id,
              },
              must_change_password: false,
              csrf_token: "synthetic-csrf",
            })
          : json({ detail: "Войдите" }, 401);
      case "/api/saas-tenant/test-customer/workspace":
        workspaceRequests++;
        return json({
          company: {
            ...company,
            modules: { analytics: true, documents: true, deposits: true },
          },
          admin: user,
          mode: "production",
          business_modules_ready: true,
          full_dashboard_available: available,
          full_dashboard_ready: fullReady,
          working_dashboard_available: workingAvailable,
          setup_available: setupAvailable,
          feature_readiness: featureReadiness,
        });
      case "/api/saas-tenant/test-customer/dashboard/me":
        dashboardSessionRequests++;
        return json(
          {
            detail: {
              code: "full_portal_required",
              message: "Используйте основной кабинет",
            },
          },
          403,
        );
      case "/api/me":
        dashboardSessionRequests++;
        if (
          setupAvailable &&
          !workingAvailable &&
          !fullReady &&
          !available &&
          actorKind !== "platform_owner"
        )
          return json(
            {
              detail: {
                code: "setup_owner_required",
                message: "Настройка доступна владельцу платформы",
              },
            },
            403,
          );
        return json({
          user,
          departments: salesDepartments,
          warehouse_scope: {
            mode: "selected",
            warehouse_ids: ["30000000-0000-4000-8000-000000000001"],
          },
          sales_dates: ["2026-10-08"],
          live_sales_enabled: true,
          balance_dates: [],
          sections: assignedSections,
          can_manage: canManage,
          feature_readiness: featureReadiness,
          documents_enabled: true,
          modules: ["iiko", "deposits"],
          today: "2026-10-09",
        });
      case "/api/profile/telegram":
        return json({ available: false, linked: false });
      case "/api/sales/daily":
        return json(salesResponse(url.searchParams));
      case "/api/indicators/filters":
        return json({ filters: [], options: {}, sync: {} });
      case "/api/indicators/query": {
        assert.equal(request.method(), "POST");
        assert.equal(request.headers()["x-csrf-token"], "synthetic-csrf");
        const body = request.postDataJSON();
        assert.equal(body.start, "2026-10-09");
        assert.equal(body.end, "2026-10-09");
        indicatorQueries++;
        if (indicatorQueries === 1)
          return json({ status: "loading", retry_after: 1 });
        const current = {
          start: body.start,
          end: body.end,
          date: body.end,
          partial: true,
          available: true,
          observed_at: "2026-10-09T12:00:00Z",
          totals: {
            quantity: indicatorQueries >= 4 ? 45 : 42,
            checks: 7,
            guests: 8,
            revenue: 1234,
          },
        };
        return json({
          status: "ready",
          source: "iiko_api",
          observed_at: "2026-10-09T12:00:00Z",
          ...(indicatorQueries === 3
            ? { stale: true, refresh_error: "provider_unavailable" }
            : {}),
          current,
          previous: {
            ...current,
            start: body.previous_start,
            end: body.previous_end,
            date: body.previous_end,
            totals: { quantity: 30, checks: 6, guests: 7, revenue: 1000 },
          },
        });
      }
      case "/api/management/accounts":
        return json({
          users: [],
          sections: [],
          departments: [],
          warehouses: [],
          venues: [],
        });
      case "/api/management/operation-settings":
        assert.equal(request.method(), "GET");
        return json({
          revision: 1,
          sync: { mode: "all", department_ids: [] },
          writeoff: { mode: "all", store_ids: [] },
          waybill: { mode: "all", store_ids: [] },
          departments: [],
          stores: [],
          updated_at: null,
          updated_by: null,
        });
      case "/api/management/venues":
        return json({ venues: [], terminals: [], tenant_payments: true });
      case "/api/management/operation-settings":
        assert.equal(request.method(), "GET");
        return json({
          revision: 0,
          sync: { mode: "all", department_ids: [] },
          writeoff: { mode: "all", store_ids: [] },
          waybill: { mode: "all", store_ids: [] },
          departments: [],
          stores: [],
          updated_at: null,
          updated_by: null,
        });
      case "/api/assistant/status":
        return json({ enabled: false, available: false });
      case "/api/auth/recovery/telegram":
        return json({
          available: true,
          url: "https://t.me/TestCompanyBot?start=recover",
        });
      default:
        unexpected.push(request.method() + " " + request.url());
        return json({ detail: "Unexpected test request" }, 500);
    }
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const initialMeta = page
    .waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/me",
    )
    .then((response) => response.json());
  await page.goto("https://client.example.test/profile");
  await page.getByRole("link", { name: "Управление", exact: true }).waitFor();
  await page
    .getByRole("heading", { name: "Мой профиль", exact: true })
    .waitFor();
  for (const label of [
    "Списания",
    "Остатки на складах",
    "Депозиты",
    "Технологические карты",
  ])
    assert.equal(
      await page.getByRole("link", { name: label, exact: true }).count(),
      1,
      label,
    );
  assert.match(await page.locator("body").innerText(), /Тестовый ресторан/);
  assert.doesNotMatch(
    await page.locator("body").innerText(),
    /Chaika|Чайка|chaika\.team/,
  );
  assert.equal(await page.locator('img[alt*="Chaika"]').count(), 0);
  await page.screenshot({
    path: path.join(artifacts, "tenant-desktop.png"),
    fullPage: true,
  });
  await page.goto("https://client.example.test/indicators");
  await page.locator('[data-metric="quantity"] .indicator-current').waitFor();
  assert.equal(
    await page
      .locator('[data-metric="quantity"] .indicator-current')
      .innerText(),
    "42",
  );
  assert.equal(
    await page.locator('[data-metric="checks"] .indicator-current').innerText(),
    "7",
  );
  assert.equal(
    indicatorQueries,
    2,
    "one initial query and one loading poll for all cards",
  );
  const manualIndicatorResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/indicators/query" &&
      response.status() === 200,
  );
  await page.getByRole("button", { name: "Обновить показатели" }).click();
  await manualIndicatorResponse;
  assert.equal(indicatorQueries, 3, "manual refresh adds one aggregate query");
  await page.locator(".indicators-shared-notice").waitFor();
  assert.equal(await page.locator(".indicator-card").count(), 14);
  assert.equal(await page.locator(".indicators-shared-notice").count(), 1);
  assert.match(
    await page.locator(".indicators-shared-notice").innerText(),
    /Обновление задерживается\. Показаны последние данные\./,
  );
  assert.equal(await page.locator(".indicator-error-text").count(), 0);
  assert.equal(
    await page
      .locator('[data-metric="quantity"] .indicator-current')
      .innerText(),
    "42",
  );
  const recoveredIndicatorResponse = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === "/api/indicators/query" &&
      response.status() === 200,
  );
  await page.getByRole("button", { name: "Обновить показатели" }).click();
  await recoveredIndicatorResponse;
  await page
    .locator(".indicators-shared-notice")
    .waitFor({ state: "detached" });
  assert.equal(
    await page
      .locator('[data-metric="quantity"] .indicator-current')
      .innerText(),
    "45",
  );
  assert.equal(indicatorQueries, 4, "recovery adds one aggregate query");
  await verifySalesScopes(page);
  await verifyOverviewScope(context);
  await verifyPurchasePrices(context, await initialMeta);
  await page.getByRole("link", { name: "Мой профиль", exact: true }).click();
  fullReady = false;
  await page.reload();
  await page.getByRole("link", { name: "Управление", exact: true }).waitFor();
  await page
    .getByRole("heading", { name: "Мой профиль", exact: true })
    .waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    "mobile horizontal overflow",
  );
  await page.screenshot({
    path: path.join(artifacts, "tenant-mobile.png"),
    fullPage: true,
  });
  // The base runtime works while optional bot, AI and payments are unconfigured.
  workingAvailable = true;
  available = false;
  featureReadiness = Object.fromEntries(
    [
      "analytics.overview",
      "analytics.sales",
      "analytics.indicators",
      "inventory.catalog",
      "inventory.balances",
      "purchases.prices",
      "iiko.cash_shifts",
      "iiko.order_events",
      "documents.waybills",
      "documents.writeoffs",
      "commercial.incoming",
      "commercial.outgoing",
      "employees.management",
      "management.users",
      "management.settings",
      "profile.account",
      "operations.sync",
    ].map((feature) => [
      feature,
      { state: "ready", read: true, write: true, reasons: [] },
    ]),
  );
  featureReadiness["assistant.chat"] = {
    state: "blocked",
    read: false,
    write: false,
    reasons: ["ai"],
  };
  await page.goto("https://client.example.test/profile");
  await page
    .getByRole("heading", { name: "Мой профиль", exact: true })
    .waitFor();
  for (const label of ["Списания", "Управление", "Продажи"])
    assert.equal(
      await page.getByRole("link", { name: label, exact: true }).count(),
      1,
      label,
    );
  assert.equal(
    await page.getByRole("link", { name: "Депозиты", exact: true }).count(),
    0,
  );
  assert.equal(await page.locator(".tenant-setup-notice").count(), 0);
  await page.screenshot({
    path: path.join(artifacts, "tenant-working-partial.png"),
    fullPage: true,
  });
  await page.goto("https://client.example.test/sales");
  await page.getByRole("heading", { name: "Продажи", exact: true }).waitFor();
  assert.equal(
    await page
      .getByRole("button", { name: "ИИ-ассистент", exact: true })
      .count(),
    0,
  );
  // A newer authenticated workspace upgrades a stale public setup snapshot.
  setupAvailable = true;
  contextWorkingOverride = false;
  await page.goto("https://client.example.test/management");
  await page.getByRole("tab", { name: "Заведения и терминалы" }).waitFor();
  assert.equal(
    await page.getByRole("link", { name: "Списания", exact: true }).count(),
    1,
  );
  assert.equal(await page.locator(".tenant-setup-notice").count(), 0);
  contextWorkingOverride = undefined;
  canManage = false;
  featureReadiness["management.settings"] = {
    state: "not_checked",
    read: false,
    write: false,
    reasons: ["probe"],
  };
  featureReadiness["management.users"] = {
    state: "not_checked",
    read: false,
    write: false,
    reasons: ["probe"],
  };
  await page.goto("https://client.example.test/management");
  await page.getByRole("tab", { name: "Заведения и терминалы" }).waitFor();
  assert.equal(
    await page.getByRole("link", { name: "Управление", exact: true }).count(),
    1,
  );
  assert.equal(
    await page.getByRole("link", { name: "Списания", exact: true }).count(),
    1,
  );
  assert.equal(
    await page.getByRole("tab", { name: "Сотрудники и доступы" }).count(),
    0,
  );
  // A ready settings feature does not grant the separate user administration feature.
  featureReadiness["management.settings"] = {
    state: "ready",
    read: true,
    write: true,
    reasons: [],
  };
  canManage = true;
  await page.reload();
  await page.getByRole("tab", { name: "Заведения и терминалы" }).waitFor();
  assert.equal(
    await page.getByRole("tab", { name: "Сотрудники и доступы" }).count(),
    0,
  );
  featureReadiness["management.settings"] = {
    state: "not_checked",
    read: false,
    write: false,
    reasons: ["probe"],
  };
  canManage = false;
  actorKind = "company_member";
  await page.goto("https://client.example.test/profile");
  await page
    .getByRole("heading", { name: "Мой профиль", exact: true })
    .waitFor();
  assert.equal(
    await page.getByRole("link", { name: "Управление", exact: true }).count(),
    0,
  );
  actorKind = "platform_owner";
  canManage = false;
  workingAvailable = false;
  featureReadiness = undefined;
  available = false;
  setupAvailable = true;
  await page.goto("https://client.example.test/");
  await page.getByRole("tab", { name: "Заведения и терминалы" }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/management");
  assert.equal(
    await page.getByRole("link", { name: "Списания", exact: true }).count(),
    0,
  );
  assert.equal(
    await page.getByRole("tab", { name: "Сотрудники и доступы" }).count(),
    0,
  );
  assert.match(await page.locator("body").innerText(), /Настройка компании/);
  await page.screenshot({
    path: path.join(artifacts, "tenant-setup.png"),
    fullPage: true,
  });
  // A company member receives truthful pending state without owner setup access.
  const dashboardRequestsBeforeSetupWait = dashboardSessionRequests;
  actorKind = "company_member";
  assignedSections = [];
  await page.goto("https://client.example.test/");
  const waiting = page.getByRole("status").filter({
    hasText: "Компания ещё настраивается",
  });
  const retryReadiness = page.getByRole("button", {
    name: "Проверить готовность",
  });
  await waiting.waitFor();
  const initialWorkspaceRequests = workspaceRequests;
  assert.equal(dashboardSessionRequests, dashboardRequestsBeforeSetupWait);
  assert.equal(
    await page.getByRole("heading", { name: company.name }).count(),
    1,
  );
  assert.equal(
    await page.getByRole("button", { name: "Сообщить о проблеме" }).count(),
    1,
  );
  assert.equal(await page.getByRole("button", { name: "Выйти" }).count(), 1);
  assert.equal(
    await page.getByRole("link", { name: "Управление", exact: true }).count(),
    0,
  );
  assert.equal(
    await page.getByRole("link", { name: "В SaaS ↗", exact: true }).count(),
    0,
  );

  // The setup socket can disappear before any data is ready.
  setupAvailable = false;
  await retryReadiness.click();
  await waiting.waitFor();
  assert.equal(workspaceRequests, initialWorkspaceRequests + 1);
  assert.equal(dashboardSessionRequests, dashboardRequestsBeforeSetupWait);

  // Empty assigned ACL remains a permissions message once the runtime is ready.
  workingAvailable = true;
  await retryReadiness.click();
  await page
    .getByText(
      "Доступ к разделам пока не назначен. Обратитесь к администратору.",
    )
    .waitFor();
  assert.equal(
    await page.getByRole("link", { name: "Управление", exact: true }).count(),
    0,
  );
  assert.equal(await page.locator(".tenant-setup-notice").count(), 0);
  // Assigned sections awaiting probes are setup, not missing grants.
  assignedSections = ["overview"];
  featureReadiness = {};
  await page.reload();
  await page
    .getByText(
      "Рабочие разделы появятся после завершения проверки их готовности.",
    )
    .waitFor();
  featureReadiness = {
    "analytics.overview": {
      state: "ready",
      read: true,
      write: false,
      reasons: [],
    },
    "profile.account": {
      state: "ready",
      read: true,
      write: false,
      reasons: [],
    },
  };
  await page.goto("https://client.example.test/profile");
  await page.getByRole("link", { name: "Обзор", exact: true }).waitFor();
  assert.equal(
    await page
      .getByText(
        "Доступ к разделам пока не назначен. Обратитесь к администратору.",
      )
      .count(),
    0,
  );
  loggedIn = false;
  await page.goto("https://client.example.test/forgot-password");
  await page
    .getByRole("heading", { name: /Восстановление|Забыли|парол/ })
    .waitFor();
  assert.doesNotMatch(
    await page.locator("body").innerText(),
    /Chaika|Чайка|chaika\.team/,
  );
  await page.screenshot({
    path: path.join(artifacts, "tenant-recovery.png"),
    fullPage: true,
  });
  paymentSurface = true;
  await page.goto(`https://client.example.test/d/${guestCode}`);
  await page.getByRole("heading", { name: "Оплата депозита" }).waitFor();
  await page.getByText("Тестовое заведение", { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Войти" }).count(), 0);
  await page.goto("https://client.example.test/forgot-password");
  await page.getByRole("alert").waitFor();
  assert.equal(await page.getByRole("heading", { name: /парол/ }).count(), 0);
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(unexpected, []);
  console.log(
    "PASS: built tenant shell, full menu, owner identity, stale-ready history UI, working partial readiness, mobile, public recovery, guest payment boundary, no cross-host traffic",
  );
} finally {
  await browser.close();
}
