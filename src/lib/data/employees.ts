import "server-only";
import { todayIso } from "@/lib/dates";
import { setUserRemovedIn } from "@/lib/auth/local/user-store";
import { db, isId, iso, locked } from "@/lib/db";
import { getLanguage } from "@/lib/i18n/server";
import { authWords } from "@/lib/i18n/words/auth";
import { employeeWords } from "@/lib/i18n/words/employees";
import { currentRate } from "@/lib/labor/calc";
import type { Employee } from "@/lib/types";
import { getLaborData } from "./labor";

/**
 * Everyone at the company, from two places:
 *  - Crew: the people on Labor > Crew and pay (table workers).
 *  - Office: salaried or non-hourly staff (table staff).
 */

export interface StaffMember {
  id: string;
  name: string;
  title: string;
  /** Weekly salary, if it is tracked in the app. */
  weeklySalary?: number;
  active: boolean;
  createdAt: string;
}

export type StaffResult = { ok: true } | { ok: false; error: string };

export async function getStaff(): Promise<StaffMember[]> {
  const rows = await db()`select * from staff order by seq`;
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    title: r.title,
    ...(r.weekly_salary ? { weeklySalary: r.weekly_salary } : {}),
    active: r.active,
    createdAt: iso(r.created_at),
  }));
}

export async function saveStaffMember(
  id: string | null,
  input: { name: string; title: string; weeklySalary?: number },
): Promise<StaffResult> {
  const t = employeeWords[await getLanguage()];
  if (id && !isId(id)) return { ok: false, error: t.alreadyRemoved };
  return locked("staff", async (tx) => {
    const [taken] = await tx`
      select active from staff where lower(name) = lower(${input.name}) and id is distinct from ${id}::uuid`;
    if (taken) return { ok: false, error: taken.active ? t.alreadyOnList(input.name) : t.wasRemoved(input.name) };
    const row = {
      name: input.name,
      title: input.title,
      weekly_salary: input.weeklySalary || null,
    };
    if (id) {
      const updated = await tx`update staff set ${tx(row)} where id = ${id} returning id`;
      if (updated.length === 0) return { ok: false, error: t.alreadyRemoved };
    } else {
      await tx`insert into staff ${tx(row)}`;
    }
    return { ok: true };
  });
}

/**
 * Removes a person from the app (they quit or were let go), or brings them back.
 * Works for crew and office staff alike. Nothing is deleted: the record is only
 * marked as no longer working here, so every hour they put in on a job, their
 * pay history and their time clock punches stay. Their login, if they have one,
 * is removed with them, so they can't sign in.
 *
 * The caller checks who may remove whom (see removeEmployee in the employees actions).
 */
export async function setEmployeeRemoved(id: string, removed: boolean): Promise<StaffResult> {
  const t = employeeWords[await getLanguage()];
  const authT = authWords[await getLanguage()];
  if (!isId(id)) return { ok: false, error: t.notFound };
  // The same lock as logins, so this can't cross a role change or a re-link.
  return locked("users", async (tx) => {
    const worker = await tx`update workers set active = ${!removed} where id = ${id} returning id`;
    const staff = worker.length > 0 ? [] : await tx`update staff set active = ${!removed} where id = ${id} returning id`;
    if (worker.length === 0 && staff.length === 0) return { ok: false, error: t.notFound };
    const [login] = await tx`select id from users where employee_id = ${id}`;
    if (login) {
      const result = await setUserRemovedIn(tx, login.id as string, removed, authT);
      // Throwing undoes the change to the employee record too.
      if (!result.ok) throw new RemoveError(result.error);
    }
    return { ok: true } as StaffResult;
  }).catch((err: unknown) => {
    if (err instanceof RemoveError) return { ok: false, error: err.message };
    throw err;
  });
}

class RemoveError extends Error {}

/** Office staff first (owner at the top), then crew by name. */
export async function getEmployees(): Promise<Employee[]> {
  const [staff, labor] = await Promise.all([getStaff(), getLaborData()]);
  const today = todayIso();
  const office: Employee[] = staff.map((s) => ({
    id: s.id,
    name: s.name,
    title: s.title,
    kind: "office",
    active: s.active,
    ...(s.weeklySalary ? { weeklySalary: s.weeklySalary } : {}),
  }));
  const crew: Employee[] = labor.workers.map((w) => ({
    id: w.id,
    name: w.name,
    title: "Laborer",
    kind: "crew",
    active: w.active,
    hourlyRate: currentRate(w, today),
  }));
  const byName = (a: Employee, b: Employee) => a.name.localeCompare(b.name);
  // The owner leads the office list; everyone else goes by name.
  const ownerFirst = (a: Employee, b: Employee) =>
    Number(b.title === "Owner") - Number(a.title === "Owner") || byName(a, b);
  return [...office.sort(ownerFirst), ...crew.sort(byName)];
}

export async function getEmployeeById(id: string): Promise<Employee | null> {
  return (await getEmployees()).find((e) => e.id === id) ?? null;
}

export function fullName(e: Pick<Employee, "name">): string {
  return e.name;
}
