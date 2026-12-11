"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import {
  addChangeOrder,
  addJob,
  addWorker,
  changeRate,
  editWorker,
  pauseJob,
  resumeJob,
  saveExtraHours,
  updateJob,
  type FormResult,
} from "@/app/(app)/labor/actions";
import { openPause, type JobDetails, type JobPause, type LaborJob, type LaborWorker } from "@/lib/labor/types";
import { useLanguage } from "@/lib/i18n/client";
import { laborWords } from "@/lib/i18n/words/labor";

export const inputClass =
  "field";

export const primaryButton =
  "btn-primary";

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-slate-700">
        {label}
        {hint && <span className="ml-1 font-normal text-slate-500">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

export function Message({ state }: { state: FormResult }) {
  if (!state) return null;
  return (
    <p
      role={state.ok ? "status" : "alert"}
      className={`text-sm ${state.ok ? "text-brand-green-dark" : "font-medium text-red-700"}`}
    >
      {state.ok ? state.message : state.error}
    </p>
  );
}

export function Submit({ pending, children }: { pending: boolean; children: string }) {
  const t = laborWords[useLanguage()];
  return (
    <button type="submit" disabled={pending} className={primaryButton}>
      {pending ? t.saving : children}
    </button>
  );
}

/** A button that opens a small form panel in place. Closes itself after a successful save. */
export function Disclosure({
  label,
  title,
  done,
  children,
  variant = "secondary",
}: {
  label: string;
  title: string;
  done: boolean;
  children: ReactNode;
  variant?: "primary" | "secondary";
}) {
  const t = laborWords[useLanguage()];
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (done) setOpen(false);
  }, [done]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          variant === "primary"
            ? primaryButton
            : "btn-secondary"
        }
      >
        {label}
      </button>
    );
  }
  return (
    <div className="w-full rounded-lg border-2 border-brand-green/30 bg-white p-4 sm:max-w-xl">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="font-display text-xl font-semibold text-brand-green-dark">{title}</h3>
        <button type="button" onClick={() => setOpen(false)} className="btn-quiet">
          {t.cancel}
        </button>
      </div>
      {children}
    </div>
  );
}

/** Tracks "this form just saved successfully" so panels can close and fields can reset. */
export function useSaved(state: FormResult) {
  const [saved, setSaved] = useState(false);
  const last = useRef<FormResult>(null);
  useEffect(() => {
    if (state !== last.current) {
      last.current = state;
      setSaved(Boolean(state?.ok));
    }
  }, [state]);
  return saved;
}

// ---- jobs ------------------------------------------------------------------

/**
 * Job number, client, address, company and foreman. The address and foreman are required.
 * The company is picked only when the job is added, so editing leaves it out.
 * A change order shares its job's client, address and company, so it gets only the number,
 * foreman and estimated hours.
 */
function JobDetailFields({
  job,
  foremen = [],
  changeOrder = false,
}: {
  job?: JobDetails;
  foremen?: string[];
  changeOrder?: boolean;
}) {
  const t = laborWords[useLanguage()];
  const f = t.form;
  // Only people with the Foreman role are offered. A job whose foreman no longer has
  // that role starts blank, so the form asks for a current one.
  const foreman = job?.foreman && foremen.includes(job.foreman) ? job.foreman : "";
  return (
    <>
      <Field label={changeOrder ? f.changeOrderNumber : f.jobNumber} hint={t.optional}>
        <input
          name="number"
          maxLength={20}
          defaultValue={job?.number ?? ""}
          className={inputClass}
          placeholder={changeOrder ? "CO-1" : "J-1001"}
        />
      </Field>
      {!job && !changeOrder && (
        <Field label={f.company} hint={t.optional}>
          <select name="company" defaultValue="" className={inputClass}>
            <option value="">{f.notSet}</option>
            <option value="main">{t.company.main}</option>
            <option value="subsidiary">{t.company.subsidiary}</option>
          </select>
        </Field>
      )}
      {!changeOrder && (
        <Field label={f.client} hint={t.optional}>
          <input name="client" maxLength={80} defaultValue={job?.client ?? ""} autoComplete="off" className={inputClass} />
        </Field>
      )}
      <Field label={f.foreman}>
        <select name="foreman" required defaultValue={foreman} className={inputClass}>
          <option value="" disabled>
            {f.chooseForeman}
          </option>
          {foremen.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
        {foremen.length === 0 && <span className="mt-1 block text-sm text-red-700">{f.noForemen}</span>}
      </Field>
      <Field label={f.estimatedHours} hint={t.optional}>
        <input
          name="estimatedHours"
          inputMode="decimal"
          defaultValue={job?.estimatedHours ?? ""}
          placeholder="600"
          className={inputClass}
        />
      </Field>
      <p className={`self-end pb-2 text-sm text-slate-600 ${job && !changeOrder ? "sm:col-span-2" : ""}`}>
        {f.estimateNote}
      </p>
      {!changeOrder && (
      <div className="sm:col-span-2">
        <Field label={f.address}>
          <input
            name="address"
            required
            maxLength={160}
            placeholder={f.addressPlaceholder}
            defaultValue={job?.address ?? ""}
            autoComplete="street-address"
            className={inputClass}
          />
        </Field>
      </div>
      )}
    </>
  );
}

export function AddJobForm({ foremen }: { foremen?: string[] }) {
  const t = laborWords[useLanguage()];
  const f = t.form;
  const [state, action, pending] = useActionState(addJob, null);
  const saved = useSaved(state);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (saved) formRef.current?.reset();
  }, [saved]);

  return (
    <div className="flex flex-col items-start gap-2 has-[form]:w-full">
      <Disclosure label={f.addJob} title={f.addJob} done={saved} variant="primary">
        <form ref={formRef} action={action} className="grid gap-3 sm:grid-cols-2">
          <Field label={f.jobSite}>
            <input name="name" required maxLength={80} className={inputClass} />
          </Field>
          <Field label={f.contractBudget}>
            <input name="budget" inputMode="decimal" required className={inputClass} placeholder="45,000" />
          </Field>
          <JobDetailFields foremen={foremen} />
          <Field label={f.startDate} hint={t.optional}>
            <input name="startDate" type="date" className={inputClass} />
          </Field>
          <Field label={f.finishDate} hint={f.optionalPlanned}>
            <input name="endDate" type="date" className={inputClass} />
          </Field>
          <p className="text-sm text-slate-500 sm:col-span-2">
            {f.datesNote}
          </p>
          <div className="flex items-center gap-3 sm:col-span-2">
            <Submit pending={pending}>{f.addJobButton}</Submit>
            <Message state={state?.ok ? null : state} />
          </div>
        </form>
      </Disclosure>
      {saved && <Message state={state} />}
    </div>
  );
}

export function EditJobForm({ job, foremen }: { job: LaborJob; foremen?: string[] }) {
  const t = laborWords[useLanguage()];
  const f = t.form;
  const [state, action, pending] = useActionState(updateJob, null);
  const saved = useSaved(state);
  return (
    <div className="flex flex-col items-end gap-2 has-[form]:w-full has-[form]:items-start">
      <Disclosure label={f.editJob} title={f.editJob} done={saved}>
        <form action={action} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="id" value={job.id} />
          <div className="sm:col-span-2">
            <Field label={f.jobSite}>
              <input name="name" required maxLength={80} defaultValue={job.name} className={inputClass} />
            </Field>
          </div>
          <Field label={f.contractBudget}>
            <input name="budget" inputMode="decimal" required defaultValue={job.budget} className={inputClass} />
          </Field>
          <Field label={f.status}>
            <select name="status" defaultValue={job.status} className={inputClass}>
              <option value="ongoing">{t.jobStatus.ongoing}</option>
              <option value="complete">{t.jobStatus.complete}</option>
            </select>
          </Field>
          <JobDetailFields job={job} foremen={foremen} />
          <Field label={f.startDate} hint={t.optional}>
            <input name="startDate" type="date" defaultValue={job.startDate ?? ""} className={inputClass} />
          </Field>
          <Field label={f.finishDate} hint={t.optional}>
            <input name="endDate" type="date" defaultValue={job.endDate ?? ""} className={inputClass} />
          </Field>
          <p className="text-sm text-slate-500 sm:col-span-2">
            {f.completeNote}
          </p>
          <div className="flex items-center gap-3 sm:col-span-2">
            <Submit pending={pending}>{f.saveJob}</Submit>
            <Message state={state?.ok ? null : state} />
          </div>
        </form>
      </Disclosure>
      {saved && <Message state={state} />}
    </div>
  );
}

/**
 * Pauses an ongoing job when the crew is pulled off it, or resumes a paused one.
 * `today` is the default day, from the server so it matches the job page.
 */
export function PauseJobForm({ job, today }: { job: LaborJob; today: string }) {
  const paused = openPause(job);
  // A fresh form after each switch, so the panel and its message start over.
  return <PauseOrResume key={paused ? "resume" : "pause"} job={job} paused={paused} today={today} />;
}

function PauseOrResume({ job, paused, today }: { job: LaborJob; paused?: JobPause; today: string }) {
  const t = laborWords[useLanguage()];
  const [state, action, pending] = useActionState(paused ? resumeJob : pauseJob, null);
  const saved = useSaved(state);
  const label = paused ? t.pause.resumeJob : t.pause.pauseJob;
  return (
    <div className="flex flex-col items-end gap-2 has-[form]:w-full has-[form]:items-start">
      <Disclosure label={label} title={label} done={saved}>
        <form action={action} className="grid gap-3">
          <input type="hidden" name="id" value={job.id} />
          <Field label={paused ? t.pause.crewBack : t.pause.crewLeft}>
            <input
              name="date"
              type="date"
              required
              defaultValue={today}
              min={paused?.from}
              max={today}
              className={inputClass}
            />
          </Field>
          <p className="text-sm text-slate-500">{paused ? t.pause.resumeNote : t.pause.pauseNote}</p>
          <div className="flex items-center gap-3">
            <Submit pending={pending}>{label}</Submit>
            <Message state={state?.ok ? null : state} />
          </div>
        </form>
      </Disclosure>
      {saved && <Message state={state} />}
    </div>
  );
}

// ---- change orders -----------------------------------------------------------

/**
 * Adds a change order to a job, or edits one. A change order has its own name, budget,
 * hours estimate, foreman, status and dates, and can be moved to a different job.
 */
export function ChangeOrderForm({
  parentId,
  jobs,
  changeOrder,
  parentForeman,
  foremen,
}: {
  /** The job it goes on (or is on now). */
  parentId: string;
  /** Main jobs it can be put on. */
  jobs: { id: string; name: string }[];
  /** The change order being edited. Leave out to add one. */
  changeOrder?: LaborJob;
  /** A new change order starts with its job's foreman. */
  parentForeman?: string;
  foremen?: string[];
}) {
  const t = laborWords[useLanguage()];
  const f = t.form;
  const editing = Boolean(changeOrder);
  const [state, action, pending] = useActionState(editing ? updateJob : addChangeOrder, null);
  const saved = useSaved(state);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (saved && !editing) formRef.current?.reset();
  }, [saved, editing]);
  const title = editing ? f.editChangeOrder : f.addChangeOrder;

  return (
    <div
      className={`flex flex-col gap-2 has-[form]:w-full ${editing ? "items-end has-[form]:items-start" : "items-start"}`}
    >
      <Disclosure label={title} title={title} done={saved} variant={editing ? "secondary" : "primary"}>
        <form ref={formRef} action={action} className="grid gap-3 sm:grid-cols-2">
          {changeOrder && <input type="hidden" name="id" value={changeOrder.id} />}
          <Field label={f.changeOrderName}>
            <input
              name="name"
              required
              maxLength={80}
              defaultValue={changeOrder?.changeOrder?.name ?? ""}
              placeholder={f.changeOrderPlaceholder}
              className={inputClass}
            />
          </Field>
          <Field label={f.onJob}>
            <select name="parentId" defaultValue={parentId} className={inputClass}>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={f.contractBudget}>
            <input
              name="budget"
              inputMode="decimal"
              required
              defaultValue={changeOrder?.budget ?? ""}
              placeholder="8,500"
              className={inputClass}
            />
          </Field>
          {changeOrder ? (
            <Field label={f.status}>
              <select name="status" defaultValue={changeOrder.status} className={inputClass}>
                <option value="ongoing">{t.jobStatus.ongoing}</option>
                <option value="complete">{t.jobStatus.complete}</option>
              </select>
            </Field>
          ) : (
            <div className="hidden sm:block" />
          )}
          <JobDetailFields job={changeOrder ?? { foreman: parentForeman }} foremen={foremen} changeOrder />
          <Field label={f.startDate} hint={t.optional}>
            <input name="startDate" type="date" defaultValue={changeOrder?.startDate ?? ""} className={inputClass} />
          </Field>
          <Field label={f.finishDate} hint={editing ? t.optional : f.optionalPlanned}>
            <input name="endDate" type="date" defaultValue={changeOrder?.endDate ?? ""} className={inputClass} />
          </Field>
          <p className="text-sm text-slate-500 sm:col-span-2">
            {f.changeOrderNote} {editing ? f.completeNote : ""}
          </p>
          <div className="flex items-center gap-3 sm:col-span-2">
            <Submit pending={pending}>{editing ? f.saveChangeOrder : f.addChangeOrderButton}</Submit>
            <Message state={state?.ok ? null : state} />
          </div>
        </form>
      </Disclosure>
      {saved && <Message state={state} />}
    </div>
  );
}

// ---- crew ------------------------------------------------------------------

export function AddWorkerForm({ label: labelProp }: { label?: string }) {
  const t = laborWords[useLanguage()];
  const f = t.form;
  const label = labelProp ?? f.addPerson;
  const [state, action, pending] = useActionState(addWorker, null);
  const saved = useSaved(state);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (saved) formRef.current?.reset();
  }, [saved]);

  return (
    <div className="flex flex-col items-start gap-2 has-[form]:w-full">
      <Disclosure label={label} title={label} done={saved} variant="primary">
        <form ref={formRef} action={action} className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-3">
            <Field label={f.name}>
              <input name="name" required maxLength={60} className={inputClass} />
            </Field>
          </div>
          <Field label={f.hourlyRate}>
            <input name="hourly" inputMode="decimal" required className={inputClass} placeholder="19.00" />
          </Field>
          <Field label={f.taxesAndInsurance} hint={f.perHour}>
            <input name="burden" inputMode="decimal" defaultValue="1.00" className={inputClass} />
          </Field>
          <div className="flex items-center gap-3 sm:col-span-3">
            <Submit pending={pending}>{f.addPersonButton}</Submit>
            <Message state={state?.ok ? null : state} />
          </div>
        </form>
      </Disclosure>
      {saved && <Message state={state} />}
    </div>
  );
}

export function EditWorkerForms({
  worker,
  weekOptions,
}: {
  worker: LaborWorker;
  /** Mondays the new rate can start on, newest first, with labels. */
  weekOptions: { value: string; label: string }[];
}) {
  const t = laborWords[useLanguage()];
  const f = t.form;
  const [rateState, rateAction, ratePending] = useActionState(changeRate, null);
  const [infoState, infoAction, infoPending] = useActionState(editWorker, null);
  const rateSaved = useSaved(rateState);
  const infoSaved = useSaved(infoState);

  return (
    <div className="flex flex-col items-end gap-2 has-[form]:w-full has-[form]:items-start">
      <Disclosure label={f.edit} title={f.editName(worker.name)} done={rateSaved || infoSaved}>
        <form action={rateAction} className="grid gap-3 border-b border-slate-200 pb-4 sm:grid-cols-2">
          <input type="hidden" name="id" value={worker.id} />
          <Field label={f.newHourlyRate}>
            <input name="hourly" inputMode="decimal" required className={inputClass} />
          </Field>
          <Field label={f.starting}>
            <select name="from" className={inputClass} defaultValue={weekOptions[1]?.value}>
              {weekOptions.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex items-center gap-3 sm:col-span-2">
            <Submit pending={ratePending}>{f.giveRaise}</Submit>
            <Message state={rateState?.ok ? null : rateState} />
          </div>
        </form>

        <form action={infoAction} className="mt-4 grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="id" value={worker.id} />
          <Field label={f.name}>
            <input name="name" required maxLength={60} defaultValue={worker.name} className={inputClass} />
          </Field>
          <Field label={f.taxesAndInsurance} hint={f.perHour}>
            <input
              name="burden"
              inputMode="decimal"
              defaultValue={worker.burdenPerHour.toFixed(2)}
              className={inputClass}
            />
          </Field>
          <div className="flex items-center gap-3 sm:col-span-2">
            <Submit pending={infoPending}>{f.saveDetails}</Submit>
            <Message state={infoState?.ok ? null : infoState} />
          </div>
        </form>
      </Disclosure>
      {rateSaved && <Message state={rateState} />}
      {infoSaved && <Message state={infoState} />}
    </div>
  );
}

// ---- additional hours --------------------------------------------------------

export function ExtraHoursForm({
  jobId,
  workers,
}: {
  jobId: string;
  workers: { id: string; name: string; extraHours: number }[];
}) {
  const t = laborWords[useLanguage()];
  const f = t.form;
  const [state, action, pending] = useActionState(saveExtraHours, null);
  const saved = useSaved(state);
  const [workerId, setWorkerId] = useState(workers[0]?.id ?? "");
  const current = workers.find((w) => w.id === workerId)?.extraHours ?? 0;

  return (
    <div className="flex flex-col items-start gap-2 has-[form]:w-full">
      <Disclosure label={f.additionalHours} title={f.additionalHours} done={saved}>
        <p className="mb-3 text-sm text-slate-600">
          {f.additionalNote}
        </p>
        <form action={action} className="grid gap-3 sm:grid-cols-[1fr_8rem]">
          <input type="hidden" name="jobId" value={jobId} />
          <Field label={f.person}>
            <select name="workerId" value={workerId} onChange={(e) => setWorkerId(e.target.value)} className={inputClass}>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={f.hours}>
            <input key={workerId} name="hours" inputMode="decimal" defaultValue={current || ""} className={inputClass} />
          </Field>
          <div className="flex items-center gap-3 sm:col-span-2">
            <Submit pending={pending}>{f.saveHours}</Submit>
            <Message state={state?.ok ? null : state} />
          </div>
        </form>
      </Disclosure>
      {saved && <Message state={state} />}
    </div>
  );
}
