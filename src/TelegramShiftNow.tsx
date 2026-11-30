import { useEffect, useRef, useState } from "react";
import { IconRefresh } from "@tabler/icons-react";
import { isCashShiftClosed, shiftLastKnown, shiftTimestamp, type ShiftMode } from "./shiftNowModel";
import { isTelegramShiftOverview, telegramShiftInterval, telegramShiftLatest, telegramShiftModeCurrent, telegramShiftTotals,
  type TelegramShiftMode, type TelegramShiftOverview } from "./telegramShiftModel";
import "./shiftNow.css";
import "./telegramShift.css";

type TelegramWebApp = { initData: string; ready: () => void; expand: () => void };
declare global {
  interface Window { Telegram?: { WebApp?: TelegramWebApp } }
}

const sdkUrl = "https://telegram.org/js/telegram-web-app.js";
let sdkPromise: Promise<TelegramWebApp | undefined> | undefined;
function telegramWebApp() {
  if (window.Telegram?.WebApp) return Promise.resolve(window.Telegram.WebApp);
  sdkPromise ??= new Promise<TelegramWebApp | undefined>((resolve) => {
    const script = document.createElement("script");
    script.src = sdkUrl;
    script.async = true;
    const finish = () => {
      window.clearTimeout(timeout);
      script.onload = script.onerror = null;
      const bridge = window.Telegram?.WebApp;
      if (!bridge) {
        sdkPromise = undefined;
        script.remove();
      }
      resolve(bridge);
    };
    const timeout = window.setTimeout(finish, 12000);
    script.onload = script.onerror = finish;
    document.head.append(script);
  });
  return sdkPromise;
}

const apiBase = (import.meta.env.VITE_API_BASE_URL?.trim() || "/api").replace(/\/+$/, "");
function apiUrl(suffix: "session" | "snapshot") {
  return new URL(`${apiBase}/shift-now/telegram/${suffix}`, window.location.origin).href;
}
class RequestError extends Error {
  constructor(public status: number) { super("Не удалось обновить данные смены."); }
}
async function post<T>(suffix: "session" | "snapshot", body: object, signal: AbortSignal): Promise<T> {
  const response = await fetch(apiUrl(suffix), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), signal, credentials: "omit", cache: "no-store",
    redirect: "error", referrerPolicy: "no-referrer",
  });
  if (!response.ok) throw new RequestError(response.status);
  return response.json() as Promise<T>;
}

const money = (value: number | null | undefined) => value != null && Number.isFinite(value)
  ? `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value)} ₽` : "—";
const count = (value: number | null | undefined) => value != null && Number.isFinite(value)
  ? new Intl.NumberFormat("ru-RU").format(value) : "—";
const time = (value: string | null) => {
  if (!value || !Number.isFinite(Date.parse(value))) return null;
  return new Intl.DateTimeFormat("ru-RU", { timeZone: "Europe/Moscow", hour: "2-digit", minute: "2-digit" }).format(Date.parse(value));
};
const stateText: Record<string, string> = {
  waiting: "Ожидаем обновление", error: "Не удалось обновить", unconfigured: "Источник не настроен",
};
function ModeCell({ mode, kind }: { mode: TelegramShiftMode; kind: ShiftMode }) {
  const label = kind === "open" ? "Открытые" : "Закрытые";
  if (kind === "open" && isCashShiftClosed(mode)) {
    return <span className="shift-venue-row">
      <span className="shift-venue-label">{label}</span>
      <b>Смена закрыта</b>
    </span>;
  }
  const current = telegramShiftModeCurrent(mode, kind);
  const lastKnown = kind === "open" ? shiftLastKnown(mode, current) : undefined;
  const status = mode.expired ? "Данные устарели" : stateText[mode.state];
  const updated = !mode.expired ? time(mode.asOf) : null;
  const orderCount = lastKnown?.count ?? mode.count;
  const amount = lastKnown ? money(lastKnown.total) : current ? money(mode.total)
    : mode.expired || mode.count == null ? "Нет данных" : "Неполные данные";
  return <span className="shift-venue-row">
    <span className="shift-venue-label">{label}{orderCount != null && <span>{count(orderCount)}</span>}</span>
    <b>{amount}</b>
    <small className="shift-venue-status">
      {lastKnown
        ? <time dateTime={lastKnown.asOf}>Последние данные · {shiftTimestamp(lastKnown.asOf, true)} МСК</time>
        : <>
          {updated && <time dateTime={mode.asOf ?? undefined} title={`${updated} МСК`}>{updated}</time>}
          {status ? <span>{status}</span> : !updated && "Время неизвестно"}
        </>}
    </small>
  </span>;
}

type ScreenState = "loading" | "ready" | "outside" | "denied" | "expired" | "error";
export default function TelegramShiftNow() {
  const [overview, setOverview] = useState<TelegramShiftOverview | null>(null);
  const [screen, setScreen] = useState<ScreenState>("loading");
  const [source, setSource] = useState("all");
  const [refreshing, setRefreshing] = useState(false);
  const [warning, setWarning] = useState("");
  const [revision, setRevision] = useState(0);
  const refreshRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let live = true;
    let session = "";
    let busy = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let intervalMs = 15000;
    const controller = new AbortController();
    const schedule = () => {
      clearTimeout(timer);
      if (live && document.visibilityState === "visible" && session)
        timer = setTimeout(() => void refresh(), intervalMs);
    };
    const failure = (reason: unknown, first: boolean) => {
      if (!live || controller.signal.aborted) return;
      if (reason instanceof RequestError && reason.status === 403) {
        session = ""; setOverview(null); setScreen("denied");
      } else if (reason instanceof RequestError && reason.status === 401) {
        session = ""; setOverview(null); setScreen("expired");
      } else if (first) {
        setScreen("error");
      } else {
        setWarning("Не удалось обновить данные. Показано последнее полученное состояние.");
      }
    };
    const refresh = async () => {
      if (!session || busy || document.visibilityState === "hidden") return;
      busy = true; clearTimeout(timer); setRefreshing(true);
      try {
        const next = await post<TelegramShiftOverview>("snapshot", { session }, controller.signal);
        if (!isTelegramShiftOverview(next)) throw new Error("Invalid overview");
        if (live) { setOverview(next); setWarning(""); intervalMs = telegramShiftInterval(next.intervalMs); }
      } catch (reason) { failure(reason, false); }
      finally { busy = false; if (live) { setRefreshing(false); schedule(); } }
    };
    refreshRef.current = () => void refresh();
    const visible = () => { if (document.visibilityState === "visible") void refresh(); else clearTimeout(timer); };
    document.addEventListener("visibilitychange", visible);
    void telegramWebApp().then(async (bridge) => {
      if (!live) return;
      if (!bridge) { setScreen("error"); return; }
      if (!bridge.initData) { setScreen("outside"); return; }
      bridge.ready(); bridge.expand();
      busy = true;
      try {
        const result = await post<{ session: string; shift: TelegramShiftOverview }>(
          "session", { initData: bridge.initData }, controller.signal);
        if (typeof result?.session !== "string" || !result.session || !isTelegramShiftOverview(result.shift))
          throw new Error("Invalid Telegram session");
        if (live) {
          session = result.session;
          intervalMs = telegramShiftInterval(result.shift.intervalMs);
          setOverview(result.shift); setScreen("ready"); setWarning(""); schedule();
        }
      } catch (reason) { failure(reason, true); }
      finally { busy = false; }
    });
    return () => {
      live = false; session = ""; clearTimeout(timer); controller.abort();
      refreshRef.current = null;
      document.removeEventListener("visibilitychange", visible);
    };
  }, [revision]);

  const selected = overview?.venues.some((venue) => venue.source === source) ? source : "all";
  const totals = overview ? telegramShiftTotals(overview, selected) : null;
  const activeVenues = overview?.venues.filter((venue) => selected === "all" || venue.source === selected) ?? [];
  const latest = telegramShiftLatest(activeVenues);
  const notices = activeVenues.flatMap((venue) => (["open", "closed"] as const).flatMap((key) => {
      const mode = venue[key];
      if (key === "open" && isCashShiftClosed(mode)) return [];
      if (mode.expired || mode.state === "error") return [`${venue.name}: ${key === "open" ? "открытые" : "закрытые"} данные недоступны.`];
      if (!mode.complete) return [`${venue.name}: ${key === "open" ? "открытые" : "закрытые"} данные неполные.`];
      return [];
    }));
  return <main className="shift-now tg-shift">
    <header className="tg-shift-header">
      <div><h1>Смена сейчас</h1><p>Учётный день начинается в 08:00 МСК.</p></div>
      {screen === "ready" && <button type="button" className="tg-shift-refresh" disabled={refreshing}
        onClick={() => refreshRef.current?.()} aria-label="Обновить данные смены">
        <IconRefresh size={17} aria-hidden="true" /> Обновить
      </button>}
    </header>
    {screen !== "ready" && <section className="tg-shift-state" role="status">
      <h2>{screen === "loading" ? "Загружаем смену…" : screen === "outside" ? "Откройте в Telegram" :
        screen === "denied" ? "Нет доступа к смене" : screen === "expired" ? "Сеанс завершился" : "Данные не загрузились"}</h2>
      {screen !== "loading" && <p>{screen === "outside" ? "Откройте эту страницу через бота в приложении Telegram." :
        screen === "denied" ? "Проверьте привязку Telegram в профиле Dashboard и доступ к разделу «Продажи»." :
        screen === "expired" ? "Откройте приложение в Telegram ещё раз, чтобы восстановить доступ." :
        "Проверьте соединение и повторите попытку."}</p>}
      {screen === "error" && <button type="button" onClick={() => {
        setScreen("loading");
        setRevision((value) => value + 1);
      }}>Повторить</button>}
    </section>}
    {screen === "ready" && overview && <>
      <p className="shift-freshness" role="status">
        {latest ? <>Данные на <time dateTime={latest}>{shiftTimestamp(latest)} МСК</time></> : "Время обновления неизвестно"}
        {` · Закрытые за ${overview.day}`}{refreshing && " · Обновляем"}
      </p>
      <div className="shift-overview">
        <dl className="shift-summary panel" aria-label="Сводка смены">
          <div className="shift-summary-main">
            <dt>Ожидаемая выручка</dt>
            <dd>{money(totals?.expected)}
              {totals?.openPartial && <small>Открытые заказы учтены по доступным точкам.</small>}
            </dd>
          </div>
          <div><dt>Сумма закрытых</dt><dd>{money(totals?.closed?.total)}<small>Заказов {count(totals?.closed?.count)}</small></dd></div>
          <div><dt>Сумма открытых</dt><dd>{money(totals?.open?.total)}<small>Заказов {count(totals?.open?.count)}</small></dd></div>
          <div><dt>Всего заказов</dt><dd>{count(totals?.count)}</dd></div>
          <div><dt>{totals?.discount.label}</dt><dd>{money(totals?.discount.value)}</dd></div>
        </dl>
        <section className="shift-venues panel" aria-labelledby="tg-shift-venues-heading">
          <div className="shift-venues-heading">
            <h2 id="tg-shift-venues-heading">Точки</h2>
            <button type="button" className="shift-venue-all" aria-pressed={selected === "all"} onClick={() => setSource("all")}>Все точки</button>
          </div>
          <div className="shift-venue-grid">
            {overview.venues.map((venue) => <button type="button" key={venue.source} className="shift-venue"
              aria-pressed={selected === venue.source} onClick={() => setSource(venue.source)}>
              <strong>{venue.name}</strong>
              <span className="shift-venue-metrics">
                <ModeCell mode={venue.open} kind="open" />
                <ModeCell mode={venue.closed} kind="closed" />
              </span>
            </button>)}
          </div>
        </section>
      </div>
      {(notices.length > 0 || warning) && <div className="tg-shift-notice" role="status">
        {warning && <p>{warning}</p>}{notices.map((notice) => <p key={notice}>{notice}</p>)}
      </div>}
    </>}
  </main>;
}
