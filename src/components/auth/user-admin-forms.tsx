"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { ROLES, type Role } from "@/lib/auth";
import {
  cancelInvite,
  createResetLink,
  setUserAccess,
  inviteUser,
  updateUserEmployee,
  updateUserRole,
  type UserUpdateState,
} from "@/lib/auth/actions";
import { saveTimeOffAllowance } from "@/app/(app)/settings/actions";
import { useLanguage } from "@/lib/i18n/client";
import { authWords } from "@/lib/i18n/words/auth";
import { commonWords } from "@/lib/i18n/words/common";
import { settingsWords } from "@/lib/i18n/words/settings";

const selectClass = "field";
const buttonClass =
  "btn-primary";

function Status({ state }: { state: UserUpdateState }) {
  if (!state) return null;
  return <span role={state.ok ? "status" : "alert"} className={`text-sm ${state.ok ? "text-brand-green-dark" : "font-medium text-red-700"}`}>{state.message}</span>;
}

export function UserRoleForm({ userId, role, disabled }: { userId: string; role: Role; disabled?: boolean }) {
  const lang = useLanguage();
  const t = settingsWords[lang];
  const roles = commonWords[lang].roles;
  const [state, action, pending] = useActionState(updateUserRole, null);

  return (
    <form action={action} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-2 gap-y-1">
      <input type="hidden" name="userId" value={userId} />
      <label htmlFor={`role-${userId}`} className="col-span-2 text-sm font-semibold text-slate-700">
        {t.role}{disabled && <span className="ml-1 font-normal text-slate-600">{t.cantChangeOwn}</span>}
      </label>
      <select
        id={`role-${userId}`}
        name="role"
        defaultValue={role}
        disabled={disabled || pending}
        className={`${selectClass} ${disabled ? "col-span-2" : ""}`}
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {roles[r]}
          </option>
        ))}
      </select>
      {!disabled && (
        <button type="submit" disabled={pending} className={buttonClass}>
          {t.save}
        </button>
      )}
      <div className="col-span-2">
        <Status state={state} />
      </div>
    </form>
  );
}

export interface EmployeeOption {
  id: string;
  label: string;
  /** Name of the user this employee is already linked to, if not this one. */
  linkedTo: string | null;
  /** The employee's email matches this user's email. */
  emailMatch: boolean;
}

export function EmployeeLinkForm({
  userId,
  employeeId,
  options,
}: {
  userId: string;
  employeeId: string | null;
  options: EmployeeOption[];
}) {
  const t = settingsWords[useLanguage()];
  const [state, action, pending] = useActionState(updateUserEmployee, null);

  return (
    <form action={action} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-2 gap-y-1">
      <input type="hidden" name="userId" value={userId} />
      <label htmlFor={`employee-${userId}`} className="col-span-2 text-sm font-semibold text-slate-700">
        {t.employeeRecord}
      </label>
      <select
        id={`employee-${userId}`}
        name="employeeId"
        defaultValue={employeeId ?? ""}
        disabled={pending}
        className={selectClass}
      >
        <option value="">{t.notAnEmployee}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id} disabled={o.linkedTo !== null}>
            {o.label}
            {o.emailMatch ? t.emailMatch : ""}
            {o.linkedTo ? t.linkedTo(o.linkedTo) : ""}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending} className={buttonClass}>
        {t.save}
      </button>
      <div className="col-span-2">
        <Status state={state} />
      </div>
    </form>
  );
}

// ---- time off ------------------------------------------------------------------

/** Yearly vacation and sick hours for one person. Both blank: they can't request time off. */
export function TimeOffAllowanceForm({
  userId,
  vacationHours,
  sickHours,
}: {
  userId: string;
  vacationHours: number | null;
  sickHours: number | null;
}) {
  const t = settingsWords[useLanguage()];
  const [state, action, pending] = useActionState(saveTimeOffAllowance, null);

  return (
    <form action={action} className="grid grid-cols-2 items-end gap-x-2 gap-y-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
      <input type="hidden" name="userId" value={userId} />
      <p className="col-span-2 text-sm font-semibold text-slate-700 sm:col-span-3">{t.timeOffTitle}</p>
      <label className="block">
        <span className="mb-1 block text-sm text-slate-600">{t.vacationHours}</span>
        <input
          name="vacationHours"
          inputMode="decimal"
          defaultValue={vacationHours ?? ""}
          disabled={pending}
          className="field"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm text-slate-600">{t.sickHours}</span>
        <input name="sickHours" inputMode="decimal" defaultValue={sickHours ?? ""} disabled={pending} className="field" />
      </label>
      <button type="submit" disabled={pending} className={`${buttonClass} col-span-2 sm:col-span-1`}>
        {t.save}
      </button>
      <p className="col-span-2 text-sm text-slate-600 sm:col-span-3">{t.timeOffHint}</p>
      <div className="col-span-2 sm:col-span-3">
        <Status state={state} />
      </div>
    </form>
  );
}

// ---- one-time links -------------------------------------------------------------

/** Shows a one-time link with a copy button. Used for invites and password resets. */
function CopyLinkBox({ title, help, label, link }: { title: string; help: string; label: string; link: string }) {
  const t = settingsWords[useLanguage()];
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [link]);
  return (
    <div role="status" className="rounded-lg border-2 border-brand-green/40 bg-brand-green/5 p-4">
      <p className="text-[15px] font-semibold text-brand-green-dark">{title}</p>
      <p className="mt-1 text-sm text-slate-700">{help}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <input
          readOnly
          value={link}
          aria-label={label}
          onFocus={(e) => e.target.select()}
          className="field min-w-0 flex-1 font-mono text-sm"
        />
        <button
          type="button"
          className="btn-secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(link);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? t.copied : t.copyLink}
        </button>
      </div>
    </div>
  );
}

/** For someone who forgot their password: makes a one-time link to set a new one. */
export function ResetPasswordButton({ userId }: { userId: string }) {
  const t = settingsWords[useLanguage()];
  const [state, action, pending] = useActionState(createResetLink, null);
  return (
    <div className="grid gap-2">
      <form action={action} className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <input type="hidden" name="userId" value={userId} />
        <span className="text-sm font-semibold text-slate-700">{t.resetPassword}</span>
        <button type="submit" disabled={pending} className="btn-secondary">
          {pending ? t.creating : t.createResetLink}
        </button>
      </form>
      {state && !state.ok && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <CopyLinkBox title={t.resetLinkFor(state.name)} help={t.resetLinkHelp} label={t.resetLink} link={state.link} />
      )}
    </div>
  );
}

// ---- invitations ---------------------------------------------------------------

export function InviteForm({ canInviteOwner }: { canInviteOwner: boolean }) {
  const lang = useLanguage();
  const t = settingsWords[lang];
  const a = authWords[lang];
  const roles = commonWords[lang].roles;
  const [state, action, pending] = useActionState(inviteUser, null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <div className="grid gap-4">
      <form ref={formRef} action={action} className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-slate-700">{t.name}</span>
          <input name="name" required maxLength={100} autoComplete="off" className="field" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-slate-700">{a.email}</span>
          <input name="email" type="email" required maxLength={254} autoComplete="off" className="field" />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-slate-700">{t.role}</span>
          <select name="role" defaultValue="laborer" className="field">
            {ROLES.filter((r) => r !== "owner" || canInviteOwner).map((r) => (
              <option key={r} value={r}>
                {roles[r]}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <button type="submit" disabled={pending} className="btn-primary w-full sm:w-auto">
            {pending ? t.creating : t.createInviteLink}
          </button>
        </div>
        {state && !state.ok && (
          <p role="alert" className="text-sm font-medium text-red-700 sm:col-span-2">
            {state.error}
          </p>
        )}
      </form>

      {state?.ok && (
        <CopyLinkBox title={t.inviteLinkFor(state.name)} help={t.inviteLinkHelp} label={t.inviteLink} link={state.link} />
      )}
    </div>
  );
}

/** Removes a person's sign-in after a confirm, or with `restore`, brings it back. */
export function UserAccessButton({ userId, name, restore = false }: { userId: string; name: string; restore?: boolean }) {
  const t = settingsWords[useLanguage()];
  const [state, action, pending] = useActionState(setUserAccess, null);
  return (
    <form
      action={action}
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        if (!confirm(restore ? t.confirmRestoreAccess(name) : t.confirmRemoveAccess(name))) e.preventDefault();
      }}
    >
      <input type="hidden" name="userId" value={userId} />
      {restore && <input type="hidden" name="restore" value="1" />}
      <button type="submit" disabled={pending} className={restore ? "btn-secondary" : "btn-danger-quiet"}>
        {pending ? (restore ? t.restoringAccess : t.removingAccess) : restore ? t.restoreAccess : t.removeAccess}
      </button>
      {state && !state.ok && <Status state={state} />}
    </form>
  );
}

export function CancelInviteButton({ id, name }: { id: string; name: string }) {
  const t = settingsWords[useLanguage()];
  const [state, action, pending] = useActionState(cancelInvite, null);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(t.confirmCancelInvite(name))) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending} className="btn-danger-quiet">
        {pending ? t.cancelling : t.cancelInvite}
      </button>
      {state && !state.ok && <Status state={state} />}
    </form>
  );
}
