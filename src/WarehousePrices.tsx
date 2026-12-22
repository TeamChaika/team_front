import { Button } from "@mantine/core";
import { Link } from "react-router-dom";
import { useWorkspace } from "./App";
import { csv, dateText, number } from "./api";
import type { PriceChange } from "./PurchasePrices";
import { csvPrice, price, signed } from "./purchasePriceFormat";

export type WarehouseFields = {
  document_id: string;
  document_number: string | null;
  supplier: string | null;
  prev_count: number;
  lot_delta: string | null;
  stock_price: string | null;
  stock_percent: string | null;
  stock_as_of: string | null;
  stock_reason: string | null;
  morning_amount: string | null;
  morning_at: string | null;
  morning_reason: string | null;
};

const balanceReasons: Record<string, string> = {
  missing: "Нет данных об остатке",
  nonpositive: "Остаток или его стоимость не положительны",
  invalid: "Некорректный остаток",
  unit_mismatch: "Другая единица измерения",
  stale: "Данные требуют обновления",
  unavailable: "Нет данных от iiko",
};

function balanceReason(code?: string | null) {
  return (code && balanceReasons[code]) || "Нет данных об остатке";
}

function canSeeStock(row: PriceChange) {
  return (
    row.stock_reason !== "restricted" && row.morning_reason !== "restricted"
  );
}

const color = (value: string | null | undefined) =>
  Number(value) > 0 ? "price-rise" : Number(value) < 0 ? "price-fall" : "muted";

function Difference({
  value,
  suffix,
}: {
  value?: string | null;
  suffix?: string;
}) {
  return (
    <span className={color(value)}>
      {value == null ? "—" : signed(value) + (suffix ?? "")}
    </span>
  );
}

function PreviousPrice({ row }: { row: PriceChange }) {
  return (
    <>
      {price(row.previous.price)}
      <small className="price-subtext">
        {row.previous.date ? dateText(row.previous.date) : "Нет истории"}
        {row.prev_count && row.prev_count > 1
          ? ` · накладных ${row.prev_count}`
          : ""}
      </small>
    </>
  );
}

function StockPrice({ row }: { row: PriceChange }) {
  if (row.stock_price == null || !canSeeStock(row))
    return (
      <>
        —
        <small className="price-subtext">
          {canSeeStock(row) ? balanceReason(row.stock_reason) : "Нет доступа"}
        </small>
      </>
    );
  return (
    <span
      title={
        row.stock_as_of
          ? "Остаток на " + dateText(row.stock_as_of) + " МСК"
          : undefined
      }
    >
      {price(row.stock_price)}
      <small className="price-subtext">
        <Difference value={row.stock_percent} suffix="%" />
      </small>
    </span>
  );
}

function MorningStock({ row }: { row: PriceChange }) {
  if (!canSeeStock(row)) return <>—</>;
  return (
    <>
      {row.morning_amount == null
        ? "—"
        : `${number(row.morning_amount)} ${row.unit}`}
      <small className="price-subtext">
        {row.morning_amount == null && balanceReason(row.morning_reason)}
        {row.morning_at && (
          <time dateTime={row.morning_at}>
            {dateText(row.morning_at).split(",")[0]}
          </time>
        )}
      </small>
    </>
  );
}

export function WarehouseSummary({ row }: { row: PriceChange }) {
  return (
    <section
      className="price-detail-summary price-warehouse-summary"
      aria-label="Сравнение закупочной цены"
    >
      <div className="price-detail-headline">
        <strong>
          {price(row.current.price)} <span>₽/{row.unit}</span>
        </strong>
        <Difference value={row.lot_delta} suffix=" ₽ за партию" />
      </div>
      <p className="price-detail-meta">
        {row.store} · {dateText(row.current.date)} ·{" "}
        {number(row.current.amount)} {row.unit}
      </p>
      <dl>
        <div>
          <dt>Прошлая цена, ₽/{row.unit}</dt>
          <dd>
            <PreviousPrice row={row} />
          </dd>
        </div>
        <div>
          <dt>К прошлой цене</dt>
          <dd>
            <Difference value={row.percent} suffix="%" />
            <small className="price-subtext">
              <Difference value={row.delta} suffix={" ₽/" + row.unit} />
            </small>
          </dd>
        </div>
        {canSeeStock(row) && (
          <>
            <div>
              <dt>Цена остатка, ₽/{row.unit}</dt>
              <dd>
                <StockPrice row={row} />
              </dd>
            </div>
            <div>
              <dt>Остаток в 09:00 МСК</dt>
              <dd>
                <MorningStock row={row} />
              </dd>
            </div>
          </>
        )}
      </dl>
    </section>
  );
}

function SortHeader({
  label,
  ascending,
  descending,
  sort,
  onSort,
}: {
  label: string;
  ascending: string;
  descending: string;
  sort: string;
  onSort: (value: string) => void;
}) {
  const up = sort === ascending;
  const down = sort === descending;
  return (
    <th
      className="numeric"
      aria-sort={up ? "ascending" : down ? "descending" : "none"}
    >
      <button
        type="button"
        className="price-sort-button"
        aria-label={label + (down ? " по возрастанию" : " по убыванию")}
        onClick={() => onSort(down ? ascending : descending)}
      >
        {label} <span aria-hidden="true">{up ? "↑" : down ? "↓" : "↕"}</span>
      </button>
    </th>
  );
}

export function WarehousePrices({
  rows,
  sort,
  onSort,
  onSelect,
  search,
}: {
  rows: PriceChange[];
  sort: string;
  onSort: (value: string) => void;
  onSelect: (row: PriceChange) => void;
  search: string;
}) {
  const { meta } = useWorkspace();
  const canOpen = (section: string) =>
    (!meta.sections || meta.sections.includes(section)) &&
    !meta.warehouse_capabilities?.unsupported_sections.includes(section);
  const showStock = rows.some(canSeeStock);
  return (
    <div className="table-scroll">
      <table className="warehouse-price-table">
        <thead>
          <tr>
            <th>Товар и склад</th>
            <th>Поставщик</th>
            <SortHeader
              label="Поступление"
              ascending="date_asc"
              descending="date"
              sort={sort}
              onSort={onSort}
            />
            <th className="numeric">Прошлая, ₽/ед.</th>
            <SortHeader
              label="Изменение, %"
              ascending="percent_asc"
              descending="percent_desc"
              sort={sort}
              onSort={onSort}
            />
            <SortHeader
              label="За партию, ₽"
              ascending="lot_asc"
              descending="lot_desc"
              sort={sort}
              onSort={onSort}
            />
            {showStock && (
              <>
                <th className="numeric">Цена остатка, ₽/ед.</th>
                <th className="numeric">Остаток в 09:00 МСК</th>
              </>
            )}
            <th>История</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const invoice = r.document_number
              ? "№" + r.document_number
              : "Без номера";
            return (
              <tr
                key={[r.product_id, r.store_id, r.unit_id, r.document_id].join(
                  "/",
                )}
              >
                <td className="warehouse-price-product">
                  {canOpen("products") ? (
                    <Link
                      className="text-link"
                      to={"/products/" + r.product_id}
                      state={{ purchasePricesSearch: search }}
                    >
                      {r.product}
                    </Link>
                  ) : (
                    <strong>{r.product}</strong>
                  )}
                  <small className="price-subtext">
                    {r.store}
                    {r.code && " · " + r.code}
                  </small>
                </td>
                <td data-label="Поставщик">
                  {r.supplier || "Не указан"}
                  <small className="price-subtext">
                    {canOpen("invoices") && r.document_id ? (
                      <Link
                        className="text-link"
                        to={"/invoices/" + r.document_id}
                      >
                        {invoice}
                      </Link>
                    ) : (
                      invoice
                    )}
                  </small>
                </td>
                <td className="numeric" data-label="Поступление">
                  <strong>
                    {price(r.current.price)} ₽/{r.unit}
                  </strong>
                  <small className="price-subtext">
                    {number(r.current.amount)} {r.unit} ·{" "}
                    {dateText(r.current.date)}
                  </small>
                </td>
                <td className="numeric" data-label={"Прошлая, ₽/" + r.unit}>
                  <PreviousPrice row={r} />
                </td>
                <td className="numeric" data-label="К прошлой цене">
                  {r.percent == null &&
                  r.previous.price != null &&
                  Number(r.previous.price) === 0 ? (
                    <span className="muted">База 0 ₽</span>
                  ) : (
                    <Difference value={r.percent} suffix="%" />
                  )}
                  <small className="price-subtext">
                    {r.delta == null ? "—" : signed(r.delta) + " ₽/" + r.unit}
                  </small>
                </td>
                <td className="numeric" data-label="За партию, ₽">
                  <Difference value={r.lot_delta} />
                </td>
                {showStock && (
                  <>
                    <td
                      className="numeric"
                      data-label={"Цена остатка, ₽/" + r.unit}
                    >
                      <StockPrice row={r} />
                    </td>
                    <td className="numeric" data-label="Остаток в 09:00 МСК">
                      <MorningStock row={r} />
                    </td>
                  </>
                )}
                <td className="warehouse-price-action">
                  <Button
                    size="xs"
                    variant="light"
                    onClick={() => onSelect(r)}
                    aria-label={`Динамика цены · ${r.product} · ${r.store} · ${invoice}`}
                  >
                    Динамика
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function exportWarehousePrices(rows: PriceChange[]) {
  const columns = [
    ["product", "Товар"],
    ["code", "Артикул"],
    ["unit", "Единица"],
    ["department", "Заведение"],
    ["store", "Склад приёмки"],
    ["supplier", "Поставщик"],
    ["document_number", "Накладная"],
    ["date", "Дата поступления"],
    ["new_amount", "Количество"],
    ["new_sum", "Сумма, ₽"],
    ["new_price", "Цена, ₽/ед."],
    ["previous_date", "Дата прошлой закупки"],
    ["previous_price", "Прошлая цена, ₽/ед."],
    ["delta", "Разница, ₽/ед."],
    ["percent", "К прошлой цене, %"],
    ["lot_delta", "Разница за партию, ₽"],
  ];
  if (rows.some(canSeeStock))
    columns.push(
      ["stock_price", "Стоимость остатка до прихода, ₽/ед."],
      ["stock_percent", "К остатку, %"],
      ["stock_as_of", "Остаток до прихода на"],
      ["stock_reason", "Причина отсутствия цены остатка"],
      ["morning_amount", "Остаток в 09:00 МСК"],
      ["morning_at", "Дата утреннего остатка"],
      ["morning_reason", "Причина отсутствия утреннего остатка"],
    );
  csv(
    "Закупки по складам",
    columns.map(([key, label]) => ({ key, label })),
    rows.map((r) => ({
      product: r.product,
      code: r.code,
      unit: r.unit,
      department: r.department,
      store: r.store,
      supplier: r.supplier,
      document_number: r.document_number,
      date: r.current.date,
      new_amount: csvPrice(r.current.amount),
      new_sum: csvPrice(r.current.sum),
      new_price: csvPrice(r.current.price),
      previous_date: r.previous.date,
      previous_price: csvPrice(r.previous.price),
      delta: csvPrice(r.delta),
      percent: csvPrice(r.percent),
      lot_delta: csvPrice(r.lot_delta ?? null),
      ...(canSeeStock(r)
        ? {
            stock_price: csvPrice(r.stock_price ?? null),
            stock_percent: csvPrice(r.stock_percent ?? null),
            stock_as_of: r.stock_as_of,
            stock_reason:
              r.stock_price == null ? balanceReason(r.stock_reason) : null,
            morning_amount: csvPrice(r.morning_amount ?? null),
            morning_at: r.morning_at,
            morning_reason:
              r.morning_amount == null ? balanceReason(r.morning_reason) : null,
          }
        : {}),
    })),
    [
      "new_amount",
      "new_sum",
      "new_price",
      "previous_price",
      "delta",
      "percent",
      "lot_delta",
      "stock_price",
      "stock_percent",
      "morning_amount",
    ],
  );
}
