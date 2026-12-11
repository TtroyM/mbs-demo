"use server";

import { revalidatePath } from "next/cache";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { listForemanNames } from "@/lib/auth/local/user-store";
import {
  createLaborJob,
  createWorker,
  getLaborData,
  pauseLaborJob,
  resumeLaborJob,
  saveWeekHours,
  setExtraHours,
  setWorkerRate,
  updateLaborJob,
  updateWorker,
} from "@/lib/data/labor";
import { addDays, formatWeek, isWeekStart, parseIsoDate, todayIso, weekStart } from "@/lib/dates";
import type { JobDetails, LaborJobStatus } from "@/lib/labor/types";
import { getLanguage } from "@/lib/i18n/server";
import { laborWords } from "@/lib/i18n/words/labor";

// Every check happens here on the server. The UI hides what a role can't do,
// but these actions don't trust that.

export type FormResult = { ok: true; message: string } | { ok: false; error: string } | null;

const MAX_HOURS_PER_CELL = 100;
const HOURS_IN_A_WEEK = 168;
const MAX_MONEY = 100_000_000;

type LaborWords = (typeof laborWords)["en"];

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

/** Parses a number field; "" counts as 0. Returns null if it isn't a usable number. */
function number(formData: FormData, name: string, max: number): number | null {
  const raw = text(formData, name).replace(/[$,\s]/g, "");
  if (raw === "") return 0;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > max) return null;
  return Math.round(n * 100) / 100;
}

/** The data layer already words its errors in the person's language. */
function storeError(error: string, _t: LaborWords): FormResult {
  return { ok: false, error };
}

function refresh() {
  // Labor data also feeds the calendar and the profit and loss page.
  revalidatePath("/", "layout");
}

/** Reads the optional start and finish dates ("" when blank), or returns an error message. */
function jobDates(formData: FormData, t: LaborWords): { startDate: string; endDate: string } | string {
  const startDate = text(formData, "startDate");
  const endDate = text(formData, "endDate");
  if (startDate && !parseIsoDate(startDate)) return t.err.realStart;
  if (endDate && !parseIsoDate(endDate)) return t.err.realFinish;
  if (startDate && endDate && endDate < startDate) return t.err.finishBeforeStart;
  return { startDate, endDate };
}

/**
 * Reads the number, foreman and estimated hours, which main jobs and change orders both have,
 * or returns an error message. The foreman is required and must have the Foreman role.
 */
async function crewDetails(formData: FormData, t: LaborWords): Promise<JobDetails | string> {
  const jobNumber = text(formData, "number");
  const foreman = text(formData, "foreman");
  const estimatedHours = number(formData, "estimatedHours", 100_000);
  if (jobNumber.length > 20) return t.err.jobNumberLength;
  if (!foreman) return t.err.foremanRequired;
  if (!(await listForemanNames()).includes(foreman)) return t.err.foremanUnknown;
  if (estimatedHours === null) return t.err.estimatedHours;
  return { number: jobNumber, foreman, estimatedHours: estimatedHours || undefined };
}

/**
 * Reads a main job's details (number, client, address, company, foreman), or returns an error message.
 * The address and foreman are required. A change order takes its client, address and company from its job.
 */
async function jobDetails(formData: FormData, t: LaborWords): Promise<JobDetails | string> {
  const client = text(formData, "client");
  const address = text(formData, "address");
  const company = text(formData, "company");
  if (client.length > 80) return t.err.clientLength;
  if (!address) return t.err.addressRequired;
  if (address.length > 160) return t.err.addressLength;
  if (company && company !== "main" && company !== "subsidiary") return t.err.chooseCompany;
  const crew = await crewDetails(formData, t);
  if (typeof crew === "string") return crew;
  return { ...crew, client, address, company: (company || undefined) as JobDetails["company"] };
}

// ---- jobs ------------------------------------------------------------------

export async function addJob(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const t = laborWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "labor:manage_jobs")) return { ok: false, error: t.err.onlyAddJobs };

  const name = text(formData, "name");
  const budget = number(formData, "budget", MAX_MONEY);
  if (!name || name.length > 80) return { ok: false, error: t.err.jobName };
  if (budget === null) return { ok: false, error: t.err.budget };
  const dates = jobDates(formData, t);
  if (typeof dates === "string") return { ok: false, error: dates };

  const details = await jobDetails(formData, t);
  if (typeof details === "string") return { ok: false, error: details };

  const job = await createLaborJob({ name, budget, ...dates, details });
  if (!job || job === "parent-gone") return { ok: false, error: t.err.jobExists(name) };
  refresh();
  return { ok: true, message: t.ok.added(name) };
}

/** Adds a change order to a main job: its own budget, hours, foreman and dates. */
export async function addChangeOrder(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const t = laborWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "labor:manage_jobs")) return { ok: false, error: t.err.onlyAddJobs };

  const parentId = text(formData, "parentId");
  const name = text(formData, "name");
  const budget = number(formData, "budget", MAX_MONEY);
  if (!parentId) return { ok: false, error: t.err.parentGone };
  if (!name || name.length > 80) return { ok: false, error: t.err.changeOrderName };
  if (budget === null) return { ok: false, error: t.err.budget };
  const dates = jobDates(formData, t);
  if (typeof dates === "string") return { ok: false, error: dates };
  const details = await crewDetails(formData, t);
  if (typeof details === "string") return { ok: false, error: details };

  const job = await createLaborJob({ name, budget, ...dates, details, parentId });
  if (job === "parent-gone") return { ok: false, error: t.err.parentGone };
  if (!job) return { ok: false, error: t.err.changeOrderExists(name) };
  refresh();
  return { ok: true, message: t.ok.added(name) };
}

export async function updateJob(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const t = laborWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "labor:manage_jobs")) return { ok: false, error: t.err.onlyChangeJobs };

  const id = text(formData, "id");
  const name = text(formData, "name");
  const budget = number(formData, "budget", MAX_MONEY);
  const status = text(formData, "status") as LaborJobStatus;
  const data = await getLaborData();
  const existing = data.jobs.find((j) => j.id === id);
  const isChangeOrder = Boolean(existing?.changeOrder);
  if (!name || name.length > 80) return { ok: false, error: isChangeOrder ? t.err.changeOrderName : t.err.jobName };
  if (budget === null) return { ok: false, error: t.err.budget };
  if (status !== "ongoing" && status !== "complete") return { ok: false, error: t.err.chooseStatus };
  const dates = jobDates(formData, t);
  if (typeof dates === "string") return { ok: false, error: dates };
  // A change order shares its job's client, address and company, so its form leaves them out.
  const details = isChangeOrder ? await crewDetails(formData, t) : await jobDetails(formData, t);
  if (typeof details === "string") return { ok: false, error: details };
  const parentId = isChangeOrder ? text(formData, "parentId") || existing?.changeOrder?.parentId : undefined;

  // The company is set when the job is added. The edit form leaves it out, so keep it.
  if (!isChangeOrder) details.company = existing?.company;
  // A finished job needs a finish date so its profit lands in the right year.
  // Default to the Friday of its last week with hours (or today, if sooner).
  if (status === "complete" && !dates.endDate) {
    const lastWeek = data.entries
      .filter((e) => e.jobId === id && e.hours > 0)
      .map((e) => e.week)
      .sort()
      .at(-1);
    const today = todayIso();
    const lastWorkday = lastWeek ? addDays(lastWeek, 4) : today;
    dates.endDate = lastWorkday < today ? lastWorkday : today;
  }

  const result = await updateLaborJob(id, { name, budget, status, ...dates, details, parentId });
  if (!result.ok) return storeError(result.error, t);
  refresh();
  return { ok: true, message: t.ok.jobSaved };
}

/** Pauses a job (and its change orders) from the day the crew left. */
export async function pauseJob(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const t = laborWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "labor:manage_jobs")) return { ok: false, error: t.err.onlyChangeJobs };

  const id = text(formData, "id");
  const from = text(formData, "date");
  if (!parseIsoDate(from) || from > todayIso()) return { ok: false, error: t.err.pauseDate };
  const result = await pauseLaborJob(id, from);
  if (!result.ok) return storeError(result.error, t);
  refresh();
  return { ok: true, message: t.ok.paused };
}

/** Resumes a paused job (and its change orders) from the day the crew came back. */
export async function resumeJob(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const t = laborWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "labor:manage_jobs")) return { ok: false, error: t.err.onlyChangeJobs };

  const id = text(formData, "id");
  const on = text(formData, "date");
  if (!parseIsoDate(on) || on > todayIso()) return { ok: false, error: t.err.resumeDate };
  const result = await resumeLaborJob(id, on);
  if (!result.ok) return storeError(result.error, t);
  refresh();
  return { ok: true, message: t.ok.resumed };
}

// ---- crew ------------------------------------------------------------------

export async function addWorker(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const t = laborWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "labor:manage_crew")) return { ok: false, error: t.err.onlyAddPeople };

  const name = text(formData, "name");
  const hourly = number(formData, "hourly", 500);
  const burden = number(formData, "burden", 100);
  if (!name || name.length > 60) return { ok: false, error: t.err.personName };
  if (!hourly) return { ok: false, error: t.err.hourly };
  if (burden === null) return { ok: false, error: t.err.burden };

  // Their first rate covers every week, so hours entered for past weeks are priced too.
  const worker = await createWorker({ name, hourly, burdenPerHour: burden, from: "2000-01-03" });
  if (!worker) {
    const removed = (await getLaborData()).workers.some((w) => !w.active && w.name.toLowerCase() === name.toLowerCase());
    return { ok: false, error: removed ? t.err.personRemoved(name) : t.err.personExists(name) };
  }
  refresh();
  return { ok: true, message: t.ok.added(name) };
}

export async function changeRate(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const lang = await getLanguage();
  const t = laborWords[lang];
  const user = await getCurrentUser();
  if (!can(user, "labor:manage_crew")) return { ok: false, error: t.err.onlyChangePay };

  const id = text(formData, "id");
  const from = text(formData, "from");
  const hourly = number(formData, "hourly", 500);
  if (!hourly) return { ok: false, error: t.err.newHourly };
  if (!isWeekStart(from)) return { ok: false, error: t.err.chooseWeek };

  const result = await setWorkerRate(id, from, hourly);
  if (!result.ok) return storeError(result.error, t);
  refresh();
  return { ok: true, message: t.ok.rateStarts(formatWeek(from, lang)) };
}

export async function editWorker(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const t = laborWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "labor:manage_crew")) return { ok: false, error: t.err.onlyChangeCrew };

  const id = text(formData, "id");
  const name = text(formData, "name");
  const burden = number(formData, "burden", 100);
  if (!name || name.length > 60) return { ok: false, error: t.err.personName };
  if (burden === null) return { ok: false, error: t.err.burden };

  // Leaving the crew is done with Remove (see the employees actions), which also ends their login.
  const result = await updateWorker(id, { name, burdenPerHour: burden });
  if (!result.ok) return storeError(result.error, t);
  refresh();
  return { ok: true, message: t.ok.saved };
}

// ---- hours -----------------------------------------------------------------

/** Form fields are named `h|<workerId>|<jobId>`; each holds that cell's hours. */
export async function saveHours(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const lang = await getLanguage();
  const t = laborWords[lang];
  const user = await getCurrentUser();
  if (!can(user, "labor:edit_hours")) return { ok: false, error: t.err.cantChangeHours };

  const week = text(formData, "week");
  if (!isWeekStart(week)) return { ok: false, error: t.err.badWeek };
  if (week > addDays(weekStart(todayIso()), 7)) {
    return { ok: false, error: t.err.tooFarAhead };
  }

  const data = await getLaborData();
  const workerName = new Map(data.workers.map((w) => [w.id, w.name]));
  const cells: { workerId: string; jobId: string; hours: number }[] = [];
  const weekTotals = new Map<string, number>();

  for (const [field] of formData.entries()) {
    if (!field.startsWith("h|")) continue;
    const [, workerId, jobId] = field.split("|");
    const hours = number(formData, field, MAX_HOURS_PER_CELL);
    if (hours === null) {
      return {
        ok: false,
        error: t.err.checkHours(workerName.get(workerId), MAX_HOURS_PER_CELL),
      };
    }
    cells.push({ workerId, jobId, hours });
    weekTotals.set(workerId, (weekTotals.get(workerId) ?? 0) + hours);
  }

  // Include hours already saved on jobs that aren't on this form (e.g. completed jobs).
  const onForm = new Set(cells.map((c) => `${c.workerId}|${c.jobId}`));
  for (const e of data.entries) {
    if (e.week === week && !onForm.has(`${e.workerId}|${e.jobId}`)) {
      weekTotals.set(e.workerId, (weekTotals.get(e.workerId) ?? 0) + e.hours);
    }
  }
  for (const [workerId, total] of weekTotals) {
    if (total > HOURS_IN_A_WEEK) {
      return { ok: false, error: t.err.tooManyHours(workerName.get(workerId) ?? "", total) };
    }
  }

  const result = await saveWeekHours(week, cells, user.name);
  if (!result.ok) return storeError(result.error, t);
  refresh();
  return { ok: true, message: t.ok.hoursSaved(formatWeek(week, lang)) };
}

export async function saveExtraHours(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const t = laborWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "labor:edit_hours")) return { ok: false, error: t.err.cantChangeHours };

  const jobId = text(formData, "jobId");
  const workerId = text(formData, "workerId");
  const hours = number(formData, "hours", 500);
  if (hours === null) return { ok: false, error: t.err.extraHours };

  const result = await setExtraHours(jobId, workerId, hours);
  if (!result.ok) return storeError(result.error, t);
  refresh();
  return { ok: true, message: hours > 0 ? t.ok.extraSaved : t.ok.extraRemoved };
}
