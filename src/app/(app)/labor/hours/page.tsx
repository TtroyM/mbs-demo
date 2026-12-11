import Link from "next/link";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getLaborData } from "@/lib/data/labor";
import { addDays, formatWeek, isWeekStart, todayIso, weekStart } from "@/lib/dates";
import { AccessDenied } from "@/components/ui/access-denied";
import { HoursSheet } from "@/components/labor/hours-sheet";
import { localeFor } from "@/lib/i18n";
import { getLanguage } from "@/lib/i18n/server";
import { laborWords } from "@/lib/i18n/words/labor";

export async function generateMetadata() {
  return { title: laborWords[await getLanguage()].tabs.hours };
}

export default async function WeeklyHoursPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const user = await getCurrentUser();
  if (!can(user, "labor:view")) return <AccessDenied />;
  const lang = await getLanguage();
  const t = laborWords[lang];

  const thisWeek = weekStart(todayIso());
  const latestAllowed = addDays(thisWeek, 7);
  const { week: weekParam } = await searchParams;
  const week = isWeekStart(weekParam) && weekParam <= latestAllowed ? weekParam : thisWeek;

  const data = await getLaborData();
  const entries = data.entries.filter((e) => e.week === week);
  const withHours = (id: string, field: "jobId" | "workerId") => entries.some((e) => e[field] === id);

  // Ongoing jobs, plus any job that already has hours this week.
  const jobs = data.jobs
    .filter((j) => j.status === "ongoing" || withHours(j.id, "jobId"))
    .map((j) => ({ id: j.id, name: j.name }));
  // People on the crew now, plus anyone who already has hours this week.
  const workers = data.workers
    .filter((w) => w.active || withHours(w.id, "workerId"))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((w) => ({ id: w.id, name: w.name }));

  const saved = Object.fromEntries(entries.map((e) => [`${e.workerId}|${e.jobId}`, e.hours]));
  const lastSave = entries.reduce<(typeof entries)[number] | null>(
    (latest, e) => (!latest || e.updatedAt > latest.updatedAt ? e : latest),
    null,
  );

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl leading-tight font-semibold text-brand-green-dark">{formatWeek(week, lang)}</h2>
          <p className="text-sm text-slate-600">
            {week === thisWeek ? t.thisWeekDot : ""}
            {lastSave
              ? t.lastSaved(
                  lastSave.updatedByName,
                  new Date(lastSave.updatedAt).toLocaleDateString(localeFor(lang), { month: "short", day: "numeric" }),
                )
              : t.noWeekHours}
          </p>
        </div>
        <div className="flex gap-1 text-sm">
          <WeekLink href={`/labor/hours?week=${addDays(week, -7)}`}>{t.previousWeek}</WeekLink>
          {week !== thisWeek && <WeekLink href="/labor/hours">{t.thisWeek}</WeekLink>}
          {week < latestAllowed && <WeekLink href={`/labor/hours?week=${addDays(week, 7)}`}>{t.nextWeek}</WeekLink>}
        </div>
      </div>

      <HoursSheet
        key={week}
        week={week}
        workers={workers}
        jobs={jobs}
        saved={saved}
        canEdit={can(user, "labor:edit_hours")}
      />
    </>
  );
}

function WeekLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="btn-secondary"
    >
      {children}
    </Link>
  );
}
