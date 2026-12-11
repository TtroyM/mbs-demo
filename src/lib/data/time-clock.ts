import "server-only";
import { db, isId, iso, locked, type Tx } from "@/lib/db";
import { weekStart } from "@/lib/dates";
import { hoursBetween, type GeoPoint, type Punch, type PunchKind } from "@/lib/clock/types";
import { CHANGE_ORDER_SEPARATOR } from "@/lib/labor/types";

/**
 * Time clock (table time_punches). When a job shift closes, its hours are
 * added to that worker's hours for the job and week (table hours_entries),
 * the same numbers the weekly hours sheet shows. Changing or removing a
 * shift later moves those hours by the difference.
 *
 * Changes run under the Labor lock, so a clock-out and someone saving the
 * hours sheet at the same moment take turns.
 */

const LOCK = "labor";

type Row = Record<string, unknown>;

const point = (lat: unknown, lng: unknown, accuracy: unknown): GeoPoint | null =>
  lat === null || lng === null || lat === undefined || lng === undefined
    ? null
    : { lat: lat as number, lng: lng as number, accuracy: (accuracy as number | null) ?? null };

function toPunch(r: Row): Punch {
  return {
    id: r.id as string,
    userId: r.user_id as string,
    workerId: r.worker_id as string,
    userName: r.user_name as string,
    kind: r.kind as PunchKind,
    jobId: (r.job_id as string | null) ?? null,
    jobName: (r.job_name as string | null) ?? null,
    jobAddress: (r.job_address as string | null) ?? null,
    workDate: r.work_date as string,
    clockIn: iso(r.clock_in as Date),
    clockOut: r.clock_out ? iso(r.clock_out as Date) : null,
    inAt: point(r.in_lat, r.in_lng, r.in_accuracy),
    outAt: point(r.out_lat, r.out_lng, r.out_accuracy),
    hours: (r.hours as number | null) ?? null,
    editedByName: (r.edited_by_name as string | null) ?? null,
  };
}

const SELECT = (sql: Tx | ReturnType<typeof db>) => sql`
  select p.*,
    -- A change order shows as "Main job › Change order", the same as everywhere else.
    case when pj.id is null then j.name else pj.name || ${CHANGE_ORDER_SEPARATOR}::text || j.name end as job_name,
    j.address as job_address
  from time_punches p
    left join jobs j on j.id = p.job_id
    left join jobs pj on pj.id = j.parent_job_id`;

/** The shift this person is on right now, if any. */
export async function getOpenPunch(userId: string): Promise<Punch | null> {
  const sql = db();
  const rows = await sql`${SELECT(sql)} where p.user_id = ${userId} and p.clock_out is null`;
  return rows[0] ? toPunch(rows[0]) : null;
}

/** Everyone on the clock right now, earliest first. */
export async function getOpenPunches(): Promise<Punch[]> {
  const sql = db();
  const rows = await sql`${SELECT(sql)} where p.clock_out is null order by p.clock_in`;
  return rows.map(toPunch);
}

/** Shifts that started from `from` through `to` (YYYY-MM-DD), optionally one person's, newest first. */
export async function getPunches(from: string, to: string, userId?: string): Promise<Punch[]> {
  const sql = db();
  const rows = userId
    ? await sql`${SELECT(sql)} where p.work_date between ${from} and ${to} and p.user_id = ${userId}
                order by p.clock_in desc`
    : await sql`${SELECT(sql)} where p.work_date between ${from} and ${to} order by p.clock_in desc`;
  return rows.map(toPunch);
}

/** Moves a worker's hours on a job for one week by `delta` (never below zero). */
async function adjustHours(tx: Tx, p: { workerId: string; jobId: string; week: string }, delta: number, byName: string) {
  if (delta === 0) return;
  await tx`
    insert into hours_entries (worker_id, job_id, week, hours, updated_by_name)
    values (${p.workerId}, ${p.jobId}, ${p.week}, ${Math.max(0, delta)}, ${byName})
    on conflict (worker_id, job_id, week) do update
      set hours = greatest(0, hours_entries.hours + ${delta}),
          updated_by_name = excluded.updated_by_name,
          updated_at = now()`;
  await tx`
    delete from hours_entries
    where worker_id = ${p.workerId} and job_id = ${p.jobId} and week = ${p.week} and hours <= 0`;
}

export type ClockResult<T = Punch> = { ok: true; punch: T } | { ok: false; reason: string };

export async function clockIn(input: {
  userId: string;
  userName: string;
  workerId: string;
  kind: PunchKind;
  jobId: string | null;
  workDate: string;
  at: GeoPoint;
}): Promise<ClockResult> {
  return locked(LOCK, async (tx) => {
    const [open] = await tx`select id from time_punches where user_id = ${input.userId} and clock_out is null`;
    if (open) return { ok: false, reason: "already-in" };
    const [worker] = await tx`select id from workers where id = ${input.workerId} and active`;
    if (!worker) return { ok: false, reason: "no-worker" };
    if (input.kind === "job") {
      if (!input.jobId || !isId(input.jobId)) return { ok: false, reason: "no-job" };
      const [job] = await tx`select id from jobs where id = ${input.jobId} and status = 'ongoing'`;
      if (!job) return { ok: false, reason: "no-job" };
    }
    const [row] = await tx`
      insert into time_punches (user_id, worker_id, user_name, kind, job_id, work_date, in_lat, in_lng, in_accuracy)
      values (${input.userId}, ${input.workerId}, ${input.userName}, ${input.kind},
              ${input.kind === "job" ? input.jobId : null}, ${input.workDate},
              ${input.at.lat}, ${input.at.lng}, ${input.at.accuracy})
      returning id`;
    const [punch] = await tx`${SELECT(tx)} where p.id = ${row.id as string}`;
    return { ok: true, punch: toPunch(punch) };
  });
}

/** Closes the person's open shift and adds a job shift's hours to the job. */
export async function clockOut(userId: string, at: GeoPoint): Promise<ClockResult> {
  return locked(LOCK, async (tx) => {
    const [open] = await tx`${SELECT(tx)} where p.user_id = ${userId} and p.clock_out is null for update of p`;
    if (!open) return { ok: false, reason: "not-in" };
    const punch = toPunch(open);
    const now = new Date().toISOString();
    const hours = hoursBetween(punch.clockIn, now);
    await tx`
      update time_punches
      set clock_out = ${now}, out_lat = ${at.lat}, out_lng = ${at.lng}, out_accuracy = ${at.accuracy}, hours = ${hours}
      where id = ${punch.id}`;
    if (punch.kind === "job" && punch.jobId) {
      await adjustHours(
        tx,
        { workerId: punch.workerId, jobId: punch.jobId, week: weekStart(punch.workDate) },
        hours,
        `${punch.userName} (time clock)`,
      );
    }
    return { ok: true, punch: { ...punch, clockOut: now, hours, outAt: at } };
  });
}

/**
 * The owner or an admin fixes a shift's times (or closes one someone forgot
 * to clock out of). The job's hours move by the difference.
 */
export async function updatePunchTimes(
  id: string,
  clockInAt: string,
  clockOutAt: string,
  byName: string,
): Promise<ClockResult<null>> {
  if (!isId(id)) return { ok: false, reason: "not-found" };
  return locked(LOCK, async (tx) => {
    const [row] = await tx`select * from time_punches where id = ${id} for update`;
    if (!row) return { ok: false, reason: "not-found" };
    const punch = toPunch(row);
    const hours = hoursBetween(clockInAt, clockOutAt);
    await tx`
      update time_punches
      set clock_in = ${clockInAt}, clock_out = ${clockOutAt}, hours = ${hours}, edited_by_name = ${byName}
      where id = ${id}`;
    if (punch.kind === "job" && punch.jobId) {
      await adjustHours(
        tx,
        { workerId: punch.workerId, jobId: punch.jobId, week: weekStart(punch.workDate) },
        Math.round((hours - (punch.hours ?? 0)) * 100) / 100,
        byName,
      );
    }
    return { ok: true, punch: null };
  });
}

/** Removes a shift, and its hours from the job. */
export async function deletePunch(id: string, byName: string): Promise<ClockResult<null>> {
  if (!isId(id)) return { ok: false, reason: "not-found" };
  return locked(LOCK, async (tx) => {
    const [row] = await tx`delete from time_punches where id = ${id} returning *`;
    if (!row) return { ok: false, reason: "not-found" };
    const punch = toPunch(row);
    if (punch.kind === "job" && punch.jobId && punch.hours) {
      await adjustHours(
        tx,
        { workerId: punch.workerId, jobId: punch.jobId, week: weekStart(punch.workDate) },
        -punch.hours,
        byName,
      );
    }
    return { ok: true, punch: null };
  });
}
