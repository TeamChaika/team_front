import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Alert, Button, Group, Loader, NumberInput, SimpleGrid, Stack, Text, TextInput } from "@mantine/core";
import { api, getDisplayTimeZone, money } from "./api";
import { useWorkspace } from "./App";
import { useData } from "./useData";
import { plansPath, type PlansResponse } from "./overviewModel";

type DeptPlan = PlansResponse["departments"][number];

function DepartmentPlan({ month, dept }: { month: string; dept: DeptPlan }) {
  const [revenue, setRevenue] = useState<string | number>(dept.revenue_target ?? "");
  const [foodCost, setFoodCost] = useState<string | number>(dept.food_cost_pct_target ?? "");
  const [average, setAverage] = useState<string | number>(dept.avg_check_target ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function save() {
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await api("/management/plans", {
        method: "POST",
        body: JSON.stringify({
          department_id: dept.department_id,
          month,
          revenue_target: revenue === "" ? null : revenue,
          food_cost_pct_target: foodCost === "" ? null : foodCost,
          avg_check_target: average === "" ? null : average,
        }),
      });
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="management-card">
      <Stack gap="xs">
        <Group justify="space-between">
          <Text fw={600}>{dept.department}</Text>
          <Text size="xs" c="dimmed">
            {dept.actual_revenue == null || !dept.loaded_days
              ? "Фактическая выручка пока недоступна"
              : `Факт за ${month} · ${money(dept.actual_revenue)} ₽`}
            {" "}· Загружено дней {dept.loaded_days} из {dept.days_in_month}
          </Text>
        </Group>
        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm" onChange={() => setSaved(false)}>
          <NumberInput
            label="План выручки, ₽"
            min={0} decimalScale={2} max={999999999999.99}
            value={revenue} disabled={busy} onChange={setRevenue}
          />
          <NumberInput
            label="Целевой Food Cost, %"
            min={0} max={100} decimalScale={2}
            value={foodCost} disabled={busy} onChange={setFoodCost}
          />
          <NumberInput
            label="Целевой средний чек, ₽"
            min={0} decimalScale={2} max={9999999999.99}
            value={average} disabled={busy} onChange={setAverage}
          />
        </SimpleGrid>
        <Group justify="flex-end">
          <Button size="xs" loading={busy} onClick={() => void save()}>Сохранить</Button>
        </Group>
        {error && <Alert color="red">{error}</Alert>}
        {saved && <Text size="sm" c="teal" role="status">Изменения за {month} сохранены.</Text>}
      </Stack>
    </div>
  );
}

export function MonthlyPlansSettings() {
  const { meta } = useWorkspace();
  const [search, setSearch] = useSearchParams();
  const today = meta.today ?? new Intl.DateTimeFormat("sv-SE", {
    timeZone: getDisplayTimeZone(),
  }).format(new Date());
  const month = search.get("month") ?? today.slice(0, 7);
  const path = plansPath(month);
  const state = useData<PlansResponse>(path);
  // A stale response from the previous month must never be editable under a new date.
  const data = state.data?.month === month && path ? state.data : null;

  return (
    <Stack gap="md">
      <Group justify="space-between" wrap="wrap">
        <Text size="sm" c="dimmed">
          Цели и прогноз выполнения видны в «Обзоре». Сохраняйте план каждого заведения отдельно.
          Чтобы убрать цель, очистите её поле.
        </Text>
        <TextInput
          type="month"
          aria-label="Месяц плана"
          value={path ? month : ""}
          onChange={(e) => {
            const next = new URLSearchParams(search);
            next.set("month", e.currentTarget.value);
            setSearch(next, { replace: true });
          }}
        />
      </Group>
      {!path && <Text size="sm">Выберите месяц плана.</Text>}
      {state.error && (
        <Alert color="red">
          {state.error}{" "}
          <Button size="xs" variant="subtle" onClick={state.reload}>Повторить</Button>
        </Alert>
      )}
      {state.loading && <Loader size="sm" />}
      {data && !data.departments.length && <Text>Нет доступных заведений.</Text>}
      {data?.departments.map((dept) => (
        <DepartmentPlan key={month + dept.department_id} month={month} dept={dept} />
      ))}
    </Stack>
  );
}
