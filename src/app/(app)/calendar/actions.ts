"use server";

import { revalidatePath } from "next/cache";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  canRequestTimeOff,
  cancelTimeOffRequest,
  createTimeOffRequest,
  getOverlappingTimeOff,
  getTimeOffBalances,
  getTimeOffRequestById,
  reviewTimeOffRequest,
} from "@/lib/data";
import { countWorkdays, formatDateRange, HOURS_PER_WORKDAY, parseIsoDate, todayIso } from "@/lib/dates";
import { formatHours } from "@/lib/format";
import { getLanguage } from "@/lib/i18n/server";
import { calendarWords } from "@/lib/i18n/words/calendar";
import { commonWords } from "@/lib/i18n/words/common";
import type { TimeOffType } from "@/lib/types";

// Every check happens here on the server. The UI hides things a role can't
// do, but these actions don't trust that.

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

const TYPES: readonly TimeOffType[] = ["vacation", "sick", "unpaid"];
const MAX_DAYS = 31;
const MAX_NOTE = 500;
/** Sick time can be logged after the fact; other types must be requested ahead. */
const SICK_BACKDATE_DAYS = 14;

export async function requestTimeOff(_prev: ActionResult | null, formData: FormData): Promise<ActionResult> {
  const lang = await getLanguage();
  const t = calendarWords[lang];
  const user = await getCurrentUser();
  if (!can(user, "time_off:request") || !(await canRequestTimeOff(user.id))) {
    return { ok: false, error: t.cantRequest };
  }

  const type = formData.get("type");
  const startDate = formData.get("startDate");
  const endDate = formData.get("endDate") || startDate;
  const note = String(formData.get("note") ?? "").trim();

  if (!TYPES.includes(type as TimeOffType)) return { ok: false, error: t.chooseType };
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);
  if (!start || !end) return { ok: false, error: t.enterValidDates };
  if (end < start) return { ok: false, error: t.endBeforeStart };

  const startIso = startDate as string;
  const endIso = endDate as string;
  const spanDays = (end.getTime() - start.getTime()) / 86_400_000 + 1;
  if (spanDays > MAX_DAYS) return { ok: false, error: t.maxDays(MAX_DAYS) };

  const today = parseIsoDate(todayIso())!;
  const earliest = new Date(today);
  if (type === "sick") earliest.setUTCDate(earliest.getUTCDate() - SICK_BACKDATE_DAYS);
  if (start < earliest) {
    return {
      ok: false,
      error:
        type === "sick"
          ? t.sickBackdate(SICK_BACKDATE_DAYS)
          : t.noPastStart,
    };
  }

  if (note.length > MAX_NOTE) return { ok: false, error: t.noteTooLong(MAX_NOTE) };

  const workdays = countWorkdays(startIso, endIso);
  if (workdays === 0) return { ok: false, error: t.nothingToRequest };
  const hours = workdays * HOURS_PER_WORKDAY;

  const overlapping = await getOverlappingTimeOff(user.id, startIso, endIso);
  if (overlapping.length > 0) {
    const o = overlapping[0];
    return {
      ok: false,
      error: t.overlaps(
        commonWords[lang].timeOffStatus[o.status].toLowerCase(),
        formatDateRange(o.startDate, o.endDate, lang),
      ),
    };
  }

  if (type !== "unpaid") {
    const balance = (await getTimeOffBalances(user.id, Number(startIso.slice(0, 4)))).find((b) => b.type === type)!;
    if (hours > balance.available) {
      return {
        ok: false,
        error: t.notEnoughBalance(
          formatHours(hours, lang),
          formatHours(balance.available, lang),
          commonWords[lang].timeOffType[type as "vacation" | "sick"].toLowerCase(),
        ),
      };
    }
  }

  await createTimeOffRequest({
    userId: user.id,
    userName: user.name,
    type: type as TimeOffType,
    startDate: startIso,
    endDate: endIso,
    hours,
    note,
  });
  revalidatePath("/calendar");
  return { ok: true, message: t.requested(formatDateRange(startIso, endIso, lang)) };
}

export async function reviewTimeOff(id: string, decision: "approved" | "denied"): Promise<ActionResult> {
  const t = calendarWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "time_off:approve")) return { ok: false, error: t.cantApprove };
  if (decision !== "approved" && decision !== "denied") return { ok: false, error: t.unknownDecision };

  const request = await getTimeOffRequestById(id);
  if (!request) return { ok: false, error: t.requestGone };
  if (request.userId === user.id) {
    return { ok: false, error: t.cantApproveOwn };
  }

  const updated = await reviewTimeOffRequest(id, decision, { id: user.id, name: user.name });
  if (!updated) return { ok: false, error: t.alreadyReviewed };

  revalidatePath("/calendar");
  return { ok: true, message: decision === "approved" ? t.approvedRequest(request.userName) : t.deniedRequest(request.userName) };
}

export async function cancelTimeOff(id: string): Promise<ActionResult> {
  const t = calendarWords[await getLanguage()];
  const user = await getCurrentUser();
  const cancelled = await cancelTimeOffRequest(id, user.id);
  if (!cancelled) return { ok: false, error: t.onlyOwnPending };
  revalidatePath("/calendar");
  return { ok: true, message: t.requestCancelled };
}
