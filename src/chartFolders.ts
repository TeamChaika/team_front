import { reconciledQuantity } from "./documentModel.ts";

// Keep fractional norms from iiko, even below the dashboard's usual precision.
export function chartAmount(value: unknown): string {
  if (value == null || value === "") return "—";
  if (typeof value === "number") return reconciledQuantity(value);
  const text = String(value);
  if (/^[+-]?\d+(?:\.\d+)?$/.test(text)) return reconciledQuantity(text);
  if (/^[+-]?\d+(?:\.\d+)?e[+-]?\d+$/i.test(text)) {
    const [digits, exponent] = text.toLowerCase().split("e");
    if (digits.length <= 15 && Math.abs(Number(exponent)) < 50)
      return reconciledQuantity(Number(text));
    return text.replace(".", ",");
  }
  return text;
}

export type Folder = {
  id: string;
  parent_id: string | null;
  name: string;
  count: number;
};
export type FolderList = {
  folders: Folder[];
  total: number;
  ungrouped: number;
};
export const UNGROUPED = "ungrouped";
export const ALL_CHARTS = "Все техкарты";
export const NO_FOLDER = "Без папки";
const alphabet = new Intl.Collator("ru", { numeric: true });

// Counts and the hierarchy (including missing parents) are resolved by the
// server. Do not infer either from the 50 charts on the current page.
export function folderIndex({ folders, total, ungrouped }: FolderList) {
  const byId = new Map<string, Folder>();
  const children = new Map<string, string[]>();
  const sorted = [...folders].sort(
    (a, b) => alphabet.compare(a.name, b.name) || a.id.localeCompare(b.id),
  );
  if (ungrouped > 0)
    sorted.push({
      id: UNGROUPED,
      parent_id: null,
      name: NO_FOLDER,
      count: ungrouped,
    });
  for (const item of sorted) {
    byId.set(item.id, item);
    const parent = item.parent_id ?? "";
    const ids = children.get(parent) ?? [];
    ids.push(item.id);
    children.set(parent, ids);
  }
  return { byId, children, total };
}
export type Folders = ReturnType<typeof folderIndex>;

export function folderPath(folders: Folders, id: string) {
  const path: Folder[] = [];
  let current = folders.byId.get(id);
  while (current && !path.includes(current)) {
    path.push(current);
    current = folders.byId.get(current.parent_id ?? "");
  }
  return path.reverse();
}

const normalize = (value: string) =>
  value.trim().toLowerCase().replaceAll("ё", "е");
export function matchFolders(folders: Folders, search: string) {
  const term = normalize(search);
  if (!term) return null;
  const matches = new Set<string>();
  for (const folder of folders.byId.values())
    if (normalize(folder.name).includes(term))
      for (const item of folderPath(folders, folder.id)) matches.add(item.id);
  return matches;
}

export function listParams(folder: string, q: string, offset = 0) {
  const params = new URLSearchParams();
  if (folder) params.set("folder", folder);
  if (q.trim()) params.set("q", q.trim());
  if (offset) params.set("offset", String(offset));
  return params;
}

export function selectionFrom(params: URLSearchParams) {
  const value = params.get("offset") ?? "";
  const offset = /^\d+$/.test(value) ? Number(value) : 0;
  return {
    folder: (params.get("folder") ?? "").toLowerCase(),
    q: (params.get("q") ?? "").trim().slice(0, 150),
    offset: offset <= 100000 ? offset : 0,
  };
}

// Only a chart version UUID belongs in a detail request (never a product id
// or a path supplied by an arbitrary link).
const versionId = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

export function selectedChart(params: URLSearchParams) {
  const id = params.get("chart") ?? "";
  return versionId.test(id) ? id.toLowerCase() : "";
}

export function chartParams(list: URLSearchParams, id: string) {
  const params = new URLSearchParams(list);
  if (id) params.set("chart", id);
  else params.delete("chart");
  return params;
}
