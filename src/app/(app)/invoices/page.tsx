import Link from "next/link";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getInvoices, invoiceStatus, invoiceTotal } from "@/lib/data/invoices";
import { getLaborData } from "@/lib/data/labor";
import { todayIso } from "@/lib/dates";
import { formatCurrency, formatDate } from "@/lib/format";
import { COMPANY_SHORT } from "@/lib/invoices";
import type { Invoice, InvoiceStatus } from "@/lib/types";
import { PageHeader } from "@/components/ui/page-header";
import { sectionPhotos } from "@/lib/photos";
import { AccessDenied } from "@/components/ui/access-denied";
import { StatusBadge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icons";
import type { Language } from "@/lib/i18n";
import { getLanguage } from "@/lib/i18n/server";
import { invoiceWords } from "@/lib/i18n/words/invoices";
import { EmptyState } from "@/components/ui/empty-state";

export async function generateMetadata() {
  return { title: invoiceWords[await getLanguage()].invoices };
}

const whole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

type FilterKey = "open" | "overdue" | "draft" | "paid" | "all";

const FILTERS: { key: FilterKey; match: (s: InvoiceStatus) => boolean }[] = [
  { key: "open", match: (s) => s === "sent" || s === "overdue" },
  { key: "overdue", match: (s) => s === "overdue" },
  { key: "draft", match: (s) => s === "draft" },
  { key: "paid", match: (s) => s === "paid" },
  { key: "all", match: () => true },
];

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const user = await getCurrentUser();
  if (!can(user, "invoices:view")) return <AccessDenied />;
  const lang = await getLanguage();
  const t = invoiceWords[lang];

  const today = todayIso();
  const [invoices, labor] = await Promise.all([getInvoices(), getLaborData()]);
  const jobName = new Map(labor.jobs.map((j) => [j.id, j.name]));
  const rows = invoices
    .map((inv) => ({ inv, status: invoiceStatus(inv, today), total: invoiceTotal(inv) }))
    .sort((a, b) => b.inv.issueDate.localeCompare(a.inv.issueDate) || b.inv.number.localeCompare(a.inv.number));

  const sum = (list: typeof rows) => list.reduce((s, r) => s + r.total, 0);
  const open = rows.filter((r) => r.status === "sent" || r.status === "overdue");
  const overdue = rows.filter((r) => r.status === "overdue");
  const paidThisYear = rows.filter((r) => r.status === "paid" && (r.inv.paidDate ?? "").startsWith(today.slice(0, 4)));

  const { show } = await searchParams;
  const filter = FILTERS.find((f) => f.key === show) ?? (rows.length > 0 && open.length === 0 ? FILTERS[4] : FILTERS[0]);
  const shown = rows.filter((r) => filter.match(r.status));

  return (
    <>
      <PageHeader
        photo={sectionPhotos.invoices}
        title={t.invoices}
        description={t.listDescription}
        action={
          can(user, "invoices:edit") && (
            <Link href="/invoices/new" className="btn-accent">
              <Icon name="plus" className="h-4 w-4" />
              {t.newInvoice}
            </Link>
          )
        }
      />

      <dl className="mb-6 grid divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <Figure label={t.owedToUs} value={whole.format(sum(open))} note={t.openCount(open.length)} />
        <Figure
          label={t.overdue}
          value={whole.format(sum(overdue))}
          note={overdue.length > 0 ? t.pastDue(overdue.length) : t.nothingOverdue}
          alert={overdue.length > 0}
        />
        <Figure label={t.paidInYear(today.slice(0, 4))} value={whole.format(sum(paidThisYear))} note={t.paidCount(paidThisYear.length)} />
      </dl>

      <nav aria-label={t.showInvoices} className="mb-4 flex overflow-x-auto border-b border-slate-300 sm:gap-1">
        {FILTERS.map((f) => {
          const count = rows.filter((r) => f.match(r.status)).length;
          const active = f === filter;
          return (
            <Link
              key={f.key}
              href={`/invoices?show=${f.key}`}
              aria-current={active ? "page" : undefined}
              className={`-mb-px flex min-h-11 flex-1 items-center justify-center gap-1 border-b-4 px-1.5 text-[15px] sm:flex-none sm:gap-1.5 sm:px-3 font-semibold whitespace-nowrap ${
                active ? "border-brand-yellow text-brand-green-dark" : "border-transparent text-slate-600 hover:text-brand-green-dark"
              }`}
            >
              {t.filters[f.key]}
              <span className="rounded-full bg-slate-200 px-1.5 text-xs text-slate-700 tabular-nums">{count}</span>
            </Link>
          );
        })}
      </nav>

      {shown.length === 0 ? (
        <EmptyState
          icon="invoices"
          body={rows.length === 0 ? t.noneYet : t.noneInFilter[filter.key]}
          action={
            rows.length === 0 &&
            can(user, "invoices:edit") && (
              <Link href="/invoices/new" className="btn-primary">
                <Icon name="plus" className="h-4 w-4" />
                {t.newInvoice}
              </Link>
            )
          }
        />
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {shown.map(({ inv, status, total }) => (
            <li key={inv.id}>
              <Link
                href={`/invoices/${inv.id}`}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-brand-green/5 md:grid-cols-[8rem_minmax(0,1fr)_9rem_7rem_8rem]"
              >
                <span className="font-semibold tabular-nums">{inv.number}</span>
                <span className="text-right font-semibold tabular-nums md:order-last">{formatCurrency(total)}</span>
                <span className="min-w-0 text-[15px] text-slate-700">
                  <span className="block truncate font-medium text-slate-900">{inv.billTo}</span>
                  <span className="block truncate text-sm text-slate-600">
                    {[inv.jobId ? jobName.get(inv.jobId) : null, COMPANY_SHORT[inv.company]].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="text-right text-sm text-slate-600 tabular-nums md:text-left">{dueText(inv, status, lang)}</span>
                <span className="col-span-2 md:col-span-1">
                  <StatusBadge status={status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function dueText(inv: Invoice, status: InvoiceStatus, lang: Language): string {
  const t = invoiceWords[lang];
  if (status === "paid") return inv.paidDate ? t.paidOn(formatDate(inv.paidDate, lang)) : t.paid;
  if (status === "void") return t.void;
  if (status === "draft") return t.datedOn(formatDate(inv.issueDate, lang));
  const due = formatDate(inv.dueDate, lang);
  return status === "overdue" ? t.wasDue(due) : t.dueOn(due);
}

function Figure({ label, value, note, alert }: { label: string; value: string; note: string; alert?: boolean }) {
  return (
    <div className="p-4 sm:p-5">
      <dt className="text-sm font-medium text-slate-600">{label}</dt>
      <dd
        className={`mt-1 font-display text-3xl leading-none font-semibold tabular-nums sm:text-4xl ${
          alert ? "text-red-700" : "text-brand-green-dark"
        }`}
      >
        {value}
      </dd>
      <dd className={`mt-2 text-sm ${alert ? "font-semibold text-red-700" : "text-slate-600"}`}>{note}</dd>
    </div>
  );
}
