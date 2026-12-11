/**
 * Domain types shared across the app.
 * These describe the shape of data regardless of where it comes from
 * (mock data today, a database or external API later).
 */

/** Which legal entity a job or invoice belongs to. */
export type Company = "main" | "subsidiary";

// ---------------------------------------------------------------------------
// Career ladder
// ---------------------------------------------------------------------------

export type CareerTierId = "apprentice" | "laborer" | "foreman" | "superintendent";

export interface CareerTier {
  id: CareerTierId;
  name: string;
  summary: string;
  /** Optional callout shown above the tier's titles. */
  callout?: { heading: string; body: string };
}

/**
 * start = first day, step = raise inside the tier,
 * promotion = move up to a new tier.
 */
export type CareerStepKind = "start" | "step" | "promotion";

export interface CareerLevel {
  id: string;
  /** Order on the ladder, 1 = first step. */
  rank: number;
  tier: CareerTierId;
  title: string;
  /** Spanish ladder only: the English title, shown under the Spanish one. */
  englishTitle?: string;
  kind: CareerStepKind;
  /** e.g. "Week 2", "~Year 3", "Appointed". A guide, not a promise. */
  typicalTiming: string;
  /** What it takes to reach this title. */
  toGetHere: string;
  /** What someone at this title can do. */
  responsibilities: string[];
  /** Raise in USD/hour on reaching this title. null = starting wage set at hire. */
  raisePerHour: number | null;
}

export interface CareerScorecardItem {
  title: string;
  description: string;
}

/** Everything on the published career ladder document. */
export interface CareerLadder {
  intro: string;
  howMovingUpWorks: { heading: string; body: string }[];
  tiers: CareerTier[];
  levels: CareerLevel[];
  scorecard: { intro: string; items: CareerScorecardItem[] };
  footnote: string;
}

// ---------------------------------------------------------------------------
// Employees
// ---------------------------------------------------------------------------


/** Crew comes from the Labor crew list; office is salaried or non-hourly staff. */
export type EmployeeKind = "crew" | "office";

/**
 * One person at the company. Crew members are the people on Labor > Crew and
 * pay (their rate lives there); office staff are kept in their own list.
 */
export interface Employee {
  id: string;
  name: string;
  title: string;
  kind: EmployeeKind;
  active: boolean;
  /** Crew: current hourly rate. */
  hourlyRate?: number;
  /** Office: weekly salary, when it is tracked in the app. */
  weeklySalary?: number;
  careerLevelId?: string;
  email?: string;
}

// ---------------------------------------------------------------------------
// Jobs
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// Invoices
// ---------------------------------------------------------------------------

/** What is saved. "Overdue" isn't saved: it's a sent invoice past its due date. */
export type InvoiceState = "draft" | "sent" | "paid" | "void";
/** What is shown: the saved state, or "overdue" when a sent invoice is past due. */
export type InvoiceStatus = InvoiceState | "overdue";

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface Invoice {
  id: string;
  /** Invoice number, e.g. "INV-1001". */
  number: string;
  /** The Labor job it bills, or null for a bill not tied to a job. */
  jobId: string | null;
  /** Who the invoice goes to (usually the job's client). */
  billTo: string;
  billToAddress?: string;
  company: Company;
  status: InvoiceState;
  /** ISO dates (YYYY-MM-DD). */
  issueDate: string;
  dueDate: string;
  /** Day the payment came in. */
  paidDate?: string;
  lineItems: InvoiceLineItem[];
  /** Printed at the bottom of the invoice, e.g. payment terms. */
  notes?: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Time off
// ---------------------------------------------------------------------------

export type TimeOffType = "vacation" | "sick" | "unpaid";

export type TimeOffStatus = "pending" | "approved" | "denied" | "cancelled";

export interface TimeOffRequest {
  id: string;
  /** The app user who asked for the time off. */
  userId: string;
  userName: string;
  type: TimeOffType;
  /** ISO dates (YYYY-MM-DD), inclusive. */
  startDate: string;
  endDate: string;
  /** Hours charged against the balance (8 per weekday in the range). */
  hours: number;
  note: string;
  status: TimeOffStatus;
  /** ISO timestamp. */
  submittedAt: string;
  reviewedById: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
}

/** Yearly hours a user is allowed for each type that has a balance. */
export interface TimeOffAllowance {
  userId: string;
  vacationHours: number;
  sickHours: number;
}

export interface TimeOffBalance {
  type: Exclude<TimeOffType, "unpaid">;
  allowance: number;
  /** Approved hours. */
  used: number;
  /** Hours in requests still waiting on approval (held against the balance). */
  pending: number;
  available: number;
}
