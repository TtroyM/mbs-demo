import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { INVITE_DAYS, listInvites, listRemovedUsers, listUsers } from "@/lib/auth/local/user-store";
import { fullName, getEmployees, getTimeOffAllowances } from "@/lib/data";
import { PageHeader } from "@/components/ui/page-header";
import { AccessDenied } from "@/components/ui/access-denied";
import {
  CancelInviteButton,
  EmployeeLinkForm,
  InviteForm,
  ResetPasswordButton,
  TimeOffAllowanceForm,
  UserAccessButton,
  UserRoleForm,
  type EmployeeOption,
} from "@/components/auth/user-admin-forms";
import { formatDate } from "@/lib/format";
import { getLanguage } from "@/lib/i18n/server";
import { commonWords } from "@/lib/i18n/words/common";
import { settingsWords } from "@/lib/i18n/words/settings";

export async function generateMetadata() {
  return { title: settingsWords[await getLanguage()].title };
}

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!can(user, "settings:view")) return <AccessDenied />;
  const lang = await getLanguage();
  const t = settingsWords[lang];
  const roles = commonWords[lang].roles;

  const canManageRoles = can(user, "settings:manage_users");
  const canLinkEmployees = can(user, "users:link_employee");
  const showUsers = canManageRoles || canLinkEmployees;
  const canInvite = can(user, "users:invite");
  const invites = canInvite ? await listInvites() : [];

  // Same people who approve time off set how much each person gets.
  const canSetTimeOff = can(user, "time_off:approve");
  const canResetPasswords = can(user, "users:reset_password");
  // Admins can't reset an Owner or another Admin; the action checks this too.
  const mayReset = (target: { id: string; role: string }) =>
    canResetPasswords && (user.role === "owner" || target.id === user.id || (target.role !== "owner" && target.role !== "admin"));

  // Same rules as the Remove action: not yourself, not an Owner, and only an Owner removes an Admin.
  const canRemove = can(user, "employees:remove");
  const mayRemove = (target: { id: string; role: string }) =>
    canRemove && target.id !== user.id && target.role !== "owner" && (target.role !== "admin" || user.role === "owner");

  const [users, employees, allowances, removedUsers] = showUsers
    ? await Promise.all([
        listUsers(),
        getEmployees(),
        canSetTimeOff ? getTimeOffAllowances() : null,
        canRemove ? listRemovedUsers() : [],
      ])
    : [[], [], null, []];
  const linkedUserName = new Map(users.filter((u) => u.employeeId).map((u) => [u.employeeId!, u.name]));
  const employeeName = new Map(employees.map((e) => [e.id, `${fullName(e)}, ${e.title}`]));
  // People who left aren't offered for linking (the one already linked still shows).
  const sortedEmployees = [...employees].sort((a, b) => fullName(a).localeCompare(fullName(b)));

  return (
    <>
      <PageHeader title={t.title} description={t.description} />
      <div className="space-y-4">
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm p-4 text-[15px] sm:p-5">
          <h2 className="font-display text-xl font-semibold text-brand-green-dark">{t.yourAccount}</h2>
          <p className="mt-1 text-slate-600">
            {user.name}, {roles[user.role]}<br />
            {user.email}
          </p>
        </section>
        {canInvite && (
          <section className="rounded-xl border border-slate-200 bg-white shadow-sm p-4 text-[15px] sm:p-5">
            <h2 className="font-display text-xl font-semibold text-brand-green-dark">{t.inviteSomeone}</h2>
            <p className="mt-1 mb-4 text-slate-600">
              {t.inviteIntro(INVITE_DAYS)}
            </p>
            <InviteForm canInviteOwner={user.role === "owner"} />
            {invites.length > 0 && (
              <>
                <h3 className="mt-6 mb-2 font-semibold text-slate-900">{t.waitingToJoin}</h3>
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {invites.map((inv) => (
                    <li key={inv.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2">
                      <div className="min-w-0">
                        <div className="font-medium">
                          {inv.name} <span className="font-normal text-slate-600">· {roles[inv.role]}</span>
                        </div>
                        <div className="text-sm text-slate-600 [overflow-wrap:anywhere]">
                          {inv.email} · {t.invitedBy(inv.invitedByName)} · {t.expires(formatDate(inv.expiresAt.slice(0, 10), lang))}
                        </div>
                      </div>
                      <CancelInviteButton id={inv.id} name={inv.name} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        )}
        {showUsers && (
          <section className="rounded-xl border border-slate-200 bg-white shadow-sm p-4 text-sm">
            <h2 className="font-display text-xl font-semibold text-brand-green-dark">{t.users}</h2>
            <p className="mt-1 text-slate-600">
              {canManageRoles ? t.usersIntroManage : t.usersIntroLink}
            </p>
            <ul className="mt-3 divide-y divide-slate-100">
              {users.map((u) => {
                const options: EmployeeOption[] = sortedEmployees
                  .filter((e) => e.active || e.id === u.employeeId)
                  .map((e) => ({
                  id: e.id,
                  label: `${fullName(e)}, ${e.title}`,
                  linkedTo: e.id !== u.employeeId ? (linkedUserName.get(e.id) ?? null) : null,
                  emailMatch: Boolean(e.email) && e.email!.toLowerCase() === u.email,
                }));
                return (
                  <li key={u.id} className="grid gap-3 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:items-start">
                    <div>
                      <div className="font-medium">
                        {u.name}
                        {u.id === user.id && <span className="ml-1 text-sm font-normal text-slate-600">{t.you}</span>}
                      </div>
                      <div className="text-sm text-slate-600 [overflow-wrap:anywhere]">{u.email}</div>
                      <div className="mt-0.5 text-sm text-slate-600">
                        {t.employeeLabel} {u.employeeId ? (employeeName.get(u.employeeId) ?? t.unknownRecord) : t.notLinked}
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {canManageRoles ? (
                        // Owners can't change their own role, so nobody locks themselves out by accident.
                        <UserRoleForm userId={u.id} role={u.role} disabled={u.id === user.id} />
                      ) : (
                        <span className="self-start rounded-md bg-slate-100 px-2 py-1 text-sm text-slate-700">
                          {roles[u.role]}
                        </span>
                      )}
                      {canLinkEmployees && (
                        <EmployeeLinkForm userId={u.id} employeeId={u.employeeId} options={options} />
                      )}
                      {(mayReset(u) || mayRemove(u)) && (
                        <div className="flex flex-wrap items-start gap-3 sm:col-span-2">
                          {mayReset(u) && <ResetPasswordButton userId={u.id} />}
                          {mayRemove(u) && <UserAccessButton userId={u.id} name={u.name} />}
                        </div>
                      )}
                      {/* Owners don't request time off, so they have no allowance to set. */}
                      {allowances && can(u, "time_off:request") && (
                        <div className="sm:col-span-2">
                          <TimeOffAllowanceForm
                            userId={u.id}
                            vacationHours={allowances.get(u.id)?.vacationHours ?? null}
                            sickHours={allowances.get(u.id)?.sickHours ?? null}
                          />
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {removedUsers.length > 0 && (
              <details className="group mt-4 border-t border-slate-100 pt-3">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold text-slate-700 [&::-webkit-details-marker]:hidden">
                  <span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span>
                  {t.removedSignIns}
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-sm font-semibold text-slate-700 tabular-nums">
                    {removedUsers.length}
                  </span>
                </summary>
                <p className="mt-1 text-slate-600">{t.removedSignInsIntro}</p>
                <ul className="mt-2 divide-y divide-slate-100">
                  {removedUsers.map((u) => (
                    <li key={u.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                      <div className="min-w-0">
                        <div className="font-medium">
                          {u.name} <span className="font-normal text-slate-600">· {roles[u.role]}</span>
                        </div>
                        <div className="text-sm text-slate-600 [overflow-wrap:anywhere]">{u.email}</div>
                      </div>
                      {mayRemove(u) && <UserAccessButton userId={u.id} name={u.name} restore />}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        )}
      </div>
    </>
  );
}
