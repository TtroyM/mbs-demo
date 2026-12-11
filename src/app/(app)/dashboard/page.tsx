import Link from "next/link";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getEmployees, getLaborData, getTimeOffRequests } from "@/lib/data";
import { getCostData } from "@/lib/data/expenses";
import { getRecentPhotos, type JobPhoto } from "@/lib/data/job-photos";
import { addDays, formatDateRange, todayIso, weekStart } from "@/lib/dates";
import { formatHoursValue, summarize } from "@/lib/labor/calc";
import { profitYears, type ProfitYear } from "@/lib/labor/profit";
import type { TimeOffRequest } from "@/lib/types";
import { Icon } from "@/components/ui/icons";
import { formatDate } from "@/lib/format";
import { PhotoBanner } from "@/components/ui/photo-banner";
import { AccessDenied } from "@/components/ui/access-denied";
import { localeFor, type Language } from "@/lib/i18n";
import { getLanguage } from "@/lib/i18n/server";
import { bannerFor } from "@/lib/photos";
import { commonWords } from "@/lib/i18n/words/common";
import { dashboardWords } from "@/lib/i18n/words/dashboard";
import { EmptyState } from "@/components/ui/empty-state";
import { Avatar } from "@/components/ui/avatar";
import { YearDonut, type DonutSlice } from "@/components/dashboard/year-donut";

type Words = (typeof dashboardWords)["en"];

/** How many photos the dashboard shows: two rows of four. */
const PHOTO_COUNT = 8;

interface Figure {
  label: string;
  value: string;
  href: string;
  /** Short line under the figure that says what to look at. */
  note?: string;
  alert?: boolean;
  /** Which way the note's number moved, shown as a small arrow. */
  trend?: "up" | "down";
}

export async function generateMetadata() {
  return { title: commonWords[await getLanguage()].nav.dashboard };
}

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!can(user, "dashboard:view")) return <AccessDenied />;
  const lang = await getLanguage();
  const t = dashboardWords[lang];

  const today = todayIso();
  const showYear = can(user, "profit:view");
  const showPhotos = can(user, "labor:view");
  const canApprove = can(user, "time_off:approve");
  // Only load what this role is allowed to see.
  const [labor, employees, costs, photos, offThisWeek, pending] = await Promise.all([
    getLaborData(),
    can(user, "employees:view") ? getEmployees() : Promise.resolve([]),
    showYear ? getCostData() : Promise.resolve(null),
    showPhotos ? getRecentPhotos(PHOTO_COUNT) : Promise.resolve([]),
    // Owners, admins and foremen see the whole crew; everyone else sees only their own time off.
    getTimeOffRequests({
      userId: can(user, "time_off:view_team") ? undefined : user.id,
      statuses: ["approved"],
      from: today,
      to: addDays(today, 6),
    }),
    canApprove ? getTimeOffRequests({ statuses: ["pending"] }) : Promise.resolve([]),
  ]);
  // Jobs come from Labor: an ongoing job is on site once its start date arrives (or if it has none).
  // Change orders are on their main job's site, so they aren't listed as sites of their own.
  const ongoing = labor.jobs.filter((j) => j.status === "ongoing" && !j.changeOrder);
  const onSite = ongoing.filter((j) => !j.startDate || j.startDate <= today).sort((a, b) => a.name.localeCompare(b.name));
  const upcoming = ongoing
    .filter((j) => j.startDate && j.startDate > today)
    .sort((a, b) => a.startDate!.localeCompare(b.startDate!));
  const jobsHref = can(user, "labor:view") ? "/labor" : "/calendar";
  const jobNames = new Map(labor.jobs.map((j) => [j.id, j.name]));

  // The year donut: this year once it has a finished job, otherwise the latest year that does.
  // Same numbers as the Profit page, from the same code.
  const thisYear = today.slice(0, 4);
  const year = costs ? profitYears(summarize(labor, costs, today), labor, today).find((y) => y.jobs.length > 0) : undefined;

  // Crew hours: last full week against the one before, so a Monday never reads as a big drop.
  const lastWeek = addDays(weekStart(today), -7);
  const weekBefore = addDays(lastWeek, -7);
  const hoursIn = (week: string) => labor.entries.filter((e) => e.week === week).reduce((sum, e) => sum + e.hours, 0);
  const [lastHours, beforeHours] = [hoursIn(lastWeek), hoursIn(weekBefore)];
  const hoursChange = beforeHours > 0 ? Math.round(((lastHours - beforeHours) / beforeHours) * 100) : null;
  const hoursNote: Pick<Figure, "note" | "trend"> =
    can(user, "labor:view") && (lastHours > 0 || beforeHours > 0)
      ? {
          note: t.crewHoursLastWeek(
            formatHoursValue(Math.round(lastHours)),
            hoursChange === null || hoursChange === 0 ? null : `${Math.abs(hoursChange)}%`,
          ),
          trend: hoursChange === null || hoursChange === 0 ? undefined : hoursChange > 0 ? "up" : "down",
        }
      : {};

  const figures: Figure[] = [
    { label: t.jobsOnSite, value: String(onSite.length), href: jobsHref, ...hoursNote },
    {
      label: t.startingSoon,
      value: String(upcoming.length),
      href: jobsHref,
      note: upcoming[0] ? t.startsOn(upcoming[0].name, formatDate(upcoming[0].startDate!, lang)) : t.nothingScheduled,
    },
  ];
  if (can(user, "employees:view")) {
    figures.push({
      label: t.activeEmployees,
      value: String(employees.filter((e) => e.active).length),
      href: "/employees",
    });
  }

  return (
    <>
      {/* Today's banner: one of our own jobs, a different one each day. */}
      <PhotoBanner
        size="tall"
        photo={bannerFor(today)}
        eyebrow={new Date(`${today}T12:00:00Z`).toLocaleDateString(localeFor(lang), {
          weekday: "long",
          month: "long",
          day: "numeric",
          timeZone: "UTC",
        })}
        title={t.welcomeBack(user.name.split(" ")[0])}
        description={t.heroOnSite(onSite.length)}
      />

      <dl className={`grid grid-cols-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ${figures.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
        {figures.map((f) => (
          <Link
            key={f.label}
            href={f.href}
            className="group relative border-slate-200 p-4 transition-colors not-last:border-b odd:border-r hover:bg-brand-green/5 sm:p-5 lg:border-b-0 lg:not-last:border-r"
          >
            {/* Yellow tab on hover, like a marker on a plan. */}
            <span aria-hidden className="absolute inset-x-4 top-0 h-1 rounded-b bg-brand-yellow opacity-0 transition-opacity group-hover:opacity-100 sm:inset-x-5" />
            <dt className="text-sm font-medium text-slate-600 group-hover:text-brand-green-dark">{f.label}</dt>
            <dd className="mt-1 font-display text-4xl leading-none font-semibold text-brand-green-dark tabular-nums">
              {f.value}
            </dd>
            {f.note && (
              <dd
                className={`mt-2 flex items-start gap-1 text-sm ${f.alert ? "font-semibold text-red-700" : "text-slate-500"}`}
              >
                {f.alert && <Icon name="alert" className="mt-0.5 h-4 w-4" />}
                {f.trend && (
                  <Icon
                    name={f.trend === "up" ? "arrowUp" : "arrowDown"}
                    className={`mt-0.5 h-4 w-4 ${f.trend === "up" ? "text-brand-green" : "text-slate-400"}`}
                  />
                )}
                <span>{f.note}</span>
              </dd>
            )}
          </Link>
        ))}
      </dl>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <section className="lg:col-span-2">
          <SectionHeading title={t.onSiteNow} />
          {onSite.length === 0 ? (
            <EmptyState icon="building" body={t.noJobsOnSite} />
          ) : (
            <ul className={`divide-y divide-slate-100 ${card}`}>
              {onSite.map((job) => {
                const body = (
                  <>
                    <div className="min-w-0">
                      <span className="font-semibold">{job.name}</span>
                      {job.number && <span className="ml-2 text-sm text-slate-600 tabular-nums">{job.number}</span>}
                      {job.client && <div className="text-[15px] text-slate-600">{job.client}</div>}
                    </div>
                    <div className="flex items-center gap-2 text-[15px] text-slate-600">
                      {job.foreman && <Avatar name={job.foreman} size="sm" />}
                      {job.foreman ? t.foreman(job.foreman) : t.noForeman}
                    </div>
                  </>
                );
                const row = "flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-4 py-3";
                return (
                  <li key={job.id}>
                    {can(user, "labor:view") ? (
                      <Link href={`/labor/jobs/${job.id}`} className={`${row} min-h-11 hover:bg-brand-green/5`}>
                        {body}
                      </Link>
                    ) : (
                      <div className={row}>{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section>
          <SectionHeading title={t.offThisWeek} href="/calendar" link={t.seeCalendar} />
          <TimeOff requests={offThisWeek} pending={pending.length} t={t} lang={lang} />
        </section>
      </div>

      {(showYear || showPhotos) && (
        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          {showYear && (
            <section>
              <SectionHeading
                title={t.yearTitle(year?.year ?? thisYear, (year?.year ?? thisYear) === thisYear)}
                href={year ? `/profit?year=${year.year}#year` : "/profit"}
                link={t.seeProfit}
              />
              <YearCard year={year} t={t} />
            </section>
          )}
          {showPhotos && (
            <section className={showYear ? "lg:col-span-2" : "lg:col-span-3"}>
              <SectionHeading title={t.recentPhotos} href="/labor" link={commonWords[lang].nav.labor} />
              <RecentPhotos photos={photos} jobNames={jobNames} t={t} />
            </section>
          )}
        </div>
      )}
    </>
  );
}

// ---- sections -----------------------------------------------------------------

const card = "overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm";

function SectionHeading({ title, href, link }: { title: string; href?: string; link?: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="font-display text-2xl font-semibold text-brand-green-dark">{title}</h2>
      {href && link && (
        <Link href={href} className="text-sm font-semibold text-brand-green hover:text-brand-green-dark">
          {link}
        </Link>
      )}
    </div>
  );
}

/** A quiet card for a section with nothing to show yet. */
function Quiet({ children }: { children: string }) {
  return <p className={`${card} px-4 py-6 text-center text-[15px] text-slate-500`}>{children}</p>;
}

/** Approved time off in the next 7 days, with a nudge for requests waiting on an approver. */
function TimeOff({
  requests,
  pending,
  t,
  lang,
}: {
  requests: TimeOffRequest[];
  pending: number;
  t: Words;
  lang: Language;
}) {
  const nudge = pending > 0 && (
    <Link
      href="/calendar"
      className="flex items-center gap-2 border-b border-slate-100 bg-brand-yellow/15 px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-brand-yellow/25"
    >
      <Icon name="inbox" className="h-4 w-4 text-slate-600" />
      {t.pendingRequests(pending)}
    </Link>
  );
  if (requests.length === 0 && !nudge) return <Quiet>{t.everyoneWorking}</Quiet>;
  return (
    <div className={card}>
      {nudge}
      {requests.length === 0 ? (
        <p className="px-4 py-6 text-center text-[15px] text-slate-500">{t.everyoneWorking}</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {requests.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-3">
              <Avatar name={r.userName} size="sm" />
              <div className="min-w-0">
                <div className="truncate font-semibold text-slate-900">{r.userName}</div>
                <div className="text-sm text-slate-600">
                  {commonWords[lang].timeOffType[r.type]} · {formatDateRange(r.startDate, r.endDate, lang)}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const dollars = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** The year as a donut: profit, labor, overhead, and equipment and expenses. */
function YearCard({ year, t }: { year: ProfitYear | undefined; t: Words }) {
  if (!year) return <Quiet>{t.yearEmpty}</Quiet>;
  const loss = year.profit < 0;
  const slices: DonutSlice[] = [
    { key: "profit", label: t.slice.profit, amount: Math.max(year.profit, 0), color: "var(--color-profit)" },
    { key: "labor", label: t.slice.labor, amount: year.labor, color: "var(--color-year-labor)" },
    {
      key: "overhead",
      label: t.slice.overhead,
      amount: year.overhead + year.uncovered,
      color: "var(--color-year-overhead)",
    },
    {
      key: "equipment",
      label: t.slice.equipment,
      amount: year.equipment + year.expenses,
      color: "var(--color-year-equipment)",
    },
  ].filter((s) => s.amount > 0);
  return (
    <div className={`${card} p-4 sm:p-5`}>
      <YearDonut
        slices={slices}
        // In a losing year costs are bigger than the contracts, so the slices are shares of cost.
        whole={loss ? year.cost : year.contract}
        label={t.chartLabel(slices.map((s) => `${s.label} ${dollars(s.amount)}`).join(", "))}
        headline={
          loss
            ? { label: t.loss, value: dollars(-year.profit), note: t.overContracts(dollars(-year.profit)), loss: true }
            : {
                label: t.profit,
                value: dollars(year.profit),
                note: t.ofContract(`${Math.round(year.margin * 100)}%`),
                loss: false,
              }
        }
      />
      <p className="mt-4 text-sm text-slate-500">{t.yearNote(year.jobs.length)}</p>
    </div>
  );
}

/** The newest photos from every job, each linking to its job. */
function RecentPhotos({ photos, jobNames, t }: { photos: JobPhoto[]; jobNames: Map<string, string>; t: Words }) {
  if (photos.length === 0) return <Quiet>{t.noPhotos}</Quiet>;
  return (
    <ul className="grid grid-cols-4 gap-2">
      {photos.map((p) => {
        const job = jobNames.get(p.jobId) ?? "";
        return (
          <li key={p.id}>
            <Link
              href={`/labor/jobs/${p.jobId}`}
              title={job}
              className="group relative block aspect-square overflow-hidden rounded-lg bg-slate-100 ring-brand-green hover:ring-2 focus-visible:ring-2"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- served by our own signed-in photo route */}
              <img
                src={`/api/job-photos/${p.id}?size=thumb`}
                alt={t.photoAlt(job)}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover transition-transform group-hover:scale-105"
              />
              <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-2 pt-4 pb-1 text-xs font-semibold text-white">
                {job}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
