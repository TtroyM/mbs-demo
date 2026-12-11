import "server-only";
import { db, isId, iso, locked } from "@/lib/db";
import { getLanguage } from "@/lib/i18n/server";
import { expensesWords } from "@/lib/i18n/words/expenses";
import type {
  CostData,
  EquipmentCost,
  EquipmentPeriod,
  OtherExpense,
  OverheadItem,
  OverheadPeriod,
} from "@/lib/expenses/types";

/**
 * Overhead, equipment and other expenses, in the database
 * (tables overhead, equipment, expenses).
 */

const LOCK = "expenses";

type Row = Record<string, unknown>;

function toOverhead(r: Row): OverheadItem {
  const item: OverheadItem = {
    id: r.id as string,
    name: r.name as string,
    amount: r.amount as number,
    per: r.per as OverheadPeriod,
  };
  if (r.from_date) item.from = r.from_date as string;
  if (r.to_date) item.to = r.to_date as string;
  return item;
}

const toEquipment = (r: Row): EquipmentCost => ({
  id: r.id as string,
  name: r.name as string,
  rate: r.rate as number,
  per: r.per as EquipmentPeriod,
  start: r.start_date as string,
  quantity: (r.quantity as number | null) ?? null,
  jobId: (r.job_id as string | null) ?? null,
  enteredById: r.entered_by_id as string,
  enteredByName: r.entered_by_name as string,
  createdAt: iso(r.created_at as Date),
});

const toExpense = (r: Row): OtherExpense => ({
  id: r.id as string,
  description: r.description as string,
  amount: r.amount as number,
  date: r.spent_on as string,
  jobId: (r.job_id as string | null) ?? null,
  enteredById: r.entered_by_id as string,
  enteredByName: r.entered_by_name as string,
  createdAt: iso(r.created_at as Date),
});

const overheadColumns = (input: Omit<OverheadItem, "id">) => ({
  name: input.name,
  amount: input.amount,
  per: input.per,
  from_date: input.from || null,
  to_date: input.to || null,
});

export type StoreResult = { ok: true } | { ok: false; error: string };

export async function getCostData(): Promise<CostData> {
  const sql = db();
  const [overhead, equipment, expenses] = await Promise.all([
    sql`select * from overhead order by seq`,
    sql`select * from equipment order by seq`,
    sql`select * from expenses order by seq`,
  ]);
  return {
    overhead: overhead.map(toOverhead),
    equipment: equipment.map(toEquipment),
    expenses: expenses.map(toExpense),
  };
}

// ---- overhead ----------------------------------------------------------------

export async function addOverhead(input: Omit<OverheadItem, "id">): Promise<void> {
  const sql = db();
  await sql`insert into overhead ${sql(overheadColumns(input))}`;
}

export async function updateOverhead(id: string, input: Omit<OverheadItem, "id">): Promise<StoreResult> {
  const terr = expensesWords[await getLanguage()].storeErrors;
  if (!isId(id)) return { ok: false, error: terr.costGone };
  const sql = db();
  const updated = await sql`update overhead set ${sql(overheadColumns(input))} where id = ${id} returning id`;
  return updated.length > 0 ? { ok: true } : { ok: false, error: terr.costGone };
}

export async function deleteOverhead(id: string): Promise<void> {
  if (!isId(id)) return;
  await db()`delete from overhead where id = ${id}`;
}

// ---- equipment and other expenses ---------------------------------------------

/** A job id that no longer exists becomes "split across jobs" instead of failing the save. */
const jobRef = (jobId: string | null) => (jobId && isId(jobId) ? jobId : null);

export async function addEquipment(input: Omit<EquipmentCost, "id" | "createdAt">): Promise<void> {
  const sql = db();
  await sql`
    insert into equipment (name, rate, per, start_date, quantity, job_id, entered_by_id, entered_by_name)
    select ${input.name}, ${input.rate}, ${input.per}, ${input.start}, ${input.quantity},
      (select id from jobs where id = ${jobRef(input.jobId)}::uuid), ${input.enteredById}, ${input.enteredByName}`;
}

export async function addExpense(input: Omit<OtherExpense, "id" | "createdAt">): Promise<void> {
  const sql = db();
  await sql`
    insert into expenses (description, amount, spent_on, job_id, entered_by_id, entered_by_name)
    select ${input.description}, ${input.amount}, ${input.date},
      (select id from jobs where id = ${jobRef(input.jobId)}::uuid), ${input.enteredById}, ${input.enteredByName}`;
}

/**
 * Removes an equipment or expense entry. `allowed` decides, given who entered
 * it, whether the current user may remove it.
 */
export async function deleteEntry(
  kind: "equipment" | "expenses",
  id: string,
  allowed: (enteredById: string) => boolean,
): Promise<StoreResult> {
  const terr = expensesWords[await getLanguage()].storeErrors;
  if (!isId(id)) return { ok: false, error: terr.entryGone };
  return locked(LOCK, async (tx) => {
    const [entry] = await tx`select entered_by_id from ${tx(kind)} where id = ${id}`;
    if (!entry) return { ok: false, error: terr.entryGone };
    if (!allowed(entry.entered_by_id as string)) return { ok: false, error: terr.onlyOwnEntries };
    await tx`delete from ${tx(kind)} where id = ${id}`;
    return { ok: true };
  });
}
