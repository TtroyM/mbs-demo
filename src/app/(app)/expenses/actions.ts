"use server";

import { revalidatePath } from "next/cache";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  addEquipment,
  addExpense,
  addOverhead,
  deleteEntry,
  deleteOverhead,
  updateOverhead,
} from "@/lib/data/expenses";
import { getLaborData } from "@/lib/data/labor";
import { addDays, parseIsoDate, todayIso } from "@/lib/dates";
import type { EquipmentPeriod, OverheadPeriod } from "@/lib/expenses/types";
import type { FormResult } from "@/app/(app)/labor/actions";
import { getLanguage } from "@/lib/i18n/server";
import { expensesWords } from "@/lib/i18n/words/expenses";

type Words = (typeof expensesWords)["en"];

// Every check happens here on the server. The UI hides what a role can't do,
// but these actions don't trust that.

const MAX_MONEY = 10_000_000;
const OVERHEAD_PERIODS: OverheadPeriod[] = ["week", "month", "year"];
const EQUIPMENT_PERIODS: EquipmentPeriod[] = ["hour", "day", "week", "month", "once"];

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

/** Parses a money/number field. Returns null if blank or not a usable number. */
function amount(formData: FormData, name: string, max = MAX_MONEY): number | null {
  const raw = text(formData, name).replace(/[$,\s]/g, "");
  if (raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || n > max) return null;
  return Math.round(n * 100) / 100;
}

function refresh() {
  // Expenses feed the labor job pages and Profit and loss too.
  revalidatePath("/", "layout");
}

/** "" for the shared option, or a job id that exists. Returns undefined if the job is gone. */
async function jobChoice(formData: FormData): Promise<string | null | undefined> {
  const jobId = text(formData, "jobId");
  if (!jobId) return null;
  const data = await getLaborData();
  return data.jobs.some((j) => j.id === jobId) ? jobId : undefined;
}

// ---- overhead ----------------------------------------------------------------

function overheadInput(formData: FormData, t: Words): Parameters<typeof addOverhead>[0] | string {
  const name = text(formData, "name");
  const value = amount(formData, "amount");
  const per = text(formData, "per") as OverheadPeriod;
  const from = text(formData, "from");
  const to = text(formData, "to");
  if (!name || name.length > 80) return t.errOverheadName;
  if (value === null || value === 0) return t.errOverheadAmount;
  if (!OVERHEAD_PERIODS.includes(per)) return t.errOverheadPer;
  if (from && !parseIsoDate(from)) return t.errStartDate;
  if (to && !parseIsoDate(to)) return t.errEndDate;
  if (from && to && to < from) return t.errEndBeforeStart;
  return { name, amount: value, per, ...(from ? { from } : {}), ...(to ? { to } : {}) };
}

export async function saveOverhead(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const user = await getCurrentUser();
  const t = expensesWords[await getLanguage()];
  if (!can(user, "overhead:manage")) return { ok: false, error: t.errOverheadRole };

  const input = overheadInput(formData, t);
  if (typeof input === "string") return { ok: false, error: input };
  const id = text(formData, "id");
  if (id) {
    const result = await updateOverhead(id, input);
    if (!result.ok) return { ok: false, error: result.error };
  } else {
    await addOverhead(input);
  }
  refresh();
  return { ok: true, message: id ? t.savedItem(input.name) : t.addedItem(input.name) };
}

export async function removeOverhead(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const user = await getCurrentUser();
  const t = expensesWords[await getLanguage()];
  if (!can(user, "overhead:manage")) return { ok: false, error: t.errOverheadRole };
  await deleteOverhead(text(formData, "id"));
  refresh();
  return { ok: true, message: t.removed };
}

// ---- equipment ------------------------------------------------------------------

export async function saveEquipment(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const user = await getCurrentUser();
  const t = expensesWords[await getLanguage()];
  if (!can(user, "expenses:enter")) return { ok: false, error: t.errEquipmentRole };

  const name = text(formData, "name");
  const rate = amount(formData, "rate");
  const per = text(formData, "per") as EquipmentPeriod;
  const start = text(formData, "start");
  const quantityRaw = text(formData, "quantity");
  const quantity = quantityRaw === "" ? null : amount(formData, "quantity", 10_000);

  if (!name || name.length > 80) return { ok: false, error: t.errEquipmentName };
  if (rate === null || rate === 0) return { ok: false, error: t.errEquipmentRate };
  if (!EQUIPMENT_PERIODS.includes(per)) return { ok: false, error: t.errEquipmentPer };
  if (!parseIsoDate(start)) return { ok: false, error: t.errEquipmentStart };
  if (start > addDays(todayIso(), 366)) return { ok: false, error: t.errStartTooFar };
  if (quantityRaw !== "" && (quantity === null || quantity === 0)) {
    return { ok: false, error: t.errQuantity };
  }
  if (per === "hour" && quantity === null) return { ok: false, error: t.errHours };

  const jobId = await jobChoice(formData);
  if (jobId === undefined) return { ok: false, error: t.errJobGone };

  await addEquipment({
    name,
    rate,
    per,
    start,
    quantity: per === "once" ? null : quantity,
    jobId,
    enteredById: user.id,
    enteredByName: user.name,
  });
  refresh();
  return { ok: true, message: t.addedItem(name) };
}

// ---- other expenses ----------------------------------------------------------------

export async function saveExpense(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const user = await getCurrentUser();
  const t = expensesWords[await getLanguage()];
  if (!can(user, "expenses:enter")) return { ok: false, error: t.errExpenseRole };

  const description = text(formData, "description");
  const value = amount(formData, "amount");
  const date = text(formData, "date");
  if (!description || description.length > 120) {
    return { ok: false, error: t.errExpenseDescription };
  }
  if (value === null || value === 0) return { ok: false, error: t.errExpenseAmount };
  if (!parseIsoDate(date)) return { ok: false, error: t.errExpenseDate };
  if (date > todayIso()) return { ok: false, error: t.errFutureDate };

  const jobId = await jobChoice(formData);
  if (jobId === undefined) return { ok: false, error: t.errJobGone };

  await addExpense({ description, amount: value, date, jobId, enteredById: user.id, enteredByName: user.name });
  refresh();
  return { ok: true, message: t.addedItem(description) };
}

export async function removeEntry(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const user = await getCurrentUser();
  const t = expensesWords[await getLanguage()];
  if (!can(user, "expenses:enter")) return { ok: false, error: t.errChangeRole };
  const kind = text(formData, "kind");
  if (kind !== "equipment" && kind !== "expenses") return { ok: false, error: t.errGeneric };

  const result = await deleteEntry(
    kind,
    text(formData, "id"),
    (enteredById) => enteredById === user.id || can(user, "expenses:manage_all"),
  );
  if (!result.ok) return { ok: false, error: result.error };
  refresh();
  return { ok: true, message: t.removed };
}
