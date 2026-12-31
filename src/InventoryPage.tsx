import { Fragment, useMemo, useState, useEffect, type ReactNode } from "react";
import { Button, Checkbox, Drawer } from "@mantine/core";
import {
  IconDownload,
  IconArrowUpRight,
  IconSparkles,
} from "@tabler/icons-react";
import { Link, useLocation } from "react-router-dom";
import { apiBlob } from "./api";
import { useWorkspace } from "./App";
import { useAssistant } from "./AssistantContext";
import { useData } from "./useData";
import { isValidIsoDate } from "./periodFilter";
import {
  combined,
  expense,
  inventoryContext,
  products,
  rate,
  timeline,
  type Audit,
  type Costs,
  type Doc,
  type Group,
  type Line,
  type Product,
  type Mode,
  type Report,
  type Store,
} from "./inventoryModel";
import "./inventory.css";

const format = new Intl.NumberFormat("ru-RU", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const units = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 });
const cash = (v: number) => format.format(v / 100) + " ₽";
const qty = (q: number, unit: string) => units.format(q / 1000) + " " + unit;
const day = (s: string) => s.split("-").reverse().join(".");
const month = (s: string) =>
  new Date(s + "-01T12:00:00Z")
    .toLocaleDateString("ru-RU", {
      month: "short",
      year: "2-digit",
      timeZone: "UTC",
    })
    .replace(/ г\.$/, "");
const stamp = (s: string) =>
  new Date(s).toLocaleString("ru-RU", {
    timeZone: "Europe/Moscow",
    dateStyle: "short",
    timeStyle: "short",
  });
const modes: Record<Mode, string> = {
  top: "Топ-20",
  regular: "От 3 месяцев",
  frequent: "От 6 месяцев",
  streak: "3 подряд",
  excess: "Излишки",
  all: "Все товары",
};
type Picked = { g: Group; t: Product };
function tabs<T extends string>(
  labels: Record<T, string>,
  value: T,
  onChange: (k: T) => void,
  title: string,
) {
  return (
    <div className="iv-tabs" role="group" aria-label={title}>
      {Object.entries(labels).map(([k, label]) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          onClick={() => onChange(k as T)}
        >
          {String(label)}
        </button>
      ))}
    </div>
  );
}
function Metric({
  label,
  main,
  children,
  tone = "",
}: {
  label: string;
  main: string;
  children: ReactNode;
  tone?: string;
}) {
  return (
    <div className={"iv-panel iv-metric " + tone}>
      <span>{label}</span>
      <strong>{main}</strong>
      <small>{children}</small>
    </div>
  );
}
function Warning({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="iv-warning" role="alert">
      {message}{" "}
      {retry && (
        <button className="iv-link" onClick={retry}>
          Повторить
        </button>
      )}
    </div>
  );
}

function Documents({ docs }: { docs: Doc[] }) {
  if (!docs.length) return <span className="iv-meta">Нет корректировок</span>;
  const refs = docs.map(
    ([d, no, store]) => day(d) + " · №" + (no || "—") + " · " + store,
  );
  return refs.length === 1 ? (
    <span>{refs[0]}</span>
  ) : (
    <details>
      <summary>Документы · {refs.length}</summary>
      {refs.map((line, i) => (
        <div className="iv-ref" key={i}>
          {line}
        </div>
      ))}
    </details>
  );
}
function Months({ groups }: { groups: Group[] }) {
  const rows = timeline(groups),
    max = Math.max(1, ...rows.flatMap((r) => [r.dv, r.sv]));
  return (
    <div className="iv-panel">
      <div className="iv-head">
        <h3>По месяцам</h3>
        <div className="iv-legend">
          <span>Недостачи</span>
          <span>Излишки</span>
        </div>
      </div>
      <p className="iv-meta">
        Суммы до зачёта. Итог за период учитывает излишки этого же товара в
        других месяцах.
      </p>
      <div className="iv-scroll">
        <table>
          <thead>
            <tr>
              <th>Месяц</th>
              <th aria-label="Сравнение"></th>
              <th>Недостачи</th>
              <th>Излишки</th>
              <th>Позиций с нехваткой</th>
              <th className="iv-left">Инвентаризации</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.month}>
                <td className="iv-cap">{month(m.month)}</td>
                {m.documents.length ? (
                  <>
                    <td>
                      <div className="iv-bars">
                        <i style={{ width: (100 * m.dv) / max + "%" }} />
                        <i style={{ width: (100 * m.sv) / max + "%" }} />
                      </div>
                    </td>
                    <td>{cash(m.dv)}</td>
                    <td>{cash(m.sv)}</td>
                    <td>{m.lack}</td>
                  </>
                ) : (
                  <td colSpan={4}>—</td>
                )}
                <td className="iv-left">
                  <Documents docs={m.documents} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
function Pairs({
  groups,
  select,
}: {
  groups: Group[];
  select: (p: Picked) => void;
}) {
  const pairs = groups
    .flatMap((g) =>
      g.pairs.map((p) => ({ p, g, a: g.items[p.a], b: g.items[p.b] })),
    )
    .sort((a, b) => b.a.loss - a.a.loss);
  const [limit, more] = useState(25);
  return (
    <section className="iv-panel">
      <h3>Возможная пересортица · {pairs.length}</h3>
      <p className="iv-meta">
        Проверяем противоположные корректировки в одной инвентаризации на одном
        складе. Количества в таблице — за период. Разные товары автоматически
        между собой не зачитываются.
      </p>
      {pairs.length ? (
        <div className="iv-scroll">
          <table>
            <thead>
              <tr>
                <th>Заведение</th>
                <th className="iv-left">Недостача</th>
                <th className="iv-left">Излишек</th>
                <th className="iv-left">Почему проверяем</th>
                <th className="iv-left">Совпадения</th>
              </tr>
            </thead>
            <tbody>
              {pairs.slice(0, limit).map(({ p, g, a, b }, i) => (
                <tr key={i}>
                  <td>
                    {g.venue}
                    <small>{g.side}</small>
                  </td>
                  {[a, b].map((t) => (
                    <td className="iv-left" key={t.id}>
                      <button
                        className="iv-link"
                        onClick={() => select({ g, t })}
                      >
                        {t.name}
                      </button>
                      <small>
                        {t.code} · {qty(Math.abs(t.q), t.unit)} ·{" "}
                        {cash(Math.abs(t.v))}
                      </small>
                    </td>
                  ))}
                  <td className="iv-left">{p.reason}</td>
                  <td className="iv-left">
                    <Documents docs={p.docs} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>Пар для проверки не найдено.</p>
      )}
      {pairs.length > limit && (
        <button className="iv-link" onClick={() => more(limit + 50)}>
          Ещё пары
        </button>
      )}
    </section>
  );
}

function ItemRows({
  g,
  mode,
  search,
  select,
}: {
  g: Group;
  mode: Mode;
  search: string;
  select: (p: Picked) => void;
}) {
  const [limit, more] = useState(30);
  const rows = products(g, mode, search);
  if (!rows.length) return null;
  return (
    <section className="iv-panel">
      <div className="iv-head">
        <h3>
          {g.venue} · {g.side}
        </h3>
        <span className="iv-meta">
          {rows.length} из {g.products} позиций
        </span>
      </div>
      <div className="iv-scroll">
        <table>
          <thead>
            <tr>
              <th>Товар</th>
              <th>Месяцев нехватки</th>
              <th>Подряд</th>
              <th>Недостачи</th>
              <th>Излишки</th>
              <th>{mode === "excess" ? "Лишнее" : "Не хватает"}</th>
              <th>{mode === "excess" ? "Остаток излишка" : "После зачёта"}</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((t) => (
              <tr key={t.id + t.unit}>
                <td>
                  <button className="iv-link" onClick={() => select({ g, t })}>
                    {t.name} <IconArrowUpRight size={13} />
                  </button>
                  <small>
                    {t.code || "Без артикула"} · {t.unit}
                  </small>
                </td>
                <td title={t.months.map(month).join(", ")}>{t.count}</td>
                <td>{t.streak}</td>
                <td>
                  {cash(t.dv)}
                  <small>{qty(t.dq, t.unit)}</small>
                </td>
                <td>
                  {cash(t.sv)}
                  <small>{qty(t.sq, t.unit)}</small>
                </td>
                <td>
                  {qty(Math.max(0, mode === "excess" ? -t.q : t.q), t.unit)}
                </td>
                <td>
                  <b
                    className={
                      mode === "excess" ? "iv-up" : t.loss ? "iv-down" : ""
                    }
                  >
                    {cash(mode === "excess" ? -t.v : t.loss)}
                  </b>
                  {t.residual > 0 && <small>Только разница в цене</small>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <button className="iv-link" onClick={() => more(limit + 50)}>
          Показать ещё · осталось {rows.length - limit}
        </button>
      )}
    </section>
  );
}
function AuditDetails({ path, unit }: { path: string; unit: string }) {
  const { data, error, reload } = useData<Audit>(path + "&check_movement=true");
  const [max, more] = useState(15);
  if (error) return <Warning message={error} retry={reload} />;
  if (!data) return <p role="status">Сверяем движения и остатки в iiko…</p>;
  const l = data.ledger;
  function value(x: string | number | null) {
    return x == null ? "—" : units.format(Number(x)) + " " + unit;
  }
  return (
    <>
      {l ? (
        <div className="iv-panel">
          <h3>
            Движения ·{" "}
            {l.status === "matched"
              ? "баланс сходится"
              : l.status === "mismatch"
                ? "есть расхождение"
                : "баланс не подтверждён"}
          </h3>
          <dl className="iv-list">
            {[
              ["На начало", l.opening],
              ["Приход без корректировок", l.in],
              ["Расход без корректировок", l.out],
              ["Инвентаризация · излишки", l.surplus],
              ["Инвентаризация · недостачи", l.short],
              ["На конец", l.closing],
              ["Расхождение", l.variance],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{value(v)}</dd>
              </div>
            ))}
          </dl>
          {l.inferred && (
            <p className="iv-meta">
              Нулевой остаток восстановлен по балансу движений.
            </p>
          )}
          {l.components.length > 0 && (
            <details>
              <summary>
                Использовано в заготовках · {l.components.length}
              </summary>
              {l.components.map((c, i) => (
                <p key={i}>
                  {c.name} · {value(c.qty)}
                </p>
              ))}
            </details>
          )}
        </div>
      ) : (
        <Warning message="Сверка движений временно недоступна." />
      )}
      <div className="iv-panel">
        <h3>Технологические карты · {data.charts.length}</h3>
        <p className="iv-meta">
          Версии, действовавшие в периоде, с прямым вхождением товара. Нормы
          приведены на выход карты. Применимость к конкретному складу требует
          проверки.
        </p>
        {data.charts.slice(0, max).map((c) => (
          <div className="iv-chart" key={c.id}>
            <Link
              to={"/charts/" + c.id}
              target="_blank"
              rel="noopener"
              className="iv-link"
            >
              {c.name || c.code || "Открыть карту"} ↗
            </Link>
            <small>
              С {day(c.date_from)} · брутто {value(c.amount_in)} · нетто{" "}
              {value(c.amount_middle)} · выход ингредиента {value(c.amount_out)}
            </small>
          </div>
        ))}
        {!data.charts.length && <p>В справочнике нет подходящих карт.</p>}
        {data.charts.length > max && (
          <button className="iv-link" onClick={() => more(max + 30)}>
            Ещё карты
          </button>
        )}
      </div>
    </>
  );
}
function Detail({
  g,
  t,
  query,
  ask,
}: {
  g: Group;
  t: Product;
  query: string;
  ask: () => void;
}) {
  const [check, setCheck] = useState(false);
  const params = new URLSearchParams(query);
  params.set("venue", g.venue_id);
  params.set("side", g.side);
  params.set("product_id", t.id);
  params.set("unit", t.unit);
  const path = "/inventories/product?" + params;
  const { data, error, reload } = useData<Line[]>(path);
  return (
    <div className="iv iv-detail">
      <div>
        <h2>{t.name}</h2>
        <p className="iv-meta">
          {g.venue} · {g.side} · {t.code} · {day(params.get("start")!)} —{" "}
          {day(params.get("end")!)}
        </p>
      </div>
      <div className="iv-panel">
        <dl className="iv-list">
          <div>
            <dt>Недостачи</dt>
            <dd>
              {qty(t.dq, t.unit)} · {cash(t.dv)}
            </dd>
          </div>
          <div>
            <dt>Излишки</dt>
            <dd>
              {qty(t.sq, t.unit)} · {cash(t.sv)}
            </dd>
          </div>
          <div>
            <dt>После зачёта</dt>
            <dd>
              {t.q < 0 ? "Излишек " : ""}
              {qty(Math.abs(t.q), t.unit)} ·{" "}
              {cash(t.q < 0 ? Math.max(-t.v, 0) : t.loss)}
            </dd>
          </div>
          <div>
            <dt>Месяцев с нехваткой</dt>
            <dd>
              {t.count} · подряд до {t.streak}
            </dd>
          </div>
        </dl>
        {!!t.residual && (
          <p className="iv-meta">
            Разница в оценке {cash(t.residual)} исключена, нехватки в количестве
            нет.
          </p>
        )}
      </div>
      <div className="iv-actions">
        <Button size="sm" onClick={() => setCheck(true)} disabled={check}>
          Проверить движения и техкарты
        </Button>
        <Button
          variant="light"
          onClick={ask}
          leftSection={<IconSparkles size={16} />}
        >
          Спросить о товаре
        </Button>
      </div>
      {check && <AuditDetails path={path} unit={t.unit} />}
      <section className="iv-panel">
        <h3>Инвентаризации · {data?.length ?? "…"}</h3>
        {error ? (
          <Warning message={error} retry={reload} />
        ) : data ? (
          <div className="iv-scroll">
            <table>
              <thead>
                <tr>
                  <th>Документ</th>
                  <th>Корректировка</th>
                  <th>Сумма</th>
                </tr>
              </thead>
              <tbody>
                {[...data].reverse().map((e, i) => (
                  <tr key={i}>
                    <td>
                      {day(e.day)} · №{e.doc || "—"}
                      <small>{e.store}</small>
                    </td>
                    <td>
                      {qty(Math.abs(e.qty), t.unit)}
                      <small className={e.qty > 0 ? "iv-down" : "iv-up"}>
                        {e.qty > 0 ? "Недостача" : "Излишек"}
                      </small>
                    </td>
                    <td>{cash(Math.abs(e.value))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>Загружаем документы…</p>
        )}
      </section>
    </div>
  );
}

function ByVenue({
  groups,
  costs,
  select,
}: {
  groups: Group[];
  costs: Costs | null;
  select: (venue: string, side: string) => void;
}) {
  const venues = [...new Set(groups.map((g) => g.venue_id))]
    .map((id) => groups.filter((g) => g.venue_id === id))
    .sort((a, b) => combined(b).loss - combined(a).loss);
  return (
    <section className="iv-panel">
      <h3>По заведениям и отделам</h3>
      <div className="iv-scroll">
        <table>
          <thead>
            <tr>
              <th>Заведение</th>
              <th>Документов</th>
              <th>Недостачи</th>
              <th>Излишки</th>
              <th>После зачёта</th>
              <th>Товарный расход</th>
              <th>Доля</th>
            </tr>
          </thead>
          <tbody>
            {venues.map((rows) => {
              function row(group: Group[], all: boolean) {
                const first = group[0],
                  value = combined(group),
                  base = expense(group, costs);
                const title = all
                  ? first.venue
                  : rows.length === 1
                    ? first.venue + " · " + first.side
                    : first.side;
                return (
                  <tr
                    key={all ? "total" : first.side}
                    className={all ? "iv-total" : ""}
                  >
                    <td>
                      <button
                        className="iv-link"
                        onClick={() =>
                          select(first.venue_id, all ? "" : first.side)
                        }
                      >
                        {title} ↗
                      </button>
                    </td>
                    <td>{group.reduce((n, g) => n + g.docs, 0)}</td>
                    <td>{cash(value.dv)}</td>
                    <td>{cash(value.sv)}</td>
                    <td>
                      <b>{cash(value.loss)}</b>
                    </td>
                    <td>{base ? cash(base.total) : "—"}</td>
                    <td>{rate(value.loss, base?.total)}</td>
                  </tr>
                );
              }
              return (
                <Fragment key={rows[0].venue_id}>
                  {rows.length > 1 && row(rows, true)}
                  {rows.map((g) => row([g], false))}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
function Results({
  report,
  query,
  venue,
  side,
  change,
  filter,
}: {
  report: Report;
  query: string;
  venue: string;
  side: string;
  change: (venue: string, side: string) => void;
  filter: string;
}) {
  const w = useWorkspace(),
    assistant = useAssistant();
  const expenses = useData<Costs>("/inventories/expense?" + query);
  const [mode, setMode] = useState<Mode>("top"),
    [search, setSearch] = useState("");
  const [view, setView] = useState<"sku" | "months" | "pairs" | "reports">(
    venue && side ? "sku" : "reports",
  );
  const [picked, select] = useState<Picked | null>(null);
  const [downloading, busy] = useState(false),
    [failure, setFailure] = useState("");
  const groups = useMemo(
    () =>
      report.groups.filter(
        (g) => (!venue || g.venue_id === venue) && (!side || g.side === side),
      ),
    [report, side, venue],
  );
  const total = combined(groups),
    base = expense(groups, expenses.data);
  const unitsWithData = new Set(groups.flatMap((g) => g.stores));
  const absent = report.stores.filter(
    (s) =>
      (!venue || venue === s.venue_id) &&
      (!side || side === s.side) &&
      !unitsWithData.has(s.id),
  );
  const howMany = groups.reduce((s, g) => s + g.docs, 0);
  const missing =
    groups.length === 1
      ? groups[0].months
          .filter((m) => !m.documents.length)
          .map((m) => month(m.month))
      : [];
  function ask(p?: Picked) {
    const params = new URLSearchParams(filter);
    if (p) {
      params.set("venue", p.g.venue_id);
      params.set("side", p.g.side);
      select(null);
    }
    assistant.open(
      inventoryContext(w, params, p?.t.id),
      p?.t.name ??
        ["Инвентаризации", groups.length === 1 ? groups[0].venue : "", side]
          .filter(Boolean)
          .join(" · "),
    );
  }
  async function download() {
    setFailure("");
    busy(true);
    try {
      const blob = await apiBlob("/inventories/export?" + filter);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download =
        [
          "Инвентаризации",
          venue && groups[0]?.venue,
          side,
          day(report.start) + " — " + day(report.end),
        ]
          .filter(Boolean)
          .join(" · ") + ".xlsx";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : "Не удалось скачать файл.");
    } finally {
      busy(false);
    }
  }
  if (!groups.length)
    return (
      <section className="iv-panel">
        <h3>Нет проведённых корректировок</h3>
        <p>
          Проверьте период, отдел и выбранные заведения. Отсутствие документов
          не подтверждает нулевую недостачу.
        </p>
      </section>
    );
  return (
    <>
      <div className="iv-head">
        <div>
          <h2>
            {venue ? groups[0].venue : "По выбранным заведениям"}
            {side ? " · " + side : ""}
          </h2>
          <span className="iv-meta">
            Документов {howMany} · складов {unitsWithData.size} · позиций{" "}
            {total.products}
          </span>
        </div>
        <div className="iv-actions">
          <Button
            size="xs"
            variant="subtle"
            leftSection={<IconSparkles size={16} />}
            onClick={() => ask()}
          >
            Разобрать с ИИ
          </Button>
          <Button
            size="xs"
            leftSection={<IconDownload size={15} />}
            variant="light"
            onClick={download}
            loading={downloading}
            title="Все позиции выбранных заведений, отдела и склада"
          >
            Скачать Excel
          </Button>
        </div>
      </div>
      {failure && <Warning message={failure} />}
      <div className="iv-cards">
        <Metric
          label="Недостача после зачёта"
          main={cash(total.loss)}
          tone="iv-loss"
        >
          Зачтено {cash(total.matched)}
        </Metric>
        <Metric label="До зачёта" main={cash(total.dv)}>
          Излишки {cash(total.sv)}
        </Metric>
        <Metric
          label="Доля от товарного расхода"
          main={expenses.loading ? "…" : rate(total.loss, base?.total)}
        >
          {expenses.loading
            ? "Получаем расход из iiko…"
            : base
              ? "Расход " + cash(base.total)
              : "Нет подтверждённого расхода"}
        </Metric>
        <Metric label="Повторяются от 3 месяцев" main={cash(total.regular)}>
          {total.remaining} из {total.repeated} позиций после зачёта
        </Metric>
      </div>
      {missing.length > 0 && (
        <div className="iv-meta">
          Нет корректировок за {missing.join(", ")}.
        </div>
      )}
      {absent.length > 0 && (
        <details className="iv-meta">
          <summary>Без корректировок · складов {absent.length}</summary>
          {absent.map((s) => s.name).join(" · ")}
        </details>
      )}
      {!base && !expenses.loading && (
        <Warning
          retry={expenses.reload}
          message={
            expenses.error ||
            "Расход доступен не по всем складам. Для неполных итогов доля не рассчитана."
          }
        />
      )}
      <details className="iv-info">
        <summary>Как рассчитано и когда обновлено</summary>
        <p>
          Проведённые корректировки iiko. Хозсклады, хозяйственные товары и
          посуда исключены. «Терияки» и «Хангри Выпечка» отнесены к кухне. Суммы
          в рублях, количество округляется до тысячных на строку.
        </p>
        <p>
          Зачёт выполняется за выбранный период отдельно для каждого товара,
          единицы, заведения и отдела. При отсутствии нехватки в количестве
          разница в оценке {cash(total.residual)} не включена в недостачи. Серия
          — максимальное число календарных месяцев подряд с нехваткой.
        </p>
        <p>
          Товарный расход по складам с инвентаризациями — себестоимость продаж{" "}
          {base ? cash(base.sale) : "—"} и проведённые списания{" "}
          {base ? cash(base.write) : "—"}. Внутренние перемещения исключены.
          Процент рассчитывается только при положительном расходе. Данные за
          открытый день могут измениться.
        </p>
        <p>
          Проверка месячных данных с {stamp(report.oldest)} по{" "}
          {stamp(report.latest)} МСК. В Excel входят все позиции выбранных
          отделов и складов, включая документы и возможные пары.
        </p>
      </details>
      {tabs(
        {
          reports: "Заведения",
          sku: "Товары",
          months: "По месяцам",
          pairs: "Пересортица",
        },
        view,
        setView,
        "Представление отчёта",
      )}
      {view === "reports" && (
        <ByVenue
          groups={groups}
          costs={expenses.data}
          select={(v, s) => {
            change(v, s);
            setView("sku");
          }}
        />
      )}
      {view === "months" && <Months groups={groups} />}
      {view === "pairs" && <Pairs groups={groups} select={select} />}
      {view === "sku" && (
        <>
          <div className="iv-head">
            <div className="iv-options">
              {tabs(modes, mode, setMode, "Отбор товаров")}
            </div>
            <input
              type="search"
              aria-label="Найти товар"
              placeholder="Название или артикул"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {!groups.some((g) => products(g, mode, search).length) && (
            <p>В этом отборе нет товаров.</p>
          )}
          {groups.map((g) => (
            <ItemRows
              key={g.venue_id + g.side + mode + search}
              {...{ g, mode, search, select }}
            />
          ))}
        </>
      )}
      <Drawer
        opened={!!picked}
        onClose={() => select(null)}
        position="right"
        size="xl"
        title="Карточка товара"
        closeButtonProps={{ "aria-label": "Закрыть карточку" }}
      >
        {picked && (
          <Detail
            key={
              picked.t.id + picked.t.unit + picked.g.venue_id + picked.g.side
            }
            {...picked}
            query={query}
            ask={() => ask(picked)}
          />
        )}
      </Drawer>
    </>
  );
}
function Dashboard({ initial }: { initial: URLSearchParams }) {
  const w = useWorkspace();
  const today = w.meta.today ?? new Date().toISOString().slice(0, 10),
    year = Number(today.slice(0, 4));
  const [start, from] = useState(initial.get("start") ?? year + "-01-01"),
    [end, to] = useState(initial.get("end") ?? today);
  const [includeArchived, showArchived] = useState(
    initial.get("include_archived") === "true" ||
      w.meta.departments.some(
        (v) => v.id === initial.get("venue") && v.archived,
      ),
  );
  const master = "include_archived=" + includeArchived;
  const [venue, setVenue] = useState(initial.get("venue") ?? ""),
    [side, setSide] = useState(initial.get("side") ?? "");
  const [store, setStore] = useState(initial.get("store_id") ?? "");
  const [stores, saveStores] = useState<Store[]>([]);
  const visible = w.meta.departments.filter(
    (v) => includeArchived || !v.archived,
  );
  const valid =
    isValidIsoDate(start) &&
    isValidIsoDate(end) &&
    start <= end &&
    end <= today &&
    Date.parse(end) - Date.parse(start) < 366 * 86400000;
  const params = new URLSearchParams(master);
  params.set("start", start);
  params.set("end", end);
  if (store) params.set("store_id", store);
  const query = params.toString();
  if (side) params.set("side", side);
  if (venue) params.set("venue", venue);
  const filter = params.toString();
  const [prev, setPrev] = useState(master);
  useEffect(() => {
    if (prev !== master) {
      setStore("");
      saveStores([]);
      setPrev(master);
      if (venue && !visible.some((v) => v.id === venue)) setVenue("");
    }
  }, [master, prev]);
  const state = useData<Report>(
    valid && master === prev ? "/inventories?" + query : null,
  );
  useEffect(() => {
    if (state.data && !store) saveStores(state.data.stores);
  }, [state.data, store]);
  useEffect(() => {
    if (!valid) return;
    const loc = new URLSearchParams(filter);
    loc.delete("department_id");
    loc.delete("sync_only");
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + "?" + loc,
    );
  }, [valid, filter]);
  function change(v: string, s: string) {
    setVenue(v);
    setSide(s);
    setStore("");
  }
  return (
    <div className="iv">
      <div className="iv-head">
        <h1>Инвентаризации</h1>
        <div className="iv-actions">
          <button
            className="iv-link"
            onClick={() => {
              from(year + "-01-01");
              to(today);
            }}
          >
            С начала года
          </button>
          <button
            className="iv-link"
            onClick={() => {
              from(year - 1 + "-01-01");
              to(year - 1 + "-12-31");
            }}
          >
            Прошлый год
          </button>
        </div>
      </div>
      <div className="iv-panel iv-filters">
        <label>
          С
          <input
            type="date"
            value={start}
            onChange={(e) => from(e.target.value)}
            max={today}
          />
        </label>
        <label>
          По
          <input
            type="date"
            value={end}
            onChange={(e) => to(e.target.value)}
            max={today}
          />
        </label>
        <label>
          Заведение
          <select value={venue} onChange={(e) => change(e.target.value, side)}>
            <option value="">Все заведения</option>
            {venue && !visible.some((s) => s.id === venue) && (
              <option value={venue}>Нет в текущем выборе</option>
            )}
            {visible.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Склад
          <select value={store} onChange={(e) => setStore(e.target.value)}>
            <option value="">Все склады</option>
            {(stores.length ? stores : (state.data?.stores ?? []))
              .filter(
                (s) =>
                  (!venue || s.venue_id === venue) &&
                  (!side || s.side === side),
              )
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
        </label>
        {tabs(
          { "": "Все", Кухня: "Кухня", Бар: "Бар" },
          side,
          (s) => change(venue, s),
          "Отдел",
        )}
      </div>
      {w.hasArchivedDepartments && (
        <Checkbox
          size="xs"
          label="Показать архивные заведения"
          checked={includeArchived}
          onChange={(e) => showArchived(e.currentTarget.checked)}
        />
      )}
      {!valid ? (
        <Warning message="Укажите период до 366 дней включительно без будущих дат." />
      ) : state.error ? (
        <Warning message={state.error} retry={state.reload} />
      ) : state.data && master === prev ? (
        <Results
          key={query}
          report={state.data}
          {...{ venue, side, change, filter, query }}
        />
      ) : (
        <p role="status">Загружаем инвентаризации iiko…</p>
      )}
    </div>
  );
}
export default function InventoryPage() {
  const location = useLocation();
  return (
    <Dashboard
      key={location.key}
      initial={new URLSearchParams(location.search)}
    />
  );
}
