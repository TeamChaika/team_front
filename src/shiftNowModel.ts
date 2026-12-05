export type ShiftMode = "open" | "closed";
export function canViewShiftNow(tenant: boolean, enabled: boolean | undefined, sections: string[]) {
  return !tenant && enabled === true && sections.includes("sales");
}
export type ShiftOrder = {
  id?: string; number?: number; status?: string; kind?: string;
  table?: string | number | null; hall?: string | null; section?: string | null;
  waiter?: string | null; guests?: number | null;
  openedAt?: string | null; closedAt?: string | null; billAt?: string | null;
  total?: number | null; paid?: number | null; discount?: number | null;
  items?: ShiftItem[];
};
export type ShiftItem = {
  name?: string; quantity?: number | null; unitPrice?: number | null;
  sum?: number | null; deleted?: boolean; modifiers?: ShiftItem[];
};
export type ShiftSnapshot = {
  source: string; day?: string; asOf?: string; complete?: boolean;
  discountTotal?: number | null; orders: ShiftOrder[];
};
type ShiftLastKnown = { asOf: string; count: number; total: number | null };
export type ShiftSource = { state?: string; detail?: string; expired?: boolean; lastKnown?: ShiftLastKnown };
export type ShiftPayload = {
  snapshots?: ShiftSnapshot[];
  sources?: Record<string, ShiftSource>;
  closedDay?: { day?: string; snapshots?: ShiftSnapshot[]; sources?: Record<string, ShiftSource> } | null;
  intervalMs?: number;
  venues?: { source: string; id: string; name: string }[];
};
export const SHIFT_WAITING_POLL_MS = 3000;
export const SHIFT_WAITING_POLL_LIMIT = 5;
export function shiftNeedsWaitingPoll(payload: ShiftPayload) {
  return (payload.venues ?? []).some(({ source }) =>
    ((payload.sources?.[source]?.state === "waiting") && !shiftSnapshot(payload, source, "open")) ||
    ((payload.closedDay?.sources?.[source]?.state === "waiting") && !shiftSnapshot(payload, source, "closed"))
  );
}
export type DisplayOrder = ShiftOrder & {
  mode: ShiftMode; source: string; venueName: string; key: string; identity: string;
};
const modes: ShiftMode[] = ["open", "closed"];
const validDay = (value?: string) => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const time = (value?: string | null) => {
  if (!value) return -Infinity;
  const parsed = Date.parse(/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value) ? value.replace(" ", "T") + "+03:00" : value);
  return Number.isNaN(parsed) ? -Infinity : parsed;
};
export function isCashShiftClosed(source?: ShiftSource) {
  return source?.state === "cash_shift_closed" && !source.expired;
}
export function shiftLastKnown(source: ShiftSource | undefined, current: boolean) {
  if (isCashShiftClosed(source) || (current && source?.state !== "error")) return undefined;
  const snapshot = source?.lastKnown;
  return snapshot && typeof snapshot.asOf === "string" && Number.isFinite(time(snapshot.asOf)) &&
    Number.isSafeInteger(snapshot.count) && snapshot.count >= 0 &&
    (snapshot.total === null || Number.isFinite(snapshot.total)) ? snapshot : undefined;
}
export function shiftSnapshot(payload: ShiftPayload, source: string, mode: ShiftMode) {
  const group = mode === "open" ? payload : payload.closedDay;
  const state = group?.sources?.[source];
  if (state?.expired === true || (mode === "open" && state?.state === "error")) return undefined;
  const cashShiftClosed = mode === "open" && isCashShiftClosed(state);
  const expectedDay = mode === "closed" && validDay(payload.closedDay?.day) ? payload.closedDay?.day : undefined;
  return group?.snapshots?.find((item) => item?.source === source && Array.isArray(item.orders) &&
    (!cashShiftClosed || (item.complete === true && item.orders.length === 0)) &&
    (mode === "open" || (validDay(item.day) && (!expectedDay || item.day === expectedDay))));
}
export function shiftOrders(payload: ShiftPayload, venue: { source: string; name: string }, mode: ShiftMode) {
  const snapshot = shiftSnapshot(payload, venue.source, mode);
  if (!snapshot) return [];
  const other = shiftSnapshot(payload, venue.source, mode === "open" ? "closed" : "open");
  let orders = snapshot.orders;
  const snapshotTime = time(snapshot.asOf);
  const otherTime = time(other?.asOf);
  const otherWins = snapshotTime < otherTime || (mode === "open" && snapshotTime === otherTime);
  if (snapshot.complete && other?.complete && (!payload.closedDay?.day ||
      shiftSnapshot(payload, venue.source, "closed")?.day === payload.closedDay.day) && otherWins) {
    const ids = new Set(other.orders.map((order) => order.id?.toLowerCase()).filter(Boolean));
    orders = orders.filter((order) => !order.id || !ids.has(order.id.toLowerCase()));
  }
  return orders.map((order, index): DisplayOrder => {
    const identity = `${venue.source}:${order.id?.toLowerCase() ?? `${mode}:${index}`}`;
    return { ...order, status: mode === "closed" ? "Closed" : order.status,
      mode, source: venue.source, venueName: venue.name, identity, key: `${mode}:${identity}` };
  });
}
export function allShiftOrders(payload: ShiftPayload): DisplayOrder[] {
  return modes.flatMap((mode) => (payload.venues ?? []).flatMap((venue) =>
    shiftOrders(payload, { source: venue.source, name: venue.name }, mode)))
    .sort((a, b) => time(b.mode === "closed" ? b.closedAt ?? b.openedAt : b.openedAt) -
      time(a.mode === "closed" ? a.closedAt ?? a.openedAt : a.openedAt) ||
      (b.number ?? 0) - (a.number ?? 0));
}
export type ShiftGrouping = "table" | "hall" | "waiter" | "all";
export function groupShiftOrders(orders: DisplayOrder[], by: ShiftGrouping) {
  if (by === "all") return [{ name: "", orders }];
  const groups = new Map<string, DisplayOrder[]>();
  for (const order of orders) {
    const value = by === "table" ? order.table : by === "hall" ? (order.hall ?? order.section) : order.waiter;
    const key = String(value ?? "").replace(by === "table" ? /^стол\s+/i : /^$/, "").trim();
    groups.set(key, [...(groups.get(key) ?? []), order]);
  }
  const collator = new Intl.Collator("ru-RU", { numeric: true, sensitivity: "base" });
  return [...groups].sort(([a], [b]) => !a ? 1 : !b ? -1 : collator.compare(a, b))
    .map(([key, items]) => ({ name: key ? by === "table" ? `Стол ${key}` : key :
      by === "table" ? "Стол не указан" : by === "hall" ? "Зал не указан" : "Официант не указан", orders: items }));
}
export function searchShiftOrder(order: DisplayOrder, input: string) {
  const query = input.toLocaleLowerCase("ru-RU").trim();
  if (!query) return true;
  const digits = query.replace(/^(?:стол|заказ|номер|№|#)\s*/i, "");
  if (/^стол\s*/i.test(query)) return String(order.table ?? "").toLocaleLowerCase("ru-RU").includes(digits);
  if (/^(?:заказ|номер|№|#)\s*/i.test(query)) return String(order.number ?? "").includes(digits);
  return String(order.table ?? "").toLocaleLowerCase("ru-RU").includes(query) ||
    String(order.number ?? "").includes(query);
}
export function shiftTotals(payload: ShiftPayload, sources: string[]) {
  const figures = (mode: ShiftMode) => {
    const expectedSources = mode === "open"
      ? sources.filter((source) => !isCashShiftClosed(payload.sources?.[source]))
      : sources;
    const snapshots = expectedSources.flatMap((source) => {
      const snapshot = shiftSnapshot(payload, source, mode);
      return snapshot?.complete === true && (mode === "open" || snapshot.day === payload.closedDay?.day)
        ? [snapshot] : [];
    });
    const incomplete = snapshots.length !== expectedSources.length;
    if (incomplete && (mode === "closed" || !snapshots.length)) return { value: null, partial: false };
    const availableSources = new Set(snapshots.map((snapshot) => snapshot.source));
    const orders = allShiftOrders(payload).filter((order) => order.mode === mode && availableSources.has(order.source));
    const total = orders.every((order) => Number.isFinite(order.total))
      ? orders.reduce((sum, order) => sum + order.total!, 0) : null;
    const discounts = snapshots.map((snapshot) => {
      const scoped = orders.filter((order) => order.source === snapshot.source);
      if (scoped.length === snapshot.orders.length && Number.isFinite(snapshot.discountTotal))
        return snapshot.discountTotal!;
      if (scoped.every((order) => Number.isFinite(order.discount)))
        return scoped.reduce((n, order) => n + order.discount!, 0);
      return null;
    });
    const discount = discounts.every((value) => value !== null)
      ? (discounts as number[]).reduce((sum, value) => sum + value, 0) : null;
    return { value: { count: orders.length, total, discount }, partial: incomplete };
  };
  const open = figures("open");
  return { open: open.value, closed: figures("closed").value, openPartial: open.partial };
}
export function visibleShiftDiscount(totals: ReturnType<typeof shiftTotals>) {
  const open = totals.open?.discount;
  const closed = totals.closed?.discount;
  if (open != null && closed != null)
    return { label: "Сумма скидок", value: open + closed };
  if (closed != null) return { label: "Скидки по закрытым", value: closed };
  if (open != null) return { label: "Скидки по открытым", value: open };
  return { label: "Сумма скидок", value: null };
}
export function shiftTimestamp(value?: string | null, includeYear = false) {
  const stamp = time(value);
  return Number.isFinite(stamp) ? new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow", day: "numeric", month: "short", year: includeYear ? "numeric" : undefined,
    hour: "2-digit", minute: "2-digit",
  }).format(stamp).replace(/\s?г\./, "") : "—";
}
