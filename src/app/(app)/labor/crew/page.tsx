import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getLaborData } from "@/lib/data/labor";
import { addDays, formatWeek, formatWeekShort, todayIso, weekStart } from "@/lib/dates";
import { formatCurrency } from "@/lib/format";
import { currentRate, formatHoursValue } from "@/lib/labor/calc";
import type { LaborWorker } from "@/lib/labor/types";
import { AccessDenied } from "@/components/ui/access-denied";
import { AddWorkerForm, EditWorkerForms } from "@/components/labor/forms";
import { RemoveEmployeeButton } from "@/components/employees/forms";
import Link from "next/link";
import type { Language } from "@/lib/i18n";
import { getLanguage } from "@/lib/i18n/server";
import { laborWords } from "@/lib/i18n/words/labor";
import { EmptyState } from "@/components/ui/empty-state";
import { Avatar } from "@/components/ui/avatar";

export async function generateMetadata() {
  return { title: laborWords[await getLanguage()].tabs.crew };
}

export default async function CrewPage() {
  const user = await getCurrentUser();
  if (!can(user, "labor:manage_crew")) return <AccessDenied />;
  const lang = await getLanguage();
  const t = laborWords[lang];

  const today = todayIso();
  const thisWeek = weekStart(today);
  const data = await getLaborData();

  // A raise can start next week, this week, or up to 8 weeks back.
  const weekOptions = [addDays(thisWeek, 7), ...Array.from({ length: 9 }, (_, i) => addDays(thisWeek, -7 * i))].map(
    (w) => ({
      value: w,
      label:
        w === thisWeek
          ? t.thisWeekOption(formatWeek(w, lang))
          : w > thisWeek
            ? t.nextWeekOption(formatWeek(w, lang))
            : formatWeek(w, lang),
    }),
  );

  const hoursByWorker = new Map<string, number>();
  for (const e of data.entries) hoursByWorker.set(e.workerId, (hoursByWorker.get(e.workerId) ?? 0) + e.hours);

  // People who left stay in the data (their hours are on past jobs) but not on this list.
  const sorted = data.workers.filter((w) => w.active).sort((a, b) => a.name.localeCompare(b.name));
  const formerCount = data.workers.length - sorted.length;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-prose text-[15px] text-slate-600">
          {t.crewIntro}
        </p>
        <AddWorkerForm />
      </div>

      {sorted.length === 0 ? (
        <EmptyState icon="employees" body={t.noCrew} />
      ) : (
        <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {sorted.map((w) => (
            <li
              key={w.id}
              className="flex flex-wrap items-start justify-end gap-4 p-4"
            >
              <div className="grid flex-1 basis-64 gap-3 md:grid-cols-[minmax(12rem,1fr)_22rem]">
              <div className="flex items-start gap-3">
                <Avatar name={w.name} />
                <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[17px] font-semibold">{w.name}</span>
                </div>
                <div className="text-sm text-slate-500 tabular-nums">
                  {t.hoursLogged(formatHoursValue(hoursByWorker.get(w.id) ?? 0))}
                </div>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-x-6 text-sm">
                <div>
                  <dt className="text-slate-500">{t.hourlyRate}</dt>
                  <dd className="font-display text-2xl leading-tight font-semibold text-brand-green-dark tabular-nums">
                    {formatCurrency(currentRate(w, today))}
                  </dd>
                  <RateNote worker={w} today={today} lang={lang} />
                </div>
                <div>
                  <dt className="text-slate-500">{t.taxesAndInsurance}</dt>
                  <dd className="font-display text-2xl leading-tight font-semibold text-slate-700 tabular-nums">
                    {formatCurrency(w.burdenPerHour)}
                    <span className="ml-1 font-sans text-sm font-normal text-slate-500">{t.perHr}</span>
                  </dd>
                </div>
              </dl>
              </div>
              <div className="flex flex-wrap items-start justify-end gap-2">
                <EditWorkerForms worker={w} weekOptions={weekOptions} />
                {can(user, "employees:remove") && <RemoveEmployeeButton id={w.id} name={w.name} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      {formerCount > 0 && (
        <p className="mt-4 text-[15px] text-slate-600">
          {t.formerCrewNote(formerCount)}{" "}
          <Link href="/employees" className="font-medium text-brand-green underline-offset-4 hover:underline">
            {t.seeFormer}
          </Link>
        </p>
      )}
    </>
  );
}

/** Mentions a scheduled raise. */
function RateNote({ worker, today, lang }: { worker: LaborWorker; today: string; lang: Language }) {
  const t = laborWords[lang];
  const upcoming = worker.rates.find((r) => r.from > today);
  if (upcoming) {
    return (
      <dd className="text-sm font-medium text-brand-brown">
        {t.rateFrom(formatCurrency(upcoming.hourly), formatWeekShort(upcoming.from, lang))}
      </dd>
    );
  }
  return null;
}
