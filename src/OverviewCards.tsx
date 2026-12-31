import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { PurchaseModal } from "./PurchaseModal";
import {
  IconArrowRight,
  IconBell,
  IconChartBar,
  IconCheck,
  IconDatabase,
  IconTrendingUp,
} from "@tabler/icons-react";
import { dateText } from "./api";
import { signed } from "./purchasePriceFormat";
import type { PriceChange } from "./PurchasePrices";
import { LazyPriceDetails } from "./LazyPriceDetails";
import { Feedback } from "./pages";
import type { OverviewData } from "./Overview";
import type { useData } from "./useData";

export type PriceReport = {
  kind?: string;
  rows: PriceChange[];
  recent_since: string;
};
type Prices = ReturnType<typeof useData<PriceReport>>;
export const dashboardNumber = (value: string | number | null) =>
  value === null
    ? "—"
    : new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 }).format(
        Number(value),
      );
function rises(prices: Prices) {
  const value = (row: PriceChange) =>
    Number(prices.data?.kind === "warehouse" ? row.lot_delta : row.percent);
  return (prices.data?.rows ?? [])
    .filter((row) => value(row) > 0)
    .sort((a, b) => value(b) - value(a));
}

const priceKey = (row: PriceChange) =>
  [row.product_id, row.unit_id, row.store_id, row.document_id].join("/");

// The targets belong to the app shell, keeping the chat mounted between pages.
export function OverviewPortal({
  target,
  children,
}: {
  target: string;
  children: ReactNode;
}) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setHost(document.getElementById(target));
  }, [target]);
  return host ? createPortal(children, host) : null;
}

export function PriceLeaders({
  prices,
  onOpen,
}: {
  prices: Prices;
  onOpen: (row: PriceChange) => void;
}) {
  const rows = rises(prices).slice(0, 5);
  const warehouse = prices.data?.kind === "warehouse";
  return (
    <section className="panel overview-price-leaders">
      <div className="panel-heading">
        <h2>
          {warehouse
            ? "Топ-5 подорожаний за партию"
            : "Топ-5 роста закупочных цен"}
        </h2>
        <Link to="/purchase-prices" className="text-link">
          Все <IconArrowRight size={14} />
        </Link>
      </div>
      <Feedback state={prices}>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Товар</th>
                <th className="numeric">Цена</th>
                <th className="numeric">{warehouse ? "За партию" : "Δ"}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={priceKey(row)}>
                  <td>
                    <button className="inline-link" onClick={() => onOpen(row)}>
                      <span className="overview-product-icon">
                        <IconTrendingUp size={13} />
                      </span>
                      {row.product}
                    </button>
                    {warehouse && (
                      <small className="overview-price-store">
                        {row.store}
                      </small>
                    )}
                  </td>
                  <td className="numeric">
                    {dashboardNumber(row.current.price)} ₽/{row.unit}
                  </td>
                  <td className="numeric overview-rise">
                    {warehouse
                      ? signed(row.lot_delta ?? null) + " ₽"
                      : "+" + dashboardNumber(row.percent) + "%"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && (
          <p className="section-note">Рост закупочных цен не найден.</p>
        )}
      </Feedback>
    </section>
  );
}

export function OverviewNotifications({
  data,
  hideMissingSales,
  hideMissingDishes,
  loading,
  error,
  prices,
  onPrice,
  onSales,
  statusAvailable = true,
}: {
  data: OverviewData | null;
  hideMissingSales: boolean;
  hideMissingDishes: boolean;
  loading: boolean;
  error: string;
  prices: Prices;
  onPrice: (row: PriceChange) => void;
  onSales: () => void;
  statusAvailable?: boolean;
}) {
  const alerts: {
    id: string;
    title: string;
    detail: string;
    stamp?: string;
    icon: typeof IconBell;
    href?: string;
    row?: PriceChange;
  }[] = [];
  if (error)
    alerts.push({
      id: "error",
      title: "Не удалось получить показатели",
      detail: "Повторите загрузку обзора",
      icon: IconDatabase,
      href: "/status",
    });
  if (data) {
    const current = data.current;
    if (!current.complete && !hideMissingSales)
      alerts.push({
        id: "coverage",
        title: "Продажи загружены не полностью",
        detail: `${current.loaded_dates.length} из ${current.days} дней · итоги пока недоступны`,
        icon: IconDatabase,
        href: "/status",
      });
    if (current.reconciliation_issues.length)
      alerts.push({
        id: "reconciliation",
        title: "Расхождения в отчётах продаж",
        detail: `Контрольная сверка: ${current.reconciliation_issues.length} расхождений`,
        icon: IconChartBar,
        href: "/sales?kind=daily",
      });
    if (current.partial_days.length)
      alerts.push({
        id: "partial",
        title: "Есть предварительные данные",
        detail: `Дней до окончательного обновления: ${current.partial_days.length}`,
        icon: IconDatabase,
        href: "/status",
      });
    if (!data.dish_current.complete && !hideMissingDishes)
      alerts.push({
        id: "dishes",
        title: "Рейтинг блюд ожидает загрузки",
        detail: `Загружено ${data.dish_current.loaded_dates.length} из ${data.dish_current.days} дней`,
        icon: IconDatabase,
        href: "/status",
      });
  }
  const priceRows = rises(prices);
  priceRows.slice(0, 3).forEach((row) =>
    alerts.push({
      id: priceKey(row),
      title: "Рост закупочной цены",
      detail:
        prices.data?.kind === "warehouse"
          ? `${row.product} · ${row.store} · ${signed(row.lot_delta ?? null)} ₽ за партию`
          : `${row.product} (+${dashboardNumber(row.percent)}%)`,
      stamp: dateText(row.current.date).split(",")[0],
      icon: IconTrendingUp,
      row,
    }),
  );
  return (
    <section
      className="panel overview-notifications"
      aria-label="Важные уведомления"
    >
      <div className="panel-heading">
        <h2>
          <IconBell size={17} /> Важные уведомления{" "}
          {alerts.length > 0 && (
            <span className="overview-alert-count">{alerts.length}</span>
          )}
        </h2>
        {statusAvailable && (
          <Link to="/status" aria-label="Статус данных" className="text-link">
            <IconArrowRight size={17} />
          </Link>
        )}
      </div>
      <div className="overview-alert-list">
        {alerts.map((alert) => {
          if (!statusAvailable && alert.href === "/status")
            alert = { ...alert, href: undefined };
          const content = (
            <>
              <span className="overview-alert-icon">
                <alert.icon size={17} />
              </span>
              <span className="overview-alert-text">
                <strong>{alert.title}</strong>
                <span>{alert.detail}</span>
              </span>
              {alert.stamp && <time>{alert.stamp}</time>}
            </>
          );
          return alert.row ? (
            <button
              key={alert.id}
              className="overview-alert"
              onClick={() => onPrice(alert.row!)}
            >
              {content}
            </button>
          ) : !alert.href ? (
            <div key={alert.id} className="overview-alert">
              {content}
            </div>
          ) : (
            <Link
              key={alert.id}
              className="overview-alert"
              to={alert.href!}
              onClick={alert.href!.startsWith("/sales?") ? onSales : undefined}
            >
              {content}
            </Link>
          );
        })}
        {(loading || prices.loading) && (
          <p className="section-note" role="status">
            Проверяем{" "}
            {loading
              ? statusAvailable
                ? "продажи и цены"
                : "продажи"
              : "закупочные цены"}
            …
          </p>
        )}
        {prices.error && (
          <p className="section-note" role="status">
            Цены пока недоступны.{" "}
            <button className="inline-link" onClick={prices.reload}>
              Повторить
            </button>
          </p>
        )}
        {!loading &&
          !prices.loading &&
          !error &&
          !prices.error &&
          !hideMissingSales &&
          !hideMissingDishes &&
          !alerts.length && (
            <p className="section-note">
              <IconCheck size={16} /> Отклонений в загруженных продажах и
              закупочных ценах не найдено.
            </p>
          )}
      </div>
      <p className="overview-top-note">
        Продажи за выбранный период.{" "}
        {prices.data?.kind === "warehouse"
          ? "В закупках показаны три наибольших удорожания партий к прошлой цене на том же складе."
          : "Цены по последним поступлениям. Показаны до трёх наибольших повышений."}
      </p>
    </section>
  );
}

export function OverviewPriceModal({
  row,
  scope,
  onClose,
}: {
  row: PriceChange | null;
  scope: string;
  onClose: () => void;
}) {
  return (
    <PurchaseModal
      opened={!!row}
      onClose={onClose}
      size="xl"
      title={row ? `Динамика цены · ${row.product}` : "Динамика цены"}
      closeButtonProps={{ "aria-label": "Закрыть динамику цены" }}
    >
      {row && (
        <LazyPriceDetails
          key={priceKey(row)}
          row={row}
          scope={scope}
          kind={row.document_id && row.store_id ? "warehouse" : undefined}
        />
      )}
    </PurchaseModal>
  );
}
