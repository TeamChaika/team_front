import { isCashShiftClosed, type ShiftSource } from "./shiftNowModel.ts";

export type TelegramShiftMode = Pick<ShiftSource, "lastKnown"> & {
  count: number | null;
  total: number | null;
  discount: number | null;
  complete: boolean;
  asOf: string | null;
  state: string;
  expired: boolean;
};

export type TelegramShiftOverview = {
  day: string;
  intervalMs: number;
  venues: {
    source: string;
    name: string;
    open: TelegramShiftMode;
    closed: TelegramShiftMode;
  }[];
};

const sum = (values: (number | null)[]) => values.every((value) =>
  typeof value === "number" && Number.isFinite(value))
  ? (values as number[]).reduce((total, value) => total + value, 0)
  : null;

export function telegramShiftModeCurrent(mode: TelegramShiftMode) {
  return mode.complete && !mode.expired &&
    (!isCashShiftClosed(mode) || (mode.count === 0 && mode.total === 0));
}

export function telegramShiftTotals(overview: TelegramShiftOverview, source: string) {
  const venues = source === "all" ? overview.venues : overview.venues.filter((venue) => venue.source === source);
  const mode = (key: "open" | "closed") => {
    const values = venues.map((venue) => venue[key]);
    if (!values.length || values.some((value) => !telegramShiftModeCurrent(value))) return null;
    return {
      count: sum(values.map((value) => value.count)),
      total: sum(values.map((value) => value.total)),
      discount: sum(values.map((value) => value.discount)),
    };
  };
  const open = mode("open");
  const closed = mode("closed");
  const discount = open?.discount != null && closed?.discount != null
    ? { label: "Сумма скидок", value: open.discount + closed.discount }
    : closed?.discount != null
      ? { label: "Скидки по закрытым", value: closed.discount }
      : open?.discount != null
        ? { label: "Скидки по открытым", value: open.discount }
        : { label: "Сумма скидок", value: null };
  return {
    open,
    closed,
    expected: open?.total != null && closed?.total != null ? open.total + closed.total : null,
    count: open?.count != null && closed?.count != null ? open.count + closed.count : null,
    discount,
  };
}

export function telegramShiftInterval(value: number) {
  return Number.isSafeInteger(value) && value >= 1000 ? value : 15000;
}

export function telegramShiftLatest(venues: TelegramShiftOverview["venues"]) {
  let latest: string | null = null;
  let latestTime = -Infinity;
  for (const venue of venues) {
    for (const mode of [venue.open, venue.closed]) {
      if (mode.expired || !mode.asOf) continue;
      if (isCashShiftClosed(mode) && !telegramShiftModeCurrent(mode)) continue;
      const time = Date.parse(mode.asOf);
      if (time > latestTime) {
        latest = mode.asOf;
        latestTime = time;
      }
    }
  }
  return latest;
}

export function isTelegramShiftOverview(value: unknown): value is TelegramShiftOverview {
  if (!value || typeof value !== "object") return false;
  const item = value as TelegramShiftOverview;
  return typeof item.day === "string" && Number.isSafeInteger(item.intervalMs) &&
    Array.isArray(item.venues) && item.venues.every((venue) =>
      typeof venue?.source === "string" && typeof venue.name === "string" &&
      ([venue.open, venue.closed] as TelegramShiftMode[]).every((mode) =>
        !!mode && typeof mode.complete === "boolean" && typeof mode.expired === "boolean" &&
        typeof mode.state === "string" && (mode.asOf === null || typeof mode.asOf === "string") &&
        ([mode.count, mode.total, mode.discount] as (number | null)[]).every((number) => number === null ||
          (typeof number === "number" && Number.isFinite(number)))));
}
