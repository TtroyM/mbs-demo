import { addDays, eachDay, isWeekend } from "@/lib/dates";
import { allocateCosts, type UncoveredMonth } from "@/lib/expenses/calc";
import type { CostData } from "@/lib/expenses/types";
import { pausedOn, type LaborData, type LaborJob, type LaborWorker } from "./types";

// The spreadsheet's math, with one change: overtime counts a worker's total
// hours across ALL jobs in a calendar week (federal rule), not each job alone.
//
// For one worker in one week with H total hours across jobs:
//   straight pay  = H × rate
//   OT premium    = max(0, H − 40) × rate × 0.5   (makes OT hours 1.5×)
//   taxes/ins.    = H × burdenPerHour
// Each job is charged its share of the OT premium in proportion to its hours.
// With a single job this is exactly the sheet's formula.

export const OVERTIME_AFTER_HOURS = 40;
export const OVERTIME_MULTIPLIER = 1.5;

/** The worker's hourly rate for a given week (the latest rate that started on or before it). */
export function rateFor(worker: LaborWorker, week: string): number {
  let rate = worker.rates[0]?.hourly ?? 0;
  for (const r of worker.rates) if (r.from <= week) rate = r.hourly;
  return rate;
}

export function currentRate(worker: LaborWorker, today: string): number {
  return rateFor(worker, today);
}

export interface WorkerLine {
  workerId: string;
  /** Hours per week on this job. */
  weeks: Map<string, number>;
  extraHours: number;
  totalHours: number;
  overtimeHours: number;
  cost: number;
  /** cost = straightPay + overtimePremium + burden */
  straightPay: number;
  overtimePremium: number;
  burden: number;
}

export interface JobSummary {
  job: LaborJob;
  totalHours: number;
  overtimeHours: number;
  laborCost: number;
  /** Equipment charged to this job, plus its share of shared equipment. */
  equipmentCost: number;
  /** Other expenses charged to this job, plus its share of shared ones. */
  expenseCost: number;
  /** This job's share of fixed overhead (split evenly, day by day, across the jobs on site). */
  overheadCost: number;
  /** Labor + equipment + expenses + overhead. */
  totalCost: number;
  /** Budget minus total cost: the job's profit (or loss) after everything. */
  remaining: number;
  /** Remaining as a share of budget (0–1), or 0 with no budget. */
  margin: number;
  lines: WorkerLine[];
  /** Weeks with any hours on this job, oldest first. */
  weeks: string[];
  /** laborCost split three ways (straight time, the extra half for overtime, taxes and insurance). */
  straightPay: number;
  overtimePremium: number;
  burden: number;
}

export interface LaborSummary {
  jobs: JobSummary[];
  totalHours: number;
  laborCost: number;
  /** Labor cost per hour worked, including overtime and taxes/insurance. */
  averageCostPerHour: number;
  /** Remaining profit on completed jobs, after all costs. */
  closedProfit: number;
  /** Past days' shared costs with no job on site to land on, by month. */
  uncovered: UncoveredMonth[];
  /** Shared costs dated after today, waiting for those days to come. */
  pendingShared: number;
  /** Monday overhead started counting from, or null before any hours are logged. */
  overheadSince: string | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function summarize(data: LaborData, costs: CostData, today: string): LaborSummary {
  const allocation = allocateCosts(data.jobs, data.entries, costs, today);
  const workers = new Map(data.workers.map((w) => [w.id, w]));

  // Total hours per worker per week, across every job.
  const weekTotals = new Map<string, number>();
  const key = (workerId: string, week: string) => `${workerId}|${week}`;
  for (const e of data.entries) {
    weekTotals.set(key(e.workerId, e.week), (weekTotals.get(key(e.workerId, e.week)) ?? 0) + e.hours);
  }

  const jobs: JobSummary[] = data.jobs.map((job) => {
    const lines = new Map<string, WorkerLine>();
    const line = (workerId: string) => {
      let l = lines.get(workerId);
      if (!l) {
        l = {
          workerId,
          weeks: new Map(),
          extraHours: 0,
          totalHours: 0,
          overtimeHours: 0,
          cost: 0,
          straightPay: 0,
          overtimePremium: 0,
          burden: 0,
        };
        lines.set(workerId, l);
      }
      return l;
    };
    const weeks = new Set<string>();

    for (const e of data.entries) {
      if (e.jobId !== job.id || e.hours <= 0) continue;
      const worker = workers.get(e.workerId);
      if (!worker) continue;
      const total = weekTotals.get(key(e.workerId, e.week)) ?? e.hours;
      const share = total > 0 ? e.hours / total : 0;
      const overtime = Math.max(0, total - OVERTIME_AFTER_HOURS) * share;
      const rate = rateFor(worker, e.week);

      const l = line(e.workerId);
      l.weeks.set(e.week, (l.weeks.get(e.week) ?? 0) + e.hours);
      l.totalHours += e.hours;
      l.overtimeHours += overtime;
      l.straightPay += e.hours * rate;
      l.overtimePremium += overtime * rate * (OVERTIME_MULTIPLIER - 1);
      l.burden += e.hours * worker.burdenPerHour;
      l.cost += e.hours * rate + overtime * rate * (OVERTIME_MULTIPLIER - 1) + e.hours * worker.burdenPerHour;
      weeks.add(e.week);
    }

    for (const x of data.extras) {
      if (x.jobId !== job.id || x.hours <= 0) continue;
      const worker = workers.get(x.workerId);
      if (!worker) continue;
      const l = line(x.workerId);
      l.extraHours += x.hours;
      l.totalHours += x.hours;
      l.straightPay += x.hours * currentRate(worker, today);
      l.burden += x.hours * worker.burdenPerHour;
      l.cost += x.hours * (currentRate(worker, today) + worker.burdenPerHour);
    }

    const lineList = [...lines.values()].map((l) => ({ ...l, cost: round2(l.cost) }));
    const laborCost = round2(lineList.reduce((s, l) => s + l.cost, 0));
    const other = allocation.byJob.get(job.id)!;
    const totalCost = round2(laborCost + other.equipment + other.expenses + other.overhead);
    const remaining = round2(job.budget - totalCost);
    return {
      job,
      lines: lineList,
      weeks: [...weeks].sort(),
      totalHours: lineList.reduce((s, l) => s + l.totalHours, 0),
      overtimeHours: lineList.reduce((s, l) => s + l.overtimeHours, 0),
      laborCost,
      equipmentCost: other.equipment,
      expenseCost: other.expenses,
      overheadCost: other.overhead,
      totalCost,
      remaining,
      margin: job.budget > 0 ? remaining / job.budget : 0,
      straightPay: round2(lineList.reduce((s, l) => s + l.straightPay, 0)),
      overtimePremium: round2(lineList.reduce((s, l) => s + l.overtimePremium, 0)),
      // Whatever rounding leaves over goes to taxes/insurance, so the three parts always add up to laborCost.
      burden: round2(
        laborCost -
          round2(lineList.reduce((s, l) => s + l.straightPay, 0)) -
          round2(lineList.reduce((s, l) => s + l.overtimePremium, 0)),
      ),
    };
  });

  const totalHours = jobs.reduce((s, j) => s + j.totalHours, 0);
  const laborCost = round2(jobs.reduce((s, j) => s + j.laborCost, 0));
  return {
    jobs,
    totalHours,
    laborCost,
    averageCostPerHour: totalHours > 0 ? laborCost / totalHours : 0,
    closedProfit: round2(jobs.filter((j) => j.job.status === "complete").reduce((s, j) => s + j.remaining, 0)),
    uncovered: allocation.uncovered,
    pendingShared: allocation.pending,
    overheadSince: allocation.overheadSince,
  };
}

// ---- when each job was going (for the calendars) ---------------------------

export interface JobActivity {
  job: LaborJob;
  /** Workdays (Monday to Friday) the job was going. */
  days: Set<string>;
  first: string | null;
  last: string | null;
  /** Hours on this job per week (keyed by Monday). */
  weekHours: Map<string, number>;
}

/**
 * Which days each job was going. A week with hours counts Monday to Friday of
 * that week. A start date (and finish date, if set) adds every workday between
 * them; an ongoing job with a start date but no finish runs through today.
 * Paused days are left out, unless the crew logged hours that week.
 */
export function jobActivity(data: LaborData, today: string): JobActivity[] {
  return data.jobs.map((job) => {
    const weekHours = new Map<string, number>();
    for (const e of data.entries) {
      if (e.jobId === job.id && e.hours > 0) weekHours.set(e.week, (weekHours.get(e.week) ?? 0) + e.hours);
    }

    const days = new Set<string>();
    for (const week of weekHours.keys()) for (let i = 0; i < 5; i++) days.add(addDays(week, i));

    if (job.startDate) {
      const lastHoursDay = [...days].sort().at(-1);
      const end =
        job.endDate ??
        (job.status === "ongoing"
          ? (today > job.startDate ? today : job.startDate)
          : (lastHoursDay && lastHoursDay > job.startDate ? lastHoursDay : job.startDate));
      // Guard against a typo'd date spanning decades.
      if (end >= job.startDate && end <= addDays(job.startDate, 3 * 366)) {
        for (const d of eachDay(job.startDate, end)) if (!isWeekend(d) && !pausedOn(job, d)) days.add(d);
      }
    }

    const sorted = [...days].sort();
    return { job, days, first: sorted[0] ?? null, last: sorted.at(-1) ?? null, weekHours };
  });
}

/** The day a completed job finished, used to place its profit in a year. */
export function finishDate(activity: JobActivity): string {
  return activity.job.endDate ?? activity.last ?? activity.job.createdAt.slice(0, 10);
}

/** Hours rounded for display: "36.2", "31.75", "40". */
export function formatHoursValue(hours: number): string {
  return hours.toLocaleString("en-US", { maximumFractionDigits: 2 });
}
