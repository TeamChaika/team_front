import { useMemo, useState } from "react";
import { Alert, Badge, Button, NativeSelect, SegmentedControl, TextInput } from "@mantine/core";
import { IconDownload, IconSearch } from "@tabler/icons-react";
import { useWorkspace } from "./App";
import { money, number } from "./api";
import { downloadXlsx } from "./xlsxExport";
import { Feedback, PageTitle } from "./pages";
import { useData } from "./useData";
import {
  filterMenuRows,
  menuCoverage,
  QUADRANT_META,
  type MenuEngineeringReport,
  type MenuQuadrant,
} from "./menuEngineeringModel";

type SortKey = "revenue" | "gross_profit" | "quantity" | "margin_pct" | "markup_pct";

export default function MenuEngineeringPage() {
  const w = useWorkspace();
  const q = w.query(true);
  const path = w.start && w.end ? `/menu-engineering?${q}` : null;
  const state = useData<MenuEngineeringReport>(path, true);
  const data = state.data;
  const coverage = data ? menuCoverage(data) : null;
  const [quadrant, setQuadrant] = useState<string>("all");
  const [abc, setAbc] = useState<string>("all");
  const [xyz, setXyz] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("revenue");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");

  const filtered = useMemo(() => {
    const base = filterMenuRows(
      state.data?.rows ?? [],
      quadrant,
      abc,
      coverage?.xyz ? xyz : "all",
      search,
    );
    return [...base].sort((a, b) => {
      const av = Number(a[sortBy] ?? -Infinity);
      const bv = Number(b[sortBy] ?? -Infinity);
      return sortDir === "desc" ? bv - av : av - bv;
    });
  }, [state.data?.rows, quadrant, abc, xyz, coverage?.xyz, search, sortBy, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortBy === key) setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    else {
      setSortBy(key);
      setSortDir("desc");
    }
  }

  function exportExcel() {
    if (!data || !coverage?.available) return;
    downloadXlsx(
      `menu-engineering-${w.start}-${w.end}${coverage.incomplete ? "-partial" : ""}`,
      [
        { key: "dish_name", label: "Блюдо" },
        { key: "quadrant", label: "Группа меню" },
        { key: "abc_revenue", label: "ABC (выручка)" },
        { key: "abc_profit", label: "ABC (прибыль)" },
        { key: "xyz", label: "XYZ (стабильность)" },
        { key: "quantity", label: "Порций" },
        { key: "revenue", label: "Выручка, ₽" },
        { key: "cost", label: "Себестоимость, ₽" },
        { key: "gross_profit", label: "Прибыль, ₽" },
        { key: "margin_pct", label: "Маржа, %" },
        { key: "markup_pct", label: "Наценка, %" },
        ...(coverage.incomplete ? [{ key: "coverage", label: "Загружено дней" }] : []),
      ],
      filtered.map((row) => ({
        ...row,
        xyz: coverage.xyz ? row.xyz : null,
        coverage: `${data.loaded_days} из ${data.expected_days}`,
        quadrant:
          row.quadrant === "unknown"
            ? "Без себестоимости"
            : QUADRANT_META[row.quadrant].label,
      })),
      ["quantity", "revenue", "cost", "gross_profit", "margin_pct", "markup_pct"],
      "ABC-XYZ меню",
    );
  }

  const quadrants: Exclude<MenuQuadrant, "unknown">[] = [
    "star",
    "plowhorse",
    "puzzle",
    "dog",
  ];

  return (
    <div>
      <PageTitle
        title="Анализ меню (ABC / XYZ)"
        subtitle="Матрица Касавана-Смита (популярность × маржинальность) и стабильность спроса по данным продаж"
        action={
          <Button
            size="xs"
            variant="light"
            leftSection={<IconDownload size={15} />}
            disabled={!coverage?.available || !filtered.length}
            onClick={exportExcel}
          >
            Скачать Excel (.xlsx)
          </Button>
        }
      />
      <Feedback state={state}>
        {data && coverage?.incomplete && (
          <Alert color="orange" mb="md">
            Загружено {data.loaded_days} из {data.expected_days} дней.
            {" "}{coverage.available
              ? "Показатели и группы блюд рассчитаны только по загруженным дням. Для XYZ нужен полный период."
              : "Продажи блюд за этот период ещё не загружены. Выберите завершённые дни."}
          </Alert>
        )}
        {data && coverage?.available && (
          <>
            {!coverage.incomplete && !coverage.xyz && (
              <Alert color="blue" mb="md">
                Для оценки стабильности спроса XYZ выберите минимум три дня.
              </Alert>
            )}
            <div className="kpi-grid">
              {quadrants.map((qKey) => {
                const meta = QUADRANT_META[qKey];
                const active = quadrant === qKey;
                return (
                  <button
                    key={qKey}
                    type="button"
                    className={"kpi-card menu-quad-card" + (active ? " is-active" : "")}
                    onClick={() => setQuadrant(active ? "all" : qKey)}
                  >
                    <div className="kpi-top">
                      <span>{meta.label}</span>
                      <Badge color={meta.badgeColor} variant="light">
                        {data.summary.quadrants[qKey]}
                      </Badge>
                    </div>
                    <strong>{data.summary.quadrants[qKey]} блюд</strong>
                    <small>{meta.hint}</small>
                  </button>
                );
              })}
            </div>

            <section className="panel">
              <div className="panel-heading menu-panel-heading">
                <div className="menu-filters">
                  <TextInput
                    size="xs"
                    className="menu-filters-search"
                    placeholder="Поиск блюда…"
                    leftSection={<IconSearch size={14} />}
                    value={search}
                    onChange={(e) => setSearch(e.currentTarget.value)}
                  />
                  <SegmentedControl
                    size="xs"
                    value={abc}
                    onChange={setAbc}
                    data={[
                      { value: "all", label: "Все ABC" },
                      { value: "A", label: "A" },
                      { value: "B", label: "B" },
                      { value: "C", label: "C" },
                    ]}
                  />
                  <SegmentedControl
                    size="xs"
                    value={xyz}
                    disabled={!coverage.xyz}
                    onChange={setXyz}
                    data={[
                      { value: "all", label: "Все XYZ" },
                      { value: "X", label: "X" },
                      { value: "Y", label: "Y" },
                      { value: "Z", label: "Z" },
                    ]}
                  />
                </div>
                <span className="muted menu-filters-meta">
                  Показано {filtered.length} из {data.summary.dish_count} ·
                  Средняя прибыль на порцию:{" "}
                  {data.summary.avg_unit_profit !== null
                    ? `${money(data.summary.avg_unit_profit)} ₽`
                    : "—"}
                </span>
              </div>
              <div className="table-scroll menu-desktop-table">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Блюдо</th>
                      <th>Матрица</th>
                      <th>ABC / XYZ</th>
                      <th className="numeric">
                        <button
                          type="button"
                          className="table-sort-button"
                          onClick={() => toggleSort("quantity")}
                        >
                          Порций {sortBy === "quantity" ? (sortDir === "desc" ? "↓" : "↑") : ""}
                        </button>
                      </th>
                      <th className="numeric">
                        <button
                          type="button"
                          className="table-sort-button"
                          onClick={() => toggleSort("revenue")}
                        >
                          Выручка, ₽ {sortBy === "revenue" ? (sortDir === "desc" ? "↓" : "↑") : ""}
                        </button>
                      </th>
                      <th className="numeric">
                        <button
                          type="button"
                          className="table-sort-button"
                          onClick={() => toggleSort("gross_profit")}
                        >
                          Прибыль, ₽{" "}
                          {sortBy === "gross_profit" ? (sortDir === "desc" ? "↓" : "↑") : ""}
                        </button>
                      </th>
                      <th className="numeric">
                        <button
                          type="button"
                          className="table-sort-button"
                          onClick={() => toggleSort("margin_pct")}
                        >
                          Маржа, % {sortBy === "margin_pct" ? (sortDir === "desc" ? "↓" : "↑") : ""}
                        </button>
                      </th>
                      <th className="numeric">
                        <button
                          type="button"
                          className="table-sort-button"
                          onClick={() => toggleSort("markup_pct")}
                        >
                          Наценка, %{" "}
                          {sortBy === "markup_pct" ? (sortDir === "desc" ? "↓" : "↑") : ""}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((row, idx) => (
                      <tr key={row.dish_id ?? `${row.dish_name}-${idx}`}>
                        <td className="strong">{row.dish_name}</td>
                        <td>
                          {row.quadrant === "unknown" ? (
                            <Badge color="gray" variant="light" size="sm">
                              Нет с/с
                            </Badge>
                          ) : (
                            <Badge
                              color={QUADRANT_META[row.quadrant].badgeColor}
                              variant="light"
                              size="sm"
                            >
                              {QUADRANT_META[row.quadrant].label}
                            </Badge>
                          )}
                        </td>
                        <td>
                          <Badge variant="outline" color="gray" size="sm">
                            {row.abc_revenue} / {coverage.xyz ? row.xyz : "—"}
                          </Badge>
                        </td>
                        <td className="numeric">{number(row.quantity)}</td>
                        <td className="numeric strong">{money(row.revenue)}</td>
                        <td className="numeric">{money(row.gross_profit)}</td>
                        <td className="numeric">
                          {row.margin_pct !== null
                            ? `${Number(row.margin_pct).toFixed(1)}%`
                            : "—"}
                        </td>
                        <td className="numeric">
                          {row.markup_pct !== null
                            ? `${Number(row.markup_pct).toFixed(0)}%`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!filtered.length && (
                  <div className="empty">По выбранным фильтрам блюд не найдено.</div>
                )}
              </div>
              <div className="menu-mobile-list">
                <div className="menu-mobile-sort">
                  <NativeSelect
                    aria-label="Сортировка блюд"
                    value={sortBy}
                    data={[
                      { value: "revenue", label: "Выручка, ₽" },
                      { value: "quantity", label: "Порций" },
                      { value: "gross_profit", label: "Прибыль, ₽" },
                      { value: "margin_pct", label: "Маржа, %" },
                      { value: "markup_pct", label: "Наценка, %" },
                    ]}
                    onChange={(event) => toggleSort(event.currentTarget.value as SortKey)}
                  />
                  <Button variant="light" onClick={() => toggleSort(sortBy)}>
                    {sortDir === "desc" ? "↓ По убыванию" : "↑ По возрастанию"}
                  </Button>
                </div>
                {filtered.map((row, idx) => (
                  <article
                    key={row.dish_id ?? `m-${row.dish_name}-${idx}`}
                    className="menu-mobile-card"
                  >
                    <div className="menu-mobile-head">
                      <strong className="strong">{row.dish_name}</strong>
                      <div className="menu-mobile-badges">
                        {row.quadrant === "unknown" ? (
                          <Badge color="gray" variant="light" size="xs">
                            Нет с/с
                          </Badge>
                        ) : (
                          <Badge
                            color={QUADRANT_META[row.quadrant].badgeColor}
                            variant="light"
                            size="xs"
                          >
                            {QUADRANT_META[row.quadrant].label}
                          </Badge>
                        )}
                        <Badge variant="outline" color="gray" size="xs">
                          {row.abc_revenue} / {coverage.xyz ? row.xyz : "—"}
                        </Badge>
                      </div>
                    </div>
                    <div className="menu-mobile-metrics">
                      <div>
                        <small>Порций</small>
                        <strong>{number(row.quantity)}</strong>
                      </div>
                      <div>
                        <small>Выручка</small>
                        <strong>{money(row.revenue)} ₽</strong>
                      </div>
                      <div>
                        <small>Прибыль</small>
                        <strong>{money(row.gross_profit)} ₽</strong>
                      </div>
                      <div>
                        <small>Наценка</small>
                        <strong>
                          {row.markup_pct !== null
                            ? `${Number(row.markup_pct).toFixed(0)}%`
                            : "—"}
                        </strong>
                      </div>
                      <div>
                        <small>Маржа</small>
                        <strong>
                          {row.margin_pct !== null
                            ? `${Number(row.margin_pct).toFixed(1)}%`
                            : "—"}
                        </strong>
                      </div>
                    </div>
                  </article>
                ))}
                {!filtered.length && (
                  <div className="empty">По выбранным фильтрам блюд не найдено.</div>
                )}
              </div>
            </section>
          </>
        )}
      </Feedback>
    </div>
  );
}
