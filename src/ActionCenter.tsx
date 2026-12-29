import { Link } from "react-router-dom";
import { Badge } from "@mantine/core";
import {
  IconAlertTriangle,
  IconArrowUpRight,
  IconClipboardList,
  IconPackageOff,
  IconTrendingUp,
} from "@tabler/icons-react";
import { money } from "./api";
import { useData } from "./useData";
import { pendingLinks, type PendingDocuments } from "./overviewModel";

type ActionCenterData = {
  generated_at: string;
  pending_documents: PendingDocuments;
  top_price_increases: {
    product_id: string;
    unit_id: string;
    document_id: string;
    store_id: string;
    store: string;
    lot_delta: string;
    product: string;
    unit: string;
    percent: string;
    current_price: string;
    previous_price: string;
  }[];
  negative_stock: {
    count: number;
    items: {
      store: string;
      product: string;
      amount: string;
      frozen?: boolean;
    }[];
  };
  sync_failures: {
    job: string;
    error_code: string | null;
  }[];
};

export function ActionCenter({
  query,
  tenant,
}: {
  query: string;
  tenant: boolean;
}) {
  const path = tenant
    ? null
    : `/action-center${query ? `?${query}` : ""}`;
  const state = useData<ActionCenterData>(path, true);
  const data = state.data;
  if (tenant) return null;
  if (state.error) return (
    <p className="section-note" role="alert">
      Центр действий недоступен. {state.error}{" "}
      <button className="inline-link" onClick={state.reload}>Повторить</button>
    </p>
  );
  if (!data) return null;

  const pending = pendingLinks(data.pending_documents);
  const hasPriceJumps = data.top_price_increases.length > 0;
  const hasNegativeStock = data.negative_stock.count > 0;
  const hasSyncFailures = data.sync_failures.length > 0;

  if (!pending.length && !hasPriceJumps && !hasNegativeStock && !hasSyncFailures)
    return null;

  return (
    <section className="action-center" aria-label="Центр действий">
      <div className="action-center-head">
        <h2>Центр действий</h2>
        <span className="muted">Что требует внимания сейчас</span>
      </div>
      <div className="action-center-grid">
        {pending.length > 0 && (
          <div className="action-card">
            <div className="action-card-top">
              <IconClipboardList size={17} />
              <span>Ждут согласования</span>
              <Badge color="cyan" variant="light" size="sm">
                {pending.reduce((total, item) => total + item.count, 0)}
              </Badge>
            </div>
            {pending.map((item) => (
              <Link key={item.path} to={item.path} className="action-card-link">
                {item.path === "/transfers" ? "Перемещения" : "Списания"} · {item.count}
                <IconArrowUpRight size={13} />
              </Link>
            ))}
          </div>
        )}
        {hasPriceJumps && (
          <Link to="/purchase-prices" className="action-card">
            <div className="action-card-top">
              <IconTrendingUp size={17} />
              <span>Подорожание за партию</span>
              <Badge color="orange" variant="light" size="sm">
                +{Math.round(Number(data.top_price_increases[0].percent))}%
              </Badge>
            </div>
            <ul className="action-card-list">
              {data.top_price_increases.slice(0, 3).map((item) => (
                <li key={[item.product_id, item.unit_id, item.store_id, item.document_id].join("/")}>
                  <span title={item.product + " · " + item.store}>
                    {item.product}<small>{item.store}</small>
                  </span>
                  <strong>+{money(item.lot_delta)} ₽</strong>
                </li>
              ))}
            </ul>
            <span className="action-card-link">
              Закупочные цены <IconArrowUpRight size={13} />
            </span>
          </Link>
        )}
        {hasNegativeStock && (
          <Link to="/balances" className="action-card">
            <div className="action-card-top">
              <IconPackageOff size={17} />
              <span>Отрицательные остатки</span>
              <Badge color="red" variant="light" size="sm">
                {data.negative_stock.count}
              </Badge>
            </div>
            <ul className="action-card-list">
              {data.negative_stock.items.slice(0, 3).map((item, idx) => (
                <li key={idx}>
                  <span title={item.product + " · " + item.store}>
                    {item.product}
                    <small>{item.store}{item.frozen ? " · последние данные" : ""}</small>
                  </span>
                  <strong>{Number(item.amount).toFixed(2)}</strong>
                </li>
              ))}
            </ul>
            <span className="action-card-link">
              Проверить склады <IconArrowUpRight size={13} />
            </span>
          </Link>
        )}
        {hasSyncFailures && (
          <Link to="/status" className="action-card action-card-warn">
            <div className="action-card-top">
              <IconAlertTriangle size={17} />
              <span>Сбои синхронизации</span>
              <Badge color="red" variant="filled" size="sm">
                {data.sync_failures.length}
              </Badge>
            </div>
            <p className="muted">
              Задачи:{" "}
              {data.sync_failures
                .slice(0, 3)
                .map((f) => f.job)
                .join(", ")}
            </p>
            <span className="action-card-link">
              Статус данных <IconArrowUpRight size={13} />
            </span>
          </Link>
        )}
      </div>
    </section>
  );
}
