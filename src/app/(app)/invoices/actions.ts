"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import {
  createInvoice,
  deleteDraftInvoice,
  getInvoiceById,
  setInvoiceState,
  updateInvoice,
  type InvoiceInput,
} from "@/lib/data/invoices";
import { getLaborData } from "@/lib/data/labor";
import { parseIsoDate, todayIso } from "@/lib/dates";
import type { InvoiceLineItem, InvoiceState } from "@/lib/types";
import type { FormResult } from "@/app/(app)/labor/actions";
import { getLanguage } from "@/lib/i18n/server";
import { invoiceWords } from "@/lib/i18n/words/invoices";

// Invoices are Owner, Admin and Bookkeeper only. Every action checks again
// here on the server; hiding buttons in the UI is not the protection.

async function denied(): Promise<FormResult> {
  return { ok: false, error: invoiceWords[await getLanguage()].denied };
}
const MAX_MONEY = 100_000_000;

/** The data layer already words its errors in the person's language. */
function dataError(error: string): FormResult {
  return { ok: false, error };
}

function text(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

function money(raw: string): number | null {
  const v = raw.replace(/[$,\s]/g, "");
  if (v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= MAX_MONEY ? Math.round(n * 100) / 100 : null;
}

async function readInvoice(formData: FormData): Promise<InvoiceInput | string> {
  const t = invoiceWords[await getLanguage()];
  const number = text(formData, "number");
  const jobId = text(formData, "jobId") || null;
  const billTo = text(formData, "billTo");
  const billToAddress = text(formData, "billToAddress");
  const company = text(formData, "company");
  const issueDate = text(formData, "issueDate");
  const dueDate = text(formData, "dueDate");
  const notes = text(formData, "notes");

  if (!number || number.length > 30) return t.enterNumber;
  if (!billTo || billTo.length > 120) return t.enterBillTo;
  if (billToAddress.length > 200) return t.addressTooLong;
  if (company !== "main" && company !== "subsidiary") return t.chooseCompany;
  if (!parseIsoDate(issueDate)) return t.enterInvoiceDate;
  if (!parseIsoDate(dueDate)) return t.enterDueDate;
  if (dueDate < issueDate) return t.dueBeforeIssue;
  if (notes.length > 1000) return t.notesTooLong;
  if (jobId && !(await getLaborData()).jobs.some((j) => j.id === jobId)) {
    return t.jobGone;
  }

  const descriptions = formData.getAll("liDescription").map((v) => String(v).trim());
  const quantities = formData.getAll("liQuantity").map((v) => String(v));
  const prices = formData.getAll("liPrice").map((v) => String(v));
  const lineItems: InvoiceLineItem[] = [];
  for (let i = 0; i < descriptions.length; i++) {
    const description = descriptions[i];
    const qtyRaw = quantities[i] ?? "";
    const priceRaw = prices[i] ?? "";
    if (!description && !qtyRaw.trim() && !priceRaw.trim()) continue; // blank row
    const quantity = qtyRaw.trim() === "" ? 1 : money(qtyRaw);
    const unitPrice = money(priceRaw);
    if (!description || description.length > 200) return t.lineDescribe(i + 1);
    if (quantity === null || quantity <= 0) return t.lineQuantity(i + 1);
    if (unitPrice === null) return t.linePrice(i + 1);
    lineItems.push({ description, quantity, unitPrice });
  }
  if (lineItems.length === 0) return t.addOneLine;
  if (lineItems.length > 50) return t.tooManyLines;

  return {
    number,
    jobId,
    billTo,
    ...(billToAddress ? { billToAddress } : {}),
    company,
    issueDate,
    dueDate,
    lineItems,
    ...(notes ? { notes } : {}),
  };
}

export async function saveInvoice(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const user = await getCurrentUser();
  if (!can(user, "invoices:edit")) return denied();

  const input = await readInvoice(formData);
  if (typeof input === "string") return { ok: false, error: input };

  const id = text(formData, "id");
  const result = id ? await updateInvoice(id, input) : await createInvoice(input, user.name);
  if (!result.ok) return dataError(result.error);
  revalidatePath("/", "layout");
  redirect(`/invoices/${result.id}`);
}

export async function changeInvoiceStatus(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const user = await getCurrentUser();
  if (!can(user, "invoices:edit")) return denied();
  const t = invoiceWords[await getLanguage()];

  const id = text(formData, "id");
  const status = text(formData, "status") as InvoiceState;
  if (!["draft", "sent", "paid", "void"].includes(status)) return { ok: false, error: t.chooseStatus };
  const invoice = await getInvoiceById(id);
  if (!invoice) return { ok: false, error: t.invoiceGone };

  let paidDate: string | undefined;
  if (status === "paid") {
    paidDate = text(formData, "paidDate") || todayIso();
    if (!parseIsoDate(paidDate)) return { ok: false, error: t.enterPaidDate };
    if (paidDate > todayIso()) return { ok: false, error: t.paidDateFuture };
  }

  const result = await setInvoiceState(id, status, paidDate);
  if (!result.ok) return dataError(result.error);
  revalidatePath("/", "layout");
  return { ok: true, message: t.statusChanged[status] };
}

export async function deleteInvoice(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const user = await getCurrentUser();
  if (!can(user, "invoices:edit")) return denied();
  const result = await deleteDraftInvoice(text(formData, "id"));
  if (!result.ok) return dataError(result.error);
  revalidatePath("/", "layout");
  redirect("/invoices");
}
