"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { requestTimeOff, type ActionResult } from "@/app/(app)/calendar/actions";
import { countWorkdays, HOURS_PER_WORKDAY, parseIsoDate } from "@/lib/dates";
import { formatHours } from "@/lib/format";
import { useLanguage } from "@/lib/i18n/client";
import { calendarWords } from "@/lib/i18n/words/calendar";
import { commonWords } from "@/lib/i18n/words/common";
import type { TimeOffBalance, TimeOffType } from "@/lib/types";

const inputClass =
  "field";

const TYPES: readonly TimeOffType[] = ["vacation", "sick", "unpaid"];

export function RequestForm({ today, balances }: { today: string; balances: TimeOffBalance[] }) {
  const lang = useLanguage();
  const t = calendarWords[lang];
  const c = commonWords[lang];
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(requestTimeOff, null);
  const formRef = useRef<HTMLFormElement>(null);
  const [type, setType] = useState<TimeOffType>("vacation");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      setType("vacation");
      setStart("");
      setEnd("");
    }
  }, [state]);

  // Live preview of what the request will cost. The server recalculates.
  const effectiveEnd = end || start;
  const valid = parseIsoDate(start) && parseIsoDate(effectiveEnd) && effectiveEnd >= start;
  const hours = valid ? countWorkdays(start, effectiveEnd) * HOURS_PER_WORKDAY : 0;
  const balance = balances.find((b) => b.type === type);
  const overBalance = balance && hours > balance.available;

  return (
    <form ref={formRef} action={formAction} className="space-y-3">
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="type">
          {t.type}
        </label>
        <select
          id="type"
          name="type"
          className={inputClass}
          value={type}
          onChange={(e) => setType(e.target.value as TimeOffType)}
        >
          {TYPES.map((k) => (
            <option key={k} value={k}>
              {c.timeOffType[k]}
            </option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="startDate">
            {t.firstDayOff}
          </label>
          <input
            id="startDate"
            name="startDate"
            type="date"
            required
            min={type === "sick" ? undefined : today}
            className={inputClass}
            value={start}
            onChange={(e) => setStart(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="endDate">
            {t.lastDayOff}
          </label>
          <input
            id="endDate"
            name="endDate"
            type="date"
            min={start || undefined}
            className={inputClass}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </div>
      </div>
      <div>
        <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="note">
          {t.note} <span className="font-normal text-slate-500">{t.optional}</span>
        </label>
        <textarea id="note" name="note" rows={2} maxLength={500} className={inputClass} />
      </div>

      {valid && (
        <p className={`text-xs ${overBalance ? "text-red-700" : "text-slate-600"}`}>
          {hours === 0
            ? t.allWeekend
            : t.usesPreview(formatHours(hours, lang), balance ? formatHours(balance.available, lang) : null)}
        </p>
      )}

      {state && (
        <p
          role="status"
          className={`rounded-md px-3 py-2 text-sm ${
            state.ok ? "bg-brand-green/10 text-brand-green-dark" : "bg-red-50 text-red-800"
          }`}
        >
          {state.ok ? state.message : state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="btn-primary w-full"
      >
        {pending ? t.sending : t.requestTimeOff}
      </button>
    </form>
  );
}
