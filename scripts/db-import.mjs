// One-time copy of the old local files (.data/*.json) into the database:
// office staff, crew and pay rates, jobs (ongoing and complete), weekly and
// extra hours, overhead, equipment, expenses and invoices.
//
// Logins are NOT copied: the old ones were development demo accounts. Create
// the real Owner account on the sign-up page instead.
//
// Run: npm run db:import   (reads DATABASE_URL from .env.local)
// Safe to run again: rows that are already there are skipped.

import { existsSync, readFileSync } from "node:fs";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set. Put the Supabase connection string in .env.local first.");
  process.exit(1);
}

const read = (name) => {
  const file = new URL(`../.data/${name}.json`, import.meta.url);
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
};

const labor = read("labor");
const costs = read("expenses");
const staff = read("staff").staff ?? [];
const invoices = read("invoices").invoices ?? [];

const sql = postgres(url, { prepare: false, max: 1 });

/** Inserts rows in order, skipping any already there. Returns how many were added. */
async function insert(tx, table, rows, conflict) {
  let added = 0;
  for (const row of rows) {
    const result = await tx`insert into ${tx(table)} ${tx(row)} on conflict ${tx.unsafe(conflict)} do nothing`;
    added += result.count;
  }
  return added;
}

try {
  const counts = await sql.begin(async (tx) => {
    const c = {};

    c.staff = await insert(
      tx,
      "staff",
      staff.map((s) => ({
        id: s.id,
        name: s.name,
        title: s.title ?? "",
        weekly_salary: s.weeklySalary ?? null,
        active: s.active ?? true,
        created_at: s.createdAt ?? new Date().toISOString(),
      })),
      "(id)",
    );

    const workers = labor.workers ?? [];
    c.crew = await insert(
      tx,
      "workers",
      workers.map((w) => ({
        id: w.id,
        name: w.name,
        burden_per_hour: w.burdenPerHour ?? 0,
        active: w.active ?? true,
        created_at: w.createdAt,
      })),
      "(id)",
    );
    c.payRates = await insert(
      tx,
      "worker_rates",
      workers.flatMap((w) => (w.rates ?? []).map((r) => ({ worker_id: w.id, from_week: r.from, hourly: r.hourly }))),
      "(worker_id, from_week)",
    );

    const jobs = labor.jobs ?? [];
    c.jobs = await insert(
      tx,
      "jobs",
      jobs.map((j) => ({
        id: j.id,
        name: j.name,
        budget: j.budget ?? 0,
        status: j.status ?? "ongoing",
        start_date: j.startDate || null,
        end_date: j.endDate || null,
        number: j.number || null,
        client: j.client || null,
        address: j.address || null,
        company: j.company || null,
        foreman: j.foreman || null,
        estimated_hours: j.estimatedHours || null,
        created_at: j.createdAt,
      })),
      "(id)",
    );

    c.weeklyHours = await insert(
      tx,
      "hours_entries",
      (labor.entries ?? []).map((e) => ({
        worker_id: e.workerId,
        job_id: e.jobId,
        week: e.week,
        hours: e.hours,
        updated_by_name: e.updatedByName ?? "",
        updated_at: e.updatedAt ?? new Date().toISOString(),
      })),
      "(worker_id, job_id, week)",
    );
    c.extraHours = await insert(
      tx,
      "extra_hours",
      (labor.extras ?? []).map((x) => ({ job_id: x.jobId, worker_id: x.workerId, hours: x.hours })),
      "(job_id, worker_id)",
    );

    c.overhead = await insert(
      tx,
      "overhead",
      (costs.overhead ?? []).map((o) => ({
        id: o.id,
        name: o.name,
        amount: o.amount,
        per: o.per,
        from_date: o.from || null,
        to_date: o.to || null,
      })),
      "(id)",
    );
    c.equipment = await insert(
      tx,
      "equipment",
      (costs.equipment ?? []).map((e) => ({
        id: e.id,
        name: e.name,
        rate: e.rate,
        per: e.per,
        start_date: e.start,
        quantity: e.quantity ?? null,
        job_id: e.jobId ?? null,
        entered_by_id: e.enteredById,
        entered_by_name: e.enteredByName,
        created_at: e.createdAt,
      })),
      "(id)",
    );
    c.expenses = await insert(
      tx,
      "expenses",
      (costs.expenses ?? []).map((e) => ({
        id: e.id,
        description: e.description,
        amount: e.amount,
        spent_on: e.date,
        job_id: e.jobId ?? null,
        entered_by_id: e.enteredById,
        entered_by_name: e.enteredByName,
        created_at: e.createdAt,
      })),
      "(id)",
    );

    c.invoices = await insert(
      tx,
      "invoices",
      invoices.map((i) => ({
        id: i.id,
        number: i.number,
        job_id: i.jobId ?? null,
        bill_to: i.billTo,
        bill_to_address: i.billToAddress || null,
        company: i.company,
        status: i.status,
        issue_date: i.issueDate,
        due_date: i.dueDate,
        paid_date: i.paidDate || null,
        line_items: tx.json(i.lineItems ?? []),
        notes: i.notes || null,
        created_by_name: i.createdByName,
        created_at: i.createdAt,
        updated_at: i.updatedAt,
      })),
      "(id)",
    );

    return c;
  });

  console.log("Copied into the database (rows already there were skipped):");
  for (const [what, n] of Object.entries(counts)) console.log(`  ${what}: ${n}`);
} catch (err) {
  console.error("Import failed, nothing was saved:", err.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
