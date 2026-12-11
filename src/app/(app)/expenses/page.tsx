import type { ReactNode } from "react";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCostData } from "@/lib/data/expenses";
import { getLaborData } from "@/lib/data/labor";
import { formatDateRange, formatWeek, todayIso } from "@/lib/dates";
import { formatCurrency, formatDate } from "@/lib/format";
import { equipmentTotal, overheadPerMonth, overheadPerWeek } from "@/lib/expenses/calc";
import type { EquipmentCost } from "@/lib/expenses/types";
import { getLanguage } from "@/lib/i18n/server";
import { expensesWords } from "@/lib/i18n/words/expenses";
import { formatHoursValue } from "@/lib/labor/calc";
import { PageHeader } from "@/components/ui/page-header";
import { sectionPhotos } from "@/lib/photos";
import { AccessDenied } from "@/components/ui/access-denied";
import { Icon, type IconName } from "@/components/ui/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { Pill } from "@/components/ui/pill";
import {
  AddOverheadForm,
  EditOverheadForm,
  EquipmentForm,
  ExpenseForm,
  RemoveEntryButton,
  type JobOption,
} from "@/components/expenses/forms";

type Words = (typeof expensesWords)["en"];

export async function generateMetadata() {
  return { title: expensesWords[await getLanguage()].title };
}

const whole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export default async function ExpensesPage() {
  const user = await getCurrentUser();
  if (!can(user, "expenses:enter")) return <AccessDenied />;
  const lang = await getLanguage();
  const t = expensesWords[lang];
  const showOverhead = can(user, "overhead:view");
  const manageOverhead = can(user, "overhead:manage");

  const today = todayIso();
  const thisMonth = today.slice(0, 7);
  const [costs, labor] = await Promise.all([getCostData(), getLaborData()]);
  const jobs: JobOption[] = labor.jobs
    .map((j) => ({ id: j.id, name: j.name, complete: j.status === "complete" }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const jobName = new Map(jobs.map((j) => [j.id, j.name]));
  const mayRemove = (enteredById: string) => enteredById === user.id || can(user, "expenses:manage_all");

  const overheadSince = labor.entries.filter((e) => e.hours > 0).map((e) => e.week).sort()[0];
  const isActive = (o: (typeof costs.overhead)[number]) => (!o.from || o.from <= today) && (!o.to || o.to >= today);
  const activeOverhead = costs.overhead.filter(isActive);
  const weekly = activeOverhead.reduce((s, o) => s + overheadPerWeek(o), 0);
  const monthly = activeOverhead.reduce((s, o) => s + overheadPerMonth(o), 0);

  // Owner, Admin and Bookkeeper see every entry and the company totals.
  // Everyone else (foremen) sees only what they logged themselves.
  const seeAll = can(user, "expenses:view_all");
  const mine = (x: { enteredById: string }) => seeAll || x.enteredById === user.id;

  const equipment = costs.equipment
    .filter(mine)
    .sort((a, b) => b.start.localeCompare(a.start))
    .map((e) => ({ e, t: equipmentTotal(e, today) }));
  const expenses = costs.expenses
    .filter(mine)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const equipmentTotalCost = equipment.reduce((s, x) => s + x.t.cost, 0);
  const onHand = equipment.filter((x) => x.t.running).length;
  const expensesMonth = expenses.filter((x) => x.date.startsWith(thisMonth));

  const figures: { label: string; value: string; note: string }[] = [
    ...(showOverhead
      ? [{ label: t.overhead, value: `${whole.format(weekly)}${t.perWeekShort}`, note: t.overheadNote(whole.format(monthly)) }]
      : []),
    {
      label: seeAll ? t.equipmentSoFar : t.equipmentYouLogged,
      value: whole.format(equipmentTotalCost),
      note: onHand > 0 ? t.stillOnHandCount(onHand) : t.entries(equipment.length),
    },
    {
      label: seeAll ? t.otherExpensesThisMonth : t.expensesYouLoggedThisMonth,
      value: whole.format(expensesMonth.reduce((s, x) => s + x.amount, 0)),
      note: t.entries(expensesMonth.length),
    },
  ];

  return (
    <>
      <PageHeader
        photo={sectionPhotos.expenses}
        title={t.title}
        description={t.description}
      />

      <dl
        className={`mb-8 grid overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-sm sm:divide-x sm:divide-slate-200 ${
          figures.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"
        } divide-y divide-slate-200 sm:divide-y-0`}
      >
        {figures.map((f) => (
          <div key={f.label} className="p-4 sm:p-5">
            <dt className="text-sm font-medium text-slate-600">{f.label}</dt>
            <dd className="mt-1 font-display text-3xl leading-none font-semibold text-brand-green-dark tabular-nums sm:text-4xl">
              {f.value}
            </dd>
            <dd className="mt-2 text-sm text-slate-600">{f.note}</dd>
          </div>
        ))}
      </dl>

      <div className="mb-10 grid gap-6 lg:grid-cols-2">
        <EntryCard
          icon="truck"
          id="add-equipment"
          title={t.addEquipment}
          intro={t.addEquipmentIntro}
        >
          <EquipmentForm jobs={jobs} today={today} />
        </EntryCard>
        <EntryCard
          icon="receipt"
          id="add-expense"
          title={t.addAnExpense}
          intro={t.addExpenseIntro}
        >
          <ExpenseForm jobs={jobs} today={today} />
        </EntryCard>
      </div>

      <Section title={seeAll ? t.equipment : t.equipmentLogged} count={equipment.length}>
        {equipment.length === 0 ? (
          <Empty icon="truck" href="#add-equipment" action={t.addEquipment}>
            {t.equipmentEmpty}
          </Empty>
        ) : (
          <EntryList
            columns="md:grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_7rem_6rem]"
            headers={[t.equipment, t.colCharged, t.colWhen, t.colJob, t.colCostSoFar]}
            rows={equipment.map(({ e, t: total }) => ({
              id: e.id,
              title: e.name,
              subtitle: t.addedBy(e.enteredByName),
              cells: [
                chargeText(e, total.units, total.running, t),
                e.per === "once" || e.per === "hour"
                  ? formatDate(e.start, lang)
                  : total.running
                    ? t.since(formatDate(e.start, lang))
                    : formatDateRange(total.start, total.end, lang),
                <JobLabel key="job" name={e.jobId ? jobName.get(e.jobId) : undefined} t={t} />,
              ],
              amount: formatCurrency(total.cost),
              badge: total.running ? t.stillOnHand : undefined,
              remove: mayRemove(e.enteredById) ? <RemoveEntryButton kind="equipment" id={e.id} label={e.name} /> : null,
            }))}
          />
        )}
      </Section>

      <Section title={seeAll ? t.otherExpenses : t.expensesLogged} count={expenses.length}>
        {expenses.length === 0 ? (
          <Empty icon="receipt" href="#add-expense" action={t.addAnExpense}>
            {t.expensesEmpty}
          </Empty>
        ) : (
          <EntryList
            columns="md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_7rem_6rem]"
            headers={[t.colWhatCost, t.colDate, t.colJob, t.colAmount]}
            rows={expenses.map((x) => ({
              id: x.id,
              title: x.description,
              subtitle: t.addedBy(x.enteredByName),
              cells: [formatDate(x.date, lang), <JobLabel key="job" name={x.jobId ? jobName.get(x.jobId) : undefined} t={t} />],
              amount: formatCurrency(x.amount),
              remove: mayRemove(x.enteredById) ? (
                <RemoveEntryButton kind="expenses" id={x.id} label={x.description} />
              ) : null,
            }))}
            total={formatCurrency(expenses.reduce((s, x) => s + x.amount, 0))}
            totalLabel={t.total}
          />
        )}
      </Section>

      {showOverhead && (
        <Section
          title={t.overhead}
          count={costs.overhead.length}
          intro={
            <>
              {t.overheadIntro}
              {overheadSince && t.overheadSince(formatWeek(overheadSince, lang))}
            </>
          }
          action={manageOverhead ? <AddOverheadForm /> : undefined}
        >
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-sm">
            {costs.overhead.map((o) => {
              const active = isActive(o);
              return (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3">
                  <div className="min-w-0 flex-1 basis-56">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`font-semibold ${active ? "text-slate-900" : "text-slate-600"}`}>{o.name}</span>
                      {!active && (
                        <Pill tone="muted">{o.from && o.from > today ? t.notStarted : t.ended}</Pill>
                      )}
                    </div>
                    <div className="text-sm text-slate-600">
                      {formatCurrency(o.amount)} {t.overheadPer[o.per]}
                      {(o.from || o.to) &&
                        `, ${
                          o.from && o.to
                            ? formatDateRange(o.from, o.to, lang)
                            : o.from
                              ? t.sinceLower(formatDate(o.from, lang))
                              : t.through(formatDate(o.to!, lang))
                        }`}
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="font-semibold">{formatCurrency(overheadPerWeek(o))}</span>
                    <span className="text-sm text-slate-600"> {t.perWeekShort}</span>
                  </div>
                  {manageOverhead && (
                    <div className="basis-full sm:basis-auto">
                      <EditOverheadForm item={o} />
                    </div>
                  )}
                </li>
              );
            })}
            <li className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 bg-brand-green-dark/5 px-4 py-3 font-semibold">
              <span>
                {t.totalToday}
                <span className="block text-sm font-normal text-slate-600">
                  {t.monthYear(formatCurrency(monthly), formatCurrency(monthly * 12))}
                </span>
              </span>
              <span className="tabular-nums">
                {formatCurrency(weekly)}
                <span className="text-sm font-normal text-slate-600"> {t.perWeekShort}</span>
              </span>
            </li>
          </ul>
        </Section>
      )}
    </>
  );
}

/** "$350.00 per day × 4", "$1,200.00 per week, 3 weeks so far", "$500.00 one time". */
function chargeText(e: EquipmentCost, units: number, running: boolean, t: Words): string {
  const rate = formatCurrency(e.rate);
  if (e.per === "once") return t.oneTime(rate);
  const each = t.perUnit(rate, t.unitOne[e.per]);
  if (running) return t.soFar(each, formatHoursValue(units), units === 1 ? t.unitOne[e.per] : t.unitMany[e.per]);
  return `${each} × ${formatHoursValue(units)}`;
}

/** A job name, or a "Shared" tag for costs split across jobs. */
function JobLabel({ name, t }: { name?: string; t: Words }) {
  if (name) return <>{name}</>;
  return (
    <span className="inline-flex rounded-full bg-brand-green/10 px-2 py-0.5 text-sm font-medium text-brand-green-dark ring-1 ring-brand-green/25 ring-inset">
      {t.shared}
    </span>
  );
}

function EntryCard({
  icon,
  id,
  title,
  intro,
  children,
}: {
  icon: IconName;
  id: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-heading`}
      className="scroll-mt-6 rounded-lg border border-slate-200 border-t-4 border-t-brand-green bg-surface p-4 shadow-sm sm:p-5"
    >
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand-green/10 text-brand-green-dark">
          <Icon name={icon} />
        </span>
        <div>
          <h2 id={`${id}-heading`} className="font-display text-2xl leading-tight font-semibold text-brand-green-dark">
            {title}
          </h2>
          <p className="text-sm text-slate-600">{intro}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function Section({
  title,
  count,
  intro,
  action,
  children,
}: {
  title: string;
  count: number;
  intro?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mb-10">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-semibold text-brand-green-dark">
            {title}
            {count > 0 && (
              <span className="rounded-full bg-slate-200 px-2 py-0.5 font-sans text-sm font-semibold text-slate-700 tabular-nums">
                {count}
              </span>
            )}
          </h2>
          {intro && <p className="mt-1 max-w-prose text-sm text-slate-600">{intro}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Empty({ icon, href, action, children }: { icon: IconName; href: string; action: string; children: ReactNode }) {
  return (
    <EmptyState
      icon={icon}
      body={children}
      action={
        <a href={href} className="btn-secondary">
          <Icon name="plus" className="h-4 w-4" />
          {action}
        </a>
      }
    />
  );
}

/**
 * Rows that read as a table on wide screens and as stacked cards on phones,
 * so nothing scrolls sideways. Each value carries its own label on phones.
 */
function EntryList({
  columns,
  headers,
  rows,
  total,
  totalLabel,
}: {
  columns: string;
  headers: string[];
  rows: {
    id: string;
    title: string;
    subtitle: string;
    cells: ReactNode[];
    amount: string;
    badge?: string;
    remove: ReactNode;
  }[];
  total?: string;
  totalLabel?: string;
}) {
  const middle = headers.slice(1, -1);
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-sm">
      <div
        aria-hidden
        className={`hidden gap-4 border-b border-slate-200 bg-brand-green-dark/5 px-4 py-2.5 text-sm font-semibold text-brand-green-dark md:grid ${columns}`}
      >
        {headers.map((h, i) => (
          <span key={h} className={i === headers.length - 1 ? "text-right" : ""}>
            {h}
          </span>
        ))}
        <span />
      </div>
      <ul className="divide-y divide-slate-100">
        {rows.map((r) => (
          <li key={r.id} className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 px-4 py-3 md:items-center ${columns}`}>
            <div className="min-w-0">
              <span className="font-semibold [overflow-wrap:anywhere]">{r.title}</span>
              {r.badge && (
                <span className="ml-2 inline-flex rounded-full bg-brand-yellow px-2 py-0.5 text-xs font-semibold text-brand-brown">
                  {r.badge}
                </span>
              )}
              <span className="block text-sm text-slate-600">{r.subtitle}</span>
            </div>
            {/* Phones: amount sits top-right next to the title. Wide screens: its own column. */}
            <div className="text-right font-semibold tabular-nums md:order-last md:col-start-auto">
              <span className="md:sr-only">{headers.at(-1)}: </span>
              {r.amount}
            </div>
            {r.cells.map((c, i) => (
              <div key={i} className="col-span-2 text-[15px] text-slate-700 md:col-span-1">
                <span className="text-sm text-slate-500 md:sr-only">{middle[i]}: </span>
                {c}
              </div>
            ))}
            <div className="col-span-2 -my-1 flex justify-end md:order-last md:col-span-1">{r.remove}</div>
          </li>
        ))}
      </ul>
      {total && (
        <div className="flex items-baseline justify-between border-t-2 border-brand-green-dark/20 bg-brand-green-dark/5 px-4 py-3 font-semibold">
          <span>{totalLabel}</span>
          <span className="tabular-nums md:pr-[calc(6rem+1rem)]">{total}</span>
        </div>
      )}
    </div>
  );
}
