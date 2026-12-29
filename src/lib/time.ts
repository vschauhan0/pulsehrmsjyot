import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { config } from "./config";

/**
 * Timezone strategy
 * -----------------
 * - Punch instants are generated on the server (`new Date()`) and stored as
 *   timestamptz (UTC).
 * - An attendance *date* is the calendar date of the punch-IN instant in the business
 *   timezone (config.timezone). It is stored in a DATE column as "YYYY-MM-DD".
 * - In JavaScript a DATE column is represented as a Date at 00:00:00 UTC of that day.
 * - All display formatting converts instants into the business timezone.
 */

const TZ = () => config.timezone;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateString(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Business-timezone calendar date ("YYYY-MM-DD") of an instant. */
export function businessDateOf(instant: Date): string {
  return formatInTimeZone(instant, TZ(), "yyyy-MM-dd");
}

export function todayStr(now: Date = new Date()): string {
  return businessDateOf(now);
}

/** "YYYY-MM-DD" -> Date suitable for a Prisma @db.Date column. */
export function dateToDb(date: string): Date {
  if (!isDateString(date)) throw new Error(`Invalid date string: ${date}`);
  return new Date(`${date}T00:00:00.000Z`);
}

/** Prisma @db.Date value -> "YYYY-MM-DD". */
export function dbToDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(date: string, n: number): string {
  const d = dateToDb(date);
  d.setUTCDate(d.getUTCDate() + n);
  return dbToDate(d);
}

export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function monthBounds(year: number, month: number): { from: string; to: string } {
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const to = `${year}-${String(month).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
  return { from, to };
}

export function yearMonthOf(date: string): { year: number; month: number } {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) };
}

export function currentBusinessMonth(now: Date = new Date()) {
  return yearMonthOf(todayStr(now));
}

/** Has the given month fully ended in the business timezone? */
export function isMonthEnded(year: number, month: number, now: Date = new Date()): boolean {
  const cur = currentBusinessMonth(now);
  return year < cur.year || (year === cur.year && month < cur.month);
}

/** A wall-clock "YYYY-MM-DDTHH:mm" in the business timezone -> UTC instant. */
export function zonedInputToUtc(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) {
    throw new Error(`Invalid local date-time: ${value}`);
  }
  return fromZonedTime(value, TZ());
}

/** UTC instant -> "YYYY-MM-DDTHH:mm" wall-clock in the business timezone (for <input type="datetime-local">). */
export function utcToZonedInput(d: Date): string {
  return formatInTimeZone(d, TZ(), "yyyy-MM-dd'T'HH:mm");
}

export function formatTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return formatInTimeZone(new Date(d), TZ(), "hh:mm a");
}

export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  return formatInTimeZone(new Date(d), TZ(), "dd MMM yyyy, hh:mm a");
}

/** "YYYY-MM-DD" -> "29 Dec 2026" */
export function formatDate(date: string | null | undefined): string {
  if (!date) return "—";
  return formatInTimeZone(new Date(`${date}T12:00:00.000Z`), "UTC", "dd MMM yyyy");
}

export function formatLongDate(date: string): string {
  return formatInTimeZone(new Date(`${date}T12:00:00.000Z`), "UTC", "EEEE, dd MMMM yyyy");
}

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function monthLabel(year: number, month: number): string {
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

/** 465 -> "7h 45m" */
export function formatMinutes(min: number | null | undefined): string {
  if (min == null) return "—";
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}m`;
  return r === 0 ? `${h}h` : `${h}h ${r}m`;
}

export function minutesToHours(min: number): number {
  return Math.round((min / 60) * 100) / 100;
}
