import { addDays, eachDay, monthKey, parseIsoDate, toIsoDate } from "@/lib/dates";
import { pausedOn, type HoursEntry, type LaborJob } from "@/lib/labor/types";
import type { CostData, EquipmentCost, OverheadItem } from "./types";

// How overhead and shared costs land on jobs, day by day:
//
//   1. Each overhead item is turned into a daily cost (a month's cost is
//      spread over the year's days, so 12 months add up to exactly 12 bills).
//   2. Each day's shared costs (overhead, plus equipment and expenses not tied
//      to one job) are split evenly across the jobs on site that day. A job
//      only carries overhead for the days it was going: a 2-week job carries
//      about 2 weeks of it (less when other jobs ran alongside), never a month.
//      A paused job (crew pulled off) isn't on site on its paused days.
//   3. A past day with no job on site has nobody to carry its costs. Those show
//      on Profit and loss as a company-level cost for that year.
//
// A job is on site from its start date (or the Monday of its first week with
// hours, if earlier) through its finish date (or the Sunday of its last week
// with hours, if later). An ongoing job runs through today.
//
// Overhead is counted from the first week anyone logged hours in the app, so
// the months before the app was in use don't show up as uncovered overhead.

const DAYS_PER_YEAR = 365.25;

export function overheadPerDay(item: Pick<OverheadItem, "amount" | "per">): number {
  switch (item.per) {
    case "week":
      return item.amount / 7;
    case "month":
      return (item.amount * 12) / DAYS_PER_YEAR;
    case "year":
      return item.amount / DAYS_PER_YEAR;
  }
}

export function overheadPerWeek(item: Pick<OverheadItem, "amount" | "per">): number {
  return overheadPerDay(item) * 7;
}

export function overheadPerMonth(item: Pick<OverheadItem, "amount" | "per">): number {
  return (overheadPerDay(item) * DAYS_PER_YEAR) / 12;
}

/** Same day of the month, n months later (clamped to the month's last day). */
export function addMonths(iso: string, n: number): string {
  const d = parseIsoDate(iso)!;
  const day = d.getUTCDate();
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return toIsoDate(target);
}

function daysBetween(start: string, end: string): number {
  return Math.round((parseIsoDate(end)!.getTime() - parseIsoDate(start)!.getTime()) / 86_400_000);
}

export interface EquipmentTotal {
  cost: number;
  /** First and last day the cost covers. */
  start: string;
  end: string;
  /** How many periods were charged, e.g. 3 (weeks). */
  units: number;
  /** True when it's still on hand and the cost grows each period. */
  running: boolean;
}

/**
 * What a piece of equipment has cost. With a quantity it's rate × quantity.
 * Without one it's still on hand, charged for every period started through
 * today (a rental billed weekly is charged for the whole week once it starts).
 */
export function equipmentTotal(e: EquipmentCost, today: string): EquipmentTotal {
  const round2 = (n: number) => Math.round(n * 100) / 100;
  if (e.per === "once") return { cost: e.rate, start: e.start, end: e.start, units: 1, running: false };
  if (e.per === "hour") {
    const units = e.quantity ?? 0;
    return { cost: round2(e.rate * units), start: e.start, end: e.start, units, running: false };
  }

  if (e.quantity !== null) {
    const q = e.quantity;
    const days =
      e.per === "day" ? Math.ceil(q) : e.per === "week" ? Math.ceil(q * 7) : Math.max(1, daysBetween(e.start, addMonths(e.start, Math.ceil(q))));
    return { cost: round2(e.rate * q), start: e.start, end: addDays(e.start, Math.max(1, days) - 1), units: q, running: false };
  }

  // Still on hand.
  if (e.start > today) return { cost: 0, start: e.start, end: e.start, units: 0, running: true };
  const daysOnHand = daysBetween(e.start, today) + 1;
  let units: number;
  if (e.per === "day") units = daysOnHand;
  else if (e.per === "week") units = Math.ceil(daysOnHand / 7);
  else {
    units = 0;
    while (addMonths(e.start, units) <= today) units++;
  }
  return { cost: round2(e.rate * units), start: e.start, end: today, units, running: true };
}

export interface JobCosts {
  equipment: number;
  expenses: number;
  overhead: number;
}

export interface UncoveredMonth {
  /** "2026-11" */
  month: string;
  overhead: number;
  equipment: number;
  expenses: number;
}

export interface Allocation {
  byJob: Map<string, JobCosts>;
  /** Past days' shared costs with no job on site to carry them, by month. */
  uncovered: UncoveredMonth[];
  /** Shared costs dated after today. They land on jobs when those days come. */
  pending: number;
  /** Monday overhead started counting from, or null before any hours are logged. */
  overheadSince: string | null;
}

type Shared = { overhead: number; equipment: number; expenses: number };

/** Longest a job can be on site, so a typo'd date can't spread it over decades. */
const MAX_JOB_DAYS = 3 * 366;

/** First and last day each job was on site. A job with no start date and no hours has none. */
export function jobSpans(
  jobs: LaborJob[],
  entries: HoursEntry[],
  today: string,
): Map<string, { start: string; end: string }> {
  const weeks = new Map<string, string[]>();
  for (const e of entries) {
    if (e.hours <= 0) continue;
    const list = weeks.get(e.jobId) ?? [];
    list.push(e.week);
    weeks.set(e.jobId, list);
  }
  const present = (xs: (string | undefined)[]) => xs.filter((x): x is string => !!x).sort();

  const spans = new Map<string, { start: string; end: string }>();
  for (const job of jobs) {
    const w = (weeks.get(job.id) ?? []).sort();
    const start = present([job.startDate, w[0]])[0];
    if (!start) continue;
    let end = present([
      start,
      job.endDate,
      w.length ? addDays(w.at(-1)!, 6) : undefined,
      job.status === "ongoing" ? today : undefined,
    ]).at(-1)!;
    const limit = addDays(start, MAX_JOB_DAYS);
    if (end > limit) end = limit;
    spans.set(job.id, { start, end });
  }
  return spans;
}

export function allocateCosts(
  jobs: LaborJob[],
  entries: HoursEntry[],
  costs: CostData,
  today: string,
): Allocation {
  const jobIds = new Set(jobs.map((j) => j.id));
  const byJob = new Map<string, JobCosts>(jobs.map((j) => [j.id, { equipment: 0, expenses: 0, overhead: 0 }]));
  const spans = [...jobSpans(jobs, entries, today)];
  const jobById = new Map(jobs.map((j) => [j.id, j]));
  const parentOf = new Map(jobs.flatMap((j) => (j.changeOrder ? [[j.id, j.changeOrder.parentId] as const] : [])));

  const shared = new Map<string, Shared>();
  const addShared = (day: string, key: keyof Shared, amount: number) => {
    const s = shared.get(day) ?? { overhead: 0, equipment: 0, expenses: 0 };
    s[key] += amount;
    shared.set(day, s);
  };

  // Overhead: every day from the first week with hours through today.
  const overheadSince =
    entries
      .filter((e) => e.hours > 0 && jobIds.has(e.jobId))
      .map((e) => e.week)
      .sort()[0] ?? null;
  if (overheadSince) {
    for (const item of costs.overhead) {
      const from = item.from && item.from > overheadSince ? item.from : overheadSince;
      const to = item.to && item.to < today ? item.to : today;
      if (to < from || item.amount <= 0) continue;
      const perDay = overheadPerDay(item);
      for (const day of eachDay(from, to)) addShared(day, "overhead", perDay);
    }
  }

  // Equipment: a job's own goes straight to it; shared is spread over the days it covers.
  for (const e of costs.equipment) {
    const total = equipmentTotal(e, today);
    if (total.cost <= 0) continue;
    if (e.jobId && jobIds.has(e.jobId)) {
      byJob.get(e.jobId)!.equipment += total.cost;
      continue;
    }
    const days = eachDay(total.start, total.end);
    for (const day of days) addShared(day, "equipment", total.cost / days.length);
  }

  // Other expenses: a job's own goes straight to it; shared lands on the day it was spent.
  for (const x of costs.expenses) {
    if (x.amount <= 0) continue;
    if (x.jobId && jobIds.has(x.jobId)) byJob.get(x.jobId)!.expenses += x.amount;
    else addShared(x.date, "expenses", x.amount);
  }

  // Split each day's shared costs evenly across the jobs on site that day.
  const uncovered = new Map<string, Shared>();
  let pending = 0;
  for (const [day, s] of shared) {
    if (day > today) {
      pending += s.overhead + s.equipment + s.expenses;
      continue;
    }
    // A change order is on the same site as its main job, so while the main job is
    // going it doesn't take a share of its own. On days only the change order runs, it does.
    const going = spans.filter(
      ([jobId, span]) => span.start <= day && day <= span.end && !pausedOn(jobById.get(jobId)!, day),
    );
    const goingIds = new Set(going.map(([jobId]) => jobId));
    const onSite = going.filter(([jobId]) => {
      const parentId = parentOf.get(jobId);
      return !parentId || !goingIds.has(parentId);
    });
    if (onSite.length > 0) {
      for (const [jobId] of onSite) {
        const c = byJob.get(jobId)!;
        c.overhead += s.overhead / onSite.length;
        c.equipment += s.equipment / onSite.length;
        c.expenses += s.expenses / onSite.length;
      }
    } else {
      const month = monthKey(day);
      const u = uncovered.get(month) ?? { overhead: 0, equipment: 0, expenses: 0 };
      u.overhead += s.overhead;
      u.equipment += s.equipment;
      u.expenses += s.expenses;
      uncovered.set(month, u);
    }
  }

  const round2 = (n: number) => Math.round(n * 100) / 100;
  for (const c of byJob.values()) {
    c.equipment = round2(c.equipment);
    c.expenses = round2(c.expenses);
    c.overhead = round2(c.overhead);
  }
  return {
    byJob,
    uncovered: [...uncovered]
      .map(([month, u]) => ({
        month,
        overhead: round2(u.overhead),
        equipment: round2(u.equipment),
        expenses: round2(u.expenses),
      }))
      .sort((a, b) => a.month.localeCompare(b.month)),
    pending: round2(pending),
    overheadSince,
  };
}
