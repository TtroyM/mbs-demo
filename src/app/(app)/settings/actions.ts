"use server";

import { revalidatePath } from "next/cache";
import { can } from "@/lib/auth";
import type { UserUpdateState } from "@/lib/auth/actions";
import { getCurrentUser } from "@/lib/auth/current-user";
import { setTimeOffAllowance } from "@/lib/data/time-off";
import { getLanguage } from "@/lib/i18n/server";
import { settingsWords } from "@/lib/i18n/words/settings";

const MAX_HOURS = 2000;

/** Blank is null; anything else must be a number of hours from 0 to MAX_HOURS. */
function hours(formData: FormData, name: string): number | null | undefined {
  const raw = String(formData.get(name) ?? "").trim().replace(/,/g, "");
  if (raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= MAX_HOURS ? Math.round(n * 100) / 100 : undefined;
}

/**
 * Sets someone's yearly vacation and sick hours. Both blank turns time off
 * off for them; one blank counts as 0. Same people who approve time off.
 */
export async function saveTimeOffAllowance(_prev: UserUpdateState, formData: FormData): Promise<UserUpdateState> {
  const t = settingsWords[await getLanguage()];
  const actor = await getCurrentUser();
  if (!can(actor, "time_off:approve")) return { ok: false, message: t.onlyApproversSetTimeOff };

  const userId = String(formData.get("userId") ?? "");
  const vacation = hours(formData, "vacationHours");
  const sick = hours(formData, "sickHours");
  if (vacation === undefined || sick === undefined) return { ok: false, message: t.enterAllowanceHours };

  const off = vacation === null && sick === null;
  const saved = await setTimeOffAllowance(userId, off ? null : { vacationHours: vacation ?? 0, sickHours: sick ?? 0 });
  if (!saved) return { ok: false, message: t.userGone };

  revalidatePath("/settings");
  revalidatePath("/calendar");
  return { ok: true, message: off ? t.timeOffRemoved : t.timeOffSaved };
}
