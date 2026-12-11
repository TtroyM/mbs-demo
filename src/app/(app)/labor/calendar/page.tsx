import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getLaborData } from "@/lib/data/labor";
import { monthKey, parseMonthKey, todayIso } from "@/lib/dates";
import { jobActivity } from "@/lib/labor/calc";
import { AccessDenied } from "@/components/ui/access-denied";
import { MonthCalendar } from "@/components/calendar/month-calendar";
import { MonthJobs } from "@/components/calendar/month-jobs";
import { getLanguage } from "@/lib/i18n/server";
import { laborWords } from "@/lib/i18n/words/labor";

export async function generateMetadata() {
  return { title: laborWords[await getLanguage()].calendarTitle };
}

export default async function LaborCalendarPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await getCurrentUser();
  if (!can(user, "labor:view")) return <AccessDenied />;
  const t = laborWords[await getLanguage()];

  const today = todayIso();
  const { month: monthParam } = await searchParams;
  const month = parseMonthKey(monthParam) ? monthParam! : monthKey(today);

  const data = await getLaborData();
  const jobs = jobActivity(data, today);
  const weekHours = new Map<string, number>();
  for (const e of data.entries) weekHours.set(e.week, (weekHours.get(e.week) ?? 0) + e.hours);

  return (
    <>
      <p className="mb-4 max-w-prose text-[15px] text-slate-600">
        {t.calendarIntro}
      </p>
      <MonthCalendar month={month} today={today} basePath="/labor/calendar" jobs={jobs} linkJobs weekHours={weekHours} />
      <MonthJobs month={month} jobs={jobs} linkJobs showHours />
    </>
  );
}
