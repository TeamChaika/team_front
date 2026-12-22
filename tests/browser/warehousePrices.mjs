// Synthetic primary Dashboard. Serve the built assets locally and intercept every request.
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { verifyWarehousePrices } from "./purchasePrices.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const dist = path.resolve(process.env.DASHBOARD_DIST || "dist");
const artifacts = process.env.BROWSER_ARTIFACTS;
if (artifacts) await mkdir(artifacts, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  ...(process.env.BROWSER_CHANNEL
    ? { channel: process.env.BROWSER_CHANNEL }
    : {}),
});
const unexpected = [];
try {
  const context = await browser.newContext({ serviceWorkers: "block" });
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (
      url.origin === "https://dashboard.chaika.team" &&
      !url.pathname.startsWith("/api/")
    ) {
      const file = url.pathname.startsWith("/assets/")
        ? url.pathname.slice(1)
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
    if (
      url.origin === "https://xx.chaika.team" &&
      url.pathname === "/api/assistant/status"
    )
      return route.fulfill({ json: { enabled: false, available: false } });
    unexpected.push(url.origin + url.pathname);
    return route.abort();
  });
  await verifyWarehousePrices(
    context,
    {
      user: { id: "manager", display_name: "Тестовый менеджер" },
      departments: [
        {
          id: "10000000-0000-4000-8000-000000000001",
          name: "Учебная точка",
          sync_enabled: true,
        },
      ],
      today: "2026-10-09",
      balance_dates: [],
      sales_dates: ["2026-10-09"],
    },
    artifacts,
  );
  assert.deepEqual(unexpected, []);
  console.log(
    "PASS: primary warehouse prices, exact invoices, past comparisons, morning quantity and mobile layout",
  );
} finally {
  await browser.close();
}
