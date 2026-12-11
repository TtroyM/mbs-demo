// Overhead, equipment, and other expenses. Safe to import from both server and client code.

/** Fixed costs that come out every period no matter what jobs are going. */
export type OverheadPeriod = "week" | "month" | "year";

export interface OverheadItem {
  id: string;
  name: string;
  amount: number;
  per: OverheadPeriod;
  /** First day this cost applies (YYYY-MM-DD). Optional: blank means it always has. */
  from?: string;
  /** Last day this cost applies. Optional: blank means it still does. */
  to?: string;
}

export type EquipmentPeriod = "hour" | "day" | "week" | "month" | "once";

export interface EquipmentCost {
  id: string;
  name: string;
  /** Cost per period (or the whole cost, for "once"). */
  rate: number;
  per: EquipmentPeriod;
  /** First day it was on hand (YYYY-MM-DD). */
  start: string;
  /** How many hours/days/weeks/months. null means still on hand: it adds up through today. */
  quantity: number | null;
  /** The job it was for, or null to split it across jobs like overhead. */
  jobId: string | null;
  enteredById: string;
  enteredByName: string;
  createdAt: string;
}

export interface OtherExpense {
  id: string;
  description: string;
  amount: number;
  /** Day the money was spent (YYYY-MM-DD). */
  date: string;
  /** The job it was for, or null to split it across jobs like overhead. */
  jobId: string | null;
  enteredById: string;
  enteredByName: string;
  createdAt: string;
}

export interface CostData {
  overhead: OverheadItem[];
  equipment: EquipmentCost[];
  expenses: OtherExpense[];
}

// Labels for periods and units live in src/lib/i18n/words/expenses.ts.
