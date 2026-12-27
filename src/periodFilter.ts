const DAY_MS = 86_400_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type PeriodPreset = "yesterday" | "last7" | "thisMonth" | "prevMonth";

function toUtcMs(value: string): number {
  if (!ISO_DATE.test(value)) return NaN;
  const ms = Date.parse(`${value}T00:00:00Z`);
  if (!Number.isFinite(ms)) return NaN;
  return fromUtcMs(ms) === value ? ms : NaN;
}

function fromUtcMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function isValidIsoDate(value?: string | null): value is string {
  return Boolean(value && Number.isFinite(toUtcMs(value)));
}

export function parsePeriodFromSearch(
  search: string,
  maxDate?: string,
): { start: string; end: string } | null {
  const params = new URLSearchParams(search);
  const start = params.get("start");
  const end = params.get("end");
  if (!isValidIsoDate(start) || !isValidIsoDate(end)) return null;
  const startMs = toUtcMs(start);
  const endMs = toUtcMs(end);
  if (startMs > endMs || (endMs - startMs) / DAY_MS > 30) return null;
  if (isValidIsoDate(maxDate) && endMs > toUtcMs(maxDate)) return null;
  return { start, end };
}

export function buildPeriodPreset(
  preset: PeriodPreset,
  anchorDate: string,
): { start: string; end: string } | null {
  const anchorMs = toUtcMs(anchorDate);
  if (!Number.isFinite(anchorMs)) return null;
  const anchor = new Date(anchorMs);
  if (preset === "yesterday") {
    const day = fromUtcMs(anchorMs - DAY_MS);
    return { start: day, end: day };
  }
  if (preset === "last7") {
    return { start: fromUtcMs(anchorMs - 6 * DAY_MS), end: anchorDate };
  }
  if (preset === "thisMonth") {
    const first = Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 1);
    return { start: fromUtcMs(first), end: anchorDate };
  }
  const prevEnd = Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), 0);
  const prevDate = new Date(prevEnd);
  const prevStart = Date.UTC(
    prevDate.getUTCFullYear(),
    prevDate.getUTCMonth(),
    1,
  );
  return { start: fromUtcMs(prevStart), end: fromUtcMs(prevEnd) };
}

export function shiftPeriod(
  start: string,
  end: string,
  direction: -1 | 1,
  maxDate?: string,
): { start: string; end: string } | null {
  const startMs = toUtcMs(start);
  const endMs = toUtcMs(end);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs > endMs)
    return null;
  const spanDays = Math.round((endMs - startMs) / DAY_MS) + 1;
  let nextStart = startMs + direction * spanDays * DAY_MS;
  let nextEnd = endMs + direction * spanDays * DAY_MS;
  if (direction > 0 && isValidIsoDate(maxDate)) {
    const limitMs = toUtcMs(maxDate);
    if (nextEnd > limitMs) {
      nextEnd = limitMs;
      nextStart = limitMs - (spanDays - 1) * DAY_MS;
    }
  }
  return { start: fromUtcMs(nextStart), end: fromUtcMs(nextEnd) };
}
