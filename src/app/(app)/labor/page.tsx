import Link from "next/link";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { listForemanNames } from "@/lib/auth/local/user-store";
import { getCostData } from "@/lib/data/expenses";
import { getLaborData } from "@/lib/data/labor";
import { todayIso, weekStart } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import { formatHoursValue, OVERTIME_AFTER_HOURS, summarize, type JobSummary } from "@/lib/labor/calc";
import { AccessDenied } from "@/components/ui/access-denied";
import { AddJobForm } from "@/components/labor/forms";
import { BudgetBar } from "@/components/labor/budget-bar";
import { HoursBar } from "@/components/labor/hours-bar";
import type { Language } from "@/lib/i18n";
import { getLanguage } from "@/lib/i18n/server";
import { laborWords } from "@/lib/i18n/words/labor";
import { photoWords } from "@/lib/i18n/words/photos";
import { getCoverPhotos } from "@/lib/data/job-photos";
import { EmptyState } from "@/components/ui/empty-state";
import { JobStatusPill } from "@/components/labor/job-status-pill";

export default async function LaborJobsPage() {
  const user = await getCurrentUser();
  if (!can(user, "labor:view")) return <AccessDenied />;
  const showMoney = can(user, "labor:view_financials");
  const lang = await getLanguage();
  const t = laborWords[lang];

  const today = todayIso();
  const [data, costs, covers, foremen] = await Promise.all([
    getLaborData(),
    getCostData(),
    getCoverPhotos(),
    listForemanNames(),
  ]);
  const coverIds = new Map([...covers].map(([jobId, photo]) => [jobId, photo.id]));
  const summary = summarize(data, costs, today);

  const thisWeek = weekStart(today);
  const weekHours = new Map<string, number>();
  for (const e of data.entries.filter((e) => e.week === thisWeek)) {
    weekHours.set(e.workerId, (weekHours.get(e.workerId) ?? 0) + e.hours);
  }

  const figures = showMoney
    ? [
        { label: t.figures.laborCost, value: formatCurrency(summary.laborCost) },
        { label: t.figures.hoursWorked, value: formatHoursValue(summary.totalHours) },
        {
          label: t.figures.avgCost,
          value: formatCurrency(summary.averageCostPerHour),
          note: t.figures.avgCostNote,
        },
        {
          label: t.figures.closedProfit,
          value: formatCurrency(summary.closedProfit),
          note: t.figures.closedProfitNote,
        },
      ]
    : [
        { label: t.figures.hoursThisWeek, value: formatHoursValue([...weekHours.values()].reduce((s, h) => s + h, 0)) },
        {
          label: t.figures.inOvertime,
          value: String([...weekHours.values()].filter((h) => h > OVERTIME_AFTER_HOURS).length),
          note: t.figures.inOvertimeNote(OVERTIME_AFTER_HOURS),
        },
        { label: t.figures.ongoingJobs, value: String(data.jobs.filter((j) => j.status === "ongoing" && !j.changeOrder).length) },
      ];

  // Change orders show on their job's page, not as jobs of their own here.
  const mainJobs = summary.jobs.filter((j) => !j.job.changeOrder);
  const ongoing = mainJobs.filter((j) => j.job.status === "ongoing");
  const complete = mainJobs.filter((j) => j.job.status === "complete");
  const changeOrderCount = new Map<string, number>();
  for (const j of data.jobs) {
    if (j.changeOrder) changeOrderCount.set(j.changeOrder.parentId, (changeOrderCount.get(j.changeOrder.parentId) ?? 0) + 1);
  }

  return (
    <>
      <dl
        className={`mb-8 grid grid-cols-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ${
          figures.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"
        }`}
      >
        {figures.map((f, i) => (
          <div
            key={f.label}
            className={`border-slate-200 p-4 sm:p-5 ${i % 2 === 0 ? "border-r" : ""} ${
              i < figures.length - (figures.length % 2 === 0 ? 2 : 1) ? "border-b lg:border-b-0" : ""
            } lg:border-r lg:last:border-r-0`}
          >
            <dt className="text-sm font-medium text-slate-600">{f.label}</dt>
            <dd className="mt-1 font-display text-3xl leading-none font-semibold text-brand-green-dark tabular-nums sm:text-4xl">
              {f.value}
            </dd>
            {f.note && <dd className="mt-2 text-sm text-slate-500">{f.note}</dd>}
          </div>
        ))}
      </dl>

      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <h2 className="font-display text-2xl font-semibold text-brand-green-dark">{t.ongoingJobs}</h2>
        <div className="flex flex-wrap items-start gap-2 has-[form]:w-full">
          <Link
            href="/labor/hours"
            className="btn-secondary"
          >
            {can(user, "labor:edit_hours") ? t.enterHours : t.seeHours}
          </Link>
          {can(user, "labor:manage_jobs") && (
            <AddJobForm foremen={foremen} />
          )}
        </div>
      </div>

      <JobList jobs={ongoing} covers={coverIds} changeOrders={changeOrderCount} showMoney={showMoney} empty={t.noOngoing} lang={lang} />

      {complete.length > 0 && (
        <>
          <h2 className="mt-10 mb-4 font-display text-2xl font-semibold text-brand-green-dark">{t.completedJobs}</h2>
          <JobList jobs={complete} covers={coverIds} changeOrders={changeOrderCount} showMoney={showMoney} empty="" lang={lang} />
        </>
      )}
    </>
  );
}

function JobList({
  jobs,
  covers,
  changeOrders,
  showMoney,
  empty,
  lang,
}: {
  jobs: JobSummary[];
  /** How many change orders each job has. */
  changeOrders: Map<string, number>;
  /** Newest photo id per job. */
  covers: Map<string, string>;
  showMoney: boolean;
  empty: string;
  lang: Language;
}) {
  const t = laborWords[lang];
  const p = photoWords[lang];
  if (jobs.length === 0) {
    return <EmptyState icon="building" body={empty} />;
  }
  return (
    <ul className="grid gap-3 xl:grid-cols-2">
      {jobs.map((j) => (
        <li key={j.job.id}>
          <Link
            href={`/labor/jobs/${j.job.id}`}
            className="group block overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-brand-green/50 hover:shadow-md motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-5"
          >
            {covers.has(j.job.id) && (
              <div className="-mx-4 -mt-4 mb-4 h-36 overflow-hidden bg-slate-200 sm:-mx-5 sm:-mt-5 sm:h-40">
                {/* Small copy from our own photo route; next/image adds nothing here. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/job-photos/${covers.get(j.job.id)}?size=thumb`}
                  alt={p.coverAlt(j.job.name)}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
                />
              </div>
            )}
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="font-display text-2xl leading-tight font-semibold text-slate-900">{j.job.name}</h3>
              <JobStatusPill job={j.job} lang={lang} />
            </div>
            {(j.job.number || j.job.client || j.job.foreman) && (
              <p className="mt-1 text-[15px] text-slate-700">
                {[j.job.number, j.job.client, j.job.foreman && t.foremanIs(j.job.foreman)].filter(Boolean).join(" · ")}
              </p>
            )}
            <p className="mt-1 text-[15px] text-slate-600 tabular-nums">
              {t.hoursFrom(formatHoursValue(j.totalHours), j.lines.length)}
              {j.overtimeHours > 0 && t.ofThemOvertime(formatHoursValue(Math.round(j.overtimeHours * 100) / 100))}
            </p>
            {changeOrders.get(j.job.id) ? (
              <p className="mt-1 text-[15px] font-medium text-brand-brown">{t.changeOrderCount(changeOrders.get(j.job.id)!)}</p>
            ) : null}
            {j.job.estimatedHours ? (
              <div className="mt-4">
                <HoursBar hours={j.totalHours} estimate={j.job.estimatedHours} lang={lang} />
              </div>
            ) : null}
            {showMoney && (
              <div className="mt-4">
                <BudgetBar budget={j.job.budget} cost={j.totalCost} margin={j.margin} lang={lang} />
              </div>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
