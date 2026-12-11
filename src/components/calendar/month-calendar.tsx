import Link from "next/link";
import { addDays, formatMonth, formatWeek, isWeekend, monthWeeks, shiftMonth } from "@/lib/dates";
import type { Language } from "@/lib/i18n";
import { getLanguage } from "@/lib/i18n/server";
import { calendarWords } from "@/lib/i18n/words/calendar";
import { commonWords } from "@/lib/i18n/words/common";
import { formatHoursValue, type JobActivity } from "@/lib/labor/calc";
import type { TimeOffRequest } from "@/lib/types";

const MAX_CHIPS = 3;

interface Props {
  /** "YYYY-MM" */
  month: string;
  today: string;
  /** Page the month links point at, e.g. "/calendar". */
  basePath: string;
  /** Jobs and the days they were going. Only the ones in view are drawn. */
  jobs: JobActivity[];
  /** Job bars link to the job's page. */
  linkJobs: boolean;
  /** Draw time off and include it in the key. */
  showTimeOff?: boolean;
  requests?: TimeOffRequest[];
  /** Show who is out instead of just the type (people who see the whole team). */
  showNames?: boolean;
  /** Labor calendar: total crew hours per week (keyed by Monday), shown at the end of each row. */
  weekHours?: Map<string, number>;
}

interface Segment {
  job: JobActivity;
  /** Column index 0–6 and length in days. */
  start: number;
  span: number;
  roundStart: boolean;
  roundEnd: boolean;
}

export async function MonthCalendar({
  month,
  today,
  basePath,
  jobs,
  linkJobs,
  showTimeOff,
  requests = [],
  showNames,
  weekHours,
}: Props) {
  const lang = await getLanguage();
  const t = calendarWords[lang];
  const weeks = monthWeeks(month);
  const ordered = [...jobs].sort(
    (a, b) => (a.first ?? "").localeCompare(b.first ?? "") || a.job.name.localeCompare(b.job.name),
  );
  // Phones: seven equal day columns that fit the screen. Wider screens add a crew-hours column.
  const gridVars = {
    ["--cols" as string]: "repeat(7, minmax(0, 1fr))",
    ["--cols-md" as string]: `repeat(7, minmax(0, 1fr))${weekHours ? " 6rem" : ""}`,
  };
  const gridClass = "grid [grid-template-columns:var(--cols)] md:[grid-template-columns:var(--cols-md)]";

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <h2 className="font-display text-2xl font-semibold text-brand-green-dark">{formatMonth(month, lang)}</h2>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="flex flex-1 items-center gap-1 sm:flex-none">
            <NavLink href={`${basePath}?month=${shiftMonth(month, -1)}`} label={t.previous} />
            <NavLink href={`${basePath}?month=${today.slice(0, 7)}`} label={t.thisMonth} />
            <NavLink href={`${basePath}?month=${shiftMonth(month, 1)}`} label={t.next} />
          </div>
          <form action={basePath} className="flex flex-1 items-center gap-1 sm:flex-none">
            <label htmlFor={`${basePath}-month`} className="sr-only">
              {t.goToMonth}
            </label>
            <input
              id={`${basePath}-month`}
              type="month"
              name="month"
              defaultValue={month}
              className="field min-w-0 flex-1 sm:w-auto sm:flex-none"
            />
            <button
              type="submit"
              className="btn-primary"
            >
              {t.go}
            </button>
          </form>
        </div>
      </div>

      <div>
        <div>
          <div
            className={`${gridClass} border-b border-slate-200 bg-brand-green-dark/5 text-xs font-medium text-brand-green-dark`}
            style={gridVars}
          >
            {t.weekdays.map((d) => (
              <div key={d} className="px-1.5 py-1.5 text-center sm:px-2 sm:text-left">
                <abbr title={d} className="no-underline sm:hidden">
                  {d[0]}
                </abbr>
                <span className="hidden sm:inline">{d}</span>
              </div>
            ))}
            {weekHours && <div className="hidden border-l border-slate-200 px-2 py-1.5 text-right md:block">{t.crewHours}</div>}
          </div>

          {weeks.map((week) => {
            const lanes = layOut(week, ordered);
            const lastRow = lanes.length + 2;
            const hours = weekHours?.get(week[0]) ?? 0;
            return (
              <div
                key={week[0]}
                className={`${gridClass} min-h-20 border-b border-slate-100 last:border-b-0 sm:min-h-28`}
                style={{
                  ...gridVars,
                  gridTemplateRows: `auto repeat(${lanes.length}, auto) minmax(1.75rem, 1fr)${weekHours ? " auto" : ""}`,
                }}
              >
                {/* Day backgrounds sit behind everything. */}
                {week.map((day, i) => (
                  <div
                    key={`bg-${day}`}
                    aria-hidden
                    className={`border-r border-slate-100 ${isWeekend(day) ? "bg-slate-50" : ""} ${
                      i === 6 && !weekHours ? "border-r-0" : ""
                    }`}
                    style={{ gridColumn: i + 1, gridRow: `1 / ${lastRow + 1}` }}
                  />
                ))}

                {week.map((day, i) => (
                  <div key={`n-${day}`} className="relative flex justify-center px-0.5 pt-1.5 pb-1 sm:block sm:px-1.5" style={{ gridColumn: i + 1, gridRow: 1 }}>
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                        day === today
                          ? "bg-brand-green font-semibold text-white"
                          : day.startsWith(month)
                            ? "text-slate-700"
                            : "text-slate-500"
                      }`}
                    >
                      {Number(day.slice(8))}
                    </span>
                  </div>
                ))}

                {lanes.map((lane, laneIndex) =>
                  lane.map((seg) => (
                    <JobBar
                      key={`${seg.job.job.id}-${seg.start}`}
                      segment={seg}
                      row={laneIndex + 2}
                      link={linkJobs}
                      week={week}
                      lang={lang}
                    />
                  )),
                )}

                {week.map((day, i) => {
                  // Weekends aren't charged, so nobody shows as out on them.
                  const out = isWeekend(day) ? [] : requests.filter((r) => r.startDate <= day && r.endDate >= day);
                  if (out.length === 0) return null;
                  return (
                    <div
                      key={`off-${day}`}
                      className="relative space-y-1 p-1.5 pt-1"
                      style={{ gridColumn: i + 1, gridRow: lastRow }}
                    >
                      {out.slice(0, MAX_CHIPS).map((r) => (
                        <TimeOffChip key={r.id} request={r} showName={Boolean(showNames)} lang={lang} />
                      ))}
                      {out.length > MAX_CHIPS && (
                        <div
                          className="px-1 text-[11px] text-slate-500"
                          title={out
                            .slice(MAX_CHIPS)
                            .map((r) => r.userName)
                            .join(", ")}
                        >
                          {t.more(out.length - MAX_CHIPS)}
                        </div>
                      )}
                    </div>
                  );
                })}

                {weekHours && (
                  <Link
                    href={`/labor/hours?week=${week[0]}`}
                    title={t.hoursSheetFor(formatWeek(week[0], lang))}
                    className="col-span-7 flex min-h-11 items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-3 hover:bg-brand-green/5 [grid-row:var(--hours-row)] md:col-span-1 md:col-start-8 md:[grid-row:1/var(--hours-row)] md:min-h-0 md:flex-col md:items-end md:justify-start md:border-t-0 md:border-l md:border-slate-200 md:bg-transparent md:px-2 md:py-2 md:text-right"
                    style={{ ["--hours-row" as string]: lastRow + 1 }}
                  >
                    <span className="text-sm text-slate-600 md:hidden">{t.weekOf(formatWeek(week[0], lang).split(",")[0])}</span>
                    <span
                      className={`ml-auto font-display text-xl leading-none font-semibold tabular-nums md:ml-0 ${
                        hours > 0 ? "text-brand-green-dark" : "text-slate-500"
                      }`}
                    >
                      {formatHoursValue(hours)}
                    </span>
                    <span className="mt-1 text-xs text-slate-500">{hours > 0 ? t.hrsOpenSheet : t.openSheet}</span>
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-200 px-4 py-2.5 text-xs text-slate-600">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded-sm bg-brand-green" /> {t.ongoingJob}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded-sm bg-brand-brown" /> {t.completedJob}
        </span>
        {showTimeOff && (
          <>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-5 rounded-sm border-l-4 border-brand-green bg-brand-green/15" /> {t.timeOffApproved}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-5 rounded-sm border border-dashed border-brand-brown bg-brand-yellow/40" />{" "}
              {t.timeOffWaiting}
            </span>
          </>
        )}
        {linkJobs && <span className="text-slate-500">{t.selectJob}</span>}
      </div>
    </section>
  );
}

/** Splits each job's days in this week into runs, then stacks the runs into lanes that don't overlap. */
function layOut(week: string[], jobs: JobActivity[]): Segment[][] {
  const lanes: Segment[][] = [];
  for (const job of jobs) {
    if (!job.first || job.first > week[6] || job.last! < week[0]) continue;
    let i = 0;
    while (i < 7) {
      if (!job.days.has(week[i])) {
        i++;
        continue;
      }
      let end = i;
      while (end + 1 < 7 && job.days.has(week[end + 1])) end++;
      const seg: Segment = {
        job,
        start: i,
        span: end - i + 1,
        roundStart: !job.days.has(previousWorkday(week[i])),
        roundEnd: !job.days.has(nextWorkday(week[end])),
      };
      const lane = lanes.find((l) => l.every((s) => s.start + s.span <= seg.start || seg.start + seg.span <= s.start));
      if (lane) lane.push(seg);
      else lanes.push([seg]);
      i = end + 1;
    }
  }
  return lanes;
}

function previousWorkday(day: string): string {
  let d = addDays(day, -1);
  while (isWeekend(d)) d = addDays(d, -1);
  return d;
}

function nextWorkday(day: string): string {
  let d = addDays(day, 1);
  while (isWeekend(d)) d = addDays(d, 1);
  return d;
}

function JobBar({
  segment,
  row,
  link,
  week,
  lang,
}: {
  segment: Segment;
  row: number;
  link: boolean;
  week: string[];
  lang: Language;
}) {
  const t = calendarWords[lang];
  const { job, start, span, roundStart, roundEnd } = segment;
  const ongoing = job.job.status === "ongoing";
  const hours = job.weekHours.get(week[0]);
  const title = `${job.job.name} (${ongoing ? t.ongoing : t.completed})${
    hours ? `: ${t.crewHoursThisWeek(formatHoursValue(hours))}` : ""
  }`;
  const className = `relative z-10 my-0.5 block truncate px-1.5 py-1.5 text-[12px] sm:px-2 sm:py-1 leading-tight font-semibold text-white ${
    ongoing ? "bg-brand-green" : "bg-brand-brown"
  } ${roundStart ? "ml-1 rounded-l-md" : ""} ${roundEnd ? "mr-1 rounded-r-md" : ""} ${
    link ? "hover:brightness-125 focus-visible:z-20" : ""
  }`;
  const style = { gridColumn: `${start + 1} / span ${span}`, gridRow: row };

  return link ? (
    <Link href={`/labor/jobs/${job.job.id}`} title={title} className={className} style={style}>
      {job.job.name}
    </Link>
  ) : (
    <div title={title} className={className} style={style}>
      {job.job.name}
    </div>
  );
}

function TimeOffChip({ request, showName, lang }: { request: TimeOffRequest; showName: boolean; lang: Language }) {
  const t = calendarWords[lang];
  const approved = request.status === "approved";
  const type = commonWords[lang].timeOffType[request.type];
  const label = showName ? shortName(request.userName) : type;
  return (
    <div
      title={`${request.userName}: ${type} (${approved ? t.approvedLower : t.waitingLower})`}
      className={`truncate rounded px-1.5 py-0.5 text-[11px] font-medium ${
        approved
          ? "border-l-4 border-brand-green bg-brand-green/10 text-brand-green-dark"
          : "border border-dashed border-brand-brown bg-brand-yellow/40 text-brand-brown"
      }`}
    >
      {label}
      {showName && <span className="font-normal opacity-80"> {type}</span>}
    </div>
  );
}

function NavLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="btn-secondary flex-1 px-3 sm:flex-none">
      {label}
    </Link>
  );
}

/** "Felix Shingleton" -> "Felix S." */
function shortName(name: string): string {
  const [first, ...rest] = name.split(" ");
  const last = rest.at(-1);
  return last ? `${first} ${last[0]}.` : first;
}
