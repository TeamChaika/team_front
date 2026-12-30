export type DashboardColorScheme = "dark" | "light";
export type DashboardGlassStyle = "glass" | "standard";
export type MetricLengthBucket = "sm" | "md" | "lg";

const STORAGE_KEY = "chaika:color-scheme:v1";
const GLASS_STORAGE_KEY = "chaika:ui-style:v1";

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

export function normalizeGlassStyle(value?: string | null): DashboardGlassStyle {
  return value === "standard" ? "standard" : "glass";
}

export function readGlassStyle(
  storage: Pick<Storage, "getItem"> | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): DashboardGlassStyle {
  try {
    return normalizeGlassStyle(storage?.getItem(GLASS_STORAGE_KEY));
  } catch {
    return "glass";
  }
}

export function writeGlassStyle(
  style: DashboardGlassStyle,
  storage: Pick<Storage, "setItem"> | null = typeof window !== "undefined"
    ? window.localStorage
    : null,
): void {
  try {
    storage?.setItem(GLASS_STORAGE_KEY, style);
  } catch {
    /* Optional UI preference. */
  }
}

export function metricLengthBucket(
  value: string | number | null | undefined,
): MetricLengthBucket {
  const length = String(value ?? "").trim().length;
  if (length >= 13) return "lg";
  if (length >= 10) return "md";
  return "sm";
}
