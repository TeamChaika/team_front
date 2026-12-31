export type NavGroupId = "analytics" | "operations" | "finance" | "system";

export type NavGroupSpec = {
  id: NavGroupId;
  label: string;
  paths: readonly string[];
};

export const NAV_GROUPS: readonly NavGroupSpec[] = [
  {
    id: "analytics",
    label: "Аналитика",
    paths: [
      "/",
      "/indicators",
      "/sales",
      "/menu-engineering",
      "/shift-now",
      "/purchase-prices",
    ],
  },
  {
    id: "operations",
    label: "Документы и склад",
    paths: ["/invoices", "/outgoing", "/transfers", "/writeoffs", "/inventories", "/balances"],
  },
  {
    id: "finance",
    label: "Финансы и касса",
    paths: ["/profit-loss", "/deposits", "/cash-shifts"],
  },
  {
    id: "system",
    label: "Справочники и система",
    paths: [
      "/products",
      "/charts",
      "/employees",
      "/events",
      "/status",
      "/management",
    ],
  },
];

export function groupSections<T extends { path: string }>(
  available: readonly T[],
): { id: NavGroupId; label: string; items: T[] }[] {
  const byPath = new Map(available.map((item) => [item.path, item]));
  const assigned = new Set<string>();
  const groups: { id: NavGroupId; label: string; items: T[] }[] = [];
  for (const spec of NAV_GROUPS) {
    const items = spec.paths
      .map((path) => byPath.get(path))
      .filter((item): item is T => Boolean(item));
    if (items.length) {
      for (const item of items) assigned.add(item.path);
      groups.push({ id: spec.id, label: spec.label, items });
    }
  }
  const extra = available.filter((item) => !assigned.has(item.path));
  if (extra.length) {
    const systemGroup = groups.find((group) => group.id === "system");
    if (systemGroup) systemGroup.items.push(...extra);
    else groups.push({ id: "system", label: "Прочее", items: extra });
  }
  return groups;
}

const SIDEBAR_STORAGE_KEY = "chaika:sidebar-collapsed:v1";
const GROUPS_STORAGE_KEY = "chaika:nav-groups-collapsed:v1";

export function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(collapsed: boolean): void {
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? "1" : "0");
  } catch {
    /* Optional UI preference. */
  }
}

export function readCollapsedNavGroups(
  storage: Pick<Storage, "getItem"> | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): Partial<Record<NavGroupId, boolean>> {
  try {
    const raw = storage?.getItem(GROUPS_STORAGE_KEY);
    if (!raw) return { system: true };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return { system: true };
    const validIds = new Set<NavGroupId>([
      "analytics",
      "operations",
      "finance",
      "system",
    ]);
    const out: Partial<Record<NavGroupId, boolean>> = {};
    for (const id of validIds) {
      if (typeof (parsed as Record<string, unknown>)[id] === "boolean") {
        out[id] = Boolean((parsed as Record<string, unknown>)[id]);
      }
    }
    return out;
  } catch {
    return { system: true };
  }
}

export function writeCollapsedNavGroups(
  collapsed: Partial<Record<NavGroupId, boolean>>,
  storage: Pick<Storage, "setItem"> | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): void {
  try {
    storage?.setItem(GROUPS_STORAGE_KEY, JSON.stringify(collapsed));
  } catch {
    /* Optional UI preference. */
  }
}
