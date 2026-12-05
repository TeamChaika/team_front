export type IndicatorPeriod = {
  start: string;
  end: string;
  value: string | number | null;
  partial: boolean;
  observed_at: string | null;
};
export type IndicatorReport = {
  status: "ready";
  current: IndicatorPeriod;
  previous: IndicatorPeriod;
  source: string;
  observed_at: string;
  stale?: boolean;
  refreshing?: boolean;
  refresh_error?: string | null;
  next_refresh_at?: string | null;
};
export type IndicatorPending = { status: "loading"; retry_after: number };
export type IndicatorBatchReport = Omit<
  IndicatorReport,
  "current" | "previous"
> & {
  current: Omit<IndicatorPeriod, "value"> & {
    totals: Record<string, string | number | null>;
  };
  previous: Omit<IndicatorPeriod, "value"> & {
    totals: Record<string, string | number | null>;
  };
};
export type IndicatorCard = {
  report?: IndicatorReport;
  error?: string;
  refreshing?: boolean;
};
export type IndicatorSnapshot = {
  queryKey: string;
  cards: Record<string, IndicatorCard>;
};
const delayedMessage = "Обновление задерживается. Показаны последние данные.";

// Scope is checked during render as well as updates: effects run after render.
export function indicatorCards(snapshot: IndicatorSnapshot, queryKey: string) {
  return snapshot.queryKey === queryKey ? snapshot.cards : {};
}
export function indicatorSharedNotice(
  cards: Record<string, IndicatorCard>,
  keys: string[],
): { text: string; sharedError?: string; error: boolean } | null {
  const visible = keys.map((key) => cards[key]).filter(Boolean);
  if (!visible.length) return null;
  const ready = visible.flatMap((card) => (card.report ? [card.report] : []));
  const firstError = visible[0].error;
  const sharedError =
    firstError && visible.every((card) => card.error === firstError)
      ? firstError
      : undefined;
  if (ready.some((report) => report.refresh_error))
    return {
      text: delayedMessage,
      sharedError: delayedMessage,
      error: false,
    };
  if (sharedError)
    return {
      text: ready.length
        ? `${sharedError} Показаны последние данные.`
        : sharedError,
      sharedError,
      error: true,
    };
  if (ready.some((report) => report.stale))
    return { text: "Данные устарели. Ожидается обновление.", error: false };
  return null;
}
export function updateIndicatorCard(
  snapshot: IndicatorSnapshot,
  queryKey: string,
  key: string,
  patch: Partial<IndicatorCard>,
): IndicatorSnapshot {
  const cards = indicatorCards(snapshot, queryKey);
  return { queryKey, cards: { ...cards, [key]: { ...cards[key], ...patch } } };
}
function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    signal.addEventListener("abort", cancel, { once: true });
    if (signal.aborted) cancel();
  });
}

export function startIndicatorBatchRefresh(options: {
  keys: string[];
  request: (
    signal: AbortSignal,
  ) => Promise<IndicatorBatchReport | IndicatorPending>;
  update: (key: string, patch: Partial<IndicatorCard>) => void;
  errorMessage: (error: unknown) => string;
  visibility: Pick<
    Document,
    "hidden" | "addEventListener" | "removeEventListener"
  >;
}) {
  const controller = new AbortController();
  const { signal } = controller;
  let inFlight = false;
  async function load() {
    inFlight = true;
    for (const key of options.keys)
      options.update(key, { refreshing: true, error: undefined });
    try {
      const deadline = Date.now() + 15 * 60_000;
      while (!signal.aborted) {
        const result = await options.request(signal);
        if (signal.aborted) return;
        if (result.status === "ready") {
          const { current, previous, ...shared } = result;
          for (const key of options.keys) {
            const { totals: currentTotals, ...currentPeriod } = current;
            const { totals: previousTotals, ...previousPeriod } = previous;
            options.update(key, {
              report: {
                ...shared,
                current: {
                  ...currentPeriod,
                  value: currentTotals[key] ?? null,
                },
                previous: {
                  ...previousPeriod,
                  value: previousTotals[key] ?? null,
                },
              },
              refreshing: false,
              error: result.refresh_error ? delayedMessage : undefined,
            });
          }
          return;
        }
        if (Date.now() >= deadline)
          throw new Error("iiko долго формирует отчёт. Повторите загрузку.");
        await pause(
          Math.min(10, Math.max(1, result.retry_after)) * 1000,
          signal,
        );
      }
    } catch (error) {
      if (!signal.aborted)
        for (const key of options.keys)
          options.update(key, {
            refreshing: false,
            error: options.errorMessage(error),
          });
    } finally {
      inFlight = false;
    }
  }
  function refresh() {
    if (
      signal.aborted ||
      options.visibility.hidden ||
      !options.keys.length ||
      inFlight
    )
      return;
    void load();
  }
  const visible = () => {
    if (!options.visibility.hidden) refresh();
  };
  const timer = setInterval(refresh, 60_000);
  options.visibility.addEventListener("visibilitychange", visible);
  refresh();
  return {
    refresh,
    stop: () => {
      clearInterval(timer);
      options.visibility.removeEventListener("visibilitychange", visible);
      controller.abort();
    },
  };
}
