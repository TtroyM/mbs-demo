"use server";

import { revalidatePath } from "next/cache";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { hoursBetween, PUNCH_KINDS, type GeoPoint, type PunchKind } from "@/lib/clock/types";
import { clockIn, clockOut, deletePunch, updatePunchTimes } from "@/lib/data/time-clock";
import { addDays, parseIsoDate, todayIso } from "@/lib/dates";
import { getLanguage } from "@/lib/i18n/server";
import { clockWords } from "@/lib/i18n/words/clock";

// Every check happens here on the server; the page only hides what a role can't do.

export type ClockActionResult = { ok: true; hours?: number } | { ok: false; error: string };

type Words = (typeof clockWords)["en"];

/** Where the phone was. Required: no location, no clock-in or clock-out. */
function location(input: { lat: unknown; lng: unknown; accuracy: unknown }): GeoPoint | null {
  const lat = Number(input.lat);
  const lng = Number(input.lng);
  const accuracy = Number(input.accuracy);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng, accuracy: Number.isFinite(accuracy) && accuracy >= 0 ? Math.min(accuracy, 100_000) : null };
}

function refresh() {
  // Clock-outs change job hours, which feed Labor, the calendar and profit.
  revalidatePath("/", "layout");
}

function reasonText(reason: string, t: Words): string {
  switch (reason) {
    case "already-in":
      return t.err.alreadyIn;
    case "not-in":
      return t.err.notIn;
    case "no-worker":
      return t.err.noWorker;
    case "no-job":
      return t.err.noJob;
    case "not-found":
      return t.err.notFound;
    default:
      return t.err.failed;
  }
}

export async function punchIn(input: {
  kind: string;
  jobId: string | null;
  /** The day on the person's phone (YYYY-MM-DD). */
  workDate: string;
  lat: number;
  lng: number;
  accuracy: number | null;
}): Promise<ClockActionResult> {
  const t = clockWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "clock:punch")) return { ok: false, error: t.err.notAllowed };
  if (!user.employeeId) return { ok: false, error: t.err.noWorker };

  const kind = input.kind as PunchKind;
  if (!PUNCH_KINDS.includes(kind)) return { ok: false, error: t.err.pickSomething };
  if (kind === "job" && !input.jobId) return { ok: false, error: t.err.pickSomething };

  // The phone's date picks the week. It has to be within a day of the server's (time zones).
  const today = todayIso();
  if (!parseIsoDate(input.workDate) || input.workDate < addDays(today, -1) || input.workDate > addDays(today, 1)) {
    return { ok: false, error: t.err.badDate };
  }

  const at = location(input);
  if (!at) return { ok: false, error: t.locationNeeded };

  const result = await clockIn({
    userId: user.id,
    userName: user.name,
    workerId: user.employeeId,
    kind,
    jobId: kind === "job" ? input.jobId : null,
    workDate: input.workDate,
    at,
  });
  if (!result.ok) return { ok: false, error: reasonText(result.reason, t) };
  refresh();
  return { ok: true };
}

export async function punchOut(input: { lat: number; lng: number; accuracy: number | null }): Promise<ClockActionResult> {
  const t = clockWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "clock:punch")) return { ok: false, error: t.err.notAllowed };
  const at = location(input);
  if (!at) return { ok: false, error: t.locationNeeded };

  const result = await clockOut(user.id, at);
  if (!result.ok) return { ok: false, error: reasonText(result.reason, t) };
  refresh();
  return { ok: true, hours: result.punch.hours ?? 0 };
}

/** The owner or an admin fixes a shift's times, or closes one someone forgot. Times are ISO strings. */
export async function fixPunch(input: { id: string; clockIn: string; clockOut: string }): Promise<ClockActionResult> {
  const t = clockWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "clock:edit")) return { ok: false, error: t.err.notAllowedEdit };

  const inMs = Date.parse(input.clockIn);
  const outMs = Date.parse(input.clockOut);
  if (!Number.isFinite(inMs) || !Number.isFinite(outMs) || outMs <= inMs || outMs > Date.now() + 5 * 60_000) {
    return { ok: false, error: t.err.badTimes };
  }
  const clockInAt = new Date(inMs).toISOString();
  const clockOutAt = new Date(outMs).toISOString();
  if (hoursBetween(clockInAt, clockOutAt) > 24) return { ok: false, error: t.err.tooLong };

  const result = await updatePunchTimes(input.id, clockInAt, clockOutAt, user.name);
  if (!result.ok) return { ok: false, error: reasonText(result.reason, t) };
  refresh();
  return { ok: true };
}

export async function removePunch(id: string): Promise<ClockActionResult> {
  const t = clockWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "clock:edit")) return { ok: false, error: t.err.notAllowedEdit };
  const result = await deletePunch(id, user.name);
  if (!result.ok) return { ok: false, error: reasonText(result.reason, t) };
  refresh();
  return { ok: true };
}
