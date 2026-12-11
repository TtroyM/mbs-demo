// Time clock. Safe to import from both server and client code.

/** What a shift was for: a job, work for the owner, or sidework (shop, errands, cleanup). */
export type PunchKind = "job" | "owner" | "sidework";

export const PUNCH_KINDS: readonly PunchKind[] = ["job", "owner", "sidework"];

export interface GeoPoint {
  lat: number;
  lng: number;
  /** How sure the phone was, in meters. */
  accuracy: number | null;
}

export interface Punch {
  id: string;
  userId: string;
  workerId: string;
  userName: string;
  kind: PunchKind;
  jobId: string | null;
  /** Job name, when it's a job shift and the job still exists. */
  jobName: string | null;
  jobAddress: string | null;
  /** The day the shift started on the person's phone (YYYY-MM-DD). */
  workDate: string;
  clockIn: string;
  /** Null while still on the clock. */
  clockOut: string | null;
  inAt: GeoPoint | null;
  outAt: GeoPoint | null;
  /** Hours for the shift, once it's closed. */
  hours: number | null;
  /** Who changed or closed the shift for them, if anyone did. */
  editedByName: string | null;
}

/** A shift longer than this probably means someone forgot to clock out. */
export const LONG_SHIFT_HOURS = 16;

/** Hours between two ISO times, to the hundredth. */
export function hoursBetween(from: string, to: string): number {
  const ms = Date.parse(to) - Date.parse(from);
  return Math.max(0, Math.round((ms / 3_600_000) * 100) / 100);
}
