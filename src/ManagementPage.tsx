import { VenueArchive } from "./VenueArchive";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Group,
  Loader,
  Modal,
  MultiSelect,
  PasswordInput,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Tabs,
  Text,
  TextInput,
} from "@mantine/core";
import { IconBuildingStore, IconKey, IconPlus, IconUsers } from "@tabler/icons-react";
import { api, ApiError } from "./api";
import {
  canResetAccountPassword,
  canRetryAccountPasswordReset,
  resetPasswordErrorMessage,
  resetPasswordResult,
} from "./accountPasswordReset";
import { OperationSettings } from "./OperationSettings";
import { ReportDeliverySettings } from "./ReportDeliverySettings";
import { AnomalyAlertsSettings } from "./AnomalyAlertsSettings";
import { MonthlyPlansSettings } from "./MonthlyPlansSettings";
import { DocumentAccess } from "./DocumentAccess";
import { CompanyIntegrations } from "./CompanyIntegrations";
import { TimewebSettings } from "./TimewebSettings";
import { CommercialInvoiceAccess } from "./CommercialInvoiceAccess";
import ExpenseCatalog from "./ExpenseCatalog";

type Grant = { venue: string; can_create: boolean };
type Account = {
  id: string;
  email: string;
  display_name: string;
  active: boolean;
  role?: string;
  is_portal_admin?: boolean;
  can_reset_password?: boolean;
  sections: string[];
  all_departments: boolean;
  department_ids: string[];
  warehouse_scope_mode?: "all" | "selected";
  warehouse_ids?: string[];
  deposits_all: boolean;
  deposits_create: boolean;
  deposit_grants: Grant[];
  revision?: number;
};
type Directory = {
  users: Account[];
  sections: { id: string; title: string }[];
  departments: { id: string; name: string }[];
  warehouses?: { id: string; name: string; parent_id?: string | null }[];
  venues: string[];
};
type Venue = {
  id: string;
  name: string;
  active: boolean;
  revision?: number;
  default_terminal_id?: string | null;
};
type Terminal = {
  id: string;
  venue_id: string;
  name: string;
  qrt_uuid: string | null;
  mode?: "sandbox" | "live";
  merchant_id?: string | null;
  active: boolean;
  revision?: number;
  key_configured?: boolean;
};
type Configuration = {
  venues: Venue[];
  terminals: Terminal[];
  tenant_payments?: boolean;
};
const emptyAccount = (): Account => ({
  id: crypto.randomUUID(),
  email: "",
  display_name: "",
  active: true,
  sections: [],
  all_departments: false,
  department_ids: [],
  warehouse_scope_mode: "all",
  warehouse_ids: [],
  deposits_all: false,
  deposits_create: false,
  deposit_grants: [],
});

function AccountEditor({
  account,
  directory,
  close,
  saved,
}: {
  account: Account;
  directory: Directory;
  close: () => void;
  saved: () => Promise<void>;
}) {
  const [value, set] = useState(account),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const creating = account.revision === undefined;
  const iiko = value.sections.some((s) => s !== "deposits");
  const requiresRestaurants = value.sections.some(
    (s) => !["deposits", "transfers", "writeoffs"].includes(s),
  );
  const deposits = value.sections.includes("deposits");
  const warehouseRestricted = value.warehouse_scope_mode === "selected";
  function section(id: string, checked: boolean) {
    set((v) => ({
      ...v,
      sections: checked
        ? [...v.sections, id]
        : v.sections.filter((x) => x !== id),
      ...(id === "deposits" && !checked
        ? { deposits_all: false, deposits_create: false, deposit_grants: [] }
        : {}),
    }));
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const body = {
      display_name: value.display_name,
      active: value.active,
      sections: value.sections,
      all_departments: iiko && value.all_departments,
      department_ids:
        iiko && !value.all_departments ? value.department_ids : [],
      warehouse_scope_mode: value.warehouse_scope_mode ?? "all",
      warehouse_ids: warehouseRestricted ? (value.warehouse_ids ?? []) : [],
      deposits_all: deposits && value.deposits_all,
      deposits_create: deposits && value.deposits_all && value.deposits_create,
      deposit_grants:
        deposits && !value.deposits_all ? value.deposit_grants : [],
    };
    try {
      await api(
        creating ? "/management/accounts" : `/management/accounts/${value.id}`,
        {
          method: "POST",
          body: JSON.stringify({
            ...body,
            ...(creating
              ? { email: value.email, password, request_id: value.id }
              : { revision: value.revision }),
          }),
        },
      );
      setPassword("");
      await saved();
      close();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      opened
      onClose={() => {
        if (!busy) close();
      }}
      title={creating ? "Новый сотрудник" : "Права сотрудника"}
      size="xl"
      closeOnClickOutside={!busy}
      closeOnEscape={!busy}
    >
      <form onSubmit={save}>
        <Stack>
          {error && (
            <Alert color="red" role="alert">
              {error}
            </Alert>
          )}
          <SimpleGrid cols={{ base: 1, sm: 2 }}>
            <TextInput
              label="Имя сотрудника"
              value={value.display_name}
              onChange={(e) =>
                set({ ...value, display_name: e.currentTarget.value })
              }
              required
              maxLength={150}
            />
            <TextInput
              label="Почта для входа"
              type="email"
              value={value.email}
              disabled={!creating}
              onChange={(e) => set({ ...value, email: e.currentTarget.value })}
              required
              maxLength={254}
            />
          </SimpleGrid>
          {creating && (
            <PasswordInput
              label="Пароль для входа"
              description="От 8 до 128 символов. Передайте сотруднику почту и пароль; письмо автоматически не отправляется."
              value={password}
              onChange={(e) => setPassword(e.currentTarget.value)}
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
            />
          )}
          {!creating && (
            <Switch
              label="Вход сотрудника включён"
              checked={value.active}
              disabled={value.is_portal_admin}
              onChange={(e) =>
                set({ ...value, active: e.currentTarget.checked })
              }
            />
          )}
          <div>
            <Text fw={600} mb="sm">
              Доступные разделы меню
            </Text>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              {directory.sections.map((s) => (
                <Checkbox
                  key={s.id}
                  label={s.title}
                  checked={value.sections.includes(s.id)}
                  onChange={(e) => section(s.id, e.currentTarget.checked)}
                />
              ))}
            </SimpleGrid>
          </div>
          {value.sections.length > 0 && (
            <Stack gap="sm">
              <Text fw={600}>Доступ к данным</Text>
              <Select
                label="Ограничение доступа"
                value={value.warehouse_scope_mode ?? "all"}
                allowDeselect={false}
                data={[
                  { value: "selected", label: "Только выбранные склады" },
                  { value: "all", label: "По заведениям" },
                ]}
                onChange={(mode) => {
                  if (!mode) return;
                  set({
                    ...value,
                    warehouse_scope_mode: mode as "all" | "selected",
                    ...(mode === "selected"
                      ? { all_departments: false, department_ids: [] }
                      : {}),
                  });
                }}
              />
              {warehouseRestricted ? (
                <>
                  <MultiSelect
                    label="Разрешённые склады"
                    placeholder="Выберите один или несколько складов"
                    data={(directory.warehouses ?? []).map((w) => ({
                      value: w.id,
                      label: w.name,
                    }))}
                    value={value.warehouse_ids ?? []}
                    onChange={(warehouse_ids) =>
                      set({ ...value, warehouse_ids })
                    }
                    searchable
                    clearable
                    nothingFoundMessage="Склад не найден"
                  />
                  {!(value.warehouse_ids ?? []).length && (
                    <Text size="sm" c="orange">
                      Без выбранных складов данные будут недоступны.
                    </Text>
                  )}
                  <Text size="sm" c="dimmed">
                    Ограничение действует и в отчётах. Действия с накладными
                    назначаются отдельно.
                  </Text>
                </>
              ) : (
                <>
                  <Checkbox
                    label="Все заведения iiko, включая новые"
                    checked={value.all_departments}
                    onChange={(e) =>
                      set({
                        ...value,
                        all_departments: e.currentTarget.checked,
                      })
                    }
                  />
                  {!value.all_departments && (
                    <MultiSelect
                      label="Разрешённые заведения iiko"
                      data={directory.departments.map((d) => ({
                        value: d.id,
                        label: d.name,
                      }))}
                      value={value.department_ids}
                      onChange={(department_ids) =>
                        set({ ...value, department_ids })
                      }
                      searchable
                      required={requiresRestaurants}
                    />
                  )}
                </>
              )}
            </Stack>
          )}
          {deposits && (
            <Stack gap="sm">
              <Text fw={600}>Права на депозиты</Text>
              <Checkbox
                label="Просмотр всех заведений, включая новые"
                checked={value.deposits_all}
                onChange={(e) =>
                  set({
                    ...value,
                    deposits_all: e.currentTarget.checked,
                    deposits_create: false,
                  })
                }
              />
              {value.deposits_all ? (
                <Checkbox
                  label="Создание депозитов во всех заведениях"
                  checked={value.deposits_create}
                  onChange={(e) =>
                    set({ ...value, deposits_create: e.currentTarget.checked })
                  }
                />
              ) : (
                <>
                  <MultiSelect
                    label="Заведения для просмотра депозитов"
                    data={directory.venues}
                    value={value.deposit_grants.map((g) => g.venue)}
                    onChange={(names) =>
                      set({
                        ...value,
                        deposit_grants: names.map(
                          (venue) =>
                            value.deposit_grants.find(
                              (g) => g.venue === venue,
                            ) ?? { venue, can_create: false },
                        ),
                      })
                    }
                    searchable
                  />
                  {value.deposit_grants.map((g) => (
                    <Checkbox
                      key={g.venue}
                      label={`Создание депозитов: ${g.venue}`}
                      checked={g.can_create}
                      onChange={(e) => {
                        const checked = e.currentTarget.checked;
                        set({
                          ...value,
                          deposit_grants: value.deposit_grants.map((x) =>
                            x.venue === g.venue
                              ? { ...x, can_create: checked }
                              : x,
                          ),
                        });
                      }}
                    />
                  ))}
                </>
              )}
            </Stack>
          )}
          {value.sections.length === 0 && (
            <Alert color="yellow">
              Сотрудник сможет войти, но рабочие разделы пока будут недоступны.
            </Alert>
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={close} disabled={busy}>
              Отмена
            </Button>
            <Button type="submit" loading={busy}>
              {creating ? "Создать сотрудника" : "Сохранить права"}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}

function ResetAccountPassword({
  account,
  close,
}: {
  account: Account;
  close: () => void;
}) {
  const [ownerPassword, setOwnerPassword] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState<string | null>(
    null,
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [copyError, setCopyError] = useState("");
  const [copied, setCopied] = useState(false);
  const inFlight = useRef(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (
      inFlight.current ||
      attempted ||
      !ownerPassword ||
      !canResetAccountPassword(account, true)
    )
      return;
    inFlight.current = true;
    setAttempted(true);
    setBusy(true);
    setError("");
    try {
      const result = await api<unknown>(
        `/management/accounts/${encodeURIComponent(account.id)}/reset-password`,
        {
          method: "POST",
          body: JSON.stringify({
            revision: account.revision,
            owner_password: ownerPassword,
          }),
        },
        false,
      );
      const issued = resetPasswordResult(account, result);
      if (!issued) throw new Error("unexpected_reset_result");
      setTemporaryPassword(issued);
    } catch (reason) {
      const status = reason instanceof ApiError ? reason.status : undefined;
      if (canRetryAccountPasswordReset(status)) setAttempted(false);
      setError(resetPasswordErrorMessage(status));
    } finally {
      setOwnerPassword("");
      setBusy(false);
      inFlight.current = false;
    }
  }

  return (
    <Modal
      opened
      onClose={() => {
        if (!busy) close();
      }}
      closeOnClickOutside={!busy}
      closeOnEscape={!busy}
      title="Сбросить пароль сотрудника"
      size="md"
    >
      <Stack gap="md">
        <Text size="sm" style={{ overflowWrap: "anywhere" }}>
          Сотрудник <strong>{account.display_name}</strong>
          <br />
          Логин останется прежним <strong>{account.email}</strong>
        </Text>
        {!temporaryPassword && !attempted && (
          <form onSubmit={submit}>
            <Stack gap="md">
              <Text size="sm">
                Новый временный пароль заменит прежний. Он действует 24 часа.
                Сотруднику потребуется сменить его при первом входе.
              </Text>
              <PasswordInput
                label="Ваш текущий пароль Dashboard"
                description="Подтвердите действие собственным паролем владельца."
                value={ownerPassword}
                onChange={(event) =>
                  setOwnerPassword(event.currentTarget.value)
                }
                autoComplete="current-password"
                required
                autoFocus
              />
              <Group justify="flex-end">
                <Button
                  type="button"
                  variant="default"
                  onClick={close}
                  disabled={busy}
                >
                  Отмена
                </Button>
                <Button
                  type="submit"
                  color="red"
                  loading={busy}
                  disabled={busy || !ownerPassword}
                >
                  Подтвердить сброс
                </Button>
              </Group>
            </Stack>
          </form>
        )}
        {busy && (
          <Text size="sm" role="status">
            Сбрасываем пароль…
          </Text>
        )}
        {error && (
          <Alert color="red" role="alert">
            {error}
          </Alert>
        )}
        {temporaryPassword && (
          <Stack gap="sm">
            <Alert color="green" role="status">
              Пароль сотрудника сброшен.
            </Alert>
            <TextInput
              label="Новый временный пароль"
              value={temporaryPassword}
              readOnly
              autoComplete="off"
            />
            <Text size="sm">
              Пароль действует 24 часа. При входе сотрудник должен задать свой
              пароль. Передайте временный пароль лично. Он показан только
              сейчас, а закрытие окна удалит его из Dashboard.
            </Text>
            {copyError && (
              <Alert color="red" role="alert">
                {copyError}
              </Alert>
            )}
            {copied && <Text size="sm" role="status">Пароль скопирован.</Text>}
            <Group justify="flex-end">
              <Button
                type="button"
                variant="light"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(temporaryPassword);
                    setCopyError("");
                    setCopied(true);
                  } catch {
                    setCopied(false);
                    setCopyError(
                      "Не удалось скопировать пароль. Выделите его вручную.",
                    );
                  }
                }}
              >
                Скопировать пароль
              </Button>
              <Button type="button" onClick={close}>
                Закрыть
              </Button>
            </Group>
          </Stack>
        )}
        {attempted && !busy && !temporaryPassword && (
          <Button type="button" variant="default" onClick={close}>
            Закрыть
          </Button>
        )}
      </Stack>
    </Modal>
  );
}

function VenueEditor({
  venue,
  close,
  saved,
}: {
  venue: Venue;
  close: () => void;
  saved: () => Promise<void>;
}) {
  const [value, set] = useState(venue),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <Modal
      opened
      onClose={() => {
        if (!busy) close();
      }}
      title={venue.revision ? "Редактировать заведение" : "Новое заведение"}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await api(`/management/venues/${value.id}`, {
              method: "POST",
              body: JSON.stringify({
                name: value.name,
                active: value.active,
                revision: value.revision,
              }),
            });
            await saved();
            close();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Stack>
          {error && <Alert color="red">{error}</Alert>}
          <TextInput
            label="Название заведения"
            value={value.name}
            onChange={(e) => set({ ...value, name: e.currentTarget.value })}
            required
            maxLength={100}
          />
          <Switch
            label="Доступно для новых депозитов"
            checked={value.active}
            onChange={(e) => set({ ...value, active: e.currentTarget.checked })}
          />
          <Text size="sm" c="dimmed">
            Для создания депозитов нужен выбранный терминал. Отключение
            заведения не отменяет ранее выданные гостям ссылки.
          </Text>
          <Button type="submit" loading={busy}>
            Сохранить заведение
          </Button>
        </Stack>
      </form>
    </Modal>
  );
}

function TerminalEditor({
  tenantPayments = false,
  terminal,
  venue,
  close,
  saved,
}: {
  tenantPayments?: boolean;
  terminal: Terminal;
  venue: Venue;
  close: () => void;
  saved: () => Promise<void>;
}) {
  const [value, set] = useState(terminal),
    [key, setKey] = useState(""),
    [selected, setSelected] = useState(
      venue.default_terminal_id === terminal.id || !venue.default_terminal_id,
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const current = venue.default_terminal_id === terminal.id;
  return (
    <Modal
      opened
      onClose={() => {
        if (!busy) close();
      }}
      title={`${terminal.revision ? "Редактировать" : "Новый"} терминал · ${venue.name}`}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await api(`/management/venues/${venue.id}/terminals/${value.id}`, {
              method: "POST",
              body: JSON.stringify({
                name: value.name,
                qrt_uuid: value.qrt_uuid || null,
                ...(tenantPayments
                  ? {
                      mode: value.mode ?? "sandbox",
                      merchant_id: value.merchant_id || null,
                    }
                  : {}),
                active: value.active,
                make_default: selected,
                revision: value.revision,
                ...(key ? { api_key: key } : {}),
              }),
            });
            setKey("");
            await saved();
            close();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Stack>
          {error && <Alert color="red">{error}</Alert>}
          <TextInput
            label="Название терминала"
            value={value.name}
            onChange={(e) => set({ ...value, name: e.currentTarget.value })}
            required
            maxLength={100}
          />
          <TextInput
            label="UUID терминала QR Manager"
            description="Необязательно. Используется для учёта; платёжный терминал определяется API-ключом."
            value={value.qrt_uuid ?? ""}
            onChange={(e) => set({ ...value, qrt_uuid: e.currentTarget.value })}
            maxLength={36}
          />
          {tenantPayments && (
            <>
              <Select
                label="Режим оплаты"
                value={value.mode ?? "sandbox"}
                data={[
                  { value: "sandbox", label: "Тестовый режим" },
                  {
                    value: "live",
                    label: "Рабочий режим",
                  },
                ]}
                onChange={(mode) =>
                  set({ ...value, mode: mode === "live" ? "live" : "sandbox" })
                }
              />
              <TextInput
                label="Идентификатор продавца"
                description="Необязательно: merchant ID из QR Manager, например MA1234567890, а не название продавца. Оставьте пустым для проверки по API-ключу."
                value={value.merchant_id ?? ""}
                maxLength={200}
                onChange={(e) =>
                  set({ ...value, merchant_id: e.currentTarget.value })
                }
              />
              <Alert color="yellow">
                Тестовый режим проверяет сценарий оплаты. Рабочие платежи
                доступны после подключения провайдера.
              </Alert>
            </>
          )}
          <PasswordInput
            label={terminal.revision ? "Новый API-ключ" : "API-ключ QR Manager"}
            description={
              terminal.revision
                ? "Оставьте пустым, чтобы сохранить текущий ключ."
                : "Ключ хранится на сервере и не показывается после сохранения."
            }
            value={key}
            onChange={(e) => setKey(e.currentTarget.value)}
            required={!terminal.revision}
            minLength={8}
            maxLength={512}
            autoComplete="new-password"
          />
          <Switch
            label="Терминал включён"
            checked={value.active}
            disabled={current}
            onChange={(e) => {
              const active = e.currentTarget.checked;
              set({ ...value, active });
              if (!active) setSelected(false);
            }}
          />
          <Checkbox
            label="Принимать новые платежи через этот терминал"
            checked={selected}
            disabled={current || !value.active}
            onChange={(e) => setSelected(e.currentTarget.checked)}
          />
          <Text size="sm" c="dimmed">
            Выбор применяется при выпуске нового QR. Уже выпущенные QR остаются
            привязаны к прежним операциям.
          </Text>
          <Button type="submit" loading={busy}>
            Сохранить терминал
          </Button>
        </Stack>
      </form>
    </Modal>
  );
}

export function ManagementPage({
  onChange,
  primary = false,
  documentsEnabled,
  purchaseDigestEnabled = false,
  lowMarkupReportsEnabled = false,
  anomalyAlertsEnabled = false,
  plansEnabled = false,
  expenseCatalogEnabled = false,
  setupOnly = false,
  integrationsEnabled = false,
  timewebEnabled = false,
  integrationsOnly = false,
}: {
  onChange: () => void;
  primary?: boolean;
  documentsEnabled?: boolean;
  purchaseDigestEnabled?: boolean;
  lowMarkupReportsEnabled?: boolean;
  anomalyAlertsEnabled?: boolean;
  plansEnabled?: boolean;
  expenseCatalogEnabled?: boolean;
  setupOnly?: boolean;
  integrationsEnabled?: boolean;
  timewebEnabled?: boolean;
  integrationsOnly?: boolean;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const requestedTab = searchParams.get("tab");
  const showTimeweb = primary && timewebEnabled && !setupOnly && !integrationsEnabled;
  const linkedTab =
    !setupOnly &&
    ((showTimeweb && requestedTab === "integrations") ||
      (purchaseDigestEnabled && requestedTab === "purchase-digest") ||
      (lowMarkupReportsEnabled && requestedTab === "low-markup-reports") ||
      (anomalyAlertsEnabled && requestedTab === "anomaly-alerts") ||
      (plansEnabled && requestedTab === "plans") ||
      (expenseCatalogEnabled && requestedTab === "expense-catalogs"))
      ? requestedTab
      : null;
  const [directory, setDirectory] = useState<Directory | null>(null),
    [configuration, setConfiguration] = useState<Configuration | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [account, setAccount] = useState<Account | null>(null),
    [resetAccount, setResetAccount] = useState<Account | null>(null),
    [venue, setVenue] = useState<Venue | null>(null),
    [terminal, setTerminal] = useState<Terminal | null>(null),
    [query, setQuery] = useState(""),
    [validatingTerminal, setValidatingTerminal] = useState<string | null>(null);
  async function load() {
    if (integrationsOnly) return;
    const [a, v] = await Promise.all([
      setupOnly
        ? Promise.resolve<Directory>({
            users: [],
            sections: [],
            departments: [],
            venues: [],
          })
        : api<Directory>("/management/accounts"),
      api<Configuration>("/management/venues"),
    ]);
    setDirectory(a);
    setConfiguration(v);
  }
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, [setupOnly, integrationsOnly]);
  async function validateTerminal(current: Terminal) {
    setValidatingTerminal(current.id);
    setError("");
    try {
      const result = await api<{
        ready: boolean;
        qrt_name: string;
        merchant_id: string;
      }>(
        `/payment-settings/venues/${current.venue_id}/terminals/${current.id}/validate`,
        { method: "POST" },
      );
      setNotice(
        result.ready
          ? `Терминал «${result.qrt_name}» проверен. Получатель: ${result.merchant_id}.`
          : "Терминал найден, но для оплаты требуется действующая подписка, режим оплаты физических лиц и поддерживаемые настройки чеков.",
      );
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setValidatingTerminal(null);
    }
  }
  async function saved() {
    setNotice("Изменения сохранены.");
    await load();
    onChange();
  }
  const parent =
    terminal && configuration?.venues.find((v) => v.id === terminal.venue_id);
  return (
    <Stack>
      <div>
        <h1>Управление</h1>
        <Text c="dimmed">
          Учётные записи dashboard, права по разделам и приём депозитов.
        </Text>
      </div>
      {error && (
        <Alert color="red" role="alert">
          {error}
          <Button
            variant="subtle"
            onClick={() => {
              setError("");
              load().catch((e) => setError(e.message));
            }}
          >
            Повторить
          </Button>
        </Alert>
      )}
      {notice && (
        <Alert color="green" withCloseButton onClose={() => setNotice("")}>
          {notice}
        </Alert>
      )}
      {integrationsOnly ? (
        integrationsEnabled && <CompanyIntegrations onChange={onChange} />
      ) : !directory || !configuration ? (
        integrationsEnabled && error ? (
          <CompanyIntegrations onChange={onChange} />
        ) : showTimeweb && error ? (
          <TimewebSettings />
        ) : (
          <Loader />
        )
      ) : (
        <Tabs
          key={setupOnly ? "setup" : "full"}
          value={
            linkedTab ??
            (setupOnly && activeTab !== "venues" && activeTab !== "integrations" ? null : activeTab) ??
            (integrationsEnabled ? "integrations" : setupOnly ? "venues" : "accounts")
          }
          onChange={(tab) => {
            if (!tab) return;
            const link =
              (showTimeweb && tab === "integrations") ||
              tab === "purchase-digest" ||
              tab === "low-markup-reports" ||
              tab === "anomaly-alerts" ||
              tab === "plans" ||
              tab === "expense-catalogs"
                ? tab
                : null;
            setActiveTab(link ? null : tab);
            if (link !== linkedTab) {
              setSearchParams((current) => {
                const next = new URLSearchParams(current);
                if (link) next.set("tab", link);
                else next.delete("tab");
                if (link !== "plans") next.delete("month");
                return next;
              }, { replace: true });
            }
          }}
          keepMounted={false}
          keepMountedMode="display-none"
        >
          <Tabs.List className="management-tabs-list">
            {(integrationsEnabled || showTimeweb) && (
              <Tabs.Tab value="integrations">Интеграции</Tabs.Tab>
            )}
            {!setupOnly && (
              <Tabs.Tab value="accounts" leftSection={<IconUsers size={17} />}>
                Сотрудники и доступы
              </Tabs.Tab>
            )}
            <Tabs.Tab
              value="venues"
              leftSection={<IconBuildingStore size={17} />}
            >
              Заведения и терминалы
            </Tabs.Tab>
            {documentsEnabled && !setupOnly && (
              <Tabs.Tab value="documents">Документы и склады</Tabs.Tab>
            )}
            {!setupOnly && (
              <Tabs.Tab value="commercial">Приход и реализация</Tabs.Tab>
            )}
            {!setupOnly && <Tabs.Tab value="archive">Заведения</Tabs.Tab>}
            {!setupOnly && (
              <Tabs.Tab value="operations">Синхронизация и склады</Tabs.Tab>
            )}
            {purchaseDigestEnabled && !setupOnly && (
              <Tabs.Tab value="purchase-digest">Рассылка закупок</Tabs.Tab>
            )}
            {lowMarkupReportsEnabled && !setupOnly && (
              <Tabs.Tab value="low-markup-reports">Отчёты по наценкам</Tabs.Tab>
            )}
            {anomalyAlertsEnabled && !setupOnly && (
              <Tabs.Tab value="anomaly-alerts">Алерты Telegram</Tabs.Tab>
            )}
            {plansEnabled && !setupOnly && <Tabs.Tab value="plans">Планы (План/Факт)</Tabs.Tab>}
            {expenseCatalogEnabled && !setupOnly && (
              <Tabs.Tab value="expense-catalogs">Справочники расходов</Tabs.Tab>
            )}
          </Tabs.List>
          {anomalyAlertsEnabled && !setupOnly && (
            <Tabs.Panel value="anomaly-alerts" pt="lg">
              <AnomalyAlertsSettings />
            </Tabs.Panel>
          )}
          {plansEnabled && !setupOnly && (
            <Tabs.Panel value="plans" pt="lg">
              <MonthlyPlansSettings />
            </Tabs.Panel>
          )}
          {expenseCatalogEnabled && !setupOnly && (
            <Tabs.Panel value="expense-catalogs" pt="lg">
              <ExpenseCatalog />
            </Tabs.Panel>
          )}
          {purchaseDigestEnabled && !setupOnly && (
            <Tabs.Panel value="purchase-digest" pt="lg">
              <ReportDeliverySettings report="purchase-digest" />
            </Tabs.Panel>
          )}
          {lowMarkupReportsEnabled && !setupOnly && (
            <Tabs.Panel value="low-markup-reports" pt="lg">
              <ReportDeliverySettings report="low-markup-reports" purchaseDigestEnabled={purchaseDigestEnabled} />
            </Tabs.Panel>
          )}
          {!setupOnly && (
            <Tabs.Panel value="archive" pt="lg">
              <VenueArchive onChange={onChange} />
            </Tabs.Panel>
          )}
          {!setupOnly && (
            <Tabs.Panel value="operations" pt="lg" keepMounted>
              <OperationSettings onChange={onChange} />
            </Tabs.Panel>
          )}
          {(integrationsEnabled || showTimeweb) && (
            <Tabs.Panel value="integrations" pt="lg">
              {showTimeweb ? <TimewebSettings /> : <CompanyIntegrations onChange={onChange} />}
            </Tabs.Panel>
          )}
          {documentsEnabled && (
            <Tabs.Panel value="documents" pt="lg">
              <DocumentAccess accounts={directory.users} />
            </Tabs.Panel>
          )}
          <Tabs.Panel value="commercial" pt="lg">
            <CommercialInvoiceAccess accounts={directory.users} />
          </Tabs.Panel>
          <Tabs.Panel value="accounts" pt="lg">
            <Stack>
              <Group justify="space-between">
                <TextInput
                  aria-label="Поиск сотрудника"
                  placeholder="Имя или почта"
                  value={query}
                  onChange={(e) => setQuery(e.currentTarget.value)}
                />
                <Button
                  leftSection={<IconPlus size={17} />}
                  onClick={() => setAccount(emptyAccount())}
                >
                  Создать сотрудника
                </Button>
              </Group>
              {directory.users
                .filter((u) =>
                  (u.display_name + " " + u.email)
                    .toLowerCase()
                    .includes(query.toLowerCase()),
                )
                .map((u) => (
                  <div key={u.id} className="management-card">
                    <Group justify="space-between" align="flex-start" wrap="wrap">
                      <div style={{ minWidth: 0, flex: "1 1 220px" }}>
                        <Text fw={600} style={{ overflowWrap: "anywhere" }}>{u.display_name}</Text>
                        <Text size="sm" c="dimmed" style={{ overflowWrap: "anywhere" }}>
                          {u.email}
                        </Text>
                        <Group gap="xs" mt="xs">
                          <Badge color={u.active ? "teal" : "gray"}>
                            {u.active ? "Вход включён" : "Вход отключён"}
                          </Badge>
                          {u.is_portal_admin && (
                            <Badge color="violet">Администратор</Badge>
                          )}
                          <Text size="sm">Разделов {u.sections.length}</Text>
                        </Group>
                      </div>
                      <Group gap="xs" wrap="wrap">
                        <Button variant="light" onClick={() => setAccount(u)}>
                          Изменить права
                        </Button>
                        {canResetAccountPassword(u, primary) && (
                          <Button
                            size="compact-sm"
                            variant="outline"
                            color="gray"
                            leftSection={<IconKey size={16} />}
                            onClick={() => setResetAccount(u)}
                          >
                            Сбросить пароль
                          </Button>
                        )}
                      </Group>
                    </Group>
                  </div>
                ))}
            </Stack>
          </Tabs.Panel>
          <Tabs.Panel value="venues" pt="lg">
            <Stack>
              <Group justify="space-between">
                <Text c="dimmed">
                  Для каждого заведения выбирается один терминал для оплаты.
                </Text>
                <Button
                  leftSection={<IconPlus size={17} />}
                  onClick={() =>
                    setVenue({
                      id: crypto.randomUUID(),
                      name: "",
                      active: true,
                    })
                  }
                >
                  Создать заведение
                </Button>
              </Group>
              {configuration.venues.map((v) => (
                <div className="management-card" key={v.id}>
                  <Stack gap="sm">
                    <Group justify="space-between">
                      <Group>
                        <Text fw={600}>{v.name}</Text>
                        <Badge color={v.active ? "teal" : "gray"}>
                          {v.active ? "Включено" : "Отключено"}
                        </Badge>
                      </Group>
                      <Button variant="subtle" onClick={() => setVenue(v)}>
                        Редактировать заведение
                      </Button>
                    </Group>
                    {!v.default_terminal_id && (
                      <Alert color="yellow">
                        Добавьте и выберите терминал для приёма оплаты.
                      </Alert>
                    )}
                    {configuration.terminals
                      .filter((t) => t.venue_id === v.id)
                      .map((t) => (
                        <Group
                          key={t.id}
                          justify="space-between"
                          className="management-terminal"
                        >
                          <div>
                            <Group gap="xs">
                              <Text size="sm" fw={600}>
                                {t.name}
                              </Text>
                              {v.default_terminal_id === t.id ? (
                                <Badge color="blue">
                                  {configuration.tenant_payments
                                    ? "Основной терминал"
                                    : "Принимает оплату"}
                                </Badge>
                              ) : (
                                <Badge color="gray">
                                  {t.active ? "Резервный" : "Отключён"}
                                </Badge>
                              )}
                            </Group>
                            <Text size="xs" c="dimmed">
                              {configuration.tenant_payments
                                ? t.mode === "live"
                                  ? "Рабочий режим"
                                  : "Тестовый режим"
                                : t.qrt_uuid || "UUID не указан"}{" "}
                              ·{" "}
                              {t.key_configured
                                ? "Ключ сохранён"
                                : "Ключ не задан"}
                            </Text>
                          </div>
                          {configuration.tenant_payments && (
                            <Button
                              size="xs"
                              variant="default"
                              loading={validatingTerminal === t.id}
                              disabled={validatingTerminal !== null}
                              onClick={() => void validateTerminal(t)}
                            >
                              Проверить терминал
                            </Button>
                          )}
                          <Button
                            size="xs"
                            variant="light"
                            onClick={() => setTerminal(t)}
                          >
                            Настроить терминал
                          </Button>
                        </Group>
                      ))}
                    <Button
                      variant="default"
                      onClick={() =>
                        setTerminal({
                          id: crypto.randomUUID(),
                          venue_id: v.id,
                          name: "",
                          qrt_uuid: null,
                          ...(configuration?.tenant_payments
                            ? { mode: "sandbox" as const, merchant_id: null }
                            : {}),
                          active: true,
                        })
                      }
                    >
                      Добавить терминал
                    </Button>
                  </Stack>
                </div>
              ))}
            </Stack>
          </Tabs.Panel>
        </Tabs>
      )}
      {account && directory && (
        <AccountEditor
          key={account.id}
          account={account}
          directory={directory}
          close={() => setAccount(null)}
          saved={saved}
        />
      )}
      {resetAccount && (
        <ResetAccountPassword
          key={resetAccount.id}
          account={resetAccount}
          close={() => {
            setResetAccount(null);
            load().catch((reason) => setError((reason as Error).message));
          }}
        />
      )}
      {venue && (
        <VenueEditor
          key={venue.id}
          venue={venue}
          close={() => setVenue(null)}
          saved={saved}
        />
      )}
      {terminal && parent && (
        <TerminalEditor
          key={terminal.id}
          terminal={terminal}
          tenantPayments={configuration?.tenant_payments === true}
          venue={parent}
          close={() => setTerminal(null)}
          saved={saved}
        />
      )}
    </Stack>
  );
}
