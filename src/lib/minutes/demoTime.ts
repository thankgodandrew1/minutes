/**
 * The demo is generated relative to the day of a visitor's first visit and then saved in their browser,
 * so without help its quotes expire, its meetings slide into the past and its votes close for good.
 * On every visit the saved demo moves forward by the days since it was last aligned, keeping the
 * sample (and anything the visitor added) the same distance from today.
 */
export const DEMO_ANCHOR_KEY = 'minutes-demo-anchor';
/** Saved demo data lives under keys with this prefix; preferences hold no dates. */
const DEMO_PREFIX = 'minutes-demo';
const SKIP = new Set([DEMO_ANCHOR_KEY, 'minutes-demo-preferences']);
const DAY_MS = 86400000;
const DATE = /^(\d{4}-\d{2}-\d{2})$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;
const LOCAL_TIME = /^(\d{4}-\d{2}-\d{2})(T\d{2}:\d{2}(?::\d{2})?)$/;

const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY_MS);
export const lagosDay = (date = new Date()) => date.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' });

/** Moves every calendar date and timestamp in a value by whole days; text that merely mentions a date is left alone. */
export function shiftDates<T>(value: T, days: number): T {
  if (!days) return value;
  if (typeof value === 'string') {
    if (DATE.test(value)) return addDays(value, days) as T;
    if (INSTANT.test(value)) {
      const time = Date.parse(value);
      return (Number.isNaN(time) ? value : new Date(time + days * DAY_MS).toISOString()) as T;
    }
    const local = LOCAL_TIME.exec(value);
    if (local) return `${addDays(local[1], days)}${local[2]}` as T;
    return value;
  }
  if (Array.isArray(value)) return value.map((item) => shiftDates(item, days)) as T;
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, shiftDates(item, days)])) as T;
  return value;
}

/** Saved demos from before the anchor existed: the first sample quote starts three days before the day it was made. */
export function estimateAnchor(saved: unknown) {
  const quotes = (saved as { quotes?: { id?: string; startAt?: string }[] } | null)?.quotes;
  const start = Array.isArray(quotes) ? quotes.find((quote) => quote?.id === 'demo-quote-1')?.startAt : undefined;
  if (!start || Number.isNaN(Date.parse(start))) return null;
  return addDays(lagosDay(new Date(start)), 3);
}

/** Aligns every saved demo list with today. Returns how many days it moved. */
export function refreshDemoDates(storage: Storage, today = lagosDay(), mainKey = 'minutes-demo-v2') {
  let anchor = storage.getItem(DEMO_ANCHOR_KEY);
  if (!anchor) {
    try {
      anchor = estimateAnchor(JSON.parse(storage.getItem(mainKey) || 'null'));
    } catch {
      anchor = null;
    }
  }
  const days = anchor && DATE.test(anchor) ? daysBetween(anchor, today) : 0;
  if (days > 0)
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key || !key.startsWith(DEMO_PREFIX) || SKIP.has(key)) continue;
      try {
        const raw = storage.getItem(key);
        if (raw) storage.setItem(key, JSON.stringify(shiftDates(JSON.parse(raw), days)));
      } catch {
        /* A list that cannot be read is left as it is. */
      }
    }
  storage.setItem(DEMO_ANCHOR_KEY, today);
  return days;
}
