import "server-only";
import { getInvoices, invoiceTotal } from "@/lib/data/invoices";
import { getLaborData } from "@/lib/data/labor";
import type { InvoiceJobOption } from "@/components/invoices/invoice-form";

/** Jobs for the invoice form, with what each has already been billed (void invoices don't count). */
export async function invoiceJobOptions(exceptInvoiceId?: string): Promise<InvoiceJobOption[]> {
  const [labor, invoices] = await Promise.all([getLaborData(), getInvoices()]);
  const billed = new Map<string, number>();
  for (const inv of invoices) {
    if (!inv.jobId || inv.status === "void" || inv.id === exceptInvoiceId) continue;
    billed.set(inv.jobId, (billed.get(inv.jobId) ?? 0) + invoiceTotal(inv));
  }
  return labor.jobs
    .map((j) => ({
      id: j.id,
      name: j.name,
      client: j.client,
      address: j.address,
      company: j.company,
      budget: j.budget,
      billed: Math.round((billed.get(j.id) ?? 0) * 100) / 100,
      complete: j.status === "complete",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
