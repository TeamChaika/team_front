export type DashboardColorScheme = "dark" | "light";

const STORAGE_KEY = "chaika:color-scheme:v1";

export function normalizeColorScheme(value?: string | null): DashboardColorScheme {
  return value === "light" ? "light" : "dark";
}

export function readColorScheme(
  storage: Pick<Storage, "getItem"> | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): DashboardColorScheme {
  try {
    return normalizeColorScheme(storage?.getItem(STORAGE_KEY));
  } catch {
    return "dark";
  }
}

export function writeColorScheme(
  scheme: DashboardColorScheme,
  storage: Pick<Storage, "setItem"> | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): void {
  try {
    storage?.setItem(STORAGE_KEY, scheme);
  } catch {
    /* Optional UI preference. */
  }
}
