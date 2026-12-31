import { useEffect, useState, type FormEvent } from "react";
import {
  Alert,
  Badge,
  Button,
  Group,
  Loader,
  Paper,
  PasswordInput,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { api, ApiError } from "./api";
import {
  timewebWrite,
  type TimewebSettings as Settings,
} from "./timewebSettingsModel";

const path = "/management/integrations/timeweb";

export function TimewebSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [agent, setAgent] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [reload, setReload] = useState(0);

  function show(value: Settings) {
    setSettings(value);
    setAgent(value.agent_id ?? "");
    setSecret("");
    setConflict(false);
    setError("");
  }

  useEffect(() => {
    const controller = new AbortController();
    setSettings(null);
    setError("");
    setSecret("");
    setSaved(false);
    api<Settings>(path, { signal: controller.signal, cache: "no-store" })
      .then((value) => {
        if (!controller.signal.aborted) show(value);
      })
      .catch((reason) => {
        if (!controller.signal.aborted)
          setError(
            reason instanceof ApiError
              ? reason.message
              : "Не удалось загрузить настройки.",
          );
      });
    return () => controller.abort();
  }, [reload]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!settings || busy || conflict) return;
    setError("");
    setSaved(false);
    let body;
    try {
      body = timewebWrite(settings, agent, secret);
    } catch (reason) {
      setError((reason as Error).message);
      return;
    }
    setBusy(true);
    try {
      const result = await api<Settings>(path, {
        method: "POST",
        redirect: "error",
        body: JSON.stringify(body),
      });
      show(result);
      setSaved(true);
    } catch (reason) {
      setConflict(reason instanceof ApiError && reason.status === 409);
      setError(
        reason instanceof ApiError
          ? reason.message
          : "Не удалось сохранить настройки.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Paper withBorder p="lg" radius="md" maw={600}>
      <Stack gap="md">
        <Group justify="space-between">
          <Text component="h2" fw={600} size="lg">
            ИИ-помощник
          </Text>
          <Badge variant="light">Timeweb</Badge>
        </Group>
        {error && (
          <Alert color="red" role="alert">
            {error}
            {(!settings || conflict) && (
              <Button variant="subtle" onClick={() => setReload((n) => n + 1)}>
                Обновить форму
              </Button>
            )}
          </Alert>
        )}
        {!settings && !error && <Loader size="sm" />}
        {settings && (
          <form onSubmit={save} autoComplete="off">
            <Stack>
              <Text c="dimmed" size="sm">
                {settings.active_provider &&
                settings.active_provider !== "timeweb"
                  ? "Сейчас используется " +
                    (settings.active_provider === "openai"
                      ? "OpenAI"
                      : "OpenRouter") +
                    ". "
                  : ""}
                После сохранения все новые запросы сети пойдут к этому агенту
                Timeweb.
              </Text>
              <TextInput
                label="ID агента Timeweb"
                description="Скопируйте Access ID из настроек API агента."
                placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                autoComplete="off"
                spellCheck={false}
                value={agent}
                required
                disabled={busy || conflict}
                onChange={(event) => {
                  setAgent(event.currentTarget.value);
                  setSaved(false);
                  setError("");
                }}
              />
              <PasswordInput
                key={settings.revision}
                label="Ключ API"
                description={
                  settings.key_configured
                    ? "Оставьте поле пустым, чтобы сохранить действующий ключ."
                    : "Используйте ключ с доступом к ИИ-сервисам Timeweb."
                }
                placeholder={
                  settings.key_configured
                    ? "Ключ сохранён"
                    : "Вставьте ключ API"
                }
                autoComplete="new-password"
                visibilityToggleButtonProps={{
                  "aria-label": "Показать или скрыть введённый ключ",
                }}
                value={secret}
                required={!settings.key_configured}
                disabled={busy || conflict}
                onChange={(event) => {
                  setSecret(event.currentTarget.value);
                  setSaved(false);
                  setError("");
                }}
              />
              {saved && (
                <Text role="status" c="teal" size="sm">
                  Настройки сохранены. Они действуют со следующего запроса.
                </Text>
              )}
              <Group justify="flex-end">
                <Button
                  type="submit"
                  loading={busy}
                  disabled={
                    conflict ||
                    (!secret &&
                      agent.trim() === settings.agent_id &&
                      settings.key_configured)
                  }
                >
                  Сохранить
                </Button>
              </Group>
            </Stack>
          </form>
        )}
      </Stack>
    </Paper>
  );
}
