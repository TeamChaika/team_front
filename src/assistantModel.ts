export type AssistantSelection = {
  product_id: string;
  unit_id: string;
  linked: boolean;
  kind?: string;
};
export type AssistantContext = {
  product: AssistantSelection | null;
  kind: string;
  exclude_household: boolean;
  recent_only: boolean;
  recent_period?: "month";
  mode?: "purchases" | "analytics";
};
export type AssistantSource = {
  kind: "invoice" | "history" | "impact" | "link";
  label: string;
  href?: string;
  selection?: AssistantSelection;
};

export function messageContext(
  context: AssistantContext,
  history: AssistantContext | null,
  mode: "purchases" | "analytics",
  access: { analyticsAssistant: boolean; purchaseAssistant: boolean },
): AssistantContext {
  if (history) return history;
  if (!access.analyticsAssistant) return context;
  return {
    ...context,
    mode: context.product ? "purchases" : access.purchaseAssistant ? mode : "analytics",
  };
}

export function sourceAllowed(
  source: AssistantSource,
  sections: readonly string[],
  menuEngineering: boolean,
) {
  const path = source.href?.split(/[?#]/)[0];
  if (!path || path.includes("\\")) return false;
  if (source.kind === "invoice") return path.startsWith("/invoices/") && sections.includes("invoices");
  if (source.kind !== "link") return false;
  if (path === "/menu-engineering") return menuEngineering;
  if (path === "/") return sections.includes("overview");
  return ["/sales", "/balances", "/writeoffs", "/purchase-prices"].includes(path) &&
    sections.includes(path.slice(1));
}
