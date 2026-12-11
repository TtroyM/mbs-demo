// Profit by year: completed jobs count in the year they finished, and shared
// costs from days with no job on site count in the year they fell in.
// Used by the Profit page and the dashboard, so both always show the same numbers.
// Safe to import from both server and client code.

import { finishDate, jobActivity, type JobSummary, type LaborSummary } from "./calc";
import type { LaborData } from "./types";

export interface Totals {
  contract: number;
  labor: number;
  overhead: number;
  equipment: number;
  expenses: number;
  /** Shared costs from weeks with no crew hours on any job (year totals only). */
  uncovered: number;
  /** Everything above, labor included. */
  cost: number;
  profit: number;
  margin: number;
  straightPay: number;
  overtimePremium: number;
  burden: number;
  hours: number;
  overtimeHours: number;
}

export interface CompletedJob extends JobSummary {
  first: string | null;
  finish: string;
}

export interface ProfitYear extends Totals {
  year: string;
  jobs: CompletedJob[];
}

export function totals(jobs: JobSummary[], uncovered = 0): Totals {
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const sum = (f: (j: JobSummary) => number) => round2(jobs.reduce((s, j) => s + f(j), 0));
  const contract = sum((j) => j.job.budget);
  const labor = sum((j) => j.laborCost);
  const overhead = sum((j) => j.overheadCost);
  const equipment = sum((j) => j.equipmentCost);
  const expenses = sum((j) => j.expenseCost);
  const cost = round2(labor + overhead + equipment + expenses + uncovered);
  const profit = round2(contract - cost);
  return {
    contract,
    labor,
    overhead,
    equipment,
    expenses,
    uncovered: round2(uncovered),
    cost,
    profit,
    margin: contract > 0 ? profit / contract : 0,
    straightPay: sum((j) => j.straightPay),
    overtimePremium: sum((j) => j.overtimePremium),
    burden: sum((j) => j.burden),
    hours: sum((j) => j.totalHours),
    overtimeHours: sum((j) => j.overtimeHours),
  };
}

/** Every year with completed jobs or uncovered costs, plus this year, newest first. */
export function profitYears(summary: LaborSummary, data: LaborData, today: string): ProfitYear[] {
  const activity = new Map(jobActivity(data, today).map((a) => [a.job.id, a]));
  const completed: CompletedJob[] = summary.jobs
    .filter((j) => j.job.status === "complete")
    .map((j) => {
      const a = activity.get(j.job.id)!;
      return { ...j, first: a.first, finish: finishDate(a) };
    });

  // Days with overhead but no job on site: a company cost in the year they fell in.
  const uncoveredByYear = new Map<string, number>();
  for (const u of summary.uncovered) {
    const y = u.month.slice(0, 4);
    uncoveredByYear.set(y, (uncoveredByYear.get(y) ?? 0) + u.overhead + u.equipment + u.expenses);
  }

  const yearKeys = [
    ...new Set([today.slice(0, 4), ...completed.map((j) => j.finish.slice(0, 4)), ...uncoveredByYear.keys()]),
  ]
    .sort()
    .reverse();
  return yearKeys.map((year) => {
    const jobs = completed.filter((j) => j.finish.startsWith(year)).sort((a, b) => b.remaining - a.remaining);
    return { year, jobs, ...totals(jobs, uncoveredByYear.get(year) ?? 0) };
  });
}
