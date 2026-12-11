import "server-only";
import { db, isId, iso, locked, type Tx } from "@/lib/db";
import { getLanguage } from "@/lib/i18n/server";
import { invoiceWords } from "@/lib/i18n/words/invoices";
import type { Company, Invoice, InvoiceLineItem, InvoiceState, InvoiceStatus } from "@/lib/types";

/**
 * Invoices, in the database (table invoices). Only Owner, Admin and
 * Bookkeeper can reach them; every page and action checks `invoices:view` /
 * `invoices:edit` first.
 */

const LOCK = "invoices";

type Row = Record<string, unknown>;

function toInvoice(r: Row): Invoice {
  const invoice: Invoice = {
    id: r.id as string,
    number: r.number as string,
    jobId: (r.job_id as string | null) ?? null,
    billTo: r.bill_to as string,
    company: r.company as Company,
    status: r.status as InvoiceState,
    issueDate: r.issue_date as string,
    dueDate: r.due_date as string,
    lineItems: r.line_items as InvoiceLineItem[],
    createdByName: r.created_by_name as string,
    createdAt: iso(r.created_at as Date),
    updatedAt: iso(r.updated_at as Date),
  };
  if (r.bill_to_address) invoice.billToAddress = r.bill_to_address as string;
  if (r.paid_date) invoice.paidDate = r.paid_date as string;
  if (r.notes) invoice.notes = r.notes as string;
  return invoice;
}

export type InvoiceResult = { ok: true; id: string } | { ok: false; error: string };

// ---- reads ---------------------------------------------------------------------

export async function getInvoices(): Promise<Invoice[]> {
  return (await db()`select * from invoices order by seq`).map(toInvoice);
}

export async function getInvoiceById(id: string): Promise<Invoice | null> {
  if (!isId(id)) return null;
  const [row] = await db()`select * from invoices where id = ${id}`;
  return row ? toInvoice(row) : null;
}

export function invoiceTotal(invoice: Pick<Invoice, "lineItems">): number {
  return Math.round(invoice.lineItems.reduce((sum, li) => sum + li.quantity * li.unitPrice, 0) * 100) / 100;
}

/** The status to show: a sent invoice past its due date is overdue. */
export function invoiceStatus(invoice: Pick<Invoice, "status" | "dueDate">, today: string): InvoiceStatus {
  return invoice.status === "sent" && invoice.dueDate < today ? "overdue" : invoice.status;
}

/** Next number after the highest "INV-####" so far, starting at INV-1001. */
export function nextInvoiceNumber(invoices: Pick<Invoice, "number">[]): string {
  const highest = invoices.reduce((max, i) => {
    const n = Number(/(\d+)\s*$/.exec(i.number)?.[1] ?? 0);
    return Number.isFinite(n) && n > max ? n : max;
  }, 1000);
  return `INV-${highest + 1}`;
}

// ---- writes --------------------------------------------------------------------

export type InvoiceInput = Pick<
  Invoice,
  "number" | "jobId" | "billTo" | "billToAddress" | "company" | "issueDate" | "dueDate" | "lineItems" | "notes"
>;

const numberTaken = async (tx: Tx, number: string, exceptId: string | null = null) =>
  (await tx`select 1 from invoices where lower(number) = lower(${number}) and id is distinct from ${exceptId}::uuid`)
    .length > 0;

function columns(tx: Tx, input: InvoiceInput) {
  return {
    number: input.number,
    // A job that was removed meanwhile leaves the invoice not tied to a job.
    job_id: input.jobId && isId(input.jobId) ? input.jobId : null,
    bill_to: input.billTo,
    bill_to_address: input.billToAddress || null,
    company: input.company,
    issue_date: input.issueDate,
    due_date: input.dueDate,
    line_items: tx.json(input.lineItems as unknown as Parameters<typeof tx.json>[0]),
    notes: input.notes || null,
  };
}

async function jobExists(tx: Tx, jobId: string | null) {
  return !jobId || !isId(jobId) || (await tx`select 1 from jobs where id = ${jobId}`).length > 0;
}

export async function createInvoice(input: InvoiceInput, byName: string): Promise<InvoiceResult> {
  const terr = invoiceWords[await getLanguage()];
  return locked(LOCK, async (tx) => {
    if (await numberTaken(tx, input.number)) {
      return { ok: false, error: terr.numberTaken(input.number) };
    }
    const row = { ...columns(tx, input), status: "draft", created_by_name: byName };
    if (!(await jobExists(tx, input.jobId))) row.job_id = null;
    const [created] = await tx`insert into invoices ${tx(row)} returning id`;
    return { ok: true, id: created.id as string };
  });
}

export async function updateInvoice(id: string, input: InvoiceInput): Promise<InvoiceResult> {
  const terr = invoiceWords[await getLanguage()];
  if (!isId(id)) return { ok: false, error: terr.invoiceGone };
  return locked(LOCK, async (tx) => {
    const [existing] = await tx`select id from invoices where id = ${id}`;
    if (!existing) return { ok: false, error: terr.invoiceGone };
    if (await numberTaken(tx, input.number, id)) {
      return { ok: false, error: terr.numberTaken(input.number) };
    }
    const row = columns(tx, input);
    if (!(await jobExists(tx, input.jobId))) row.job_id = null;
    await tx`update invoices set ${tx(row)}, updated_at = now() where id = ${id}`;
    return { ok: true, id };
  });
}

export async function setInvoiceState(id: string, status: InvoiceState, paidDate?: string): Promise<InvoiceResult> {
  const terr = invoiceWords[await getLanguage()];
  if (!isId(id)) return { ok: false, error: terr.invoiceGone };
  const updated = await db()`
    update invoices
    set status = ${status}, paid_date = ${status === "paid" ? (paidDate ?? null) : null}, updated_at = now()
    where id = ${id}
    returning id`;
  return updated.length > 0 ? { ok: true, id } : { ok: false, error: terr.invoiceGone };
}

/** Only drafts can be deleted. A sent invoice is a record: void it instead. */
export async function deleteDraftInvoice(id: string): Promise<InvoiceResult> {
  const terr = invoiceWords[await getLanguage()];
  if (!isId(id)) return { ok: false, error: terr.invoiceGone };
  return locked(LOCK, async (tx) => {
    const [invoice] = await tx`select status from invoices where id = ${id}`;
    if (!invoice) return { ok: false, error: terr.invoiceGone };
    if (invoice.status !== "draft") return { ok: false, error: terr.onlyDraftsDelete };
    await tx`delete from invoices where id = ${id}`;
    return { ok: true, id };
  });
}
