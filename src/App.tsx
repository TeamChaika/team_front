import { venueScope, drilldownDepartments } from "./venueArchiveModel";
import { salesDefaultDepartments } from "./salesScope";
import { hasProfitLossAccess } from "./profitLossModel";
import Support from "./Support";
import { useMediaQuery } from "@mantine/hooks";
import { companyIntegrationsAllowed } from "./companyIntegrationsModel";
import {
  tenantSectionReady,
  tenantSectionWriteReady,
  tenantFeatureAllowed,
  type FeatureReadiness,
} from "./tenantFeatureReadiness";
import { getDashboardRuntime, reportAccess, tenantSections } from "./dashboardRuntime";
import {
  useEffect,
  useId,
  type PropsWithChildren,
  useState,
  createContext,
  useContext,
  useRef,
  type FormEvent,
  Fragment,
  lazy,
  Suspense,
} from "react";
import {
  Routes,
  Route,
  NavLink,
  useLocation,
  useNavigate,
  Link,
  Navigate,
} from "react-router-dom";
import {
  Button,
  TextInput,
  PasswordInput,
  Alert,
  Loader,
  Avatar,
  Checkbox,
  useMantineColorScheme,
} from "@mantine/core";
import {
  IconChartBar,
  IconReportMoney,
  IconClipboardList,
  IconLayoutDashboard,
  IconReceipt,
  IconArrowsExchange,
  IconTrash,
  IconPackages,
  IconChefHat,
  IconBuildingWarehouse,
  IconUsers,
  IconRoute,
  IconActivity,
  IconLogout,
  IconMenu2,
  IconChevronLeft,
  IconChevronRight,
  IconArrowUpRight,
  IconBuildingStore,
  IconShieldCheck,
  IconUserCircle,
  IconClockHour4,
  IconSearch,
  IconSun,
  IconMoon,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarLeftExpand,
  IconX,
  IconSparkles,
  IconCalendar,
  IconChevronDown,
} from "@tabler/icons-react";
import {
  announcePasswordRequired,
  api,
  clearPasswordRequirement,
  getPasswordRequirementVersion,
  startSessionRenewal,
  type Meta,
} from "./api";
import { clearDataCache } from "./dataCache";
import { DataCacheScope } from "./useData";
import { CommandPalette } from "./CommandPalette";
import {
  groupSections,
  readCollapsedNavGroups,
  readSidebarCollapsed,
  writeCollapsedNavGroups,
  writeSidebarCollapsed,
  type NavGroupId,
} from "./navigationModel";
import {
  buildPeriodPreset,
  isValidIsoDate,
  parsePeriodFromSearch,
  shiftPeriod,
  type PeriodPreset,
} from "./periodFilter";
import {
  readGlassStyle,
  writeColorScheme,
  writeGlassStyle,
} from "./themePreference";
import "./liquidGlass.css";
const loadPages = () => import("./pages");
const SalesPage = lazy(() =>
  loadPages().then((module) => ({ default: module.SalesPage })),
);
const ResourcePage = lazy(() =>
  loadPages().then((module) => ({ default: module.ResourcePage })),
);
const DetailPage = lazy(() =>
  loadPages().then((module) => ({ default: module.DetailPage })),
);
const StatusPage = lazy(() =>
  loadPages().then((module) => ({ default: module.StatusPage })),
);
const TopologyPage = lazy(() =>
  loadPages().then((module) => ({ default: module.TopologyPage })),
);
const BalancesPage = lazy(() =>
  import("./BalancesPage").then((module) => ({ default: module.BalancesPage })),
);
const ChartCatalog = lazy(() => import("./ChartCatalog"));
const loadOverview = () => import("./Overview");
const Overview = lazy(() =>
  loadOverview().then((module) => ({ default: module.Overview })),
);
const InventoryPage = lazy(() => import("./InventoryPage"));
const MenuEngineeringPage = lazy(() => import("./MenuEngineeringPage"));
import { KITCHEN_HEATMAP_PATH } from "./kitchenHeatmap";
import { canViewShiftNow } from "./shiftNowModel";
const KitchenHeatmapPage = lazy(() => import("./KitchenHeatmapPage"));
const ShiftNowPage = lazy(() => import("./ShiftNowPage"));
const PurchasePrices = lazy(() =>
  import("./PurchasePrices").then((module) => ({
    default: module.PurchasePrices,
  })),
);
import { AssistantProvider } from "./AssistantContext";
import { AssistantLayout, AssistantToggle } from "./AssistantRail";
import { ErrorBoundary } from "./ErrorBoundary";
import { RestaurantPicker, restaurantSelectionLabel } from "./RestaurantPicker";
import { purchasePriceFilters } from "./purchasePriceReport";
const Indicators = lazy(() =>
  import("./Indicators").then((module) => ({ default: module.Indicators })),
);
const ProfitLoss = lazy(() => import("./ProfitLoss"));
const ExpenseCatalog = lazy(() => import("./ExpenseCatalog"));
const DepositsPage = lazy(() =>
  import("./DepositsPage").then((module) => ({ default: module.DepositsPage })),
);
const ManagementPage = lazy(() =>
  import("./ManagementPage").then((module) => ({
    default: module.ManagementPage,
  })),
);
import { DocumentDataProvider } from "./DocumentData";
const DocumentsPage = lazy(() =>
  import("./DocumentsPage").then((module) => ({
    default: module.DocumentsPage,
  })),
);
const ProfilePage = lazy(() =>
  import("./ProfilePage").then((module) => ({ default: module.ProfilePage })),
);
const PasswordForm = lazy(() =>
  import("./PasswordForm").then((module) => ({ default: module.PasswordForm })),
);
import { ForgotPassword, ResetPassword } from "./PasswordRecovery";
import { checkForegroundPasswordRequirement } from "./foregroundPasswordCheck";
import "./profile.css";
const CommercialInvoices = lazy(() =>
  import("./CommercialInvoices").then((module) => ({
    default: module.CommercialInvoices,
  })),
);
const routePrefetchers: Record<string, () => Promise<unknown>> = {
  "/": loadOverview,
  "/indicators": () => import("./Indicators"),
  "/sales": loadPages,
  "/menu-engineering": () => import("./MenuEngineeringPage"),
  "/shift-now": () => import("./ShiftNowPage"),
  "/profit-loss": () => import("./ProfitLoss"),
  "/deposits": () => import("./DepositsPage"),
  "/purchase-prices": () => import("./PurchasePrices"),
  "/invoices": () => import("./CommercialInvoices"),
  "/outgoing": () => import("./CommercialInvoices"),
  "/transfers": () => import("./DocumentsPage"),
  "/writeoffs": () => import("./DocumentsPage"),
  "/charts": () => import("./ChartCatalog"),
  "/inventories": () => import("./InventoryPage"),
  "/balances": () => import("./BalancesPage"),
  "/management": () => import("./ManagementPage"),
  "/profile": () => import("./ProfilePage"),
  "/status": loadPages,
};
const prefetchedRoutes = new Set<string>();
function prefetchRoute(path: string) {
  if (prefetchedRoutes.has(path)) return;
  const loader = routePrefetchers[path] ?? loadPages;
  prefetchedRoutes.add(path);
  void loader().catch(() => {
    prefetchedRoutes.delete(path);
  });
}
export const sections = [
  { path: "/", title: "Обзор", icon: IconLayoutDashboard },
  { path: "/indicators", title: "Показатели", icon: IconActivity },
  { path: "/sales", title: "Продажи", icon: IconChartBar },
  { path: "/inventories", title: "Инвентаризации", icon: IconClipboardList },
  { path: "/menu-engineering", title: "Анализ меню ABC/XYZ", icon: IconChefHat },
  { path: "/shift-now", title: "Смена сейчас", icon: IconClockHour4 },
  { path: "/profit-loss", title: "Прибыли и убытки", icon: IconReportMoney },
  { path: "/deposits", title: "Депозиты", icon: IconReceipt },
  { path: "/cash-shifts", title: "Кассовые смены", icon: IconReceipt },
  { path: "/invoices", title: "Приходные накладные", icon: IconReceipt },
  { path: "/purchase-prices", title: "Закупочные цены", icon: IconChartBar },
  { path: "/outgoing", title: "Реализация", icon: IconArrowUpRight },
  { path: "/transfers", title: "Перемещения", icon: IconArrowsExchange },
  { path: "/writeoffs", title: "Списания", icon: IconTrash },
  { path: "/products", title: "Номенклатура", icon: IconPackages },
  { path: "/charts", title: "Технологические карты", icon: IconChefHat },
  {
    path: "/balances",
    title: "Остатки на складах",
    icon: IconBuildingWarehouse,
  },
  { path: "/employees", title: "Сотрудники iiko", icon: IconUsers },
  { path: "/events", title: "События заказов", icon: IconRoute },
  { path: "/status", title: "Статус данных", icon: IconActivity },
  { path: "/management", title: "Управление", icon: IconShieldCheck },
];
type Workspace = {
  meta: Meta;
  reports: ReturnType<typeof reportAccess>;
  allowedSections: readonly string[];
  departments: string[];
  includeArchived: boolean;
  setIncludeArchived: (value: boolean) => void;
  hasArchivedDepartments: boolean;
  preserveDepartmentScope: (forHistoricalPoint?: boolean) => void;
  setDepartment: (v: string) => void;
  setDepartments: (ids: string[]) => void;
  start: string;
  end: string;
  setPeriod: (start: string, end: string) => void;
  query: (dates?: boolean) => string;
};
const WorkspaceContext = createContext<Workspace | null>(null);
export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("Workspace is missing");
  return value;
}
function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <i />
        <i />
        <i />
      </span>
      <div>
        Chaika<span>TEAM / ANALYTICS</span>
      </div>
    </div>
  );
}
function Login({ onLogin }: { onLogin: () => void }) {
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      setPassword("");
      onLogin();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-page">
      <div className="login-art">
        <Brand />
        <div>
          <span className="eyebrow">ВАШИ РЕСТОРАНЫ. ОДНА КАРТИНА.</span>
          <h1>
            Данные, за которыми
            <br />
            виден бизнес.
          </h1>
          <p>
            Продажи, документы и история действий —<br />в одном рабочем
            пространстве.
          </p>
          <div className="art-chart">
            {[26, 39, 34, 58, 45, 65, 57, 80, 71, 95, 86, 100].map((v, i) => (
              <i key={i} style={{ height: v + "%" }} />
            ))}
          </div>
        </div>
        <span className="muted">Chaika Team · Рабочее пространство</span>
      </div>
      <div className="login-panel">
        <form onSubmit={submit}>
          <span className="login-symbol">
            <IconShieldCheck size={27} />
          </span>
          <h2>С возвращением</h2>
          <p className="muted">
            Войдите, чтобы открыть данные ваших ресторанов.
          </p>
          {error && (
            <Alert color="red" role="alert">
              {error}
            </Alert>
          )}
          <TextInput
            label="Логин или телефон"
            type="text"
            value={email}
            onChange={(e) => setEmail(e.currentTarget.value)}
            placeholder="gastrodvor или +7 978 123-45-67"
            description="@chaika.team подставим автоматически"
            autoCapitalize="none"
            spellCheck={false}
            required
            autoComplete="username"
          />
          <PasswordInput
            label="Пароль"
            value={password}
            onChange={(e) => setPassword(e.currentTarget.value)}
            required
            autoComplete="current-password"
          />
          <Button type="submit" fullWidth loading={busy} size="md">
            Войти в рабочее пространство
          </Button>
          <Button
            component={Link}
            to="/forgot-password"
            variant="subtle"
            fullWidth
          >
            Забыли пароль?
          </Button>
          <p className="login-note">
            Доступ к ресторанам назначает владелец системы.
          </p>
        </form>
      </div>
    </main>
  );
}
export type TenantDashboardOptions = {
  companyName: string;
  companyId: string;
  fullDashboard?: boolean;
  featureReadiness?: FeatureReadiness;
  preserveHistoryReads?: boolean;
  ownerSetupAvailable?: boolean;
  setupOnly?: boolean;
  runtimePending?: boolean;
  logout: () => Promise<void>;
  error?: string;
};
export default function App({ tenant }: { tenant?: TenantDashboardOptions }) {
  const location = useLocation();
  if (!tenant && location.pathname === "/forgot-password")
    return <ForgotPassword />;
  if (!tenant && location.pathname === "/reset-password")
    return <ResetPassword />;
  return <WorkspaceApp tenant={tenant} />;
}

function SessionDataCache({ children }: PropsWithChildren) {
  const id = useId();
  return <DataCacheScope.Provider value={id}>{children}</DataCacheScope.Provider>;
}

function WorkspaceApp({ tenant }: { tenant?: TenantDashboardOptions }) {
  const [meta, setMeta] = useState<Meta | null>(null),
    [checking, setChecking] = useState(true),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0),
    [passwordRequired, setPasswordRequired] = useState(false);
  const passwordRequiredRef = useRef(false);
  const requestEpoch = useRef(0);
  const currentUserId = useRef<string | null>(null);
  currentUserId.current = meta?.user.id ?? null;
  const [departmentSelection, setDepartmentSelection] = useState<{
    ids: string[];
    overview?: { syncOnly: boolean; includeArchived: boolean };
  }>({ ids: [] });
  function setDepartments(ids: string[]) {
    setDepartmentSelection({ ids });
  }
  const location = useLocation();
  const navigate = useNavigate();
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const initialPeriod = location.pathname.startsWith("/inventories") ? null : parsePeriodFromSearch(location.search);
  const [start, setStart] = useState(initialPeriod?.start ?? ""),
    [end, setEnd] = useState(initialPeriod?.end ?? ""),
    [mobile, setMobile] = useState(false),
    [mobileFiltersOpen, setMobileFiltersOpen] = useState(false),
    [collapsePreference, setSidebarCollapsed] = useState(readSidebarCollapsed),
    [sidebarQuery, setSidebarQuery] = useState(""),
    [collapsedGroups, setCollapsedGroups] = useState(readCollapsedNavGroups),
    [glassStyle, setGlassStyle] = useState(readGlassStyle),
    [paletteOpen, setPaletteOpen] = useState(false);
  const [includeArchived, setIncludeArchived] = useState(false);
  const sidebarCollapsed = useMediaQuery("(min-width: 961px)", false, {
    getInitialValueInEffect: false,
  }) && collapsePreference;
  const compactFilters = useMediaQuery("(max-width: 720px)", false, {
    getInitialValueInEffect: false,
  });
  const overviewWorkspace = location.pathname === "/";
  const salesWorkspace = location.pathname === "/sales" || location.pathname === "/sales/";
  const menuWorkspace = /^\/menu-engineering\/?$/.test(location.pathname);

  const reportWorkspace = overviewWorkspace || salesWorkspace || menuWorkspace;
  const archiveScope = reportWorkspace || location.pathname === "/indicators";
  const scope = venueScope(
    meta?.departments ?? [],
    overviewWorkspace && departmentSelection.overview
      ? []
      : departmentSelection.ids,
    !archiveScope || includeArchived,
  );
  const salesDefault =
    (overviewWorkspace || salesWorkspace) && meta
      ? salesDefaultDepartments(
          { ...meta, departments: scope.venues },
          start,
          end,
        )
      : null;
  const automaticSalesDepartments =
    !scope.selected.length ? salesDefault : null;
  const effectiveDepartments = automaticSalesDepartments ?? scope.selected;
  useEffect(() => {
    if (archiveScope && !(overviewWorkspace && departmentSelection.overview)) {
      setDepartmentSelection((selection) => {
        const next = venueScope(
          meta?.departments ?? [],
          selection.ids,
          includeArchived,
        ).selected;
        return next.length === selection.ids.length
          ? selection
          : { ...selection, ids: next };
      });
    }
  }, [
    archiveScope,
    overviewWorkspace,
    departmentSelection.overview,
    includeArchived,
    meta?.departments,
  ]);
  useEffect(() => {
    let live = true;
    const requirementVersion = getPasswordRequirementVersion();
    const epoch = requestEpoch.current;
    const controller = new AbortController();
    setChecking(true);
    api<Meta>("/me", { signal: controller.signal })
      .then((x) => {
        if (live && epoch === requestEpoch.current) {
          if (requirementVersion !== getPasswordRequirementVersion()) {
            setRevision((value) => value + 1);
            return;
          }
          if (x.user.password_change_required) {
            if (!passwordRequiredRef.current) announcePasswordRequired();
            passwordRequiredRef.current = true;
            setPasswordRequired(true);
            setMeta(null);
            setDepartments([]);
            return;
          }
          passwordRequiredRef.current = false;
          clearPasswordRequirement();
          setPasswordRequired(false);
          setMeta(x);
          const date =
            (x.live_sales_enabled ? x.today : x.sales_dates[0]) ??
            new Date().toISOString().slice(0, 10);
          setStart((v) => v || date);
          setEnd((v) => v || date);
          setError("");
        }
      })
      .catch((e) => {
        if (live && epoch === requestEpoch.current) {
          if (requirementVersion !== getPasswordRequirementVersion()) {
            setRevision((value) => value + 1);
            return;
          }
          setMeta(null);
          if (e.status !== 401) setError(e.message);
        }
      })
      .finally(() => {
        if (
          live &&
          epoch === requestEpoch.current &&
          requirementVersion === getPasswordRequirementVersion()
        )
          setChecking(false);
      });
    return () => {
      live = false;
      controller.abort();
    };
  }, [revision]);
  useEffect(() => {
    const lost = () => {
      requestEpoch.current += 1;
      clearDataCache();
      passwordRequiredRef.current = false;
      clearPasswordRequirement();
      setPasswordRequired(false);
      setMeta(null);
      setDepartments([]);
      setChecking(false);
    };
    const required = () => {
      requestEpoch.current += 1;
      clearDataCache();
      passwordRequiredRef.current = true;
      setPasswordRequired(true);
      setMeta(null);
      setDepartments([]);
      setRevision((value) => value + 1);
    };
    const updated = () => setRevision((value) => value + 1);
    window.addEventListener("session-lost", lost);
    window.addEventListener("password-required", required);
    window.addEventListener("password-updated", updated);
    return () => {
      window.removeEventListener("session-lost", lost);
      window.removeEventListener("password-required", required);
      window.removeEventListener("password-updated", updated);
    };
  }, []);
  useEffect(() => {
    if ((tenant && !tenant.fullDashboard) || !meta?.user.id) return;
    // Primary /me already validated the session. Full tenants retain their own renewal flow.
    return startSessionRenewal(!!tenant);
  }, [meta?.user.id, tenant?.fullDashboard]);
  useEffect(() => {
    if ((tenant && !tenant.fullDashboard) || !meta?.user.id || passwordRequired)
      return;
    const accountId = meta.user.id;
    let live = true;
    let lastCheck = Date.now();
    const pending = new Set<AbortController>();
    const check = () => {
      if (
        document.visibilityState !== "visible" ||
        Date.now() - lastCheck < 30_000
      )
        return;
      lastCheck = Date.now();
      const controller = new AbortController();
      const epoch = requestEpoch.current;
      const requirementVersion = getPasswordRequirementVersion();
      pending.add(controller);
      void checkForegroundPasswordRequirement(
        (signal) => api<Meta>("/me", { signal }),
        (userId) =>
          live &&
          epoch === requestEpoch.current &&
          requirementVersion === getPasswordRequirementVersion() &&
          currentUserId.current === accountId &&
          userId === accountId,
        controller.signal,
        announcePasswordRequired,
      )
        .catch(() => {
          // The existing session and the next foreground check remain available.
        })
        .finally(() => pending.delete(controller));
    };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      live = false;
      for (const controller of pending) controller.abort();
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [meta?.user.id, passwordRequired]);
  useEffect(() => {
    if (!compactFilters) {
      setMobile(false);
      setMobileFiltersOpen(false);
    }
  }, [compactFilters]);
  useEffect(() => {
    setMobile(false);
    setMobileFiltersOpen(false);
    setSidebarQuery("");
    window.scrollTo(0, 0);
  }, [location.pathname]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
  function toggleSidebarCollapse() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      writeSidebarCollapsed(next);
      return next;
    });
  }
  function toggleColorScheme() {
    const next = colorScheme === "light" ? "dark" : "light";
    setColorScheme(next);
    writeColorScheme(next);
  }
  function toggleGlassStyle() {
    setGlassStyle((prev) => {
      const next = prev === "glass" ? "standard" : "glass";
      writeGlassStyle(next);
      return next;
    });
  }
  function toggleNavGroup(id: NavGroupId) {
    setCollapsedGroups((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      writeCollapsedNavGroups(next);
      return next;
    });
  }
  async function logout() {
    clearDataCache();
    if (tenant) {
      await tenant.logout();
      return;
    }
    requestEpoch.current += 1;
    try {
      await api("/auth/logout", { method: "POST" });
    } catch (e) {
      setError((e as Error).message);
    }
    passwordRequiredRef.current = false;
    clearPasswordRequirement();
    setPasswordRequired(false);
    setMeta(null);
    setDepartments([]);
    setChecking(false);
  }
  async function verifyPasswordChange() {
    const version = getPasswordRequirementVersion();
    const epoch = requestEpoch.current;
    const updated = await api<Meta>("/me");
    if (
      epoch !== requestEpoch.current ||
      version !== getPasswordRequirementVersion() ||
      updated.user.password_change_required
    )
      throw new Error("Смена пароля ещё не подтверждена. Повторите проверку.");
    passwordRequiredRef.current = false;
    clearPasswordRequirement();
    setPasswordRequired(false);
    setMeta(updated);
    setError("");
  }
  if (passwordRequired)
    return (
      <main className="password-gate">
        <div className="password-gate-card">
          <Brand />
          <h1>Задайте новый пароль</h1>
          <p>Смените временный пароль, чтобы продолжить работу.</p>
          <Suspense fallback={<Loader />}>
            <PasswordForm required onSuccess={verifyPasswordChange} />
          </Suspense>
          <Button component={Link} to="/forgot-password" variant="subtle">
            Не помню текущий пароль
          </Button>
          <Button variant="subtle" onClick={() => void logout()}>
            Выйти
          </Button>
        </div>
      </main>
    );
  if (checking)
    return (
      <div className="center-screen">
        <Loader />
        <span>Открываем рабочее пространство…</span>
      </div>
    );
  if (!meta && tenant)
    return (
      <Alert color="red">
        {error || "Не удалось открыть данные компании"}
        <Support supportClient={getDashboardRuntime()?.support} />
        <Button onClick={() => setRevision((x) => x + 1)}>Повторить</Button>
        <Button onClick={() => void logout()}>Выйти</Button>
      </Alert>
    );
  if (!meta)
    return (
      <>
        {error && (
          <Alert color="red">
            {error}
            <Button
              size="xs"
              variant="subtle"
              onClick={() => setRevision((x) => x + 1)}
            >
              Повторить
            </Button>
          </Alert>
        )}
        <Login onLogin={() => setRevision((x) => x + 1)} />
      </>
    );
  const featureReadiness =
    tenant && !tenant.preserveHistoryReads
      ? (meta.feature_readiness ?? tenant.featureReadiness)
      : undefined;
  const warehousePrices =
    location.pathname === "/purchase-prices" &&
    purchasePriceFilters(
      new URLSearchParams(location.search),
      !tenant && meta.warehouse_purchases_enabled === true,
    ).kind === "warehouse";
  const networkPrices = location.pathname === "/purchase-prices" && !warehousePrices;
  const financeAccess = meta.profit_loss_access;
  const showFinance = hasProfitLossAccess(financeAccess, Boolean(tenant))
    && !meta.warehouse_capabilities?.unsupported_sections.includes("profit-loss");
  const assigned =
    meta.sections ??
    (meta.user.role === "deposits"
      ? ["deposits"]
      : sections.map((s) => s.path.slice(1) || "overview"));
  const allowed = (
    tenant ? tenantSections(assigned, tenant.fullDashboard === true) : assigned
  ).filter(
    (section) =>
      (section !== "profit-loss" || showFinance) &&
      !meta.warehouse_capabilities?.unsupported_sections.includes(section) &&
      tenantSectionReady(featureReadiness, section),
  );
  if (showFinance && !allowed.includes("profit-loss")) allowed.push("profit-loss");
  const reports = reportAccess(Boolean(tenant), meta, allowed);
  const shiftNowAllowed = canViewShiftNow(Boolean(tenant), meta.shift_now_enabled, allowed);
  const canManageIntegrations = companyIntegrationsAllowed(
    Boolean(tenant),
    meta.can_manage_integrations,
  );
  const canManageCatalog =
    showFinance && (financeAccess === "accountant" || financeAccess === "owner");
  const managementAvailable =
    canManageCatalog ||
    canManageIntegrations ||
    tenant?.ownerSetupAvailable ||
    (meta.can_manage && tenantSectionReady(featureReadiness, "management"));
  const inventoryAllowed = !tenant && meta.user.role === "owner" &&
    meta.warehouse_scope?.mode !== "selected" &&
    ["balances", "purchase-prices", "invoices", "writeoffs", "sales", "charts"].every((key) => allowed.includes(key));
  const availableSections = sections.filter((s) =>
    tenant?.setupOnly
      ? s.path === "/management" &&
        (tenant.ownerSetupAvailable || meta.can_manage || canManageIntegrations)
      : s.path === "/inventories" ? inventoryAllowed
      : s.path === "/menu-engineering"
        ? reports.menuEngineering
        : s.path === "/shift-now"
          ? shiftNowAllowed
          : s.path === "/management"
            ? managementAvailable
            : allowed.includes(s.path.slice(1) || "overview"),
  );
  const currentSection =
    location.pathname === "/" ? "overview" : location.pathname.split("/")[1];
  const currentAllowed = tenant?.setupOnly
    ? currentSection === "profile" ||
      (currentSection === "management" &&
        (tenant.ownerSetupAvailable ||
          meta.can_manage ||
          canManageIntegrations))
    : currentSection === "profile"
      ? (!tenant || tenant.fullDashboard === true) &&
        tenantSectionReady(featureReadiness, "profile")
      : currentSection === "inventories" ? inventoryAllowed
      : currentSection === "menu-engineering"
        ? reports.menuEngineering
        : currentSection === "shift-now"
          ? shiftNowAllowed
          : currentSection === "management"
            ? managementAvailable
            : allowed.includes(currentSection);
  if (!currentAllowed && availableSections.length)
    return <Navigate to={availableSections[0].path} replace />;
  const canAssistant =
    (!tenant || tenant.fullDashboard === true) &&
    (reports.purchaseAssistant || reports.analyticsAssistant) &&
    !tenant?.preserveHistoryReads &&
    tenantFeatureAllowed(featureReadiness, "assistant.chat", "read") &&
    tenantFeatureAllowed(featureReadiness, "assistant.chat", "write") &&
    !["deposits", "management", "profile"].includes(currentSection) &&
    (currentSection !== "profit-loss" || (!tenant && meta.profit_loss_access === "owner"));
  const ContentLayout = canAssistant ? AssistantLayout : Fragment;
  const title =
    currentSection === "profile"
      ? "Мой профиль"
      : (sections.find(
          (s) => s.path !== "/" && location.pathname.startsWith(s.path),
        )?.title ?? "Обзор");
  const commercialWorkspace =
    ["/invoices", "/outgoing"].includes(location.pathname) &&
    new URLSearchParams(location.search).get("view") !== "analytics";
  const datesEnabled = salesWorkspace || menuWorkspace || [
    "/",
    "/cash-shifts",
    "/invoices",
    "/outgoing",
    "/transfers",
    "/writeoffs",
    "/events",
  ].includes(location.pathname);
  const periodAnchor =
    (meta.live_sales_enabled ? meta.today : meta.sales_dates[0]) ??
    meta.today ??
    new Date().toISOString().slice(0, 10);
  function syncPeriodUrl(nextStart: string, nextEnd: string) {
    if (
      !datesEnabled ||
      !isValidIsoDate(nextStart) ||
      !isValidIsoDate(nextEnd) ||
      nextStart > nextEnd
    )
      return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("start") === nextStart && params.get("end") === nextEnd)
      return;
    params.set("start", nextStart);
    params.set("end", nextEnd);
    const nextQuery = params.toString();
    window.history.replaceState(
      window.history.state,
      "",
      `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}${window.location.hash}`,
    );
  }
  function applyPeriod(nextStart: string, nextEnd: string) {
    setStart(nextStart);
    setEnd(nextEnd);
    syncPeriodUrl(nextStart, nextEnd);
  }
  function applyPreset(preset: PeriodPreset) {
    const next = buildPeriodPreset(preset, periodAnchor);
    if (next) applyPeriod(next.start, next.end);
  }
  const maxPeriodDate = meta.today;
  function applyStep(direction: -1 | 1) {
    const next = shiftPeriod(start, end, direction, maxPeriodDate);
    if (next) applyPeriod(next.start, next.end);
  }
  const navGroups = groupSections(availableSections);
  const paletteSections = navGroups.flatMap((group) =>
    group.items.map((item) => ({
      path: item.path,
      title: item.title,
      group: group.label,
    })),
  );
  const archivesHidden = scope.venues.length < meta.departments.length;
  const noActiveVenues = (
    <Alert>
      Нет активных заведений. Включите «Показать архивные», чтобы открыть историю.
    </Alert>
  );
  const query = (dates = false) => {
    const p = new URLSearchParams();
    const queryDepartments =
      overviewWorkspace || (salesWorkspace && archivesHidden)
        ? drilldownDepartments(scope.venues, effectiveDepartments)
        : effectiveDepartments;
    const largeReportScope = reportWorkspace && queryDepartments.length > 100;
    const inherited = salesWorkspace ? departmentSelection.overview : undefined;
    const selection = new Set(queryDepartments);
    const hasAllActive =
      largeReportScope &&
      meta.departments.every((venue) => selection.has(venue.id) === !venue.archived);
    if (largeReportScope && (automaticSalesDepartments || inherited?.syncOnly)) {
      p.set("sync_only", "true");
      if (archivesHidden || (inherited && !inherited.includeArchived)) {
        p.set("include_archived", "false");
      }
    } else if (hasAllActive && queryDepartments.length < meta.departments.length) {
      p.set("include_archived", "false");
    } else if (!largeReportScope || queryDepartments.length !== meta.departments.length) {
      for (const id of queryDepartments) p.append("department_id", id);
    }
    if ((overviewWorkspace || menuWorkspace) && !p.has("include_archived"))
      p.set("include_archived", String(includeArchived));
    if (dates) {
      p.set("start", start);
      p.set("end", end);
    }
    return p.toString();
  };
  return (
    <SessionDataCache key={JSON.stringify([
      tenant?.companyId, meta.user.id, meta.user.role, meta.user.all_departments,
      meta.sections, meta.departments.map((item) => item.id),
      meta.warehouse_scope, meta.profit_loss_access, meta.can_manage,
    ])}>
    <WorkspaceContext.Provider
      value={{
        meta: archiveScope ? { ...meta, departments: scope.venues } : meta,
        reports,
        allowedSections: allowed,
        departments: effectiveDepartments,
        includeArchived,
        setIncludeArchived,
        hasArchivedDepartments: meta.departments.some(
          (venue) => venue.archived,
        ),
        preserveDepartmentScope: (forHistoricalPoint = false) => {
          if (
            !scope.selected.length &&
            ((forHistoricalPoint && automaticSalesDepartments) ||
              archivesHidden)
          ) {
            setDepartmentSelection({
              ids: automaticSalesDepartments ?? scope.venues.map((venue) => venue.id),
              overview: { syncOnly: automaticSalesDepartments !== null, includeArchived },
            });
          } else if (!scope.selected.length && departmentSelection.overview) {
            setDepartments([]);
          }
        },
        setDepartment: (id) =>
          setDepartments(
            venueScope(scope.venues, id ? [id] : [], true).selected,
          ),
        setDepartments: (ids) =>
          setDepartments(venueScope(scope.venues, ids, true).selected),
        start,
        end,
        query,
        setPeriod: (from, to) => applyPeriod(from, to),
      }}
    >
      <DocumentDataProvider
        key={tenant ? `${tenant.companyId}:${meta.user.id}` : meta.user.id}
      >
        <AssistantProvider
          key={tenant ? `${tenant.companyId}:${meta.user.id}` : meta.user.id}
        >
          <div
            className={
              "app-shell" +
              (glassStyle === "glass" ? " ui-glass" : "") +
              (tenant ? " tenant-dashboard" : "") +
              (sidebarCollapsed ? " sidebar-collapsed" : "") +
              (location.pathname === "/" ? " is-overview" : "") +
              (location.pathname === "/indicators" ? " is-indicators" : "")
            }
          >
            {mobile && (
              <button
                className="sidebar-overlay"
                aria-label="Закрыть меню"
                onClick={() => setMobile(false)}
              />
            )}
            <aside className={"sidebar " + (mobile ? "is-open" : "")}>
              <div className="sidebar-head">
                <Link to="/" className="brand-link">
                  {tenant ? (
                    <div className="tenant-company-name">
                      {tenant.companyName}
                    </div>
                  ) : (
                    <Brand />
                  )}
                </Link>
                <button
                  type="button"
                  className="sidebar-collapse-btn"
                  onClick={toggleSidebarCollapse}
                  title={sidebarCollapsed ? "Развернуть меню" : "Свернуть меню"}
                  aria-label={
                    sidebarCollapsed ? "Развернуть меню" : "Свернуть меню"
                  }
                >
                  {sidebarCollapsed ? (
                    <IconLayoutSidebarLeftExpand size={17} />
                  ) : (
                    <IconLayoutSidebarLeftCollapse size={17} />
                  )}
                </button>
                <button
                  type="button"
                  className="sidebar-close-btn"
                  onClick={() => setMobile(false)}
                  aria-label="Закрыть меню"
                >
                  <IconX size={18} />
                </button>
              </div>
              <div className="workspace-label">
                <IconBuildingStore size={16} />{" "}
                <span>{tenant ? "Рестораны" : "Рестораны Chaika"}</span>
              </div>
              <div className="sidebar-search">
                <input
                  type="search"
                  aria-label="Поиск по разделам меню"
                  placeholder="Поиск раздела…"
                  value={sidebarQuery}
                  onChange={(e) => setSidebarQuery(e.currentTarget.value)}
                />
              </div>
              <nav>
                {navGroups.map((group) => {
                  const normalizedQuery = sidebarQuery.trim().toLocaleLowerCase("ru");
                  const items = normalizedQuery
                    ? group.items.filter((item) =>
                        item.title.toLocaleLowerCase("ru").includes(normalizedQuery),
                      )
                    : group.items;
                  if (!items.length) return null;
                  const containsActive = items.some((item) =>
                    item.path === "/"
                      ? location.pathname === "/"
                      : location.pathname.startsWith(item.path),
                  );
                  const isCollapsed =
                    !normalizedQuery &&
                    !sidebarCollapsed &&
                    !containsActive &&
                    Boolean(collapsedGroups[group.id]);
                  return (
                    <div key={group.id} className="nav-group">
                      <button
                        type="button"
                        className="nav-group-toggle"
                        aria-expanded={!isCollapsed}
                        onClick={() => toggleNavGroup(group.id)}
                      >
                        <span>
                          {group.label} ({items.length})
                        </span>
                        <IconChevronDown
                          size={12}
                          style={{
                            transform: isCollapsed ? "rotate(-90deg)" : undefined,
                            transition: "transform 140ms ease",
                          }}
                        />
                      </button>
                      {!isCollapsed &&
                        items.map((s) => (
                          <NavLink
                            key={s.path}
                            to={s.path}
                            end={s.path === "/"}
                            title={sidebarCollapsed ? s.title : undefined}
                            onMouseEnter={() => prefetchRoute(s.path)}
                            onFocus={() => prefetchRoute(s.path)}
                            className={({ isActive }) =>
                              isActive ? "active" : ""
                            }
                          >
                            <s.icon size={18} stroke={1.6} />
                            <span>{s.title}</span>
                            {s.path === "/" && (
                              <IconChevronRight size={13} className="nav-arrow" />
                            )}
                          </NavLink>
                        ))}
                    </div>
                  );
                })}
              </nav>
              <div className="sidebar-footer">
                {(!tenant || tenant.fullDashboard === true) && (
                  <NavLink
                    to="/profile"
                    className="profile-nav-link"
                    title={sidebarCollapsed ? "Мой профиль" : undefined}
                    onMouseEnter={() => prefetchRoute("/profile")}
                    onFocus={() => prefetchRoute("/profile")}
                  >
                    <IconUserCircle size={18} stroke={1.6} />
                    <span>Мой профиль</span>
                  </NavLink>
                )}
                <div className="connection">
                  <i /> {tenant ? "Данные из iiko" : "Данные из Supabase"}
                </div>
                <div className="user-card">
                  <Link
                    to={tenant && !tenant.fullDashboard ? "/" : "/profile"}
                    className="user-card-profile"
                    aria-label={
                      tenant && !tenant.fullDashboard
                        ? "Открыть обзор"
                        : "Открыть мой профиль"
                    }
                  >
                    <Avatar color="cyan" radius="md">
                      {meta.user.display_name[0]}
                    </Avatar>
                    <span>
                      <strong>{meta.user.display_name}</strong>
                      <small>
                        {meta.user.role === "company_admin"
                          ? "Администратор компании"
                          : meta.user.role === "owner"
                            ? "Владелец"
                            : meta.user.role === "manager"
                              ? "Менеджер"
                              : meta.user.role === "deposits"
                                ? "Депозиты"
                                : "Пользователь"}
                      </small>
                    </span>
                  </Link>
                  <button onClick={logout} title="Выйти" aria-label="Выйти">
                    <IconLogout size={18} />
                  </button>
                </div>
              </div>
            </aside>
            <div className="main-area">
              <header className={warehousePrices ? "topbar warehouse-prices-header" : "topbar"}>
                <button
                  className="mobile-menu"
                  onClick={() => setMobile(true)}
                  aria-label="Открыть меню"
                >
                  <IconMenu2 />
                </button>
                <div className="breadcrumb">
                  <span className="breadcrumb-prefix">
                    Рабочее пространство <IconChevronRight size={14} />
                  </span>
                  <strong>{title}</strong>
                </div>
                <div className="topbar-actions">
                  <button
                    type="button"
                    className="topbar-search-btn"
                    onClick={() => setPaletteOpen(true)}
                    title="Быстрый переход (Ctrl+K)"
                    aria-label="Быстрый переход по разделам и ресторанам"
                  >
                    <IconSearch size={15} />
                    <span>Поиск…</span>
                    <kbd>Ctrl+K</kbd>
                  </button>
                  <button
                    type="button"
                    className={
                      "topbar-glass-btn" +
                      (glassStyle === "glass" ? " is-active" : "")
                    }
                    onClick={toggleGlassStyle}
                    title={
                      glassStyle === "glass"
                        ? "Переключить на стандартный стиль"
                        : "Включить эффект жидкого стекла"
                    }
                    aria-label={
                      glassStyle === "glass"
                        ? "Переключить на стандартный стиль"
                        : "Включить эффект жидкого стекла"
                    }
                    aria-pressed={glassStyle === "glass"}
                  >
                    <IconSparkles size={15} />
                    <span>Стекло</span>
                  </button>
                  <button
                    type="button"
                    className="topbar-theme-btn"
                    onClick={toggleColorScheme}
                    title={
                      colorScheme === "light" ? "Тёмная тема" : "Светлая тема"
                    }
                    aria-label={
                      colorScheme === "light"
                        ? "Включить тёмную тему"
                        : "Включить светлую тему"
                    }
                  >
                    {colorScheme === "light" ? (
                      <IconMoon size={16} />
                    ) : (
                      <IconSun size={16} />
                    )}
                  </button>
                  <Support
                    key={
                      tenant
                        ? `${tenant.companyId}:${meta.user.id}`
                        : meta.user.id
                    }
                  />
                  {canAssistant && (!overviewWorkspace || compactFilters) && <AssistantToggle />}
                </div>
              </header>
              {currentAllowed &&
                location.pathname !== KITCHEN_HEATMAP_PATH &&
                location.pathname !== "/shift-now" && currentSection !== "inventories" &&
                (tenant || currentSection !== "charts") &&
                !commercialWorkspace &&
                !(
                  meta.documents_enabled &&
                  ["transfers", "writeoffs"].includes(currentSection) &&
                  (location.pathname.includes("/documents/") ||
                    new URLSearchParams(location.search).get("view") !==
                      "analytics")
                ) &&
                !["deposits", "management", "profile", "profit-loss"].includes(
                  currentSection,
                ) && (
                  <>
                    <div className="mobile-filter-capsule">
                      <button
                        type="button"
                        className="mobile-filter-pill mobile-filter-pill-venue"
                        aria-expanded={mobileFiltersOpen}
                        onClick={() => setMobileFiltersOpen(true)}
                      >
                        <IconBuildingStore size={14} />
                        <span>
                          {networkPrices
                            ? "Вся сеть · закупки"
                            : restaurantSelectionLabel(scope.venues, scope.selected, salesDefault)}
                        </span>
                        <IconChevronDown size={13} />
                      </button>
                      {location.pathname !== "/purchase-prices" && (
                        <button
                          type="button"
                          className="mobile-filter-pill"
                          aria-expanded={mobileFiltersOpen}
                          onClick={() => setMobileFiltersOpen(true)}
                        >
                          <IconCalendar size={14} />
                          <span>
                            {start && end
                              ? start === end
                                ? start.slice(5).split("-").reverse().join(".")
                                : `${start.slice(5).split("-").reverse().join(".")}–${end.slice(5).split("-").reverse().join(".")}`
                              : "Период"}
                          </span>
                          <IconChevronDown size={13} />
                        </button>
                      )}
                    </div>
                    {mobileFiltersOpen && (
                      <button
                        type="button"
                        className="mobile-filter-backdrop"
                        aria-label="Закрыть фильтры"
                        onClick={() => setMobileFiltersOpen(false)}
                      />
                    )}
                    <div
                      className={
                        "filterbar" +
                        (mobileFiltersOpen ? " is-mobile-open" : "")
                      }
                    >
                      <div className="mobile-filter-sheet-head">
                        <strong>{location.pathname === "/purchase-prices" ? "Закупочные цены" : "Фильтры и период"}</strong>
                        <button
                          type="button"
                          className="mobile-filter-sheet-done"
                          onClick={() => setMobileFiltersOpen(false)}
                        >
                          Готово
                        </button>
                      </div>
                      {location.pathname === "/" && (
                        <button
                          className="mobile-menu overview-menu"
                          onClick={() => setMobile(true)}
                          aria-label="Открыть меню"
                        >
                          <IconMenu2 />
                        </button>
                      )}
                    {networkPrices ? (
                      <span className="muted">
                        Закупочные цены по сети · все доступные заведения
                      </span>
                    ) : (
                      <RestaurantPicker
                        restaurants={scope.venues}
                        value={automaticSalesDepartments ? [] : scope.selected}
                        defaultDepartments={salesDefault}
                        onChange={setDepartments}
                      />
                    )}
                    {reportWorkspace &&
                      meta.departments.some((venue) => venue.archived) && (
                        <Checkbox
                          label="Показать архивные"
                          checked={includeArchived}
                          onChange={(event) => {
                            setIncludeArchived(event.currentTarget.checked);
                            if (departmentSelection.overview) setDepartments([]);
                          }}
                        />
                      )}
                    {location.pathname !== "/purchase-prices" && (
                      <>
                        <div className="date-filter">
                          <label htmlFor="date-start">Период</label>
                          {datesEnabled && (
                            <button
                              type="button"
                              className="period-step-btn"
                              onClick={() => applyStep(-1)}
                              title="Предыдущий период"
                              aria-label="Предыдущий период"
                            >
                              <IconChevronLeft size={14} />
                            </button>
                          )}
                          <input
                            id="date-start"
                            aria-label="Начало периода"
                            type="date"
                            disabled={!datesEnabled}
                            value={start}
                            onChange={(e) =>
                              applyPeriod(e.currentTarget.value, end)
                            }
                            onInput={(e) =>
                              applyPeriod(e.currentTarget.value, end)
                            }
                          />
                          <span>—</span>
                          <input
                            aria-label="Конец периода"
                            type="date"
                            disabled={!datesEnabled}
                            min={start}
                            value={end}
                            onChange={(e) =>
                              applyPeriod(start, e.currentTarget.value)
                            }
                            onInput={(e) =>
                              applyPeriod(start, e.currentTarget.value)
                            }
                          />
                          {datesEnabled && (
                            <button
                              type="button"
                              className="period-step-btn"
                              disabled={Boolean(meta.today && end >= meta.today)}
                              onClick={() => applyStep(1)}
                              title="Следующий период"
                              aria-label="Следующий период"
                            >
                              <IconChevronRight size={14} />
                            </button>
                          )}
                        </div>
                        {datesEnabled && (
                          <div className="period-presets" role="group" aria-label="Быстрые периоды">
                            <button
                              type="button"
                              className="period-preset-btn"
                              onClick={() => applyPreset("yesterday")}
                            >
                              Вчера
                            </button>
                            <button
                              type="button"
                              className="period-preset-btn"
                              onClick={() => applyPreset("last7")}
                            >
                              7 дней
                            </button>
                            <button
                              type="button"
                              className="period-preset-btn"
                              onClick={() => applyPreset("thisMonth")}
                            >
                              Месяц
                            </button>
                            <button
                              type="button"
                              className="period-preset-btn"
                              onClick={() => applyPreset("prevMonth")}
                            >
                              Прошлый
                            </button>
                            {meta.sales_dates.length > 0 && (
                              <button
                                type="button"
                                className="period-preset-btn"
                                onClick={() => {
                                  const d = meta.sales_dates[0];
                                  if (d) applyPeriod(d, d);
                                }}
                              >
                                Последний день OLAP
                              </button>
                            )}
                            {meta.live_sales_enabled &&
                              (location.pathname === "/" ||
                                salesWorkspace) && (
                                <button
                                  type="button"
                                  className="period-preset-btn"
                                  onClick={() => {
                                    if (meta.today)
                                      applyPeriod(meta.today, meta.today);
                                  }}
                                >
                                  Сегодня · iiko
                                </button>
                              )}
                          </div>
                        )}
                      </>
                    )}
                    {overviewWorkspace && (
                      <div className="overview-toolbar">
                        <div id="overview-toolbar" />
                        {canAssistant && !compactFilters && <AssistantToggle />}
                      </div>
                    )}
                    </div>
                  </>
                )}
              <ContentLayout>
                <main className="content">
                  {tenant?.error && (
                    <Alert color="red" role="alert" mb="md">
                      {tenant.error}
                    </Alert>
                  )}
                  {tenant &&
                    !tenant.setupOnly &&
                    [
                      "invoices",
                      "outgoing",
                      "transfers",
                      "writeoffs",
                      "employees",
                      "deposits",
                      "management",
                    ].includes(currentSection) &&
                    !(
                      currentSection === "management" &&
                      (tenant.ownerSetupAvailable || canManageIntegrations)
                    ) &&
                    (tenant.preserveHistoryReads ||
                      !tenantSectionWriteReady(
                        featureReadiness,
                        currentSection,
                      )) && (
                      <Alert mb="md">
                        Раздел доступен для просмотра. Для изменений нужно
                        завершить настройку.
                      </Alert>
                    )}
                  {!availableSections.length && currentSection !== "profile" ? (
                    <Alert>
                      {tenant?.runtimePending
                        ? "Компания ещё запускается. Рабочие разделы появятся после завершения первоначальной настройки."
                        : tenant &&
                            assigned.some(
                              (section) =>
                                !meta.warehouse_capabilities?.unsupported_sections.includes(
                                  section,
                                ) &&
                                !tenantSectionReady(featureReadiness, section),
                            )
                          ? "Рабочие разделы появятся после завершения проверки их готовности."
                          : "Доступ к разделам пока не назначен. Обратитесь к администратору."}
                    </Alert>
                  ) : (
                    <ErrorBoundary key={location.pathname} scope="section">
                      <Suspense fallback={<Loader />}>
                        <Routes>
                        <Route
                          path="/profile"
                          element={
                            <ProfilePage
                              key={
                                tenant
                                  ? `${tenant.companyId}:${meta.user.id}`
                                  : meta.user.id
                              }
                              user={meta.user}
                            />
                          }
                        />
                        <Route
                          path="/"
                          element={
                            scope.empty ? (
                              noActiveVenues
                            ) : automaticSalesDepartments?.length === 0 ? (
                              <p className="section-note">
                                Нет заведений с включённой синхронизацией. Для
                                сохранённых продаж выберите прошедший период.
                              </p>
                            ) : (
                              <Overview
                                key={`${includeArchived}:${scope.venues.map((venue) => venue.id).join(",")}:${effectiveDepartments.join(",")}`}
                                tenant={Boolean(tenant)}
                              />
                            )
                          }
                        />
                        <Route
                          path="/management"
                          element={
                            canManageCatalog && !meta.can_manage ? (
                              <ExpenseCatalog standalone />
                            ) : (
                            <ManagementPage
                              primary={!tenant && meta.user.role === "owner"}
                              expenseCatalogEnabled={canManageCatalog}
                              plansEnabled={reports.managePlans}
                              anomalyAlertsEnabled={reports.manageAlerts}
                              documentsEnabled={meta.documents_enabled}
                              purchaseDigestEnabled={
                                !tenant && meta.can_manage === true && meta.purchase_digest_enabled === true
                              }
                              lowMarkupReportsEnabled={
                                !tenant && meta.can_manage === true && meta.low_markup_reports_enabled === true
                              }
                              integrationsEnabled={canManageIntegrations}
                              timewebEnabled={
                                !tenant && meta.can_manage === true &&
                                meta.user.role === "owner" && meta.can_manage_timeweb === true
                              }
                              integrationsOnly={
                                canManageIntegrations &&
                                !meta.can_manage &&
                                !tenant?.ownerSetupAvailable
                              }
                              setupOnly={
                                tenant?.setupOnly ||
                                (Boolean(tenant) &&
                                  (!meta.can_manage ||
                                    !tenantFeatureAllowed(
                                      featureReadiness,
                                      "management.users",
                                      "read",
                                    )))
                              }
                              onChange={() => {
                                api<Meta>("/me")
                                  .then(setMeta)
                                  .catch((e) => setError(e.message));
                              }}
                            />
                            )
                          }
                        />
                        <Route
                          path="/sales"
                          element={
                            scope.empty && archivesHidden ? noActiveVenues : (
                              <SalesPage
                                key={query(true)}
                                emptyLiveScope={automaticSalesDepartments?.length === 0}
                              />
                            )
                          }
                        />
                        <Route
                          path="/menu-engineering"
                          element={scope.empty ? noActiveVenues : <MenuEngineeringPage key={query(true)} />}
                        />
                        <Route path="/shift-now" element={<ShiftNowPage />} />
                        <Route
                          path={KITCHEN_HEATMAP_PATH}
                          element={
                            currentAllowed && meta.kitchen_heatmap_enabled === true
                              ? <KitchenHeatmapPage />
                              : <Navigate to="/sales" replace />
                          }
                        />
                        <Route
                          path="/deposits"
                          element={
                            <DepositsPage
                              key={
                                tenant
                                  ? `${tenant.companyId}:${meta.user.id}`
                                  : meta.user.id
                              }
                            />
                          }
                        />
                        <Route
                          path="/profit-loss"
                          element={showFinance && currentAllowed
                            ? <ProfitLoss key={meta.user.id + financeAccess} access={financeAccess} />
                            : <Navigate to="/" replace />}
                        />
                        <Route
                          path="/indicators"
                          element={
                            <Indicators
                              key={
                                tenant
                                  ? `${tenant.companyId}:${meta.user.id}`
                                  : meta.user.id
                              }
                            />
                          }
                        />
                        <Route
                          path="/purchase-prices"
                          element={<PurchasePrices tenant={Boolean(tenant)} />}
                        />
                        <Route path="/inventories" element={
                          inventoryAllowed && <InventoryPage />
                        } />
                        <Route path="/balances" element={<BalancesPage />} />
                        <Route path="/status" element={<StatusPage />} />
                        <Route
                          path="/events/topology"
                          element={<TopologyPage />}
                        />
                        {meta.documents_enabled &&
                          ["transfers", "writeoffs"].map((resource) => (
                            <Route
                              key={resource}
                              path={`/${resource}/*`}
                              element={
                                <DocumentsPage
                                  key={resource}
                                  kind={
                                    resource === "transfers"
                                      ? "waybill"
                                      : "writeoff"
                                  }
                                />
                              }
                            />
                          ))}
                        {sections
                          .filter(
                            (s) =>
                              !(
                                meta.documents_enabled &&
                                ["/transfers", "/writeoffs"].includes(s.path)
                              ) &&
                              ![
                                "/",
                                "/sales",
                                "/menu-engineering",
                                "/shift-now",
                                "/deposits",
                                "/profit-loss",
                                "/management",
                                "/indicators",
                                "/status",
                                "/inventories",
                                "/balances",
                                "/purchase-prices",
                              ].includes(s.path),
                          )
                          .map((s) => (
                            <Route
                              key={s.path}
                              path={s.path}
                              element={
                                s.path === "/charts" && !tenant ? (
                                  <ChartCatalog />
                                ) : s.path === "/invoices" ||
                                s.path === "/outgoing" ? (
                                  <CommercialInvoices
                                    key={s.path}
                                    kind={
                                      s.path === "/invoices"
                                        ? "purchase"
                                        : "sale"
                                    }
                                  />
                                ) : (
                                  <ResourcePage
                                    key={s.path}
                                    resource={s.path.slice(1)}
                                    title={s.title}
                                  />
                                )
                              }
                            />
                          ))}
                        {[
                          "invoices",
                          "outgoing",
                          "transfers",
                          "writeoffs",
                          "products",
                          "charts",
                          "employees",
                          "cash-shifts",
                        ].map((r) => (
                          <Route
                            key={r}
                            path={"/" + r + "/:id"}
                            element={<DetailPage key={r} resource={r} />}
                          />
                        ))}
                        <Route
                          path="*"
                          element={
                            <div className="empty">
                              <h2>Страница не найдена</h2>
                              <Link to="/">Вернуться к обзору</Link>
                            </div>
                          }
                        />
                        </Routes>
                      </Suspense>
                    </ErrorBoundary>
                  )}
                </main>
              </ContentLayout>
              {tenant ? (
                <footer className="page-footer">{tenant.companyName}</footer>
              ) : (
                <footer className="page-footer">
                  Chaika Team <span>Время: Крым, UTC+3 · Суммы в рублях</span>
                </footer>
              )}
            </div>
            <CommandPalette
              opened={paletteOpen}
              onClose={() => setPaletteOpen(false)}
              sections={paletteSections}
              restaurants={scope.venues}
              onNavigate={(path) => navigate(path)}
              onSelectRestaurant={(id) =>
                setDepartments(venueScope(scope.venues, id ? [id] : [], true).selected)
              }
            />
          </div>
        </AssistantProvider>
      </DocumentDataProvider>
    </WorkspaceContext.Provider>
    </SessionDataCache>
  );
}
