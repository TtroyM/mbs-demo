"use server";

import { revalidatePath } from "next/cache";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getUserByEmployeeId } from "@/lib/auth/local/user-store";
import { saveStaffMember, setEmployeeRemoved } from "@/lib/data/employees";
import type { FormResult } from "@/app/(app)/labor/actions";
import { getLanguage } from "@/lib/i18n/server";
import { employeeWords } from "@/lib/i18n/words/employees";
import { authWords } from "@/lib/i18n/words/auth";
import { isDemo } from "@/lib/demo";

// Office staff are added and edited here. Crew members are added and paid on
// Labor > Crew and pay. Removing someone (and bringing them back) works for both.

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

export async function saveStaff(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const t = employeeWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "employees:edit")) return { ok: false, error: t.onlyOwnerAdmin };

  const id = text(formData, "id") || null;
  const name = text(formData, "name");
  const title = text(formData, "title");
  const salaryRaw = text(formData, "weeklySalary").replace(/[$,\s]/g, "");
  const weeklySalary = salaryRaw === "" ? undefined : Number(salaryRaw);

  if (!name || name.length > 60) return { ok: false, error: t.enterName };
  if (!title || title.length > 60) return { ok: false, error: t.enterTitle };
  if (weeklySalary !== undefined && (!Number.isFinite(weeklySalary) || weeklySalary < 0 || weeklySalary > 100_000)) {
    return { ok: false, error: t.enterSalary };
  }

  const result = await saveStaffMember(id, {
    name,
    title,
    weeklySalary: weeklySalary ? Math.round(weeklySalary * 100) / 100 : undefined,
  });
  if (!result.ok) return result;
  revalidatePath("/", "layout");
  return { ok: true, message: id ? t.saved : t.added(name) };
}

/**
 * Removes someone who no longer works here, or brings them back (form field
 * `restore`). Their hours on jobs and the rest of their history stay; they
 * drop off the lists and their login stops working.
 */
export async function removeEmployee(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const t = employeeWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "employees:remove")) return { ok: false, error: t.onlyOwnerAdminRemove };

  const id = text(formData, "id");
  const restore = formData.get("restore") === "1";
  const login = await getUserByEmployeeId(id);
  if (login) {
    // Each demo login is someone's "try it as..." button, so it stays.
    if (isDemo()) return { ok: false, error: authWords[await getLanguage()].demoOff };
    if (login.id === user.id) return { ok: false, error: t.cantRemoveYourself };
    if (login.role === "owner" && !restore) return { ok: false, error: t.cantRemoveOwner };
    // Same rule as password resets: an Admin can't remove or bring back another Admin.
    if (login.role === "admin" && user.role !== "owner") return { ok: false, error: t.onlyOwnerRemovesAdmin };
  }

  const result = await setEmployeeRemoved(id, !restore);
  if (!result.ok) return result;
  revalidatePath("/", "layout");
  return { ok: true, message: restore ? t.broughtBack : t.removed };
}
