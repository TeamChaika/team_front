import { test } from "node:test";
import assert from "node:assert/strict";
import { reportAccess } from "../src/dashboardRuntime.ts";
import { menuCoverage } from "../src/menuEngineeringModel.ts";

const admin = { can_manage: true, anomaly_alerts_enabled: true };
const sections = ["sales", "overview", "purchase-prices"];

test("warehouse profiles and tenants cannot open department-wide menu analysis or plans", () => {
  for (const access of [
    reportAccess(false, { ...admin, warehouse_scope: { mode: "selected" } }, sections),
    reportAccess(true, admin, sections),
  ]) {
    assert.equal(access.menuEngineering, false);
    assert.equal(access.plans, false);
    assert.equal(access.managePlans, false);
  }
  const tenant = reportAccess(true, admin, sections);
  assert.equal(tenant.manageAlerts, false);
  assert.equal(tenant.analyticsAssistant, false);
  assert.equal(tenant.purchaseAssistant, true);
});

test("management capabilities require each permission, without borrowing report flags", () => {
  const allowed = reportAccess(false, admin, sections);
  assert.equal(allowed.menuEngineering, true);
  assert.equal(allowed.plans, true);
  assert.equal(allowed.managePlans, true);
  assert.equal(allowed.manageAlerts, true);
  const reportsOnly = reportAccess(false, { anomaly_alerts_enabled: true }, ["overview"]);
  assert.equal(reportsOnly.menuEngineering, false);
  assert.equal(reportsOnly.plans, true);
  assert.equal(reportsOnly.managePlans, false);
  assert.equal(reportsOnly.manageAlerts, false);
  assert.equal(reportsOnly.purchaseAssistant, false);
  assert.equal(reportsOnly.analyticsAssistant, true);
  const noOverview = reportAccess(false, { can_manage: true, low_markup_reports_enabled: true }, ["sales"]);
  assert.equal(noOverview.managePlans, false);
  assert.equal(noOverview.manageAlerts, false);
});

test("only complete reports enable XYZ filters and unqualified menu exports", () => {
  assert.deepEqual(menuCoverage({ loaded_days: 0, expected_days: 2, complete: false }), {
    available: false, incomplete: true, xyz: false,
  });
  assert.deepEqual(menuCoverage({ loaded_days: 2, expected_days: 2, complete: true }), {
    available: true, incomplete: false, xyz: false,
  });
  assert.deepEqual(menuCoverage({ loaded_days: 5, expected_days: 7, complete: false }), {
    available: true, incomplete: true, xyz: false,
  });
  assert.deepEqual(menuCoverage({ loaded_days: 7, expected_days: 7, complete: true }), {
    available: true, incomplete: false, xyz: true,
  });
});
