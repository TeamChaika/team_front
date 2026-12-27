import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { deduplicatedDataFetch, getCachedData } from "./dataCache";
import { preparedRetryDelay } from "./preparedRetry";

export function useData<T>(
  path: string | null,
  keepPreviousOnReload = false,
  dataVersion?: string,
  retryPreparing = false,
) {
  const fetchedPath = useRef<string | null>(null);
  const manualRevision = useRef(0);
  const [data, setData] = useState<T | null>(() =>
    path ? (getCachedData<T>(path)?.value ?? null) : null,
  );
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(() =>
    Boolean(path) && !getCachedData<T>(path ?? ""),
  );
  const [refreshing, setRefreshing] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let live = true;
    const controller = new AbortController();
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const isManualReload = revision !== manualRevision.current;
    manualRevision.current = revision;
    const cacheKey = path ? `${dataVersion ?? ""}:${path}` : null;
    const cached =
      cacheKey && !isManualReload ? getCachedData<T>(cacheKey) : null;
    const preserve =
      keepPreviousOnReload && path !== null && fetchedPath.current === path;

    if (cached) {
      fetchedPath.current = path;
      setData(cached.value);
      setError("");
      setLoading(false);
      if (cached.fresh) {
        setRefreshing(false);
        return () => {
          live = false;
          controller.abort();
        };
      }
    } else if (!preserve) {
      fetchedPath.current = null;
      setData(null);
      setLoading(Boolean(path));
    } else {
      setLoading(false);
    }
    setError("");
    setRefreshing(Boolean(path));

    const fetchData = (retries: number) => {
      if (!path || !cacheKey || !live) return;
      setRefreshing(true);
      const run = () =>
        deduplicatedDataFetch<T>(
          cacheKey,
          () => api<T>(path, { signal: controller.signal }),
          isManualReload || retries > 0,
        );
      void run()
        .then((x) => {
          if (live) {
            fetchedPath.current = path;
            setData(x);
            setError("");
          }
        })
        .catch((e) => {
          if (!live || e.name === "AbortError") return;
          if (e.status === 401 || e.status === 403) {
            fetchedPath.current = null;
            setData(null);
          }
          setError(e.message);
          const delay =
            retryPreparing && !preserve ? preparedRetryDelay(e, retries) : null;
          if (delay !== null)
            retryTimer = setTimeout(() => fetchData(retries + 1), delay);
        })
        .finally(() => {
          if (live) {
            setLoading(false);
            setRefreshing(false);
          }
        });
    };
    fetchData(0);
    return () => {
      live = false;
      controller.abort();
      clearTimeout(retryTimer);
    };
  }, [path, revision, keepPreviousOnReload, dataVersion, retryPreparing]);

  const reload = useCallback(() => setRevision((x) => x + 1), []);
  return { data, error, loading, refreshing, reload };
}
