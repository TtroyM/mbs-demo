import Link from "next/link";
import { notFound } from "next/navigation";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { listForemanNames } from "@/lib/auth/local/user-store";
import { getCostData } from "@/lib/data/expenses";
import { getLaborData } from "@/lib/data/labor";
import { getJobPhotos } from "@/lib/data/job-photos";
import { JobPhotos } from "@/components/labor/job-photos";
import { formatDateRange, formatWeek, formatWeekShort, todayIso } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import {
  currentRate,
  formatHoursValue,
  jobActivity,
  OVERTIME_AFTER_HOURS,
  rateFor,
  summarize,
  type JobSummary,
} from "@/lib/labor/calc";
import { AccessDenied } from "@/components/ui/access-denied";
import { BudgetBar } from "@/components/labor/budget-bar";
import { HoursBar } from "@/components/labor/hours-bar";
import { ChangeOrderForm, EditJobForm, ExtraHoursForm, PauseJobForm } from "@/components/labor/forms";
import { openPause } from "@/lib/labor/types";
import { JobStatusPill } from "@/components/labor/job-status-pill";
import { formatDate } from "@/lib/format";
import type { Language } from "@/lib/i18n";
import { getLanguage } from "@/lib/i18n/server";
import { laborWords } from "@/lib/i18n/words/labor";
import { EmptyState } from "@/components/ui/empty-state";
import { Pill } from "@/components/ui/pill";
import { MapLink } from "@/components/ui/map-link";

export default async function LaborJobPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!can(user, "labor:view")) return <AccessDenied />;
  const showMoney = can(user, "labor:view_financials");
  const lang = await getLanguage();
  const t = laborWords[lang];

  const { id } = await params;
  const today = todayIso();
  const [data, costs, photos, foremen] = await Promise.all([
    getLaborData(),
    getCostData(),
    getJobPhotos(id),
    listForemanNames(),
  ]);
  const summary = summarize(data, costs, today);
  const job = summary.jobs.find((j) => j.job.id === id);
  if (!job) notFound();
  const parent = job.job.changeOrder && data.jobs.find((j) => j.id === job.job.changeOrder!.parentId);
  const changeOrders = summary.jobs.filter((j) => j.job.changeOrder?.parentId === id);
  const mainJobs = data.jobs.filter((j) => !j.changeOrder).map((j) => ({ id: j.id, name: j.name }));
  const manageJobs = can(user, "labor:manage_jobs");

  const workers = new Map(data.workers.map((w) => [w.id, w]));
  const lines = [...job.lines].sort((a, b) =>
    (workers.get(a.workerId)?.name ?? "").localeCompare(workers.get(b.workerId)?.name ?? ""),
  );
  const hasExtra = lines.some((l) => l.extraHours > 0);
  const latestWeek = job.weeks.at(-1);
  const activity = jobActivity({ ...data, jobs: [job.job] }, today)[0];
  const paused = openPause(job.job);
  const pastPauses = job.job.pauses.filter((p) => p.to);

  /** Rates used on this job for one person, e.g. "$17.00 to $18.00" after a raise. */
  const rateText = (workerId: string) => {
    const w = workers.get(workerId)!;
    const used = [...new Set(job.weeks.map((wk) => rateFor(w, wk)))];
    if (used.length === 0) used.push(currentRate(w, today));
    return used.map((r) => formatCurrency(r)).join(t.rateTo);
  };

  return (
    <>
      <Link
        href={parent ? `/labor/jobs/${parent.id}` : "/labor"}
        className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-[15px] font-semibold text-brand-green hover:underline"
      >
        <span aria-hidden>‹</span> {parent ? parent.name : t.allJobs}
      </Link>

      <div className="mt-2 mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-4xl leading-none font-semibold text-slate-900">
              {job.job.changeOrder?.name ?? job.job.name}
            </h2>
            {job.job.changeOrder && (
              <Pill size="md" tone="muted">
                {t.changeOrder}
              </Pill>
            )}
            <JobStatusPill job={job.job} lang={lang} size="md" />
          </div>
          {(job.job.number || job.job.client || job.job.company || job.job.foreman || job.job.address) && (
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-[15px] sm:flex sm:flex-wrap">
              {job.job.number && <Detail label={t.detail.number} value={job.job.number} />}
              {job.job.client && <Detail label={t.detail.client} value={job.job.client} />}
              {job.job.foreman && <Detail label={t.detail.foreman} value={job.job.foreman} />}
              {job.job.company && <Detail label={t.detail.company} value={t.company[job.job.company]} />}
              {job.job.address && (
                <div className="col-span-2">
                  <dt className="text-sm text-slate-600">{t.detail.address}</dt>
                  <dd>
                    <MapLink address={job.job.address} />
                  </dd>
                </div>
              )}
            </dl>
          )}
          {!job.job.address && (
            <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-[15px] font-medium text-amber-900">
              {can(user, "labor:manage_jobs") ? t.missingAddressManager : t.missingAddress}
            </p>
          )}
          {paused && (
            <p className="mt-3 rounded-md bg-brand-yellow/30 px-3 py-2 text-[15px] font-medium text-brand-brown">
              {t.pause.pausedSince(formatDate(paused.from, lang))}
            </p>
          )}
          <p className="mt-2 text-[15px] text-slate-600">
            {activity.first && activity.last
              ? t.onSite(
                  formatDateRange(activity.first, activity.last, lang),
                  job.job.status === "ongoing" && !job.job.endDate && !paused,
                )
              : ""}
            {job.weeks.length > 0
              ? t.weeksOfHours(job.weeks.length, formatWeek(latestWeek!, lang))
              : t.noHoursYet}
            {pastPauses.length > 0 &&
              " " + t.pause.pausedRanges(pastPauses.map((p) => formatDateRange(p.from, p.to!, lang)).join(", "))}
            {activity.first && (
              <>
                {" "}
                <Link
                  href={`/labor/calendar?month=${activity.first.slice(0, 7)}`}
                  className="font-medium text-brand-green hover:underline"
                >
                  {t.seeOnCalendar}
                </Link>
              </>
            )}
          </p>
        </div>
        {manageJobs && (
          <div className="flex flex-wrap items-start justify-end gap-2 has-[form]:w-full has-[form]:justify-start">
          {manageJobs && job.job.status === "ongoing" && <PauseJobForm job={job.job} today={today} />}
          {manageJobs &&
            (job.job.changeOrder ? (
              <ChangeOrderForm
                parentId={job.job.changeOrder.parentId}
                jobs={mainJobs}
                changeOrder={job.job}
                foremen={foremen}
              />
            ) : (
              <EditJobForm job={job.job} foremen={foremen} />
            ))}
          </div>
        )}
      </div>

      {job.job.estimatedHours ? (
        <section className="mb-6 rounded-xl border border-slate-200 bg-white shadow-sm p-4 sm:p-5">
          <h3 className="mb-3 font-display text-xl font-semibold text-brand-green-dark">{t.hoursVsEstimate}</h3>
          <HoursBar hours={job.totalHours} estimate={job.job.estimatedHours} lang={lang} />
        </section>
      ) : null}
      {showMoney && (
        <section className="mb-8 rounded-xl border border-slate-200 bg-white shadow-sm p-4 sm:p-5">
          <dl className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Figure label={t.contractBudget} value={formatCurrency(job.job.budget)} />
            <Figure label={t.totalCosts} value={formatCurrency(job.totalCost)} />
            <Figure
              label={job.remaining < 0 ? t.overBudget : t.remainingProfit}
              value={formatCurrency(Math.abs(job.remaining))}
              alert={job.remaining < 0}
            />
            <Figure label={t.margin} value={`${(job.margin * 100).toFixed(1)}%`} alert={job.remaining < 0} />
          </dl>
          <BudgetBar budget={job.job.budget} cost={job.totalCost} margin={job.margin} lang={lang} />
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-slate-100 pt-4 text-[15px] sm:grid-cols-4">
            <CostPart label={t.costParts.labor} value={job.laborCost} />
            <CostPart label={t.costParts.overhead} value={job.overheadCost} />
            <CostPart label={t.costParts.equipment} value={job.equipmentCost} />
            <CostPart label={t.costParts.other} value={job.expenseCost} />
          </dl>
          <p className="mt-3 text-sm text-slate-600">
            {t.overheadNote}{" "}
            {can(user, "expenses:enter") && (
              <Link href="/expenses" className="font-medium text-brand-green hover:underline">
                {t.addExpenses}
              </Link>
            )}
          </p>
        </section>
      )}

      {!job.job.changeOrder && (changeOrders.length > 0 || manageJobs) && (
        <section className="mb-8">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-display text-2xl font-semibold text-brand-green-dark">{t.changeOrders}</h3>
              <p className="text-[15px] text-slate-600">{t.changeOrdersIntro}</p>
            </div>
            {manageJobs && (
              <ChangeOrderForm parentId={job.job.id} jobs={mainJobs} parentForeman={job.job.foreman} foremen={foremen} />
            )}
          </div>
          {changeOrders.length === 0 ? (
            <EmptyState icon="building" body={t.noChangeOrders} />
          ) : (
            <>
              {showMoney && <CombinedTotals job={job} changeOrders={changeOrders} lang={lang} />}
              <ul className="grid gap-3 xl:grid-cols-2">
                {changeOrders.map((co) => (
                  <li key={co.job.id}>
                    <ChangeOrderCard co={co} showMoney={showMoney} lang={lang} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      <JobPhotos
        jobId={job.job.id}
        jobName={job.job.name}
        photos={photos.map((p) => ({
          id: p.id,
          uploadedByName: p.uploadedByName,
          createdAt: p.createdAt,
          note: p.note,
          batchId: p.batchId,
        }))}
        canAdd={can(user, "labor:edit_hours")}
        canRemove={can(user, "labor:manage_jobs")}
      />

      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <h3 className="font-display text-2xl font-semibold text-brand-green-dark">{t.hoursByWeek}</h3>
        <div className="flex flex-wrap items-start gap-2 has-[form]:w-full">
          {can(user, "labor:edit_hours") && (
            <Link
              href={job.job.status === "ongoing" || !latestWeek ? "/labor/hours" : `/labor/hours?week=${latestWeek}`}
              className="btn-secondary"
            >
              {t.editHours}
            </Link>
          )}
          {can(user, "labor:edit_hours") && (
            <ExtraHoursForm
              jobId={job.job.id}
              workers={data.workers
                .filter((w) => w.active || lines.some((l) => l.workerId === w.id))
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((w) => ({
                  id: w.id,
                  name: w.name,
                  extraHours: lines.find((l) => l.workerId === w.id)?.extraHours ?? 0,
                }))}
            />
          )}
        </div>
      </div>

      {lines.length === 0 ? (
        <EmptyState icon="clock" body={t.noJobHours} />
      ) : (
        <>
        {/* Phones: one line per person with their totals. The week-by-week table is for wider screens. */}
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm md:hidden">
          {lines.map((l) => (
            <li key={l.workerId} className="flex items-start justify-between gap-4 px-4 py-3">
              <div className="min-w-0">
                <div className="font-semibold">{workers.get(l.workerId)?.name}</div>
                {showMoney && (
                  <div className="text-sm text-slate-600">
                    {rateText(l.workerId)}{t.perHr} + {formatCurrency(workers.get(l.workerId)!.burdenPerHour)} {t.taxesIns}
                  </div>
                )}
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <div className="font-semibold">{formatHoursValue(l.totalHours)} {t.hrs}</div>
                {l.overtimeHours > 0 && (
                  <div className="text-sm font-semibold text-brand-brown">
                    {formatHoursValue(Math.round(l.overtimeHours * 100) / 100)} {t.ot}
                  </div>
                )}
                {showMoney && <div className="text-sm text-slate-600">{formatCurrency(l.cost)}</div>}
              </div>
            </li>
          ))}
          <li className="flex justify-between gap-4 bg-brand-green-dark/5 px-4 py-3 font-semibold tabular-nums">
            <span>{t.total}</span>
            <span className="text-right">
              {formatHoursValue(job.totalHours)} {t.hrs}
              {showMoney && <span className="block text-sm">{formatCurrency(job.laborCost)}</span>}
            </span>
          </li>
        </ul>
        <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm md:block">
          <table className="min-w-full text-[15px] tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 bg-brand-green-dark/5 text-sm text-brand-green-dark">
                <th scope="col" className="px-4 py-2.5 text-left font-semibold">
                  {t.person}
                </th>
                {showMoney && (
                  <>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                      {t.col.rate}
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                      {t.col.taxesIns}
                    </th>
                  </>
                )}
                {job.weeks.map((wk) => (
                  <th key={wk} scope="col" className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">
                    <Link href={`/labor/hours?week=${wk}`} className="hover:underline" title={formatWeek(wk, lang)}>
                      {t.col.weekOf(formatWeekShort(wk, lang))}
                    </Link>
                  </th>
                ))}
                {hasExtra && (
                  <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                    {t.col.additional}
                  </th>
                )}
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">
                  {t.col.totalHours}
                </th>
                {showMoney && (
                  <th scope="col" className="px-4 py-2.5 text-right font-semibold">
                    {t.col.totalCost}
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lines.map((l) => (
                <tr key={l.workerId}>
                  <th scope="row" className="px-4 py-2.5 text-left font-medium whitespace-nowrap">
                    {workers.get(l.workerId)?.name}
                  </th>
                  {showMoney && (
                    <>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">{rateText(l.workerId)}</td>
                      <td className="px-3 py-2.5 text-right">
                        {formatCurrency(workers.get(l.workerId)!.burdenPerHour)}
                      </td>
                    </>
                  )}
                  {job.weeks.map((wk) => {
                    const h = l.weeks.get(wk) ?? 0;
                    return (
                      <td key={wk} className={`px-3 py-2.5 text-right ${h === 0 ? "text-slate-500" : ""}`}>
                        {formatHoursValue(h)}
                      </td>
                    );
                  })}
                  {hasExtra && (
                    <td className={`px-3 py-2.5 text-right ${l.extraHours === 0 ? "text-slate-500" : ""}`}>
                      {formatHoursValue(l.extraHours)}
                    </td>
                  )}
                  <td className="px-3 py-2.5 text-right font-semibold">
                    {formatHoursValue(l.totalHours)}
                    {l.overtimeHours > 0 && (
                      <span className="ml-1.5 text-xs font-semibold text-brand-brown">
                        ({formatHoursValue(Math.round(l.overtimeHours * 100) / 100)} {t.ot})
                      </span>
                    )}
                  </td>
                  {showMoney && <td className="px-4 py-2.5 text-right font-semibold">{formatCurrency(l.cost)}</td>}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-brand-green-dark/20 bg-brand-green-dark/5 font-semibold">
                <th scope="row" className="px-4 py-2.5 text-left">
                  {t.total}
                </th>
                {showMoney && <td colSpan={2} />}
                {job.weeks.map((wk) => (
                  <td key={wk} className="px-3 py-2.5 text-right">
                    {formatHoursValue(lines.reduce((s, l) => s + (l.weeks.get(wk) ?? 0), 0))}
                  </td>
                ))}
                {hasExtra && (
                  <td className="px-3 py-2.5 text-right">
                    {formatHoursValue(lines.reduce((s, l) => s + l.extraHours, 0))}
                  </td>
                )}
                <td className="px-3 py-2.5 text-right">{formatHoursValue(job.totalHours)}</td>
                {showMoney && <td className="px-4 py-2.5 text-right">{formatCurrency(job.laborCost)}</td>}
              </tr>
            </tfoot>
          </table>
        </div>
        </>
      )}
      {job.overtimeHours > 0 && (
        <p className="mt-3 max-w-prose text-sm text-slate-600">
          {t.otExplain(OVERTIME_AFTER_HOURS)}
        </p>
      )}
    </>
  );
}

/** The main job and its change orders added together. */
function CombinedTotals({ job, changeOrders, lang }: { job: JobSummary; changeOrders: JobSummary[]; lang: Language }) {
  const t = laborWords[lang];
  const all = [job, ...changeOrders];
  const budget = all.reduce((s, j) => s + j.job.budget, 0);
  const cost = all.reduce((s, j) => s + j.totalCost, 0);
  const remaining = Math.round((budget - cost) * 100) / 100;
  return (
    <dl className="mb-3 grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3 sm:p-5">
      <Figure label={t.withChangeOrders.budget} value={formatCurrency(budget)} />
      <Figure label={t.withChangeOrders.cost} value={formatCurrency(cost)} />
      <Figure
        label={remaining < 0 ? t.withChangeOrders.over : t.withChangeOrders.remaining}
        value={formatCurrency(Math.abs(remaining))}
        alert={remaining < 0}
      />
    </dl>
  );
}

function ChangeOrderCard({ co, showMoney, lang }: { co: JobSummary; showMoney: boolean; lang: Language }) {
  const t = laborWords[lang];
  return (
    <Link
      href={`/labor/jobs/${co.job.id}`}
      className="block rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-brand-green/50 hover:shadow-md motion-reduce:transition-none sm:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h4 className="font-display text-xl leading-tight font-semibold text-slate-900">{co.job.changeOrder?.name}</h4>
        <JobStatusPill job={co.job} lang={lang} />
      </div>
      {(co.job.number || co.job.foreman) && (
        <p className="mt-1 text-[15px] text-slate-700">
          {[co.job.number, co.job.foreman && t.foremanIs(co.job.foreman)].filter(Boolean).join(" · ")}
        </p>
      )}
      <p className="mt-1 text-[15px] text-slate-600 tabular-nums">{t.hoursFrom(formatHoursValue(co.totalHours), co.lines.length)}</p>
      {co.job.estimatedHours ? (
        <div className="mt-3">
          <HoursBar hours={co.totalHours} estimate={co.job.estimatedHours} lang={lang} />
        </div>
      ) : null}
      {showMoney && (
        <div className="mt-3">
          <BudgetBar budget={co.job.budget} cost={co.totalCost} margin={co.margin} lang={lang} />
        </div>
      )}
    </Link>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className="font-medium text-slate-900">{value}</dd>
    </div>
  );
}

function CostPart({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="font-semibold text-slate-900 tabular-nums">{formatCurrency(value)}</dd>
    </div>
  );
}

function Figure({ label, value, alert }: { label: string; value: string; alert?: boolean }) {
  return (
    <div>
      <dt className="text-sm font-medium text-slate-600">{label}</dt>
      <dd
        className={`mt-1 font-display text-3xl leading-none font-semibold tabular-nums ${
          alert ? "text-red-700" : "text-brand-green-dark"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
