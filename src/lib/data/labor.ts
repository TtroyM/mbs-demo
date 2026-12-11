import "server-only";
import { db, isId, iso, locked, type Tx } from "@/lib/db";
import { getLanguage } from "@/lib/i18n/server";
import { laborWords } from "@/lib/i18n/words/labor";
import {
  CHANGE_ORDER_SEPARATOR,
  type JobDetails,
  type LaborData,
  type LaborJob,
  type LaborJobStatus,
  type LaborWorker,
} from "@/lib/labor/types";

/**
 * Labor: crew, pay rates, jobs and weekly hours, in the database
 * (tables workers, worker_rates, jobs, hours_entries, extra_hours).
 *
 * Saves run under one lock so two people saving at once take turns.
 */

const LOCK = "labor";

type Row = Record<string, unknown>;

/** Database row to a job. Blank optional details are left off, as before. */
function toJob(r: Row): LaborJob {
  const job: LaborJob = {
    id: r.id as string,
    name: r.name as string,
    budget: r.budget as number,
    status: r.status as LaborJobStatus,
    pauses: [],
    createdAt: iso(r.created_at as Date),
  };
  if (r.start_date) job.startDate = r.start_date as string;
  if (r.end_date) job.endDate = r.end_date as string;
  if (r.number) job.number = r.number as string;
  if (r.client) job.client = r.client as string;
  if (r.address) job.address = r.address as string;
  if (r.company) job.company = r.company as LaborJob["company"];
  if (r.foreman) job.foreman = r.foreman as string;
  if (r.estimated_hours) job.estimatedHours = r.estimated_hours as number;
  if (r.parent_job_id) job.changeOrder = { parentId: r.parent_job_id as string, name: job.name };
  return job;
}

/**
 * Puts each change order right after its main job (and its earlier change orders),
 * and gives it the full name, "Main job › Change order".
 */
function withChangeOrders(jobs: LaborJob[]): LaborJob[] {
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const result: LaborJob[] = [];
  for (const job of jobs) {
    if (job.changeOrder && byId.has(job.changeOrder.parentId)) continue;
    result.push(job);
    for (const co of jobs) {
      if (co.changeOrder?.parentId === job.id) {
        result.push({ ...co, name: `${job.name}${CHANGE_ORDER_SEPARATOR}${co.changeOrder.name}` });
      }
    }
  }
  return result;
}

/** Job details as columns. Blank values clear the column. */
function detailColumns(d: JobDetails) {
  return {
    number: d.number || null,
    client: d.client || null,
    address: d.address || null,
    company: d.company || null,
    foreman: d.foreman || null,
    estimated_hours: d.estimatedHours || null,
  };
}

export type StoreResult = { ok: true } | { ok: false; error: string };

// ---- reads -----------------------------------------------------------------

export async function getLaborData(): Promise<LaborData> {
  const sql = db();
  const [jobs, workers, rates, entries, extras, pauses] = await Promise.all([
    sql`select * from jobs order by seq`,
    sql`select * from workers order by seq`,
    sql`select worker_id, from_week, hourly from worker_rates order by from_week`,
    sql`select * from hours_entries order by week, updated_at`,
    sql`select job_id, worker_id, hours from extra_hours`,
    sql`select job_id, from_date, to_date from job_pauses order by from_date`,
  ]);
  const jobList = jobs.map(toJob);
  const byId = new Map(jobList.map((j) => [j.id, j]));
  for (const p of pauses) {
    byId.get(p.job_id)?.pauses.push(p.to_date ? { from: p.from_date, to: p.to_date } : { from: p.from_date });
  }
  return {
    jobs: withChangeOrders(jobList),
    workers: workers.map(
      (w): LaborWorker => ({
        id: w.id,
        name: w.name,
        rates: rates.filter((r) => r.worker_id === w.id).map((r) => ({ from: r.from_week, hourly: r.hourly })),
        burdenPerHour: w.burden_per_hour,
        active: w.active,
        createdAt: iso(w.created_at),
      }),
    ),
    entries: entries.map((e) => ({
      workerId: e.worker_id,
      jobId: e.job_id,
      week: e.week,
      hours: e.hours,
      updatedByName: e.updated_by_name,
      updatedAt: iso(e.updated_at),
    })),
    extras: extras.map((x) => ({ jobId: x.job_id, workerId: x.worker_id, hours: x.hours })),
  };
}

// ---- jobs ------------------------------------------------------------------

/** Main jobs need names no other main job has; a change order, one no other change order on its job has. */
const jobNameTaken = async (tx: Tx, name: string, parentId: string | null, exceptId: string | null = null) =>
  (
    await tx`
      select 1 from jobs
      where lower(name) = lower(${name})
        and parent_job_id is not distinct from ${parentId}::uuid
        and id is distinct from ${exceptId}::uuid`
  ).length > 0;

/**
 * Checks that a change order can go on this job: it exists and is a main job,
 * not a change order itself. Returns its client, address and company, which the
 * change order shares.
 */
async function parentDetails(tx: Tx, parentId: string): Promise<Row | null> {
  if (!isId(parentId)) return null;
  const [parent] = await tx`
    select client, address, company from jobs where id = ${parentId} and parent_job_id is null`;
  return parent ?? null;
}

export async function createLaborJob(input: {
  name: string;
  budget: number;
  startDate?: string;
  endDate?: string;
  details?: JobDetails;
  /** Makes it a change order on this main job. */
  parentId?: string;
}): Promise<LaborJob | "parent-gone" | null> {
  return locked(LOCK, async (tx) => {
    const parentId = input.parentId ?? null;
    const parent = parentId ? await parentDetails(tx, parentId) : null;
    if (parentId && !parent) return "parent-gone";
    if (await jobNameTaken(tx, input.name, parentId)) return null;
    const row: Row = {
      name: input.name,
      budget: input.budget,
      status: "ongoing",
      start_date: input.startDate || null,
      end_date: input.endDate || null,
      ...detailColumns(input.details ?? {}),
    };
    if (parent) Object.assign(row, { parent_job_id: parentId, client: parent.client, address: parent.address, company: parent.company });
    const [created] = await tx`insert into jobs ${tx(row)} returning *`;
    return toJob(created);
  });
}

export async function updateLaborJob(
  id: string,
  changes: {
    name?: string;
    budget?: number;
    status?: LaborJobStatus;
    /** "" clears the date. */
    startDate?: string;
    endDate?: string;
    details?: JobDetails;
    /** For a change order: the main job it belongs to. */
    parentId?: string;
  },
): Promise<StoreResult> {
  const terr = laborWords[await getLanguage()].err;
  if (!isId(id)) return { ok: false, error: terr.jobGone };
  return locked(LOCK, async (tx) => {
    const [job] = await tx`select id, parent_job_id from jobs where id = ${id}`;
    if (!job) return { ok: false, error: terr.jobGone };
    const isChangeOrder = Boolean(job.parent_job_id);
    const parentId: string | null = isChangeOrder ? (changes.parentId ?? job.parent_job_id) : null;
    const parent = parentId && parentId !== id ? await parentDetails(tx, parentId) : null;
    if (isChangeOrder && !parent) return { ok: false, error: terr.parentGone };
    if (changes.name && (await jobNameTaken(tx, changes.name, parentId, id))) {
      return { ok: false, error: isChangeOrder ? terr.changeOrderExists(changes.name) : terr.jobExists(changes.name) };
    }
    const set: Row = {};
    if (changes.name !== undefined) set.name = changes.name;
    if (changes.budget !== undefined) set.budget = changes.budget;
    if (changes.status !== undefined) set.status = changes.status;
    if (changes.startDate !== undefined) set.start_date = changes.startDate || null;
    if (changes.endDate !== undefined) set.end_date = changes.endDate || null;
    if (changes.details) Object.assign(set, detailColumns(changes.details));
    if (parent) {
      // A change order always shares its main job's client, address and company.
      Object.assign(set, { parent_job_id: parentId, client: parent.client, address: parent.address, company: parent.company });
    }
    if (Object.keys(set).length > 0) await tx`update jobs set ${tx(set)} where id = ${id}`;
    if (!isChangeOrder) {
      await tx`
        update jobs c set client = j.client, address = j.address, company = j.company
        from jobs j where j.id = ${id} and c.parent_job_id = j.id`;
    }
    return { ok: true };
  });
}

// ---- pausing ---------------------------------------------------------------

/**
 * Pauses an ongoing job from the given day, along with its ongoing change orders
 * that aren't paused already: the crew is pulled off the whole site.
 */
export async function pauseLaborJob(id: string, from: string): Promise<StoreResult> {
  const terr = laborWords[await getLanguage()].err;
  if (!isId(id)) return { ok: false, error: terr.jobGone };
  return locked(LOCK, async (tx) => {
    const [job] = await tx`select id, status from jobs where id = ${id}`;
    if (!job) return { ok: false, error: terr.jobGone };
    if (job.status !== "ongoing") return { ok: false, error: terr.pauseOnlyOngoing };
    const [open] = await tx`select 1 from job_pauses where job_id = ${id} and to_date is null`;
    if (open) return { ok: false, error: terr.alreadyPaused };
    const [overlap] = await tx`select 1 from job_pauses where job_id = ${id} and to_date >= ${from}::date`;
    if (overlap) return { ok: false, error: terr.pauseOverlaps };
    const changeOrders = await tx`
      select j.id from jobs j
      where j.parent_job_id = ${id} and j.status = 'ongoing'
        and not exists (
          select 1 from job_pauses p where p.job_id = j.id and (p.to_date is null or p.to_date >= ${from}::date))`;
    for (const jobId of [id, ...changeOrders.map((c) => c.id as string)]) {
      await tx`insert into job_pauses (job_id, from_date) values (${jobId}, ${from})`;
    }
    return { ok: true };
  });
}

/**
 * Resumes a paused job on the given day (the crew is back that day), along with
 * its paused change orders. A pause resumed on the day it started is dropped.
 */
export async function resumeLaborJob(id: string, on: string): Promise<StoreResult> {
  const terr = laborWords[await getLanguage()].err;
  if (!isId(id)) return { ok: false, error: terr.jobGone };
  return locked(LOCK, async (tx) => {
    const [open] = await tx`select from_date from job_pauses where job_id = ${id} and to_date is null`;
    if (!open) return { ok: false, error: terr.notPaused };
    if (on < open.from_date) return { ok: false, error: terr.resumeBeforePause };
    const ids = (await tx`select id from jobs where id = ${id} or parent_job_id = ${id}`).map((r) => r.id as string);
    await tx`delete from job_pauses where job_id in ${tx(ids)} and to_date is null and from_date >= ${on}::date`;
    await tx`update job_pauses set to_date = ${on}::date - 1 where job_id in ${tx(ids)} and to_date is null`;
    return { ok: true };
  });
}

// ---- crew ------------------------------------------------------------------

const workerNameTaken = async (tx: Tx, name: string, exceptId: string | null = null) =>
  (await tx`select 1 from workers where lower(name) = lower(${name}) and id is distinct from ${exceptId}::uuid`)
    .length > 0;

export async function createWorker(input: {
  name: string;
  hourly: number;
  burdenPerHour: number;
  from: string;
}): Promise<LaborWorker | null> {
  return locked(LOCK, async (tx) => {
    if (await workerNameTaken(tx, input.name)) return null;
    const [w] = await tx`
      insert into workers (name, burden_per_hour) values (${input.name}, ${input.burdenPerHour}) returning *`;
    await tx`insert into worker_rates (worker_id, from_week, hourly) values (${w.id}, ${input.from}, ${input.hourly})`;
    return {
      id: w.id,
      name: w.name,
      rates: [{ from: input.from, hourly: input.hourly }],
      burdenPerHour: w.burden_per_hour,
      active: w.active,
      createdAt: iso(w.created_at),
    };
  });
}

/** Adds a pay rate starting on the given Monday, replacing any rate that starts the same week. */
export async function setWorkerRate(id: string, from: string, hourly: number): Promise<StoreResult> {
  const terr = laborWords[await getLanguage()].err;
  if (!isId(id)) return { ok: false, error: terr.personGone };
  return locked(LOCK, async (tx) => {
    const [worker] = await tx`select id from workers where id = ${id}`;
    if (!worker) return { ok: false, error: terr.personGone };
    await tx`
      insert into worker_rates (worker_id, from_week, hourly) values (${id}, ${from}, ${hourly})
      on conflict (worker_id, from_week) do update set hourly = excluded.hourly`;
    return { ok: true };
  });
}

export async function updateWorker(
  id: string,
  changes: { name?: string; burdenPerHour?: number; active?: boolean },
): Promise<StoreResult> {
  const terr = laborWords[await getLanguage()].err;
  if (!isId(id)) return { ok: false, error: terr.personGone };
  return locked(LOCK, async (tx) => {
    const [worker] = await tx`select id from workers where id = ${id}`;
    if (!worker) return { ok: false, error: terr.personGone };
    if (changes.name && (await workerNameTaken(tx, changes.name, id))) {
      return { ok: false, error: terr.personExists(changes.name) };
    }
    const set: Row = {};
    if (changes.name !== undefined) set.name = changes.name;
    if (changes.burdenPerHour !== undefined) set.burden_per_hour = changes.burdenPerHour;
    if (changes.active !== undefined) set.active = changes.active;
    if (Object.keys(set).length > 0) await tx`update workers set ${tx(set)} where id = ${id}`;
    return { ok: true };
  });
}

// ---- hours -----------------------------------------------------------------

/**
 * Sets hours for the given worker/job cells in one week. A cell with 0 hours
 * removes that entry. Cells not listed are left alone.
 */
export async function saveWeekHours(
  week: string,
  cells: { workerId: string; jobId: string; hours: number }[],
  byName: string,
): Promise<StoreResult> {
  const terr = laborWords[await getLanguage()].err;
  return locked(LOCK, async (tx) => {
    const workerIds = new Set((await tx`select id from workers`).map((r) => r.id as string));
    const jobIds = new Set((await tx`select id from jobs`).map((r) => r.id as string));
    if (cells.some((c) => !workerIds.has(c.workerId) || !jobIds.has(c.jobId))) {
      return { ok: false, error: terr.changedWhileEditing };
    }
    for (const cell of cells) {
      if (cell.hours === 0) {
        await tx`
          delete from hours_entries
          where week = ${week} and worker_id = ${cell.workerId} and job_id = ${cell.jobId}`;
      } else {
        // Only an actual change updates who touched it last.
        await tx`
          insert into hours_entries (worker_id, job_id, week, hours, updated_by_name)
          values (${cell.workerId}, ${cell.jobId}, ${week}, ${cell.hours}, ${byName})
          on conflict (worker_id, job_id, week) do update
            set hours = excluded.hours, updated_by_name = excluded.updated_by_name, updated_at = now()
            where hours_entries.hours <> excluded.hours`;
      }
    }
    return { ok: true };
  });
}

export async function setExtraHours(jobId: string, workerId: string, hours: number): Promise<StoreResult> {
  const terr = laborWords[await getLanguage()].err;
  if (!isId(jobId) || !isId(workerId)) return { ok: false, error: terr.jobOrPersonGone };
  return locked(LOCK, async (tx) => {
    const [job] = await tx`select id from jobs where id = ${jobId}`;
    const [worker] = await tx`select id from workers where id = ${workerId}`;
    if (!job || !worker) return { ok: false, error: terr.jobOrPersonGone };
    if (hours > 0) {
      await tx`
        insert into extra_hours (job_id, worker_id, hours) values (${jobId}, ${workerId}, ${hours})
        on conflict (job_id, worker_id) do update set hours = excluded.hours`;
    } else {
      await tx`delete from extra_hours where job_id = ${jobId} and worker_id = ${workerId}`;
    }
    return { ok: true };
  });
}
