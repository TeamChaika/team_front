import type { AssistantContext } from "./assistantModel";
import type { Meta } from "./api";

export type Side = "Кухня" | "Бар";
export type Place = { venue: string; venue_id: string; side: Side };
export type Store = Place & { id: string; name: string };
export type Totals = {
  products: number;
  dv: number;
  sv: number;
  loss: number;
  matched: number;
  residual: number;
  regular: number;
  repeated: number;
  remaining: number;
};
export type Product = {
  id: string;
  name: string;
  code: string;
  unit: string;
  dq: number;
  sq: number;
  dv: number;
  sv: number;
  q: number;
  v: number;
  loss: number;
  matched: number;
  residual: number;
  months: string[];
  count: number;
  streak: number;
  recent: number;
};
export type Doc = [string, string, string];
export type Month = {
  month: string;
  dv: number;
  sv: number;
  regular: number;
  lack: number;
  documents: Doc[];
};
export type Group = Place &
  Totals & {
    stores: string[];
    docs: number;
    items: Product[];
    months: Month[];
    pairs: { a: number; b: number; docs: Doc[]; reason: string }[];
  };
export type Report = {
  groups: Group[];
  stores: Store[];
  oldest: string;
  latest: string;
  start: string;
  end: string;
  totals: Totals;
};
export type Costs = Record<
  string,
  { sale: number | null; write: number | null; observed: boolean | null }
>;
export type Line = {
  day: string;
  doc: string;
  store: string;
  qty: number;
  value: number;
};
type Scalar = number | string | null;
export type Audit = {
  ledger: null | {
    opening: Scalar;
    closing: Scalar;
    in: Scalar;
    out: Scalar;
    short: Scalar;
    surplus: Scalar;
    variance: Scalar;
    inferred: boolean;
    status: "matched" | "mismatch" | "unknown";
    components: { name: string; qty: Scalar }[];
    in_documents: number;
    out_documents: number;
  };
  charts: {
    id: string;
    name: string | null;
    code: string;
    date_from: string;
    date_to: string | null;
    amount_in: Scalar;
    amount_middle: Scalar;
    amount_out: Scalar;
    assembled_amount: Scalar;
  }[];
};

export function combined(rows: Totals[]): Totals {
  const result: Totals = {
    products: 0,
    dv: 0,
    sv: 0,
    loss: 0,
    matched: 0,
    residual: 0,
    regular: 0,
    repeated: 0,
    remaining: 0,
  };
  for (const key of Object.keys(result) as (keyof Totals)[])
    for (const row of rows) result[key] += row[key];
  return result;
}
export function expense(groups: Pick<Group, "stores">[], costs: Costs | null) {
  const keys = new Set(groups.flatMap((g) => g.stores));
  if (!costs || !keys.size) return null;
  let sale = 0,
    write = 0;
  for (const id of keys) {
    const row = costs[id];
    if (row?.sale == null || row.write == null) return null;
    sale += row.sale;
    write += row.write;
  }
  return { sale, write, total: sale + write };
}
export function rate(loss: number, base: number | null | undefined) {
  return base != null && base > 0
    ? (loss / base).toLocaleString("ru-RU", {
        style: "percent",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : "—";
}

export function timeline(groups: Pick<Group, "months">[]) {
  const byMonth = new Map<string, Month>();
  for (const g of groups)
    for (const m of g.months) {
      const sum = byMonth.get(m.month) ?? {
        month: m.month,
        dv: 0,
        sv: 0,
        regular: 0,
        lack: 0,
        documents: [] as Doc[],
      };
      sum.dv += m.dv;
      sum.sv += m.sv;
      sum.lack += m.lack;
      sum.regular += m.regular;
      sum.documents.push(...m.documents);
      byMonth.set(m.month, sum);
    }
  return [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month));
}
export type Mode = "top" | "regular" | "frequent" | "streak" | "excess" | "all";
export function products(g: Pick<Group, "items">, mode: Mode, search: string) {
  const key = search.trim().toLowerCase().replaceAll("ё", "е");
  const items = g.items.filter((t) => {
    if (
      key &&
      !(t.name + " " + t.code).toLowerCase().replaceAll("ё", "е").includes(key)
    )
      return false;
    switch (mode) {
      case "top":
        return t.loss > 0;
      case "regular":
        return t.count >= 3;
      case "frequent":
        return t.count >= 6;
      case "streak":
        return t.streak >= 3;
      case "excess":
        return t.q < 0 && t.v < 0;
      default:
        return true;
    }
  });
  if (mode === "excess") items.sort((a, b) => a.v - b.v);
  return mode === "top" ? items.slice(0, 20) : items;
}

type Workspace = {
  meta: Pick<Meta, "departments" | "today">;
  departments: string[];
  includeArchived: boolean;
};
export function inventoryContext(
  workspace: Workspace,
  params: URLSearchParams,
  item?: string,
): AssistantContext {
  const side = params.get("side"),
    venue = params.get("venue");
  const today = workspace.meta.today ?? new Date().toISOString().slice(0, 10);
  const ids = workspace.meta.departments
    .filter((d) => params.get("include_archived") === "true" || !d.archived)
    .map((d) => d.id);
  return {
    product: null,
    kind: "unlinked",
    mode: "analytics",
    explicitReport: true,
    exclude_household: true,
    recent_only: true,
    warehouse_departments: venue ? [venue] : ids,
    warehouse_store: params.get("store_id"),
    warehouse_product: item ?? null,
    inventory: {
      start: params.get("start") || today.slice(0, 4) + "-01-01",
      end: params.get("end") || today,
      side: side === "Бар" || side === "Кухня" ? side : "",
    },
  };
}
