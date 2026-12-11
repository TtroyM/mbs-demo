"use client";

import { useActionState, useEffect, useRef } from "react";
import { removeEmployee, saveStaff } from "@/app/(app)/employees/actions";
import { Disclosure, Field, inputClass, Message, Submit, useSaved } from "@/components/labor/forms";
import { useLanguage } from "@/lib/i18n/client";
import { employeeWords } from "@/lib/i18n/words/employees";

interface StaffInput {
  id: string;
  name: string;
  title: string;
  weeklySalary?: number;
}

function StaffFields({ member }: { member?: StaffInput }) {
  const t = employeeWords[useLanguage()];
  return (
    <>
      <Field label={t.name}>
        <input name="name" required maxLength={60} defaultValue={member?.name} autoComplete="off" className={inputClass} />
      </Field>
      <Field label={t.roleOrTitle}>
        <input
          name="title"
          required
          maxLength={60}
          defaultValue={member?.title}
          placeholder={t.titlePlaceholder}
          className={inputClass}
        />
      </Field>
      <div className="sm:col-span-2">
        <Field label={t.weeklySalary} hint={t.optional}>
          <span className="relative block">
            <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500">
              $
            </span>
            <input
              name="weeklySalary"
              inputMode="decimal"
              defaultValue={member?.weeklySalary ?? ""}
              aria-describedby="salary-help"
              className={`${inputClass} pl-7 tabular-nums`}
            />
          </span>
        </Field>
        <p id="salary-help" className="mt-1 text-sm text-slate-600">
          {t.salaryHelp}
        </p>
      </div>
    </>
  );
}

export function AddStaffForm() {
  const t = employeeWords[useLanguage()];
  const [state, action, pending] = useActionState(saveStaff, null);
  const saved = useSaved(state);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (saved) formRef.current?.reset();
  }, [saved]);

  return (
    <div className="flex flex-col items-start gap-2 has-[form]:w-full">
      <Disclosure label={t.addOfficeStaff} title={t.addOfficeStaff} done={saved} variant="primary">
        <form ref={formRef} action={action} className="grid gap-3 sm:grid-cols-2">
          <StaffFields />
          <div className="flex items-center gap-3 sm:col-span-2">
            <Submit pending={pending}>{t.add}</Submit>
            <Message state={state?.ok ? null : state} />
          </div>
        </form>
      </Disclosure>
      {saved && <Message state={state} />}
    </div>
  );
}

export function EditStaffForm({ member }: { member: StaffInput }) {
  const t = employeeWords[useLanguage()];
  const [state, action, pending] = useActionState(saveStaff, null);
  const saved = useSaved(state);

  return (
    <div className="flex flex-col items-end gap-2 has-[form]:w-full has-[form]:items-start">
      <Disclosure label={t.edit} title={t.editName(member.name)} done={saved}>
        <form action={action} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="id" value={member.id} />
          <StaffFields member={member} />
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Submit pending={pending}>{t.save}</Submit>
            <Message state={state?.ok ? null : state} />
          </div>
        </form>
      </Disclosure>
      {saved && <Message state={state} />}
    </div>
  );
}

/**
 * Removes someone who no longer works here, after a confirm. Their hours and
 * history stay; they drop off the lists and can't sign in. With `restore`, it
 * brings a removed person back instead.
 */
export function RemoveEmployeeButton({
  id,
  name,
  restore = false,
}: {
  id: string;
  name: string;
  restore?: boolean;
}) {
  const t = employeeWords[useLanguage()];
  const [state, action, pending] = useActionState(removeEmployee, null);

  return (
    <form action={action} className="flex flex-wrap items-center justify-end gap-2">
      <input type="hidden" name="id" value={id} />
      {restore && <input type="hidden" name="restore" value="1" />}
      <button
        type="submit"
        disabled={pending}
        onClick={(e) => {
          if (!confirm(restore ? t.confirmBringBack(name) : t.confirmRemove(name))) e.preventDefault();
        }}
        className={restore ? "btn-secondary" : "btn-danger-quiet"}
      >
        {pending ? (restore ? t.bringingBack : t.removing) : restore ? t.bringBack : t.remove}
      </button>
      <Message state={state?.ok ? null : state} />
    </form>
  );
}
