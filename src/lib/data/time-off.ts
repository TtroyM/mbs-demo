import "server-only";
import { todayIso } from "@/lib/dates";
import { db, isId, iso } from "@/lib/db";
import type { TimeOffAllowance, TimeOffBalance, TimeOffRequest, TimeOffStatus, TimeOffType } from "@/lib/types";

/** Yearly vacation and sick hours (a TimeOffAllowance without the user id). */
export type Allowance = Omit<TimeOffAllowance, "userId">;

/**
 * Time off, in the database (tables time_off_requests, time_off_allowances).
 * Pages and actions only call these functions.
 *
 * Someone can request time off once they have a row in time_off_allowances
 * (their yearly vacation and sick hours), set on the Settings page.
 */

/** Requests that put someone on the calendar. */
const ACTIVE_STATUSES: readonly TimeOffStatus[] = ["pending", "approved"];

type Row = Record<string, unknown>;

const toRequest = (r: Row): TimeOffRequest => ({
  id: r.id as string,
  userId: r.user_id as string,
  userName: r.user_name as string,
  type: r.type as TimeOffType,
  startDate: r.start_date as string,
  endDate: r.end_date as string,
  hours: r.hours as number,
  note: r.note as string,
  status: r.status as TimeOffStatus,
  submittedAt: iso(r.submitted_at as Date),
  reviewedById: (r.reviewed_by_id as string | null) ?? null,
  reviewedByName: (r.reviewed_by_name as string | null) ?? null,
  reviewedAt: r.reviewed_at ? iso(r.reviewed_at as Date) : null,
});

export interface TimeOffQuery {
  userId?: string;
  statuses?: readonly TimeOffStatus[];
  /** Only requests overlapping this inclusive date range. */
  from?: string;
  to?: string;
}

export async function getTimeOffRequests(query: TimeOffQuery = {}): Promise<TimeOffRequest[]> {
  if (query.userId && !isId(query.userId)) return [];
  const sql = db();
  const rows = await sql`
    select * from time_off_requests
    where true
      ${query.userId ? sql`and user_id = ${query.userId}` : sql``}
      ${query.statuses ? sql`and status in ${sql(query.statuses as string[])}` : sql``}
      ${query.from ? sql`and end_date >= ${query.from}` : sql``}
      ${query.to ? sql`and start_date <= ${query.to}` : sql``}
    order by start_date, submitted_at`;
  return rows.map(toRequest);
}

export async function getTimeOffRequestById(id: string): Promise<TimeOffRequest | null> {
  if (!isId(id)) return null;
  const [row] = await db()`select * from time_off_requests where id = ${id}`;
  return row ? toRequest(row) : null;
}

/** Pending or approved requests for this user that overlap the date range. */
export async function getOverlappingTimeOff(userId: string, start: string, end: string): Promise<TimeOffRequest[]> {
  return getTimeOffRequests({ userId, statuses: ACTIVE_STATUSES, from: start, to: end });
}

export async function canRequestTimeOff(userId: string): Promise<boolean> {
  if (!isId(userId)) return false;
  return (await db()`select 1 from time_off_allowances where user_id = ${userId}`).length > 0;
}

/**
 * Vacation and sick balances for one calendar year (this year by default).
 * The allowance is per year, so only requests starting that year count
 * against it. Unpaid time off has no balance.
 */
export async function getTimeOffBalances(userId: string, year = Number(todayIso().slice(0, 4))): Promise<TimeOffBalance[]> {
  if (!isId(userId)) return [];
  const sql = db();
  const [[allowance], mine] = await Promise.all([
    sql`select vacation_hours, sick_hours from time_off_allowances where user_id = ${userId}`,
    sql`
      select type, status, hours from time_off_requests
      where user_id = ${userId} and start_date between ${`${year}-01-01`} and ${`${year}-12-31`}`,
  ]);
  if (!allowance) return [];

  return (["vacation", "sick"] as const).map((type) => {
    const ofType = mine.filter((r) => r.type === type);
    const used = ofType.filter((r) => r.status === "approved").reduce((sum, r) => sum + (r.hours as number), 0);
    const pending = ofType.filter((r) => r.status === "pending").reduce((sum, r) => sum + (r.hours as number), 0);
    const total = (type === "vacation" ? allowance.vacation_hours : allowance.sick_hours) as number;
    return { type, allowance: total, used, pending, available: total - used - pending };
  });
}

/** Everyone's yearly allowance, by user id. Users missing from the map can't request time off. */
export async function getTimeOffAllowances(): Promise<Map<string, Allowance>> {
  const rows = await db()`select user_id, vacation_hours, sick_hours from time_off_allowances`;
  return new Map(
    rows.map((r) => [r.user_id as string, { vacationHours: r.vacation_hours as number, sickHours: r.sick_hours as number }]),
  );
}

/** Sets a user's yearly vacation and sick hours, or removes them (null) so they can't request time off. */
export async function setTimeOffAllowance(userId: string, allowance: Allowance | null): Promise<boolean> {
  if (!isId(userId)) return false;
  const sql = db();
  if (!allowance) {
    await sql`delete from time_off_allowances where user_id = ${userId}`;
    return true;
  }
  const saved = await sql`
    insert into time_off_allowances (user_id, vacation_hours, sick_hours)
    select id, ${allowance.vacationHours}, ${allowance.sickHours} from users where id = ${userId}
    on conflict (user_id) do update set vacation_hours = excluded.vacation_hours, sick_hours = excluded.sick_hours
    returning user_id`;
  return saved.length > 0;
}

export async function createTimeOffRequest(
  input: Pick<TimeOffRequest, "userId" | "userName" | "type" | "startDate" | "endDate" | "hours" | "note">,
): Promise<TimeOffRequest> {
  const [row] = await db()`
    insert into time_off_requests (user_id, user_name, type, start_date, end_date, hours, note, status)
    values (${input.userId}, ${input.userName}, ${input.type}, ${input.startDate}, ${input.endDate},
      ${input.hours}, ${input.note}, 'pending')
    returning *`;
  return toRequest(row);
}

/** Moves a pending request to approved or denied. Returns null if it isn't pending. */
export async function reviewTimeOffRequest(
  id: string,
  decision: "approved" | "denied",
  reviewer: { id: string; name: string },
): Promise<TimeOffRequest | null> {
  if (!isId(id)) return null;
  const [row] = await db()`
    update time_off_requests
    set status = ${decision}, reviewed_by_id = ${reviewer.id}, reviewed_by_name = ${reviewer.name}, reviewed_at = now()
    where id = ${id} and status = 'pending'
    returning *`;
  return row ? toRequest(row) : null;
}

/** Withdraws the user's own pending request. Returns null if not allowed. */
export async function cancelTimeOffRequest(id: string, userId: string): Promise<TimeOffRequest | null> {
  if (!isId(id) || !isId(userId)) return null;
  const [row] = await db()`
    update time_off_requests set status = 'cancelled'
    where id = ${id} and user_id = ${userId} and status = 'pending'
    returning *`;
  return row ? toRequest(row) : null;
}
