import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Loader, Modal, SegmentedControl, TextInput } from "@mantine/core";
import { IconRefresh, IconSearch } from "@tabler/icons-react";
import { api, ApiError } from "./api";
import { formatDisplayTime } from "./displayTimeZone";
import { PageTitle } from "./pages";
import { metricLengthBucket } from "./themePreference";
import {
  allShiftOrders, groupShiftOrders, isCashShiftClosed, searchShiftOrder, shiftLastKnown, shiftOrders, shiftSnapshot, shiftTimestamp,
  shiftTotals, shiftNeedsWaitingPoll, SHIFT_WAITING_POLL_MS, SHIFT_WAITING_POLL_LIMIT,
  visibleShiftDiscount, type DisplayOrder, type ShiftGrouping, type ShiftMode, type ShiftPayload,
  type ShiftItem,
} from "./shiftNowModel";
import "./shiftNow.css";

const formatMoney = (value?: number | null) => Number.isFinite(value)
  ? `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value!)} ₽` : "—";
const formatNumber = (value?: number | null) => Number.isFinite(value)
  ? new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 }).format(value!) : "—";
const formatClock = (ms: number) => formatDisplayTime(new Date(ms));
const modeLabels: Record<ShiftMode, string> = { open: "Открытые", closed: "Закрытые" };
const stateLabels: Record<string, string> = {
  waiting: "Ожидаем обновление", error: "Не удалось обновить", unconfigured: "Источник не настроен",
};
const groups: { value: ShiftGrouping; label: string }[] = [
  { value: "table", label: "По столам" }, { value: "hall", label: "По залам" },
  { value: "waiter", label: "По официантам" }, { value: "all", label: "Без группировки" },
];
function orderTitle(order: DisplayOrder) {
  if (order.mode === "closed" && order.table == null && order.kind !== "delivery")
    return `Заказ № ${order.number ?? "—"}`;
  if (order.table != null) return `Стол ${order.table}`;
  return order.kind === "delivery" ? "Доставка" : "Без стола";
}
function sourceNotice(payload: ShiftPayload, sources: string[], modes: ShiftMode[]) {
  const messages: string[] = [];
  for (const mode of modes) {
    const group = mode === "open" ? payload : payload.closedDay;
    let absent = 0;
    let partial = 0;
    let failing = 0;
    for (const source of sources) {
      const state = group?.sources?.[source];
      if (mode === "open" && isCashShiftClosed(state)) continue;
      if (state?.state === "error" || state?.expired) {
        failing++;
        continue;
      }
      const item = shiftSnapshot(payload, source, mode);
      if (!item) absent++;
      else if (item.complete !== true) partial++;
    }
    if (absent) messages.push(`${modeLabels[mode]}: нет данных по ${absent} из ${sources.length} точек.`);
    if (partial) messages.push(`${modeLabels[mode]}: неполные данные по ${partial} из ${sources.length} точек.`);
    if (failing) messages.push(`${modeLabels[mode]}: источник временно недоступен по ${failing} из ${sources.length} точек.`);
  }
  return messages;
}
function OrderItems({ items, open }: { items?: ShiftItem[]; open: boolean }) {
  if (!items?.length) return <p className="shift-empty">В данных нет строк заказа.</p>;
  const hasQuantity = open || items.some((item) => Number.isFinite(item.quantity) || item.modifiers?.some((mod) => Number.isFinite(mod.quantity)));
  const hasPrice = open || items.some((item) => Number.isFinite(item.unitPrice) || item.modifiers?.some((mod) => Number.isFinite(mod.unitPrice)));
  const rows = (item: ShiftItem, index: number, modifier: boolean) => (
    <tr key={`${modifier ? "m" : "i"}-${index}`} className={`${modifier ? "shift-modifier" : ""} ${item.deleted ? "shift-deleted" : ""}`}>
      <td>{item.name || "Без названия"}{item.deleted && <small> · Удалено</small>}</td>
      {hasQuantity && <td>{formatNumber(item.quantity)}</td>}
      {hasPrice && <td>{formatMoney(item.unitPrice)}</td>}
      <td>{formatMoney(item.sum)}</td>
    </tr>
  );
  return <div className="shift-table-wrap"><table className="shift-table">
    <thead><tr><th>Наименование</th>{hasQuantity && <th>Кол-во</th>}{hasPrice && <th>Цена</th>}<th>Сумма</th></tr></thead>
    {items.map((item, index) => <tbody key={index}>{rows(item, index, false)}{item.modifiers?.map((mod, modIndex) => rows(mod, modIndex, true))}</tbody>)}
  </table></div>;
}
function OrderDetail({ order }: { order: DisplayOrder | null }) {
  if (!order) return <p className="shift-empty">Выберите заказ из списка.</p>;
  const left = Number.isFinite(order.total) && Number.isFinite(order.paid)
    ? Math.max(0, Math.round(((order.total ?? 0) - (order.paid ?? 0)) * 100) / 100) : null;
  return <div className="shift-detail-content">
    <div className="shift-detail-head">
      <div><small>Заказ № {order.number ?? "—"}</small><h2>{orderTitle(order)}</h2></div>
      <span className={`shift-status shift-status-${order.mode}`}>{order.mode === "closed" ? "Закрыт" : order.status === "Bill" ? "Выставлен счёт" : "Открыт"}</span>
    </div>
    <div className="shift-meta">
      <span>{order.venueName}</span>
      {order.kind === "banquet" && <span>Банкет</span>}
      {order.kind === "delivery" && <span>Доставка</span>}
      {order.openedAt && <span>Открыт {shiftTimestamp(order.openedAt)} МСК</span>}
      {order.closedAt && <span>Закрыт {shiftTimestamp(order.closedAt)} МСК</span>}
      {order.billAt && <span>Счёт {shiftTimestamp(order.billAt)} МСК</span>}
      {Number.isFinite(order.guests) && <span>Гостей: {order.guests}</span>}
      {order.waiter && <span>Официант: {order.waiter}</span>}
    </div>
    <div className="shift-finances">
      <div><span>Сумма заказа</span><strong>{formatMoney(order.total)}</strong></div>
      {(order.mode === "open" || Number.isFinite(order.paid)) && <div><span>Оплачено</span><strong>{formatMoney(order.paid)}</strong></div>}
      {order.mode === "open" && <div><span>К оплате</span><strong>{formatMoney(left)}</strong></div>}
    </div>
    <h3>Состав заказа</h3>
    <OrderItems items={order.items} open={order.mode === "open"} />
  </div>;
}
function VenueCard({ payload, venue, active, historical, onClick }: {
  payload: ShiftPayload; venue: NonNullable<ShiftPayload["venues"]>[number]; active: boolean; historical: boolean; onClick: () => void;
}) {
  return <button type="button" className="shift-venue" aria-pressed={active} onClick={onClick}>
    <strong>{venue.name}</strong>
    <span className="shift-venue-metrics">
      {(["open", "closed"] as const).map((mode) => {
        const state = (mode === "open" ? payload.sources : payload.closedDay?.sources)?.[venue.source];
        if (mode === "open" && isCashShiftClosed(state)) {
          return <span key={mode} className="shift-venue-row">
            <span className="shift-venue-label">{modeLabels[mode]}</span>
            <b>Смена закрыта</b>
          </span>;
        }
        const snapshot = shiftSnapshot(payload, venue.source, mode);
        const orders = shiftOrders(payload, venue, mode);
        const total = orders.every((order) => Number.isFinite(order.total))
          ? orders.reduce((sum, order) => sum + order.total!, 0) : null;
        const lastKnown = mode === "open" ? shiftLastKnown(state, snapshot?.complete === true) : undefined;
        const status = state?.expired ? "Данные устарели" : stateLabels[state?.state ?? ""];
        const timestamp = snapshot?.asOf ? Date.parse(snapshot.asOf) : NaN;
        const showTime = Number.isFinite(timestamp) && !state?.expired;
        const count = lastKnown?.count ?? (snapshot ? orders.length : undefined);
        const amount = lastKnown ? formatMoney(lastKnown.total)
          : snapshot?.complete ? formatMoney(total)
          : snapshot ? "Неполные данные" : "Нет данных";
        return <span key={mode} className="shift-venue-row">
          <span className="shift-venue-label">{modeLabels[mode]}{count != null && <span>{formatNumber(count)}</span>}</span>
          <b>{amount}</b>
          <small className="shift-venue-status">
            {lastKnown
              ? <time dateTime={lastKnown.asOf}>Последние данные · {shiftTimestamp(lastKnown.asOf, true)} МСК</time>
              : <>
                {showTime && <time dateTime={snapshot?.asOf} title={shiftTimestamp(snapshot?.asOf)}>{historical ? `Последние данные · ${shiftTimestamp(snapshot?.asOf, true)}` : formatClock(timestamp)}</time>}
                {status ? <span>{status}</span> : !showTime && "Время неизвестно"}
              </>}
          </small>
        </span>;
      })}
    </span>
  </button>;
}
export default function ShiftNowPage() {
  const [payload, setPayload] = useState<ShiftPayload | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [revision, setRevision] = useState(0);
  const [venue, setVenue] = useState("all");
  const [filter, setFilter] = useState<"all" | ShiftMode>("all");
  const [grouping, setGrouping] = useState<ShiftGrouping>("table");
  const [search, setSearch] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    let alive = true;
    let inFlight = false;
    let rerunAfterFlight = false;
    let waitingPolls = 0;
    let nextPollMs = 15000;
    const controller = new AbortController();
    const payloadIntervalRef = { current: 15000 };
    const schedule = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      if (alive && document.visibilityState === "visible")
        timer.current = setTimeout(request, nextPollMs);
    };
    const request = async () => {
      if (inFlight || document.visibilityState === "hidden") return;
      inFlight = true;
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      setRefreshing(true);
      try {
        const result = await api<ShiftPayload>("/shift-now", { signal: controller.signal, cache: "no-store" });
        if (!Array.isArray(result?.snapshots) || !result.sources || !Array.isArray(result.venues))
          throw new Error("Сервер вернул неполные данные смены.");
        if (alive) {
          setPayload(result); setError("");
          if (Number.isSafeInteger(result.intervalMs) && result.intervalMs! >= 1000)
            payloadIntervalRef.current = result.intervalMs!;
          const waiting = shiftNeedsWaitingPoll(result);
          if (waiting && waitingPolls < SHIFT_WAITING_POLL_LIMIT) {
            waitingPolls++;
            nextPollMs = SHIFT_WAITING_POLL_MS;
          } else {
            if (!waiting) waitingPolls = 0;
            nextPollMs = payloadIntervalRef.current;
          }
        }
      } catch (cause) {
        if (alive && (cause as Error).name !== "AbortError") {
          if (cause instanceof ApiError && [401, 403].includes(cause.status))
            setPayload(null);
          waitingPolls = SHIFT_WAITING_POLL_LIMIT;
          nextPollMs = payloadIntervalRef.current;
          setError((cause as Error).message || "Не удалось обновить смену.");
        }
      } finally {
        inFlight = false;
        if (alive) {
          setLoading(false); setRefreshing(false);
          if (rerunAfterFlight && document.visibilityState === "visible") {
            rerunAfterFlight = false;
            void request();
          } else schedule();
        }
      }
    };
    const visible = () => {
      if (document.visibilityState === "visible") {
        if (inFlight) rerunAfterFlight = true;
        else { rerunAfterFlight = false; void request(); }
      }
      else {
        rerunAfterFlight = false;
        if (timer.current) { clearTimeout(timer.current); timer.current = null; }
      }
    };
    document.addEventListener("visibilitychange", visible);
    void request();
    return () => { alive = false; controller.abort(); if (timer.current) clearTimeout(timer.current); document.removeEventListener("visibilitychange", visible); };
  }, [revision]);
  const venues = payload?.venues ?? [];
  const selectedVenue = venues.some((item) => item.source === venue) ? venue : "all";
  const activeVenues = selectedVenue === "all" ? venues : venues.filter((item) => item.source === selectedVenue);
  const sources = activeVenues.map((item) => item.source);
  const historical = Boolean(error && payload);
  const orders = useMemo(() => payload && !error ? allShiftOrders(payload) : [], [payload, error]);
  const visible = orders.filter((order) => sources.includes(order.source) &&
    (filter === "all" || order.mode === filter) && searchShiftOrder(order, search));
  const selected = visible.find((order) => order.key === selectedKey) ?? visible[0] ?? null;
  useEffect(() => { if (sheetOpen && !visible.some((order) => order.key === selectedKey)) setSheetOpen(false); }, [sheetOpen, selectedKey, visible]);
  const totals = payload && !historical ? shiftTotals(payload, sources) : null;
  const discount = totals ? visibleShiftDiscount(totals) : { label: "Сумма скидок", value: null };
  const open = totals?.open;
  const closed = totals?.closed;
  const expectedRevenue = open?.total != null && closed?.total != null ? open.total + closed.total : null;
  const orderCount = open && closed ? open.count + closed.count : null;
  const notices = payload ? sourceNotice(payload, sources, filter === "all" ? ["open", "closed"] : [filter]) : [];
  const latest = activeVenues.flatMap((item) => [shiftSnapshot(payload!, item.source, "open")?.asOf,
    shiftSnapshot(payload!, item.source, "closed")?.asOf].filter((value): value is string => !!value))
    .sort((a, b) => Date.parse(b) - Date.parse(a))[0];
  return <section className="shift-now">
    <PageTitle title="Смена сейчас" subtitle="Учётный день начинается в 08:00 МСК." action={<Button size="xs" variant="light" leftSection={<IconRefresh size={15} />} loading={refreshing} onClick={() => setRevision((v) => v + 1)}>Обновить</Button>} />
    {error && <Alert color="red" mb="md" role="alert" title={historical ? "Не удалось обновить смену" : "Не удалось загрузить смену"}>{error}{historical && " Показаны последние полученные данные; текущие итоги и заказы скрыты до успешного обновления."}</Alert>}
    {loading && !payload ? <div className="loading"><Loader size="sm" /> Загружаем смену…</div> : payload && <>
      <div className="shift-freshness" role="status">{latest ? `Данные на ${shiftTimestamp(latest)} МСК` : "Время обновления неизвестно"}{historical && " · Последняя полученная сводка"}{refreshing && " · Обновляем"}{payload.closedDay?.day && ` · Закрытые за ${payload.closedDay.day}`}</div>
      <div className="shift-overview">
        {!historical && <dl className="shift-summary panel" aria-label="Сводка смены">
          <div className="shift-summary-main">
            <dt>Ожидаемая выручка</dt>
            <dd>{formatMoney(expectedRevenue)}
              {totals?.openPartial && <small>Открытые заказы учтены по доступным точкам.</small>}
            </dd>
          </div>
          <div><dt>Сумма закрытых</dt><dd>{formatMoney(closed?.total)}<small>Заказов {formatNumber(closed?.count)}</small></dd></div>
          <div><dt>Сумма открытых</dt><dd>{formatMoney(open?.total)}<small>Заказов {formatNumber(open?.count)}</small></dd></div>
          <div><dt>Всего заказов</dt><dd>{formatNumber(orderCount)}</dd></div>
          <div><dt>{discount.label}</dt><dd>{formatMoney(discount.value)}</dd></div>
        </dl>}
        <section className="shift-venues panel" aria-labelledby="shift-venues-heading">
          <div className="shift-venues-heading">
            <h2 id="shift-venues-heading">Точки</h2>
            <button type="button" className="shift-venue-all" aria-pressed={selectedVenue === "all"} onClick={() => setVenue("all")}>Все точки</button>
          </div>
          <div className="shift-venue-grid">
            {venues.map((item) => <VenueCard key={item.source} payload={payload} venue={item} active={selectedVenue === item.source} historical={historical} onClick={() => setVenue(item.source)} />)}
          </div>
        </section>
      </div>
      {!historical && notices.length > 0 && <Alert color="yellow" mb="md">{notices.join(" ")}</Alert>}
      {!historical && <div className="shift-workspace">
        <div className="shift-queue panel">
          <div className="shift-toolbar"><div className="shift-toolbar-title"><h2>Заказы</h2><span>{visible.length}</span></div>
            <TextInput aria-label="Поиск по столу или номеру заказа" placeholder="Стол или номер заказа" leftSection={<IconSearch size={15} />} value={search} onChange={(event) => setSearch(event.currentTarget.value)} />
            <SegmentedControl aria-label="Статус заказа" value={filter} onChange={(value) => { setFilter(value as typeof filter); setSheetOpen(false); }} data={[{ value: "all", label: "Все" }, { value: "open", label: "Открытые" }, { value: "closed", label: "Закрытые" }]} />
            <div className="shift-group-controls" role="group" aria-label="Группировка заказов">{groups.map((option) => <button type="button" key={option.value} aria-pressed={grouping === option.value} onClick={() => setGrouping(option.value)}>{option.label}</button>)}</div>
          </div>
          <div className="shift-list" aria-label="Список заказов">
            {visible.length === 0 ? <p className="shift-empty">{search ? "Заказы не найдены. Измените запрос." : "Заказов для выбранного фильтра нет."}</p> :
              (["open", "closed"] as ShiftMode[]).filter((mode) => filter === "all" || filter === mode).map((mode) => {
                const modeOrders = visible.filter((order) => order.mode === mode);
                if (!modeOrders.length) return null;
                return <section key={mode} className="shift-order-mode"><h3>{modeLabels[mode]}</h3>{activeVenues.map((item) => {
                  const venueOrders = modeOrders.filter((order) => order.source === item.source);
                  if (!venueOrders.length) return null;
                  return <section key={item.source} className="shift-order-venue"><h4>{item.name} <small>{venueOrders.length}</small></h4><div className={`shift-order-groups ${grouping === "table" ? "by-table" : ""}`}>
                    {groupShiftOrders(venueOrders, grouping).map((group) => <section key={group.name} className="shift-order-group">{grouping !== "all" && <h5>{group.name} <small>{group.orders.length}</small></h5>}<div className="shift-order-grid">{group.orders.map((order) => { const totalText = formatMoney(order.total); return <button type="button" key={order.key} className="shift-order" aria-current={selected?.key === order.key} onClick={() => { setSelectedKey(order.key); if (window.matchMedia("(max-width: 745px)").matches) setSheetOpen(true); }}>
                      <span className="shift-order-top"><strong>{orderTitle(order)}</strong><small>{order.mode === "closed" ? "Закрыт" : order.status === "Bill" ? "Счёт" : "Открыт"}</small></span>
                      <b data-len={metricLengthBucket(totalText)}>{totalText}</b><span className="shift-order-bottom">№ {order.number ?? "—"} · {shiftTimestamp(order.mode === "closed" ? order.closedAt : order.openedAt)}</span>
                    </button>; })}</div></section>)}
                  </div></section>;
                })}</section>;
              })}
          </div>
        </div>
        <aside className="shift-detail panel" aria-label="Выбранный заказ"><OrderDetail order={selected} /></aside>
      </div>}
      {!historical && <Modal opened={sheetOpen} onClose={() => setSheetOpen(false)} title="Детали заказа" size="lg" classNames={{ inner: "shift-sheet-inner", content: "shift-sheet-content" }} centered={false}><OrderDetail order={selected} /></Modal>}
    </>}
  </section>;
}
