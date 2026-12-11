import Link from "next/link";
import type { ReactNode } from "react";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { listUsers } from "@/lib/auth/local/user-store";
import { getEmployees, getStaff } from "@/lib/data/employees";
import { formatCurrency } from "@/lib/format";
import type { Employee } from "@/lib/types";
import type { Language } from "@/lib/i18n";
import { getLanguage } from "@/lib/i18n/server";
import { employeeWords } from "@/lib/i18n/words/employees";
import { PageHeader } from "@/components/ui/page-header";
import { sectionPhotos } from "@/lib/photos";
import { AccessDenied } from "@/components/ui/access-denied";
import { AddStaffForm, EditStaffForm, RemoveEmployeeButton } from "@/components/employees/forms";
import { AddWorkerForm } from "@/components/labor/forms";
import { EmptyState } from "@/components/ui/empty-state";
import { Avatar } from "@/components/ui/avatar";

export async function generateMetadata() {
  return { title: employeeWords[await getLanguage()].title };
}

export default async function EmployeesPage() {
  const user = await getCurrentUser();
  if (!can(user, "employees:view")) return <AccessDenied />;
  const lang = await getLanguage();
  const t = employeeWords[lang];
  const showPay = can(user, "employees:view_pay");
  const canEdit = can(user, "employees:edit");
  const canRemove = can(user, "employees:remove");

  const [allEmployees, staff, users] = await Promise.all([
    getEmployees(),
    getStaff(),
    canRemove ? listUsers() : Promise.resolve([]),
  ]);
  const staffById = new Map(staff.map((s) => [s.id, s]));
  // People who left are kept (their hours stay on past jobs) but listed apart, folded away.
  const employees = allEmployees.filter((e) => e.active);
  const former = allEmployees.filter((e) => !e.active).sort((a, b) => a.name.localeCompare(b.name));
  const office = employees.filter((e) => e.kind === "office");
  const crew = employees.filter((e) => e.kind === "crew");
  const activeCount = employees.length;

  // No Remove button for yourself or an Owner (the action refuses those too),
  // and an Admin can't remove another Admin.
  const loginByEmployee = new Map(users.filter((u) => u.employeeId).map((u) => [u.employeeId!, u]));
  const mayRemove = (e: Employee) => {
    if (!canRemove) return false;
    const login = loginByEmployee.get(e.id);
    if (!login) return true;
    return login.id !== user.id && login.role !== "owner" && (login.role !== "admin" || user.role === "owner");
  };
  const removeButton = (e: Employee) => (mayRemove(e) ? <RemoveEmployeeButton id={e.id} name={e.name} /> : null);

  return (
    <>
      <PageHeader photo={sectionPhotos.employees} title={t.title} description={t.peopleWorking(activeCount)} />

      <Section title={t.office} count={office.length} action={canEdit ? <AddStaffForm /> : undefined}>
        <PeopleList
          people={office}
          showPay={showPay}
          lang={lang}
          empty={t.noOfficeStaff}
          actions={(e) => {
            const member = staffById.get(e.id);
            const edit = canEdit && member ? <EditStaffForm member={member} /> : null;
            const remove = removeButton(e);
            return edit || remove ? (
              <div className="flex flex-wrap items-start justify-end gap-2">
                {edit}
                {remove}
              </div>
            ) : null;
          }}
        />
      </Section>

      <Section
        title={t.crew}
        count={crew.length}
        action={can(user, "labor:manage_crew") ? <AddWorkerForm label={t.addCrewMember} /> : undefined}
        intro={
          <>
            {t.crewIntro}{" "}
            {can(user, "labor:manage_crew") && (
              <Link href="/labor/crew" className="font-medium text-brand-green underline-offset-4 hover:underline">
                {t.editPayInLabor}
              </Link>
            )}
          </>
        }
      >
        <PeopleList people={crew} showPay={showPay} lang={lang} empty={t.noCrew} actions={removeButton} />
      </Section>

      {canRemove && former.length > 0 && (
        <details className="group mb-10">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-display text-xl font-semibold text-slate-700 [&::-webkit-details-marker]:hidden">
            <span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span>
            {t.formerEmployees}
            <span className="rounded-full bg-slate-200 px-2 py-0.5 font-sans text-sm font-semibold text-slate-700 tabular-nums">
              {former.length}
            </span>
          </summary>
          <p className="mt-1 mb-3 max-w-prose text-[15px] text-slate-600">{t.formerIntro}</p>
          <PeopleList
            people={former}
            showPay={false}
            lang={lang}
            empty=""
            actions={(e) =>
              // Someone marked inactive before Remove existed may still have a working login.
              loginByEmployee.has(e.id) && mayRemove(e) ? (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <span className="text-sm font-medium text-brand-brown">{t.canStillSignIn}</span>
                  <RemoveEmployeeButton id={e.id} name={e.name} />
                  <RemoveEmployeeButton id={e.id} name={e.name} restore />
                </div>
              ) : (
                <RemoveEmployeeButton id={e.id} name={e.name} restore />
              )
            }
          />
        </details>
      )}
    </>
  );
}

function Section({
  title,
  count,
  intro,
  action,
  children,
}: {
  title: string;
  count: number;
  intro?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mb-10">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-semibold text-brand-green-dark">
            {title}
            <span className="rounded-full bg-slate-200 px-2 py-0.5 font-sans text-sm font-semibold text-slate-700 tabular-nums">
              {count}
            </span>
          </h2>
          {intro && <p className="mt-1 max-w-prose text-[15px] text-slate-600">{intro}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function PeopleList({
  people,
  showPay,
  lang,
  empty,
  actions,
}: {
  people: Employee[];
  showPay: boolean;
  lang: Language;
  empty: string;
  actions?: (e: Employee) => ReactNode;
}) {
  const t = employeeWords[lang];
  if (people.length === 0) {
    return (
      <EmptyState icon="employees" body={empty} />
    );
  }
  return (
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {people.map((e) => {
        const pay = e.hourlyRate
          ? t.perHour(formatCurrency(e.hourlyRate))
          : e.weeklySalary
            ? t.perWeekSalary(formatCurrency(e.weeklySalary))
            : null;
        const extra = actions?.(e);
        return (
          <li
            key={e.id}
            className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 ${e.active ? "" : "bg-slate-50"}`}
          >
            <div className="flex min-w-0 flex-1 basis-48 items-center gap-3">
              <Avatar name={e.name} />
              <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{e.name}</span>
              </div>
              <div className="text-[15px] text-slate-600">{e.title}</div>
              </div>
            </div>
            {showPay && pay && <div className="font-semibold tabular-nums">{pay}</div>}
            {extra && <div className="basis-full sm:basis-auto">{extra}</div>}
          </li>
        );
      })}
    </ul>
  );
}
