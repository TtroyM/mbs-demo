import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { canRequestTimeOff, getLaborData, getTimeOffBalances, getTimeOffRequests } from "@/lib/data";
import { jobActivity } from "@/lib/labor/calc";
import { formatDateRange, monthKey, monthWeeks, parseMonthKey, todayIso } from "@/lib/dates";
import { formatDate, formatHours } from "@/lib/format";
import type { Language } from "@/lib/i18n";
import { getLanguage } from "@/lib/i18n/server";
import { calendarWords } from "@/lib/i18n/words/calendar";
import { commonWords } from "@/lib/i18n/words/common";
import type { TimeOffBalance, TimeOffRequest, TimeOffStatus } from "@/lib/types";
import { PageHeader } from "@/components/ui/page-header";
import { sectionPhotos } from "@/lib/photos";
import { AccessDenied } from "@/components/ui/access-denied";
import { Table, Td, Th } from "@/components/ui/table";
import { MonthCalendar } from "@/components/calendar/month-calendar";
import { MonthJobs } from "@/components/calendar/month-jobs";
import { RequestForm } from "@/components/calendar/request-form";
import { CancelButton, ReviewButtons } from "@/components/calendar/request-buttons";
import { EmptyState } from "@/components/ui/empty-state";
import { Pill, type Tone } from "@/components/ui/pill";
import type { IconName } from "@/components/ui/icons";

export async function generateMetadata() {
  return { title: calendarWords[await getLanguage()].title };
}

const ON_CALENDAR: readonly TimeOffStatus[] = ["pending", "approved"];

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await getCurrentUser();
  if (!can(user, "calendar:view")) return <AccessDenied />;
  const lang = await getLanguage();
  const t = calendarWords[lang];
  const c = commonWords[lang];

  const today = todayIso();
  const { month: monthParam } = await searchParams;
  const month = parseMonthKey(monthParam) ? monthParam! : monthKey(today);
  const weeks = monthWeeks(month);

  const canApprove = can(user, "time_off:approve");
  const seeTeam = can(user, "time_off:view_team");
  const linkJobs = can(user, "labor:view");
  const canRequest = can(user, "time_off:request") && (await canRequestTimeOff(user.id));

  const [calendarRequests, pendingApprovals, myRequests, myBalances, labor] = await Promise.all([
    // Owners, admins and foremen see everyone; everyone else sees only their own time off.
    getTimeOffRequests({
      userId: seeTeam ? undefined : user.id,
      statuses: ON_CALENDAR,
      from: weeks[0][0],
      to: weeks.at(-1)!.at(-1)!,
    }),
    canApprove ? getTimeOffRequests({ statuses: ["pending"] }) : Promise.resolve([]),
    canRequest ? getTimeOffRequests({ userId: user.id }) : Promise.resolve([]),
    canRequest ? getTimeOffBalances(user.id) : Promise.resolve([]),
    getLaborData(),
  ]);
  const jobs = jobActivity(labor, today);

  // Requester balances so approvers can see what's left before deciding.
  const requesterBalances = new Map<string, TimeOffBalance[]>(
    await Promise.all(
      [...new Set(pendingApprovals.map((r) => r.userId))].map(
        async (id) => [id, await getTimeOffBalances(id)] as const,
      ),
    ),
  );

  return (
    <>
      <PageHeader
        photo={sectionPhotos.calendar}
        title={t.title}
        description={
          canApprove
            ? t.descApprover
            : seeTeam
              ? t.descTeam
              : t.descOwn
        }
      />

      {canApprove && (
        <section className="mb-6">
          <h2 className="mb-2 font-display text-xl font-semibold text-brand-green-dark">
            {t.waitingForApproval}{" "}
            <span className="ml-1 rounded-full bg-brand-yellow px-2 py-0.5 text-xs font-semibold text-brand-brown">
              {pendingApprovals.length}
            </span>
          </h2>
          {pendingApprovals.length === 0 ? (
            <EmptyState compact icon="check" body={t.allCaughtUp} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>{t.colEmployee}</Th>
                  <Th>{t.colType}</Th>
                  <Th>{t.colDates}</Th>
                  <Th align="right">{t.colHours}</Th>
                  <Th align="right">{t.colAvailable}</Th>
                  <Th>{t.colNote}</Th>
                  <Th>{t.colSubmitted}</Th>
                  <Th />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingApprovals.map((r) => {
                  const balance = requesterBalances.get(r.userId)?.find((b) => b.type === r.type);
                  return (
                    <tr key={r.id}>
                      <Td>
                        <span className="font-medium">{r.userName}</span>
                      </Td>
                      <Td>{c.timeOffType[r.type]}</Td>
                      <Td>{formatDateRange(r.startDate, r.endDate, lang)}</Td>
                      <Td align="right">{r.hours}</Td>
                      <Td align="right">
                        {balance ? (
                          <span title={t.includesThisRequest}>{balance.available}</span>
                        ) : (
                          <span className="text-slate-500">{t.notApplicable}</span>
                        )}
                      </Td>
                      <td className="max-w-56 px-4 py-2 text-slate-600">{r.note || "—"}</td>
                      <Td>{formatDate(r.submittedAt.slice(0, 10), lang)}</Td>
                      <Td align="right">
                        {r.userId === user.id ? (
                          <span className="text-xs text-slate-500">{t.ownRequestNote}</span>
                        ) : (
                          <ReviewButtons requestId={r.id} />
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </section>
      )}

      <div className={canRequest ? "grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]" : ""}>
        <div className="min-w-0">
          <MonthCalendar
            month={month}
            today={today}
            basePath="/calendar"
            jobs={jobs}
            linkJobs={linkJobs}
            showTimeOff
            requests={calendarRequests}
            showNames={seeTeam}
          />
          <MonthJobs month={month} jobs={jobs} linkJobs={linkJobs} showHours={linkJobs} />
        </div>

        {canRequest && (
          <aside className="space-y-6">
            <section>
              <h2 className="mb-2 font-display text-xl font-semibold text-brand-green-dark">{t.timeOffAvailable}</h2>
              <div className="grid grid-cols-2 gap-3">
                {myBalances.map((b) => (
                  <div key={b.type} className="rounded-xl border border-slate-200 bg-white shadow-sm p-3">
                    <div className="text-sm font-semibold text-slate-600">
                      {c.timeOffType[b.type]}
                    </div>
                    <div className="mt-1 font-display text-3xl leading-none font-semibold tabular-nums text-brand-green-dark">
                      {b.available}
                      <span className="ml-1 text-sm font-normal text-slate-500">{c.hrs}</span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {t.balanceLine(b.used, b.pending, b.allowance)}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white shadow-sm p-4">
              <h2 className="mb-3 font-display text-xl font-semibold text-brand-green-dark">{t.requestTimeOff}</h2>
              <RequestForm today={today} balances={myBalances} />
            </section>

            <section>
              <h2 className="mb-2 font-display text-xl font-semibold text-brand-green-dark">{t.myRequests}</h2>
              <MyRequests requests={myRequests} lang={lang} />
            </section>
          </aside>
        )}
      </div>
    </>
  );
}

const STATUS_PILL: Record<TimeOffStatus, { tone: Tone; icon: IconName }> = {
  pending: { tone: "waiting", icon: "clock" },
  approved: { tone: "done", icon: "check" },
  denied: { tone: "problem", icon: "close" },
  cancelled: { tone: "muted", icon: "minus" },
};

function MyRequests({ requests, lang }: { requests: TimeOffRequest[]; lang: Language }) {
  const t = calendarWords[lang];
  const c = commonWords[lang];
  if (requests.length === 0) {
    return <EmptyState compact icon="calendar" body={t.noRequestsYet} />;
  }
  const newestFirst = [...requests].sort((a, b) => b.startDate.localeCompare(a.startDate));
  return (
    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
      {newestFirst.map((r) => (
        <li key={r.id} className="flex items-start justify-between gap-3 p-3 text-sm">
          <div className="min-w-0">
            <div className="font-medium">{formatDateRange(r.startDate, r.endDate, lang)}</div>
            <div className="text-xs text-slate-500">
              {c.timeOffType[r.type]}, {formatHours(r.hours, lang)}
              {r.reviewedByName && `. ${t.reviewedBy(c.timeOffStatus[r.status], r.reviewedByName)}`}
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <Pill {...STATUS_PILL[r.status]}>{c.timeOffStatus[r.status]}</Pill>
            {r.status === "pending" && <CancelButton requestId={r.id} />}
          </div>
        </li>
      ))}
    </ul>
  );
}
