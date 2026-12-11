import Link from "next/link";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { AccessDenied } from "@/components/ui/access-denied";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { ClockPanel } from "@/components/clock/clock-panel";
import { ShiftList } from "@/components/clock/shift-list";
import type { Punch, PunchKind } from "@/lib/clock/types";
import { getLaborData } from "@/lib/data/labor";
import { getOpenPunch, getOpenPunches, getPunches } from "@/lib/data/time-clock";
import { addDays, formatWeek, isWeekStart, todayIso, weekStart } from "@/lib/dates";
import { localeFor } from "@/lib/i18n";
import { getLanguage } from "@/lib/i18n/server";
import { clockWords } from "@/lib/i18n/words/clock";

export async function generateMetadata() {
  return { title: clockWords[await getLanguage()].title };
}

const sumHours = (punches: Punch[], kind?: PunchKind) =>
  Math.round(punches.filter((p) => !kind || p.kind === kind).reduce((s, p) => s + (p.hours ?? 0), 0) * 100) / 100;

export default async function ClockPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const user = await getCurrentUser();
  if (!can(user, "clock:view")) return <AccessDenied />;
  const lang = await getLanguage();
  const t = clockWords[lang];
  const canPunch = can(user, "clock:punch");
  const viewAll = can(user, "clock:view_all");
  const thisWeek = weekStart(todayIso());
  const { week: weekParam } = await searchParams;
  const week = isWeekStart(weekParam) && weekParam <= thisWeek ? weekParam : thisWeek;

  return (
    <>
      <PageHeader title={t.title} description={canPunch ? t.descriptionCrew : t.descriptionOffice} />
      {canPunch && <CrewClock userId={user.id} employeeId={user.employeeId} week={thisWeek} lang={lang} />}
      {viewAll && (
        <OfficeView
          week={week}
          thisWeek={thisWeek}
          showLocations={can(user, "clock:view_locations")}
          canEdit={can(user, "clock:edit")}
          lang={lang}
        />
      )}
    </>
  );
}

type Lang = Awaited<ReturnType<typeof getLanguage>>;

const hoursText = (n: number, lang: Lang) => n.toLocaleString(localeFor(lang), { maximumFractionDigits: 2 });

async function CrewClock({
  userId,
  employeeId,
  week,
  lang,
}: {
  userId: string;
  employeeId: string | null;
  week: string;
  lang: Lang;
}) {
  const t = clockWords[lang];
  const hours = (n: number) => hoursText(n, lang);
  const data = await getLaborData();
  const linked = !!employeeId && data.workers.some((w) => w.id === employeeId && w.active);
  if (!linked) {
    return (
      <section className="mb-8 rounded-xl border border-amber-300 bg-amber-50 p-5">
        <h2 className="text-lg font-semibold text-amber-900">{t.notLinkedTitle}</h2>
        <p className="mt-1 text-[15px] text-amber-900">{t.notLinkedBody}</p>
      </section>
    );
  }
  const [open, mine] = await Promise.all([getOpenPunch(userId), getPunches(week, addDays(week, 6), userId)]);
  const jobs = data.jobs
    .filter((j) => j.status === "ongoing")
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((j) => ({ id: j.id, name: j.name, address: j.address ?? null }));

  return (
    <>
      <ClockPanel
        open={open && { kind: open.kind, jobName: open.jobName, jobAddress: open.jobAddress, clockIn: open.clockIn }}
        jobs={jobs}
      />
      <section className="mb-8 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-2xl font-semibold text-brand-green-dark">{t.thisWeek}</h2>
          <p className="text-[15px] font-semibold text-slate-700">{t.weekTotal(hours(sumHours(mine)))}</p>
        </div>
        {mine.length === 0 ? (
          <p className="mt-2 text-[15px] text-slate-600">{t.thisWeekEmpty}</p>
        ) : (
          <ShiftList punches={mine} />
        )}
      </section>
    </>
  );
}

async function OfficeView({
  week,
  thisWeek,
  showLocations,
  canEdit,
  lang,
}: {
  week: string;
  thisWeek: string;
  showLocations: boolean;
  canEdit: boolean;
  lang: Lang;
}) {
  const t = clockWords[lang];
  const hours = (n: number) => hoursText(n, lang);
  const [openNow, punches] = await Promise.all([getOpenPunches(), getPunches(week, addDays(week, 6))]);

  const people = new Map<string, { id: string; name: string; punches: Punch[] }>();
  for (const p of punches) {
    const person = people.get(p.userId) ?? { id: p.userId, name: p.userName, punches: [] };
    person.punches.push(p);
    people.set(p.userId, person);
  }
  const byName = [...people.values()].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <section className="mb-8 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="font-display text-2xl font-semibold text-brand-green-dark">
          {t.nowOnClock}
          {openNow.length > 0 && (
            <span className="ml-2 font-sans text-base font-normal text-slate-500">{openNow.length}</span>
          )}
        </h2>
        {openNow.length === 0 ? (
          <p className="mt-2 text-[15px] text-slate-600">{t.nobodyOn}</p>
        ) : (
          <OpenList punches={openNow} showLocations={showLocations} canEdit={canEdit} />
        )}
      </section>

      <section className="mb-8">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold text-brand-green-dark">
            {t.shifts}
            <span className="ml-2 font-sans text-base font-normal text-slate-500">
              {t.weekOf(formatWeek(week, lang))}
            </span>
          </h2>
          <nav className="flex flex-wrap gap-2" aria-label={t.shifts}>
            <Link href={`/clock?week=${addDays(week, -7)}`} className="btn-secondary">
              ‹ {t.previousWeek}
            </Link>
            {week < thisWeek && (
              <>
                <Link href={`/clock?week=${addDays(week, 7)}`} className="btn-secondary">
                  {t.nextWeek} ›
                </Link>
                <Link href="/clock" className="btn-quiet">
                  {t.thisWeekLink}
                </Link>
              </>
            )}
          </nav>
        </div>

        {byName.length === 0 ? (
          <EmptyState compact icon="clock" body={t.noShifts} />
        ) : (
          <ul className="space-y-4">
            {byName.map((person) => (
              <li key={person.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h3 className="text-lg font-semibold text-slate-900">{person.name}</h3>
                  <p className="text-[15px] font-semibold text-slate-800">
                    {t.totalHours(hours(sumHours(person.punches)))}
                  </p>
                </div>
                <p className="text-sm text-slate-600">
                  {t.totals(
                    hours(sumHours(person.punches, "job")),
                    hours(sumHours(person.punches, "owner")),
                    hours(sumHours(person.punches, "sidework")),
                  )}
                </p>
                <ShiftList punches={person.punches} showLocations={showLocations} canEdit={canEdit} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function OpenList({ punches, showLocations, canEdit }: { punches: Punch[]; showLocations: boolean; canEdit: boolean }) {
  // Same rows as the week list, with the person's name over each shift.
  return (
    <ul className="divide-y divide-slate-100">
      {punches.map((p) => (
        <li key={p.id} className="pt-3">
          <p className="text-sm font-semibold tracking-wide text-slate-500 uppercase">{p.userName}</p>
          <ShiftList punches={[p]} showLocations={showLocations} canEdit={canEdit} />
        </li>
      ))}
    </ul>
  );
}
