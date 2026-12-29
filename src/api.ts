import type { FeatureReadiness } from "./tenantFeatureReadiness";
import { getDashboardRuntime } from "./dashboardRuntime";
import { clearDataCache } from "./dataCache";
import { parseReportDate } from "./reportDate";
import {
  formatDisplayDate,
  formatDisplayTime,
  getDisplayTimeZone,
  setDisplayTimeZone,
} from "./displayTimeZone";
import { downloadXlsx } from "./xlsxExport";
export { downloadXlsx as xlsx };
export { getDisplayTimeZone, setDisplayTimeZone };
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public employeePending = false,
    public detail?: unknown,
  ) {
    super(message);
  }
}
const apiBase = (import.meta.env.VITE_API_BASE_URL?.trim() || "/api").replace(
  /\/+$/,
  "",
);
const sessionChannel =
  typeof BroadcastChannel === "undefined"
    ? null
    : new BroadcastChannel("chaika-auth-session");
let passwordRequirementVersion = 0;
let passwordRequirementActive = false;
function passwordRequired(broadcast: boolean) {
  if (passwordRequirementActive) return;
  passwordRequirementActive = true;
  passwordRequirementVersion += 1;
  window.dispatchEvent(new Event("password-required"));
  if (broadcast) sessionChannel?.postMessage("password-required");
}
export function getPasswordRequirementVersion() {
  return passwordRequirementVersion;
}
export function announcePasswordRequired() {
  passwordRequired(true);
}
export function clearPasswordRequirement() {
  passwordRequirementActive = false;
}
if (sessionChannel)
  sessionChannel.onmessage = (event) => {
    if (getDashboardRuntime()) return;
    if (event.data === "password-required") passwordRequired(false);
    else if (event.data === "password-updated")
      window.dispatchEvent(new Event("password-updated"));
    else window.dispatchEvent(new Event("session-lost"));
  };
let refresh: Promise<Response> | null = null;
async function authLock<T>(operation: () => Promise<T>): Promise<T> {
  // Serialize cookie rotation and sign-out across tabs on the same site.
  return navigator.locks
    ? navigator.locks.request("chaika-auth-session", operation)
    : operation();
}
export function renewSession(): Promise<Response> {
  const runtime = getDashboardRuntime();
  if (runtime) return runtime.renew();
  if (!refresh)
    refresh = authLock(() =>
      fetch(apiBase + "/auth/refresh", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(20_000),
      }),
    )
      .then(async (response) => {
        if ([401, 403].includes(response.status))
          window.dispatchEvent(new Event("session-lost"));
        if (response.ok) {
          const body = await response
            .clone()
            .json()
            .catch(() => ({}));
          if (body.password_change_required === true) passwordRequired(true);
        }
        return response;
      })
      .finally(() => {
        refresh = null;
      });
  return refresh;
}

export function startSessionRenewal(renewImmediately: boolean) {
  const interval = 20 * 60_000;
  let lastAttempt = renewImmediately ? -Infinity : Date.now();
  const renew = () => {
    if (
      document.visibilityState !== "visible" ||
      Date.now() - lastAttempt < interval
    )
      return;
    lastAttempt = Date.now();
    void renewSession().catch(() => {
      // The next API request can still recover an expired session on 401.
    });
  };
  renew();
  const timer = window.setInterval(renew, 60_000);
  window.addEventListener("focus", renew);
  document.addEventListener("visibilitychange", renew);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", renew);
    document.removeEventListener("visibilitychange", renew);
  };
}

async function request(
  path: string,
  init: RequestInit = {},
  retry = true,
): Promise<Response> {
  const runtime = getDashboardRuntime();
  if (runtime) {
    try {
      return await runtime.request(path, init);
    } catch (error) {
      // Existing business screens retain their error contracts with tenant transport.
      if (
        error instanceof Error &&
        "status" in error &&
        typeof error.status === "number"
      ) {
        if (error.status >= 500 && !path.startsWith("/support/"))
          window.dispatchEvent(
            new CustomEvent("support-api-error", {
              detail: {
                status: error.status,
                requestId: "requestId" in error ? error.requestId : undefined,
              },
            }),
          );
        const detail = "detail" in error ? error.detail : undefined;
        throw new ApiError(
          error.message,
          error.status,
          !!detail &&
            typeof detail === "object" &&
            "employee_pending" in detail &&
            detail.employee_pending === true,
          detail,
        );
      }
      throw error;
    }
  }
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);
  if (
    (init.body != null || (method !== "GET" && method !== "HEAD")) &&
    !headers.has("Content-Type")
  )
    headers.set("Content-Type", "application/json");
  const send = () =>
    fetch(apiBase + path, {
      ...init,
      credentials: "include",
      headers,
    });
  const r = await ([
    "/auth/login",
    "/auth/logout",
    "/auth/recovery/reset",
    "/profile/password",
  ].includes(path)
    ? authLock(send)
    : send());
  if (
    r.ok &&
    ["/auth/login", "/auth/logout", "/auth/recovery/reset"].includes(path)
  )
    sessionChannel?.postMessage("session-changed");
  init.signal?.throwIfAborted();
  if (r.status === 401 && retry && !path.startsWith("/auth/")) {
    const renewed = await renewSession();
    if (renewed.ok) return request(path, init, false);
    if (![401, 403].includes(renewed.status))
      throw new ApiError(
        "Не удалось обновить сессию. Повторите запрос позже.",
        renewed.status,
      );
  }
  if (r.status >= 500 && !path.startsWith("/support/"))
    window.dispatchEvent(
      new CustomEvent("support-api-error", {
        detail: { status: r.status, requestId: r.headers.get("X-Request-ID") },
      }),
    );
  if (!r.ok) {
    if (r.status === 401 || r.status === 403) clearDataCache();
    const body = await r.json().catch(() => ({}));
    if (r.status === 403 && body.detail?.code === "password_change_required")
      passwordRequired(true);
    throw new ApiError(
      typeof body.detail === "string"
        ? body.detail
        : typeof body.detail?.message === "string"
          ? body.detail.message
          : "Не удалось получить данные.",
      r.status,
      body.detail?.employee_pending === true,
      body.detail,
    );
  }
  return r;
}
export async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const response = await request(path, init, retry);
  const result =
    response.status === 204 ? (undefined as T) : await response.json();
  if (
    path === "/auth/login" &&
    (result as { password_change_required?: boolean })?.password_change_required
  )
    passwordRequired(true);
  if (["/auth/logout", "/auth/recovery/reset"].includes(path))
    clearPasswordRequirement();
  if (path === "/profile/password" && response.ok)
    sessionChannel?.postMessage("password-updated");
  const method = (init.method ?? "GET").toUpperCase();
  if (
    method !== "GET" &&
    method !== "HEAD" &&
    !path.startsWith("/indicators/") &&
    !path.startsWith("/support/events")
  )
    clearDataCache();
  return result;
}
export async function apiBlob(
  path: string,
  init: RequestInit = {},
): Promise<Blob> {
  const response = await request(path, init);
  if (
    !response.headers
      .get("content-type")
      ?.startsWith(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      )
  )
    throw new ApiError("Сервер не вернул файл Excel.", 502);
  return response.blob();
}
export async function apiCsv(path: string): Promise<Blob> {
  const response = await request(path);
  if (!response.headers.get("content-type")?.startsWith("text/csv"))
    throw new ApiError("Сервер не вернул CSV с документами.", 502);
  return response.blob();
}
export type Row = Record<string, unknown>;
export type Column = { key: string; label: string };
export type PageData = {
  rows: Row[];
  columns: Column[];
  total: number;
  offset: number;
  limit: number;
};
export type DataStatus = {
  source: "iiko_api";
  status: "ready";
  observed_at: string;
  expires_at: string;
  cache_seconds: number;
  timezone?: string;
};
export type Meta = {
  profit_loss_access?: import("./profitLossModel").FinanceAccess | null;
  feature_readiness?: FeatureReadiness;
  data_status?: DataStatus;
  warehouse_scope?: { mode: "all" | "selected"; warehouse_ids: string[] };
  warehouse_purchases_enabled?: boolean;
  warehouse_capabilities?: {
    supported_sections: string[];
    unsupported_sections: string[];
  };
  supported_sales_kinds?: string[];
  kitchen_heatmap_enabled?: boolean;
  shift_now_enabled?: boolean;
  purchase_digest_enabled?: boolean;
  low_markup_reports_enabled?: boolean;
  anomaly_alerts_enabled?: boolean;
  documents_enabled?: boolean;
  sections?: string[];
  can_manage?: boolean;
  can_manage_integrations?: boolean;
  can_manage_timeweb?: boolean;
  modules?: ("iiko" | "deposits")[];
  today?: string;
  live_sales_enabled?: boolean;
  user: {
    id: string;
    display_name: string;
    role: string;
    all_departments?: boolean;
    password_change_required?: boolean;
  };
  departments: {
    id: string;
    name: string;
    code: string;
    type?: string;
    present_in_latest?: boolean;
    archived?: boolean;
    sync_enabled?: boolean;
  }[];
  sales_dates: string[];
  balance_dates: string[];
};
export type SalesRow = {
  live?: boolean;
  warehouse_scoped?: boolean;
  drilldown_available?: boolean;
  ordinal: number;
  request: Row;
  business_date: string;
  report_id: string;
  observed_at: string;
  department_id: string;
  department: string;
  revenue: string;
  cost: string | null;
  checks: string | null;
  guests: string | null;
  discount: string | null;
  return_sum: string | null;
  quantity: string | null;
  dimensions: Record<string, string | null>;
  reviewed: boolean;
};
export type Sales = {
  data_status?: DataStatus;
  live?: LiveSource;
  partial_days?: { date: string; observed_at: string }[];
  reconciliation_issues?: {
    date: string;
    report: string;
    field: string;
    department: string | null;
    department_id: string;
    daily: string | null;
    actual: string | null;
    delta: string | null;
  }[];
  kind: string;
  rows: SalesRow[];
  totals: Record<string, string | null>;
  hourly: { hour: string; revenue: string; checks: string; guests: string }[];
  discount_groups?: {
    department_id: string;
    department: string | null;
    totals: { revenue: string | null; discount: string | null };
  }[];
  payment_groups?: {
    group: string | null;
    totals: Record<string, string | null>;
    rows: SalesRow[];
  }[];
  loaded_dates: string[];
  missing_dates: string[];
  complete: boolean;
  start: string;
  end: string;
};
export type LiveSource = {
  source: "iiko_api" | "stored";
  status?: "sync_paused";
  date?: string;
  observed_at?: string | null;
  stale: boolean;
  cache_seconds?: number | null;
};
const moneyFormat = new Intl.NumberFormat("ru-RU", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const numberFormat = new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: 6,
});
export const money = (v: unknown) =>
  v === null || v === undefined ? "—" : moneyFormat.format(Number(v));
export const number = (v: unknown) =>
  v === null || v === undefined ? "—" : numberFormat.format(Number(v));
export function reportTimeText(value?: string | null) {
  if (!value?.includes(":")) return null;
  const date = parseReportDate(value);
  return Number.isNaN(date.getTime()) ? null : formatDisplayTime(date);
}
export function dateText(v: unknown) {
  if (!v) return "—";
  const text = String(v);
  const d = parseReportDate(text);
  if (Number.isNaN(d.getTime())) return text;
  return formatDisplayDate(d, text.includes(":"));
}
export function csv(name: string, cols: Column[], rows: Row[], decimalKeys: readonly string[] = []) {
  const cell = (v: unknown, decimal = false) => {
    let s = v === null || v === undefined ? "" : String(v);
    const signedDecimal = decimal && /^[+-]?\d+(?:[.,]\d+)?(?:[eE][+-]?\d+)?$/.test(s) && !/\s/.test(s);
    if (!signedDecimal && /^[\s]*[=+@\-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const content =
    "\uFEFF" +
    [
      cols.map((c) => cell(c.label)).join(";"),
      ...rows.map((r) => cols.map((c) => cell(r[c.key], decimalKeys.includes(c.key))).join(";")),
    ].join("\r\n");
  const url = URL.createObjectURL(
    new Blob([content], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function apiPdf(path: string): Promise<Blob> {
  const response = await request(path);
  if (!response.headers.get("content-type")?.startsWith("application/pdf"))
    throw new ApiError("Сервер не вернул PDF.", 502);
  return response.blob();
}
