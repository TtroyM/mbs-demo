// Labor tracking: crew, jobs, and weekly hours. Replaces the
// "May Building Solutions LLC Cost Breakdown" spreadsheet.
// Safe to import from both server and client code.

export type LaborJobStatus = "ongoing" | "complete";

/** Which company the job is under. */
export type JobCompany = "main" | "subsidiary";

/** Job details that used to live on the separate Jobs page. All optional. */
export interface JobDetails {
  /** Job number, e.g. "J-1001". */
  number?: string;
  client?: string;
  address?: string;
  company?: JobCompany;
  /** Foreman running the job. */
  foreman?: string;
  /** Crew hours the job was bid at. The foreman scorecard passes within 10% of it. */
  estimatedHours?: number;
}

/** Put between a job's name and its change order's name, e.g. "Smith House › Back deck". */
export const CHANGE_ORDER_SEPARATOR = " › ";

export interface LaborJob extends JobDetails {
  id: string;
  /**
   * The name shown everywhere. For a change order it is the main job's name and the
   * change order's own name together, e.g. "Smith House › Back deck".
   */
  name: string;
  /**
   * Set when this is a change order on another job. It has its own budget, hours,
   * foreman and status, and shares the main job's client, address and company.
   */
  changeOrder?: {
    /** The main job it belongs to. */
    parentId: string;
    /** Its own name, as typed (without the main job's name). */
    name: string;
  };
  /** Contract budget in dollars. */
  budget: number;
  status: LaborJobStatus;
  /** First day on site (YYYY-MM-DD). Optional: without it, the first week with hours is used. */
  startDate?: string;
  /** Last day on site, planned or actual. Optional: without it, the last week with hours is used. */
  endDate?: string;
  /**
   * Times the crew was pulled off, oldest first. Paused days take no share of
   * overhead or shared costs. Hours and costs tied to the job still count.
   */
  pauses: JobPause[];
  createdAt: string;
}

export interface JobPause {
  /** First paused day (YYYY-MM-DD). */
  from: string;
  /** Last paused day. Missing while the job is still paused. */
  to?: string;
}

/** True when the job was paused on this day. */
export function pausedOn(job: Pick<LaborJob, "pauses">, day: string): boolean {
  return job.pauses.some((p) => p.from <= day && (!p.to || day <= p.to));
}

/** The pause still going (not resumed yet), if any. */
export function openPause(job: Pick<LaborJob, "pauses" | "status">): JobPause | undefined {
  return job.status === "ongoing" ? job.pauses.find((p) => !p.to) : undefined;
}

export interface PayRate {
  /** Monday of the first week this rate applies to (YYYY-MM-DD). */
  from: string;
  hourly: number;
}

export interface LaborWorker {
  id: string;
  name: string;
  /** Pay rates over time, oldest first. A raise adds a new entry. */
  rates: PayRate[];
  /** Payroll taxes and insurance, in dollars per hour worked. */
  burdenPerHour: number;
  /** Inactive workers stay on past jobs but drop off the weekly hours sheet. */
  active: boolean;
  createdAt: string;
}

/** Hours one worker put in on one job during one week. */
export interface HoursEntry {
  workerId: string;
  jobId: string;
  /** Monday of the week (YYYY-MM-DD). */
  week: string;
  hours: number;
  updatedByName: string;
  updatedAt: string;
}

/**
 * Hours added to a job outside the weekly sheet (the spreadsheet's
 * "Additional Hours" column). Paid at straight time, never overtime.
 */
export interface ExtraHours {
  workerId: string;
  jobId: string;
  hours: number;
}

export interface LaborData {
  jobs: LaborJob[];
  workers: LaborWorker[];
  entries: HoursEntry[];
  extras: ExtraHours[];
}

export const JOB_COMPANY_LABELS: Record<JobCompany, string> = {
  main: "Main company",
  subsidiary: "Subsidiary",
};

export const LABOR_JOB_STATUS_LABELS: Record<LaborJobStatus, string> = {
  ongoing: "Ongoing",
  complete: "Complete",
};
