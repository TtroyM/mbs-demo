import Link from "next/link";
import { formatDateRange, formatMonth } from "@/lib/dates";
import { formatHoursValue, type JobActivity } from "@/lib/labor/calc";
import { getLanguage } from "@/lib/i18n/server";
import { calendarWords } from "@/lib/i18n/words/calendar";
import { EmptyState } from "@/components/ui/empty-state";

/** The jobs that were going during a month, with when they ran and the crew hours that month. */
export async function MonthJobs({
  month,
  jobs,
  linkJobs,
  showHours,
}: {
  /** "YYYY-MM" */
  month: string;
  jobs: JobActivity[];
  linkJobs: boolean;
  showHours: boolean;
}) {
  const lang = await getLanguage();
  const t = calendarWords[lang];
  const inMonth = jobs
    .map((j) => ({
      ...j,
      daysThisMonth: [...j.days].filter((d) => d.startsWith(month)).length,
      // Hours are kept by week, so a week counts toward the month its Monday falls in.
      hoursThisMonth: [...j.weekHours].filter(([week]) => week.startsWith(month)).reduce((s, [, h]) => s + h, 0),
    }))
    .filter((j) => j.daysThisMonth > 0 || j.hoursThisMonth > 0)
    .sort((a, b) => (a.first ?? "").localeCompare(b.first ?? ""));

  return (
    <section className="mt-6">
      <h2 className="mb-2 font-display text-xl font-semibold text-brand-green-dark">
        {t.jobsGoingIn(formatMonth(month, lang))}
      </h2>
      {inMonth.length === 0 ? (
        <EmptyState compact icon="calendar" body={t.noJobsThisMonth} />
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {inMonth.map((j) => {
            const body = (
              <>
                <span
                  aria-hidden
                  className={`h-10 w-1.5 shrink-0 rounded-full ${
                    j.job.status === "ongoing" ? "bg-brand-green" : "bg-brand-brown"
                  }`}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-[16px] font-semibold text-slate-900">{j.job.name}</span>
                    <span className="text-sm text-slate-500">{t.jobStatus[j.job.status]}</span>
                  </span>
                  <span className="block text-sm text-slate-600">
                    {j.first && j.last ? formatDateRange(j.first, j.last, lang) : t.noDatesYet}
                    {j.job.status === "ongoing" && !j.job.endDate && t.soFar}
                  </span>
                </span>
                <span className="shrink-0 text-right text-sm tabular-nums">
                  <span className="block font-semibold text-slate-800">
                    {t.workdays(j.daysThisMonth)}
                  </span>
                  {showHours && (
                    <span className="block text-slate-500">{t.crewHoursValue(formatHoursValue(j.hoursThisMonth))}</span>
                  )}
                </span>
              </>
            );
            return (
              <li key={j.job.id}>
                {linkJobs ? (
                  <Link
                    href={`/labor/jobs/${j.job.id}`}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-brand-green/5"
                  >
                    {body}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 px-4 py-3">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
