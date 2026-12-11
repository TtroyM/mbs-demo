import { localeFor, type Language } from "@/lib/i18n";

// Date helpers for ISO calendar dates (YYYY-MM-DD). All math is done in UTC
// so results never shift with the server's or browser's timezone.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export const HOURS_PER_WORKDAY = 8;

/** Parses YYYY-MM-DD; returns null for anything that isn't a real date. */
export function parseIsoDate(value: unknown): Date | null {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null;
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Today's date where the server is running, as YYYY-MM-DD. */
export function todayIso(): string {
  const now = new Date();
  return toIsoDate(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

export function addDays(iso: string, days: number): string {
  const date = parseIsoDate(iso)!;
  date.setUTCDate(date.getUTCDate() + days);
  return toIsoDate(date);
}

export function isWeekend(iso: string): boolean {
  const day = parseIsoDate(iso)!.getUTCDay();
  return day === 0 || day === 6;
}

/** Every date from start to end, inclusive. */
export function eachDay(start: string, end: string): string[] {
  const days: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) days.push(d);
  return days;
}

/** Number of Monday–Friday days from start to end, inclusive. */
export function countWorkdays(start: string, end: string): number {
  return eachDay(start, end).filter((d) => !isWeekend(d)).length;
}

/** "2026-11" for a YYYY-MM-DD date. */
export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

/** Parses "YYYY-MM"; returns null if invalid. */
export function parseMonthKey(value: unknown): { year: number; month: number } | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}$/.test(value)) return null;
  const [year, month] = value.split("-").map(Number);
  return month >= 1 && month <= 12 ? { year, month } : null;
}

export function shiftMonth(key: string, delta: number): string {
  const { year, month } = parseMonthKey(key)!;
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return toIsoDate(date).slice(0, 7);
}

export function formatMonth(key: string, lang: Language = "en"): string {
  const { year, month } = parseMonthKey(key)!;
  const text = new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(localeFor(lang), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  // Spanish months come back lowercase ("noviembre de 2026"); a heading wants "Noviembre de 2026".
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * The weeks (Monday first, like the hours sheet) that cover a month, padded
 * with days from the neighbouring months so every week has 7 days.
 */
export function monthWeeks(key: string): string[][] {
  const { year, month } = parseMonthKey(key)!;
  const first = new Date(Date.UTC(year, month - 1, 1));
  const last = new Date(Date.UTC(year, month, 0));
  const sinceMonday = (d: Date) => (d.getUTCDay() + 6) % 7;
  const start = addDays(toIsoDate(first), -sinceMonday(first));
  const end = addDays(toIsoDate(last), 6 - sinceMonday(last));

  const days = eachDay(start, end);
  const weeks: string[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return weeks;
}

/** "Nov 24, 2026", "Nov 24 – 26, 2026", "Nov 30 – Dec 2, 2026", "Dec 30, 2026 – Jan 2, 2027". */
export function formatDateRange(start: string, end: string, lang: Language = "en"): string {
  const monthDay = (iso: string) =>
    parseIsoDate(iso)!.toLocaleDateString(localeFor(lang), { month: "short", day: "numeric", timeZone: "UTC" });
  const year = (iso: string) => iso.slice(0, 4);

  if (start === end) return `${monthDay(start)}, ${year(start)}`;
  if (year(start) !== year(end)) return `${monthDay(start)}, ${year(start)} – ${monthDay(end)}, ${year(end)}`;
  const endPart = start.slice(0, 7) === end.slice(0, 7) ? String(Number(end.slice(8))) : monthDay(end);
  return `${monthDay(start)} – ${endPart}, ${year(end)}`;
}

/** Monday of the week containing this date (weeks run Monday to Sunday). */
export function weekStart(iso: string): string {
  const day = parseIsoDate(iso)!.getUTCDay(); // 0 = Sunday
  return addDays(iso, day === 0 ? -6 : 1 - day);
}

/** True if the value is a real date that falls on a Monday. */
export function isWeekStart(value: unknown): value is string {
  const date = parseIsoDate(value);
  return date !== null && date.getUTCDay() === 1;
}

/** "Nov 10 – 16, 2026" for the week starting on that Monday. */
export function formatWeek(monday: string, lang: Language = "en"): string {
  return formatDateRange(monday, addDays(monday, 6), lang);
}

/** "Nov 10" for the week starting on that Monday, for tight column headers. */
export function formatWeekShort(monday: string, lang: Language = "en"): string {
  return parseIsoDate(monday)!.toLocaleDateString(localeFor(lang), { month: "short", day: "numeric", timeZone: "UTC" });
}
