const STORAGE_KEY = "chaika-chunk-reload-at";
const COOLDOWN_MS = 60_000;

export type ChunkStorage = Pick<Storage, "getItem" | "setItem">;

export function tryRecoverChunkLoad(
  storage: ChunkStorage | null,
  reload: () => void,
  now = Date.now(),
): boolean {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    const previous = raw ? Number(raw) : NaN;
    if (Number.isFinite(previous) && now - previous < COOLDOWN_MS) return false;
    storage?.setItem(STORAGE_KEY, String(now));
  } catch {
    return false;
  }
  reload();
  return true;
}

export function installChunkReloadHandler(): () => void {
  const onPreloadError = (event: Event) => {
    event.preventDefault();
    tryRecoverChunkLoad(window.sessionStorage, () => window.location.reload());
  };
  window.addEventListener("vite:preloadError", onPreloadError);
  return () => window.removeEventListener("vite:preloadError", onPreloadError);
}
