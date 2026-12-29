export type PlanProgress = {
  days_in_month: number;
  elapsed_days: number;
  loaded_days: number;
  actual_revenue: string | null;
  revenue_target: string | null;
  revenue_pct: string | null;
  forecast_revenue: string | null;
  forecast_pct: string | null;
  actual_food_cost_pct: string | null;
  food_cost_pct_target: string | null;
  actual_avg_check: string | null;
  avg_check_target: string | null;
};

export type PlansResponse = {
  month: string;
  totals: PlanProgress & {
    planned_departments: number;
    department_count: number;
  };
  departments: (PlanProgress & { department_id: string; department: string })[];
};

export function planDisplay(totals: PlansResponse["totals"]) {
  const actualRevenue = totals.loaded_days > 0 ? totals.actual_revenue : null;
  const hasRevenue = actualRevenue != null && totals.revenue_target != null;
  return {
    hasTarget: totals.revenue_target != null || totals.food_cost_pct_target != null ||
      totals.avg_check_target != null,
    actualRevenue,
    partialDays: totals.loaded_days < totals.elapsed_days,
    partialTargets: totals.planned_departments > 0 &&
      totals.planned_departments < totals.department_count,
    revenuePct: hasRevenue && totals.revenue_pct != null ? Number(totals.revenue_pct) : null,
    forecast: hasRevenue ? totals.forecast_revenue : null,
  };
}

export function plansPath(month: string, query = "") {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month.startsWith("0000")) return null;
  const params = new URLSearchParams(query);
  params.set("month", month);
  return "/plans?" + params.toString();
}

export function comparisonQuery(query: string, comparison: string, tenant: boolean) {
  const params = new URLSearchParams(query);
  if (comparison === "yoy" && !tenant) params.set("compare", "yoy");
  return params.toString();
}

export type PendingDocuments = {
  available: boolean;
  transfers_available: boolean;
  writeoffs_available: boolean;
  transfers: number;
  writeoffs: number;
};

export function pendingLinks(counts: PendingDocuments) {
  if (!counts.available) return [];
  return (["transfers", "writeoffs"] as const)
    .filter((kind) => counts[`${kind}_available`] && counts[kind] > 0)
    .map((kind) => ({ path: "/" + kind, count: counts[kind] }));
}
