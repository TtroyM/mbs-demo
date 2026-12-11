import Link from "next/link";
import { notFound } from "next/navigation";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getInvoiceById } from "@/lib/data/invoices";
import { addDays, todayIso } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { AccessDenied } from "@/components/ui/access-denied";
import { InvoiceForm } from "@/components/invoices/invoice-form";
import { invoiceJobOptions } from "../../job-options";
import { getLanguage } from "@/lib/i18n/server";
import { invoiceWords } from "@/lib/i18n/words/invoices";

export async function generateMetadata() {
  return { title: invoiceWords[await getLanguage()].editInvoice };
}

export default async function EditInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!can(user, "invoices:edit")) return <AccessDenied />;
  const t = invoiceWords[await getLanguage()];

  const { id } = await params;
  const [invoice, jobs] = await Promise.all([getInvoiceById(id), invoiceJobOptions(id)]);
  if (!invoice) notFound();
  const today = todayIso();

  return (
    <>
      <Link
        href={`/invoices/${invoice.id}`}
        className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-[15px] font-semibold text-brand-green hover:underline"
      >
        <span aria-hidden>‹</span> {t.backTo(invoice.number)}
      </Link>
      <PageHeader title={t.editNumber(invoice.number)} />
      <InvoiceForm invoice={invoice} jobs={jobs} defaultNumber={invoice.number} today={today} defaultDue={addDays(today, 30)} />
    </>
  );
}
