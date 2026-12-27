export const DEFAULT_DISPLAY_TIME_ZONE = "Europe/Simferopol";

let activeTimeZone = DEFAULT_DISPLAY_TIME_ZONE;

export function normalizeDisplayTimeZone(value?: string | null): string {
  const candidate = value?.trim();
  if (!candidate) return DEFAULT_DISPLAY_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("ru-RU", { timeZone: candidate });
    return candidate;
  } catch {
    return DEFAULT_DISPLAY_TIME_ZONE;
  }
}

export function getDisplayTimeZone(): string {
  return activeTimeZone;
}

export function setDisplayTimeZone(value?: string | null): string {
  activeTimeZone = normalizeDisplayTimeZone(value);
  return activeTimeZone;
}

export function formatDisplayDate(
  date: Date,
  withTime: boolean,
  timeZone = activeTimeZone,
): string {
  const zone = normalizeDisplayTimeZone(timeZone);
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: zone,
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(date);
}

export function formatDisplayTime(
  date: Date,
  timeZone = activeTimeZone,
): string {
  const zone = normalizeDisplayTimeZone(timeZone);
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
