import Link from "next/link";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getInvoices, nextInvoiceNumber } from "@/lib/data/invoices";
import { addDays, todayIso } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { AccessDenied } from "@/components/ui/access-denied";
import { InvoiceForm } from "@/components/invoices/invoice-form";
import { invoiceJobOptions } from "../job-options";
import { getLanguage } from "@/lib/i18n/server";
import { invoiceWords } from "@/lib/i18n/words/invoices";

export async function generateMetadata() {
  return { title: invoiceWords[await getLanguage()].newInvoice };
}

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const user = await getCurrentUser();
  if (!can(user, "invoices:edit")) return <AccessDenied />;
  const t = invoiceWords[await getLanguage()];

  const today = todayIso();
  const [invoices, jobs] = await Promise.all([getInvoices(), invoiceJobOptions()]);
  const { job } = await searchParams;
  const preset = jobs.find((j) => j.id === job);

  return (
    <>
      <Link
        href="/invoices"
        className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-[15px] font-semibold text-brand-green hover:underline"
      >
        <span aria-hidden>‹</span> {t.allInvoices}
      </Link>
      <PageHeader title={t.newInvoice} description={t.newDescription} />
      <InvoiceForm
        jobs={jobs}
        defaultNumber={nextInvoiceNumber(invoices)}
        today={today}
        defaultDue={addDays(today, 30)}
        invoice={
          preset
            ? {
                id: "",
                number: nextInvoiceNumber(invoices),
                jobId: preset.id,
                billTo: preset.client ?? "",
                billToAddress: preset.address,
                company: preset.company ?? "main",
                status: "draft",
                issueDate: today,
                dueDate: addDays(today, 30),
                lineItems: [{ description: "", quantity: 1, unitPrice: 0 }],
                createdByName: "",
                createdAt: "",
                updatedAt: "",
              }
            : undefined
        }
      />
    </>
  );
}
