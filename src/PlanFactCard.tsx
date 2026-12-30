import { Link } from "react-router-dom";
import { Badge, Progress } from "@mantine/core";
import { IconTargetArrow } from "@tabler/icons-react";
import { money } from "./api";
import { useData } from "./useData";

type PlanProgress = {
  days_in_month: number;
  elapsed_days: number;
  loaded_days: number;
  actual_revenue: string;
  revenue_target: string | null;
  revenue_pct: string | null;
  forecast_revenue: string | null;
  forecast_pct: string | null;
  actual_food_cost_pct: string | null;
  food_cost_pct_target: string | null;
  actual_avg_check: string | null;
  avg_check_target: string | null;
};

type PlansResponse = {
  month: string;
  totals: PlanProgress;
};

export function PlanFactCard({
  month,
  query,
  canManage,
  tenant,
}: {
  month: string;
  query: string;
  canManage: boolean;
  tenant: boolean;
}) {
  const params = new URLSearchParams(query);
  params.set("month", month);
  const path = tenant || !month ? null : `/plans?${params.toString()}`;
  const state = useData<PlansResponse>(path, true);
  const totals = state.data?.totals;
  if (tenant || !totals) return null;

  const hasTarget =
    totals.revenue_target !== null ||
    totals.food_cost_pct_target !== null ||
    totals.avg_check_target !== null;
  if (!hasTarget && !canManage) return null;

  const pct = totals.revenue_pct ? Math.min(100, Math.max(0, Number(totals.revenue_pct))) : 0;
  const forecastPct = totals.forecast_pct ? Number(totals.forecast_pct) : null;
  const fcActual = totals.actual_food_cost_pct ? Number(totals.actual_food_cost_pct) : null;
  const fcTarget = totals.food_cost_pct_target ? Number(totals.food_cost_pct_target) : null;
  const fcOver = fcActual !== null && fcTarget !== null && fcActual > fcTarget;

  return (
    <section className="panel plan-fact-card" aria-label="План и факт месяца">
      <div className="panel-heading">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <IconTargetArrow size={17} />
          <h2>План / Факт · {state.data?.month}</h2>
        </div>
        {canManage && (
          <Link to="/management?tab=plans" className="text-link">
            {hasTarget ? "Изменить планы" : "Задать план месяца"}
          </Link>
        )}
      </div>
      {!hasTarget ? (
        <p className="section-note" style={{ padding: "0 20px 18px" }}>
          Цели по выручке и food cost на {state.data?.month} ещё не заданы.
        </p>
      ) : (
        <div className="plan-fact-body">
          {totals.revenue_target !== null && (
            <div className="plan-fact-main">
              <div className="plan-fact-row">
                <span>
                  Факт выручки: <strong>{money(totals.actual_revenue)} ₽</strong> из{" "}
                  {money(totals.revenue_target)} ₽
                </span>
                <Badge
                  color={
                    forecastPct !== null && forecastPct >= 100
                      ? "teal"
                      : forecastPct !== null && forecastPct >= 90
                        ? "cyan"
                        : "orange"
                  }
                  variant="light"
                >
                  {totals.revenue_pct ? `${Number(totals.revenue_pct).toFixed(1)}%` : "0%"}
                </Badge>
              </div>
              <Progress value={pct} color="cyan" size="md" radius="sm" />
              <div className="plan-fact-sub muted">
                <span>
                  Загружено дней: {totals.loaded_days} из {totals.days_in_month}
                </span>
                {totals.forecast_revenue !== null && (
                  <span>
                    Прогноз к концу месяца:{" "}
                    <strong>{money(totals.forecast_revenue)} ₽</strong>
                    {forecastPct !== null ? ` (${forecastPct.toFixed(1)}%)` : ""}
                  </span>
                )}
              </div>
            </div>
          )}
          <div className="plan-fact-targets">
            {fcTarget !== null && (
              <div className="plan-fact-metric">
                <span className="muted">Food Cost %</span>
                <strong style={{ color: fcOver ? "#f59f00" : undefined }}>
                  {fcActual !== null ? `${fcActual.toFixed(1)}%` : "—"}
                </strong>
                <small className="muted">Цель ≤ {fcTarget.toFixed(1)}%</small>
              </div>
            )}
            {totals.avg_check_target !== null && (
              <div className="plan-fact-metric">
                <span className="muted">Средний чек</span>
                <strong>
                  {totals.actual_avg_check !== null
                    ? `${money(totals.actual_avg_check)} ₽`
                    : "—"}
                </strong>
                <small className="muted">Цель {money(totals.avg_check_target)} ₽</small>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
