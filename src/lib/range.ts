import { currentBusinessMonth, monthBounds, todayStr } from "./time";

/** Resolve from/to (or month/year) query parameters into a date range; defaults to the current month to date. */
export function resolveRange(q: { from?: string; to?: string; month?: number; year?: number }, now: Date = new Date()) {
  if (q.month && q.year) return monthBounds(q.year, q.month);
  const cur = currentBusinessMonth(now);
  const def = monthBounds(cur.year, cur.month);
  const today = todayStr(now);
  return { from: q.from ?? (q.to ? q.to.slice(0, 8) + "01" : def.from), to: q.to ?? (q.from && q.from > today ? q.from : today) };
}
