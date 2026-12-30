import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Group,
  Loader,
  NumberInput,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { api, money } from "./api";

type DeptPlan = {
  department_id: string;
  department: string;
  actual_revenue: string;
  revenue_target: string | null;
  food_cost_pct_target: string | null;
  avg_check_target: string | null;
};

type PlansData = {
  month: string;
  departments: DeptPlan[];
};

export function MonthlyPlansSettings() {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [data, setData] = useState<PlansData | null>(null);
  const [drafts, setDrafts] = useState<
    Record<string, { revenue: string; fc: string; avg: string }>
  >({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load(targetMonth: string) {
    setLoading(true);
    setError("");
    try {
      const res = await api<PlansData>(
        `/plans?month=${encodeURIComponent(targetMonth)}`,
      );
      setData(res);
      setDrafts(
        Object.fromEntries(
          res.departments.map((d) => [
            d.department_id,
            {
              revenue: d.revenue_target ?? "",
              fc: d.food_cost_pct_target ?? "",
              avg: d.avg_check_target ?? "",
            },
          ]),
        ),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (/^\d{4}-\d{2}$/.test(month)) void load(month);
  }, [month]);

  async function save(dept: DeptPlan) {
    const draft = drafts[dept.department_id];
    if (!draft) return;
    setBusyId(dept.department_id);
    setError("");
    setNotice("");
    try {
      await api("/management/plans", {
        method: "POST",
        body: JSON.stringify({
          department_id: dept.department_id,
          month,
          revenue_target: draft.revenue === "" ? null : Number(draft.revenue),
          food_cost_pct_target: draft.fc === "" ? null : Number(draft.fc),
          avg_check_target: draft.avg === "" ? null : Number(draft.avg),
        }),
      });
      setNotice(`План на ${month} для «${dept.department}» сохранён.`);
      await load(month);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Stack gap="md">
      <Group justify="space-between" wrap="wrap">
        <Text size="sm" c="dimmed">
          Месячные цели по выручке, food cost % и среднему чеку отображаются на
          главной странице «Обзор» с прогнозом выполнения.
        </Text>
        <TextInput
          type="month"
          aria-label="Месяц плана"
          value={month}
          onChange={(e) => setMonth(e.currentTarget.value)}
        />
      </Group>
      {error && <Alert color="red">{error}</Alert>}
      {notice && <Alert color="teal">{notice}</Alert>}
      {loading ? (
        <Loader size="sm" />
      ) : (
        data?.departments.map((dept) => {
          const draft = drafts[dept.department_id] ?? {
            revenue: "",
            fc: "",
            avg: "",
          };
          return (
            <div key={dept.department_id} className="management-card">
              <Stack gap="xs">
                <Group justify="space-between">
                  <Text fw={600}>{dept.department}</Text>
                  <Text size="xs" c="dimmed">
                    Факт за {month}: {money(dept.actual_revenue)} ₽
                  </Text>
                </Group>
                <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="sm">
                  <NumberInput
                    label="План выручки, ₽"
                    min={0}
                    value={draft.revenue === "" ? "" : Number(draft.revenue)}
                    onChange={(v) =>
                      setDrafts((c) => ({
                        ...c,
                        [dept.department_id]: {
                          ...draft,
                          revenue: v === "" ? "" : String(v),
                        },
                      }))
                    }
                  />
                  <NumberInput
                    label="Целевой Food Cost, %"
                    min={0}
                    max={100}
                    decimalScale={1}
                    value={draft.fc === "" ? "" : Number(draft.fc)}
                    onChange={(v) =>
                      setDrafts((c) => ({
                        ...c,
                        [dept.department_id]: {
                          ...draft,
                          fc: v === "" ? "" : String(v),
                        },
                      }))
                    }
                  />
                  <NumberInput
                    label="Целевой средний чек, ₽"
                    min={0}
                    value={draft.avg === "" ? "" : Number(draft.avg)}
                    onChange={(v) =>
                      setDrafts((c) => ({
                        ...c,
                        [dept.department_id]: {
                          ...draft,
                          avg: v === "" ? "" : String(v),
                        },
                      }))
                    }
                  />
                </SimpleGrid>
                <Group justify="flex-end">
                  <Button
                    size="xs"
                    loading={busyId === dept.department_id}
                    onClick={() => void save(dept)}
                  >
                    Сохранить
                  </Button>
                </Group>
              </Stack>
            </div>
          );
        })
      )}
    </Stack>
  );
}
