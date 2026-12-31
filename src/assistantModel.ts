import type { PurchasePriceFilters } from "./purchasePriceReport";

export type AssistantSelection = {
  product_id: string;
  unit_id: string;
  linked: boolean;
  kind?: string;
};
export type AssistantContext = {
  inventory?: { start: string; end: string; side: "" | "Бар" | "Кухня" };
  product: AssistantSelection | null;
  kind: string;
  exclude_household: boolean;
  recent_only: boolean;
  recent_period?: "month";
  mode?: "purchases" | "analytics";
  explicitReport?: boolean;
  warehouse_product?: string | null;
  warehouse_store?: string | null;
  warehouse_departments?: string[];
  direction?: string;
  threshold?: number;
  warehouse_sort?: string;
};
export type AssistantSource = {
  kind: "invoice" | "history" | "impact" | "link";
  label: string;
  href?: string;
  selection?: AssistantSelection;
};

export function priceAssistantContext(
  filters: PurchasePriceFilters,
  scope: string,
): AssistantContext {
  const { kind, product, store, sort, direction, threshold } = filters;
  return {
    product: null,
    kind,
    explicitReport: true,
    ...(kind === "warehouse"
      ? {
          warehouse_product: product,
          warehouse_store: store,
          warehouse_departments: new URLSearchParams(scope).getAll(
            "department_id",
          ),
          warehouse_sort: sort,
          direction,
          threshold: Number(threshold),
          mode: "purchases" as const,
        }
      : {}),
    exclude_household: filters.exclude_household,
    recent_only: filters.recent_only,
    recent_period: "month",
  };
}

export function messageContext(
  context: AssistantContext,
  history: AssistantContext | null,
  mode: "purchases" | "analytics",
  access: {
    analyticsAssistant: boolean;
    purchaseAssistant: boolean;
    warehouseAssistant?: boolean;
  },
): AssistantContext {
  if (history) return history;
  const { explicitReport, ...filters } = context;
  if (access.warehouseAssistant && !explicitReport && !context.product)
    filters.kind = "warehouse";
  if (!access.analyticsAssistant) return filters;
  return {
    ...filters,
    mode: context.product
      ? "purchases"
      : access.purchaseAssistant
        ? mode
        : "analytics",
  };
}

export function sourceAllowed(
  source: AssistantSource,
  sections: readonly string[],
  menuEngineering: boolean,
) {
  const path = source.href?.split(/[?#]/)[0];
  if (!path || path.includes("\\")) return false;
  if (source.kind === "invoice")
    return path.startsWith("/invoices/") && sections.includes("invoices");
  if (source.kind !== "link") return false;
  if (path === "/menu-engineering") return menuEngineering;
  if (path === "/inventories") return sections.includes("balances") && sections.includes("charts");
  if (path === "/shift-now") return sections.includes("sales");
  if (path === "/") return sections.includes("overview");
  return (
    [
      "/sales",
      "/balances",
      "/writeoffs",
      "/transfers",
      "/indicators",
      "/profit-loss",
      "/purchase-prices",
    ].includes(path) && sections.includes(path.slice(1))
  );
}
