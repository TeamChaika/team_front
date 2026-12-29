import { Link } from "react-router-dom";
import { Badge, Progress } from "@mantine/core";
import { IconTargetArrow } from "@tabler/icons-react";
import { money } from "./api";
import { useData } from "./useData";
import { planDisplay, plansPath, type PlansResponse } from "./overviewModel";

export function PlanFactCard({
  month,
  query,
  canManage,
}: {
  month: string;
  query: string;
  canManage: boolean;
}) {
  const state = useData<PlansResponse>(plansPath(month, query));
  if (state.error) return (
    <p className="section-note" role="alert">
      Не удалось загрузить план. {state.error}{" "}
      <button className="inline-link" onClick={state.reload}>Повторить</button>
    </p>
  );
  if (!state.data || state.data.month !== month) return null;
  const { totals } = state.data;
  const { hasTarget, actualRevenue, partialDays, partialTargets, revenuePct, forecast } = planDisplay(totals);
  if (!hasTarget && !canManage) return null;

  const forecastPct = totals.forecast_pct != null ? Number(totals.forecast_pct) : null;
  const fcActual = totals.actual_food_cost_pct != null ? Number(totals.actual_food_cost_pct) : null;
  const fcTarget = totals.food_cost_pct_target != null ? Number(totals.food_cost_pct_target) : null;
  const fcOver = fcActual !== null && fcTarget !== null && fcActual > fcTarget;

  return (
    <section className="panel plan-fact-card" aria-label="План и факт месяца">
      <div className="panel-heading">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <IconTargetArrow size={17} />
          <h2>План / Факт · {month}</h2>
        </div>
        {canManage && (
          <Link to={`/management?tab=plans&month=${month}`} className="text-link">
            {hasTarget ? "Изменить планы" : "Задать план месяца"}
          </Link>
        )}
      </div>
      {!hasTarget ? (
        <p className="section-note" style={{ padding: "0 20px 18px" }}>
          Цели на {month} ещё не заданы.
        </p>
      ) : (
        <div className="plan-fact-body">
          <div className="plan-fact-main">
            {partialTargets && (
              <span className="muted">
                Выручка учтена только по заведениям с планом ({totals.planned_departments} из {totals.department_count}).
              </span>
            )}
            {totals.revenue_target != null && (
              <div className="plan-fact-row">
                <span>
                  План выручки <strong>{money(totals.revenue_target)} ₽</strong>
                  {actualRevenue != null && <> · Факт <strong>{money(actualRevenue)} ₽</strong></>}
                </span>
                {revenuePct !== null && (
                  <Badge color={forecastPct == null ? "gray" : forecastPct >= 100 ? "teal" : forecastPct >= 90 ? "cyan" : "orange"}>
                    {revenuePct.toFixed(1)}%
                  </Badge>
                )}
              </div>
            )}
            {revenuePct !== null && (
              <Progress value={Math.min(100, Math.max(0, revenuePct))} color="cyan" size="md" radius="sm" />
            )}
            <div className="plan-fact-sub muted">
              <span>
                {actualRevenue == null ? "Фактическая выручка пока недоступна. " : ""}
                {partialDays && totals.loaded_days > 0 ? "Неполные данные. " : ""}
                Загружено дней {totals.loaded_days} из {totals.days_in_month}.
              </span>
              {forecast != null && totals.elapsed_days < totals.days_in_month && (
                <span>
                  Прогноз по загруженным дням <strong>{money(forecast)} ₽</strong>
                  {forecastPct !== null ? ` (${forecastPct.toFixed(1)}%)` : ""}
                </span>
              )}
            </div>
          </div>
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
            {totals.avg_check_target != null && (
              <div className="plan-fact-metric">
                <span className="muted">Средний чек</span>
                <strong>{totals.actual_avg_check != null ? `${money(totals.actual_avg_check)} ₽` : "—"}</strong>
                <small className="muted">Цель {money(totals.avg_check_target)} ₽</small>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
