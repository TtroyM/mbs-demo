import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getInvoiceById, invoiceStatus, invoiceTotal } from "@/lib/data/invoices";
import { getLaborData } from "@/lib/data/labor";
import { todayIso } from "@/lib/dates";
import { formatCurrency, formatDate } from "@/lib/format";
import { COMPANY_NAMES } from "@/lib/invoices";
import { AccessDenied } from "@/components/ui/access-denied";
import { StatusBadge } from "@/components/ui/badge";
import { InvoiceActions } from "@/components/invoices/status-actions";
import { getLanguage } from "@/lib/i18n/server";
import { invoiceWords } from "@/lib/i18n/words/invoices";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const t = invoiceWords[await getLanguage()];
  const invoice = await getInvoiceById((await params).id);
  return { title: invoice ? t.invoiceTitle(invoice.number) : t.invoice };
}

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!can(user, "invoices:view")) return <AccessDenied />;
  const lang = await getLanguage();
  const t = invoiceWords[lang];
  const p = t.print;

  const { id } = await params;
  const [invoice, labor] = await Promise.all([getInvoiceById(id), getLaborData()]);
  if (!invoice) notFound();

  const today = todayIso();
  const status = invoiceStatus(invoice, today);
  const total = invoiceTotal(invoice);
  const job = invoice.jobId ? labor.jobs.find((j) => j.id === invoice.jobId) : undefined;

  return (
    <>
      <div className="print:hidden">
        <Link
          href="/invoices"
          className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-[15px] font-semibold text-brand-green hover:underline"
        >
          <span aria-hidden>‹</span> {t.allInvoices}
        </Link>
        <div className="mt-2 mb-4 flex flex-wrap items-center gap-3">
          <h1 className="font-display text-4xl leading-none font-semibold text-brand-green-dark">{invoice.number}</h1>
          <StatusBadge status={status} />
        </div>
        <p className="mb-4 text-[15px] text-slate-600">
          {status === "paid" && invoice.paidDate
            ? t.paidOnSentence(formatDate(invoice.paidDate, lang))
            : status === "overdue"
              ? t.wasDueSentence(formatDate(invoice.dueDate, lang))
              : status === "sent"
                ? t.dueSentence(formatDate(invoice.dueDate, lang))
                : status === "void"
                  ? t.voidedNote
                  : t.draftNote}{" "}
          {t.createdBy(invoice.createdByName)}
          {job && (
            <>
              {" "}
              <Link href={`/labor/jobs/${job.id}`} className="font-medium text-brand-green underline-offset-4 hover:underline">
                {t.openJob(job.name)}
              </Link>
            </>
          )}
        </p>
        <div className="mb-6">
          <InvoiceActions
            id={invoice.id}
            number={invoice.number}
            status={invoice.status}
            today={today}
            canEdit={can(user, "invoices:edit")}
          />
        </div>
      </div>

      {/* The invoice itself: what prints or saves as PDF. */}
      <article className="mx-auto max-w-3xl rounded-xl border border-slate-200 bg-white shadow-sm print:shadow-none p-5 sm:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b-4 border-brand-yellow pb-5">
          <div className="flex items-center gap-3">
            <Image src="/brand/logo-full-color.svg" alt="" width={72} height={59} />
            <div>
              <div className="font-display text-2xl leading-tight font-semibold text-brand-green-dark">
                {COMPANY_NAMES[invoice.company]}
              </div>
            </div>
          </div>
          <div className="sm:text-right print:text-right">
            <div className="font-display text-3xl font-semibold tracking-wide text-slate-900 uppercase">{p.invoice}</div>
            <div className="text-[15px] text-slate-700 tabular-nums">{invoice.number}</div>
            {status === "void" && <div className="mt-1 font-semibold text-red-700 uppercase">{p.void}</div>}
            {status === "paid" && <div className="mt-1 font-semibold text-brand-green-dark uppercase">{p.paid}</div>}
          </div>
        </header>

        <section className="grid gap-6 py-5 sm:grid-cols-2">
          <div>
            <div className="text-sm font-semibold text-slate-600 uppercase">{p.billTo}</div>
            <div className="mt-1 font-semibold text-slate-900">{invoice.billTo}</div>
            {invoice.billToAddress && <div className="text-[15px] whitespace-pre-line text-slate-700">{invoice.billToAddress}</div>}
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px] sm:justify-self-end">
            <dt className="text-slate-600">{p.invoiceDate}</dt>
            <dd className="text-right tabular-nums">{formatDate(invoice.issueDate, lang)}</dd>
            <dt className="text-slate-600">{p.dueDate}</dt>
            <dd className="text-right tabular-nums">{formatDate(invoice.dueDate, lang)}</dd>
            {job && (
              <>
                <dt className="text-slate-600">{p.job}</dt>
                <dd className="text-right">
                  {job.name}
                  {job.number && <span className="text-slate-600"> ({job.number})</span>}
                </dd>
              </>
            )}
          </dl>
        </section>

        <table className="w-full text-[15px] tabular-nums">
          <thead>
            <tr className="border-y border-slate-300 text-sm text-slate-600">
              <th scope="col" className="py-2 pr-3 text-left font-semibold">{p.description}</th>
              <th scope="col" className="hidden px-3 py-2 text-right font-semibold sm:table-cell print:table-cell">{p.qty}</th>
              <th scope="col" className="hidden px-3 py-2 text-right font-semibold sm:table-cell print:table-cell">{p.price}</th>
              <th scope="col" className="py-2 pl-3 text-right font-semibold">{p.amount}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoice.lineItems.map((li, i) => (
              <tr key={i} className="align-top">
                <td className="py-2.5 pr-3">
                  {li.description}
                  {(li.quantity !== 1) && (
                    <span className="block text-sm text-slate-600 sm:hidden print:hidden">
                      {li.quantity} × {formatCurrency(li.unitPrice)}
                    </span>
                  )}
                </td>
                <td className="hidden px-3 py-2.5 text-right sm:table-cell print:table-cell">{li.quantity}</td>
                <td className="hidden px-3 py-2.5 text-right sm:table-cell print:table-cell">{formatCurrency(li.unitPrice)}</td>
                <td className="py-2.5 pl-3 text-right">{formatCurrency(li.quantity * li.unitPrice)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-900">
              <th scope="row" colSpan={3} className="hidden py-3 pr-3 text-right font-semibold sm:table-cell print:table-cell">
                {p.totalDue}
              </th>
              <th scope="row" className="py-3 text-left font-semibold sm:hidden print:hidden">
                {p.totalDue}
              </th>
              <td className="py-3 pl-3 text-right font-display text-2xl font-semibold text-slate-900">
                {formatCurrency(status === "paid" || status === "void" ? 0 : total)}
              </td>
            </tr>
            {(status === "paid" || status === "void") && (
              <tr>
                <td colSpan={4} className="pb-2 text-right text-sm text-slate-600">
                  {p.invoiceTotal(formatCurrency(total))}
                  {status === "paid" && invoice.paidDate && p.paidOn(formatDate(invoice.paidDate, lang))}
                </td>
              </tr>
            )}
          </tfoot>
        </table>

        {invoice.notes && (
          <section className="mt-6 border-t border-slate-200 pt-4 text-[15px] whitespace-pre-line text-slate-700">
            {invoice.notes}
          </section>
        )}
      </article>
    </>
  );
}
