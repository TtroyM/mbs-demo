"use client";

import { useActionState, useEffect, useState } from "react";
import { saveHours, type FormResult } from "@/app/(app)/labor/actions";
import { formatHoursValue, OVERTIME_AFTER_HOURS } from "@/lib/labor/calc";
import { Message } from "./forms";
import { useLanguage } from "@/lib/i18n/client";
import { laborWords } from "@/lib/i18n/words/labor";
import { EmptyState } from "@/components/ui/empty-state";

interface Props {
  week: string;
  workers: { id: string; name: string }[];
  jobs: { id: string; name: string }[];
  /** Saved hours keyed `${workerId}|${jobId}`. */
  saved: Record<string, number>;
  canEdit: boolean;
}

const toNumber = (v: string) => {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export function HoursSheet({ week, workers, jobs, saved, canEdit }: Props) {
  const t = laborWords[useLanguage()];
  const [state, action, pending] = useActionState<FormResult, FormData>(saveHours, null);
  const initial = () =>
    Object.fromEntries(Object.entries(saved).map(([k, v]) => [k, v ? formatHoursValue(v).replace(/,/g, "") : ""]));
  const [values, setValues] = useState<Record<string, string>>(initial);
  const [dirty, setDirty] = useState(false);

  // When the week changes or a save lands, show what the server has.
  const savedKey = JSON.stringify(saved);
  useEffect(() => {
    setValues(initial());
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [week, savedKey]);

  // Warn before leaving with unsaved hours.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const cell = (w: string, j: string) => values[`${w}|${j}`] ?? "";
  const rowTotal = (w: string) => jobs.reduce((s, j) => s + toNumber(cell(w, j.id)), 0);
  const colTotal = (j: string) => workers.reduce((s, w) => s + toNumber(cell(w.id, j)), 0);
  const grandTotal = workers.reduce((s, w) => s + rowTotal(w.id), 0);
  const overtimePeople = workers.filter((w) => rowTotal(w.id) > OVERTIME_AFTER_HOURS).length;

  if (workers.length === 0 || jobs.length === 0) {
    return (
      <EmptyState icon="clock" body={jobs.length === 0 ? t.noJobsToLog : t.noCrewToLog} />
    );
  }

  return (
    <form action={action} onSubmit={() => setDirty(false)}>
      <input type="hidden" name="week" value={week} />

      {/*
        Wide screens: a grid that reads like the spreadsheet (person, one column per job, week total).
        Phones: one card per person, with each job's hours box labeled, so nothing scrolls sideways.
      */}
      <div
        className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm text-[15px]"
        style={{ ["--cols" as string]: `minmax(10rem,1fr) repeat(${jobs.length}, minmax(7rem,9rem)) 10rem` }}
      >
        <div
          aria-hidden
          className="hidden gap-3 border-b border-slate-200 bg-brand-green-dark/5 px-4 py-2.5 text-sm font-semibold text-brand-green-dark md:grid md:grid-cols-[var(--cols)]"
        >
          <span>{t.person}</span>
          {jobs.map((j) => (
            <span key={j.id} className="truncate text-right" title={j.name}>
              {j.name}
            </span>
          ))}
          <span className="text-right">{t.weekTotal}</span>
        </div>
        <ul className="divide-y divide-slate-100">
          {workers.map((w) => {
            const total = rowTotal(w.id);
            const overtime = total - OVERTIME_AFTER_HOURS;
            return (
              <li
                key={w.id}
                className="grid grid-cols-2 items-center gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[var(--cols)] md:py-2"
              >
                <span className="font-semibold md:font-medium">{w.name}</span>
                {/* Phones: the total sits next to the name. Wide screens: its own last column. */}
                <span className="text-right whitespace-nowrap tabular-nums md:order-last">
                  <span className="sr-only">{t.weekTotalSr}</span>
                  {overtime > 0 && (
                    <span className="mr-2 rounded-full bg-brand-yellow px-2 py-0.5 text-xs font-semibold text-brand-brown">
                      {formatHoursValue(overtime)} {t.ot}
                    </span>
                  )}
                  <span className="font-semibold">{formatHoursValue(total)}</span>
                  <span className="text-sm text-slate-600 md:sr-only"> {t.hrs}</span>
                </span>
                {jobs.map((j) => (
                  <label
                    key={j.id}
                    className="col-span-2 flex items-center justify-between gap-3 md:col-span-1 md:justify-end"
                  >
                    <span className="min-w-0 truncate text-slate-700 md:sr-only">
                      {j.name}
                      <span className="sr-only">{t.cellSr(w.name)}</span>
                    </span>
                    <input
                      name={`h|${w.id}|${j.id}`}
                      inputMode="decimal"
                      autoComplete="off"
                      disabled={!canEdit}
                      value={cell(w.id, j.id)}
                      onChange={(e) => {
                        setValues((v) => ({ ...v, [`${w.id}|${j.id}`]: e.target.value }));
                        setDirty(true);
                      }}
                      onFocus={(e) => e.target.select()}
                      placeholder="0"
                      className="min-h-11 w-24 shrink-0 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-right text-base tabular-nums placeholder:text-slate-400 focus:border-brand-green focus:ring-2 focus:ring-brand-green/25 focus:outline-none disabled:border-transparent disabled:bg-transparent md:w-20 md:px-2"
                    />
                  </label>
                ))}
              </li>
            );
          })}
        </ul>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-t-2 border-brand-green-dark/20 bg-brand-green-dark/5 px-4 py-2.5 font-semibold md:grid-cols-[var(--cols)]">
          <span>{t.total}</span>
          <span className="text-right tabular-nums md:order-last">
            {formatHoursValue(grandTotal)}
            <span className="text-sm font-normal text-slate-600 md:sr-only"> {t.hrs}</span>
          </span>
          {jobs.map((j) => (
            <span
              key={j.id}
              className={`col-span-2 flex justify-between text-sm font-normal text-slate-700 md:col-span-1 md:justify-end md:text-[15px] md:font-semibold md:text-slate-900 ${
                jobs.length === 1 ? "hidden md:flex" : ""
              }`}
            >
              <span className="md:sr-only">{j.name}</span>
              <span className="tabular-nums">{formatHoursValue(colTotal(j.id))}</span>
            </span>
          ))}
        </div>
      </div>

      {canEdit && (
        <div className="sticky bottom-[var(--tabbar)] z-10 mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-200 bg-brand-ground/95 pt-3 pb-3 lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <button
            type="submit"
            disabled={pending}
            className="btn-primary px-6"
          >
            {pending ? t.saving : t.saveHours}
          </button>
          {dirty ? (
            <span className="text-sm font-medium text-brand-brown">{t.unsaved}</span>
          ) : (
            <Message state={state} />
          )}
          {overtimePeople > 0 && (
            <span className="text-sm text-slate-600">
              {t.overtimeAfter(OVERTIME_AFTER_HOURS)}
            </span>
          )}
        </div>
      )}
    </form>
  );
}
