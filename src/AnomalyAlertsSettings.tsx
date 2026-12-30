import { useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Group,
  Loader,
  NumberInput,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  TextInput,
} from "@mantine/core";
import { api } from "./api";

type DeptRule = {
  id: string;
  name: string;
  chat_id: string | null;
  chat_title: string | null;
  enabled: boolean;
  price_jump_percent: string;
  discount_percent_max: string;
  return_sum_max: string;
  negative_stock_enabled: boolean;
  sync_failure_enabled: boolean;
  revision: number;
  last_delivery?: {
    alert_date: string;
    alert_kind: string;
    state: string;
    error_code?: string | null;
  } | null;
};

type AlertsSettings = {
  schedule: string;
  bot_configured: boolean;
  bot_username?: string | null;
  departments: DeptRule[];
};

type PreviewResult = {
  department: string;
  business_date: string;
  items: { kind: string; title: string; details: string }[];
};

export function AnomalyAlertsSettings() {
  const [data, setData] = useState<AlertsSettings | null>(null);
  const [drafts, setDrafts] = useState<Record<string, DeptRule>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await api<AlertsSettings>("/management/anomaly-alerts");
      setData(res);
      setDrafts(Object.fromEntries(res.departments.map((d) => [d.id, d])));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function patch(id: string, change: Partial<DeptRule>) {
    setDrafts((cur) => ({ ...cur, [id]: { ...cur[id], ...change } }));
  }

  async function save(id: string) {
    const row = drafts[id];
    if (!row) return;
    setBusyId(id);
    setError("");
    setNotice("");
    try {
      const res = await api<AlertsSettings>(`/management/anomaly-alerts/${id}`, {
        method: "POST",
        body: JSON.stringify({
          revision: row.revision,
          chat_id: row.chat_id ?? "",
          enabled: row.enabled,
          price_jump_percent: Number(row.price_jump_percent || 15),
          discount_percent_max: Number(row.discount_percent_max || 10),
          return_sum_max: Number(row.return_sum_max || 5000),
          negative_stock_enabled: row.negative_stock_enabled,
          sync_failure_enabled: row.sync_failure_enabled,
        }),
      });
      setData(res);
      setDrafts(Object.fromEntries(res.departments.map((d) => [d.id, d])));
      setNotice(`Настройки алертов для «${row.name}» сохранены.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function runPreview(id: string) {
    setBusyId(`preview:${id}`);
    setError("");
    setPreview(null);
    try {
      const res = await api<PreviewResult>(
        `/management/anomaly-alerts/${id}/preview`,
        { method: "POST" },
      );
      setPreview(res);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <Loader size="sm" />;

  return (
    <Stack gap="md">
      <Text size="sm" c="dimmed">
        Проактивные уведомления в Telegram по скачкам закупочных цен, скидкам,
        возвратам, отрицательным остаткам и сбоям синка iiko (проверка:{" "}
        {data?.schedule ?? "каждый час"}).
      </Text>
      {data && !data.bot_configured && (
        <Alert color="yellow">
          Telegram-бот не настроен на сервере (CHAIKA_DOCUMENTS_BOT_TOKEN).
          Предпросмотр аномалий доступен без бота.
        </Alert>
      )}
      {error && <Alert color="red">{error}</Alert>}
      {notice && <Alert color="teal">{notice}</Alert>}
      {preview && (
        <Alert
          color={preview.items.length ? "orange" : "teal"}
          title={`Проверка аномалий · ${preview.department} (${preview.business_date})`}
          withCloseButton
          onClose={() => setPreview(null)}
        >
          {!preview.items.length ? (
            "Аномалий по текущим порогам не обнаружено."
          ) : (
            <Stack gap="xs">
              {preview.items.map((item, idx) => (
                <pre
                  key={idx}
                  style={{
                    margin: 0,
                    whiteSpace: "pre-wrap",
                    fontFamily: "inherit",
                  }}
                >
                  {item.details}
                </pre>
              ))}
            </Stack>
          )}
        </Alert>
      )}
      {data?.departments.map((dept) => {
        const row = drafts[dept.id] ?? dept;
        return (
          <div key={dept.id} className="management-card">
            <Stack gap="sm">
              <Group justify="space-between" wrap="wrap">
                <Group gap="xs">
                  <Text fw={600}>{row.name}</Text>
                  <Badge color={row.enabled ? "teal" : "gray"}>
                    {row.enabled ? "Включено" : "Выключено"}
                  </Badge>
                  {row.chat_title && (
                    <Text size="xs" c="dimmed">
                      Чат: {row.chat_title}
                    </Text>
                  )}
                </Group>
                <Switch
                  label="Отправлять алерты"
                  checked={row.enabled}
                  onChange={(e) =>
                    patch(dept.id, { enabled: e.currentTarget.checked })
                  }
                />
              </Group>
              <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="sm">
                <TextInput
                  label="Telegram Chat ID"
                  placeholder="-1001234567890"
                  value={row.chat_id ?? ""}
                  onChange={(e) =>
                    patch(dept.id, { chat_id: e.currentTarget.value })
                  }
                />
                <NumberInput
                  label="Скачок закупки, %"
                  min={1}
                  max={500}
                  value={Number(row.price_jump_percent)}
                  onChange={(v) =>
                    patch(dept.id, { price_jump_percent: String(v || 15) })
                  }
                />
                <NumberInput
                  label="Порог скидок, %"
                  min={1}
                  max={100}
                  value={Number(row.discount_percent_max)}
                  onChange={(v) =>
                    patch(dept.id, { discount_percent_max: String(v || 10) })
                  }
                />
                <NumberInput
                  label="Порог возвратов, ₽"
                  min={0}
                  value={Number(row.return_sum_max)}
                  onChange={(v) =>
                    patch(dept.id, { return_sum_max: String(v ?? 5000) })
                  }
                />
              </SimpleGrid>
              <Group justify="space-between" wrap="wrap">
                <Group gap="lg">
                  <Switch
                    label="Отрицательные остатки"
                    checked={row.negative_stock_enabled}
                    onChange={(e) =>
                      patch(dept.id, {
                        negative_stock_enabled: e.currentTarget.checked,
                      })
                    }
                  />
                  <Switch
                    label="Сбои синхронизации"
                    checked={row.sync_failure_enabled}
                    onChange={(e) =>
                      patch(dept.id, {
                        sync_failure_enabled: e.currentTarget.checked,
                      })
                    }
                  />
                </Group>
                <Group gap="xs">
                  <Button
                    size="xs"
                    variant="default"
                    loading={busyId === `preview:${dept.id}`}
                    onClick={() => void runPreview(dept.id)}
                  >
                    Проверить сейчас
                  </Button>
                  <Button
                    size="xs"
                    loading={busyId === dept.id}
                    disabled={!row.chat_id?.trim()}
                    onClick={() => void save(dept.id)}
                  >
                    Сохранить
                  </Button>
                </Group>
              </Group>
            </Stack>
          </div>
        );
      })}
    </Stack>
  );
}
