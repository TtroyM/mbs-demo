"use client";

import { useActionState, useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  removeEntry,
  removeOverhead,
  saveEquipment,
  saveExpense,
  saveOverhead,
} from "@/app/(app)/expenses/actions";
import { Disclosure, Field, inputClass, Message, Submit, useSaved } from "@/components/labor/forms";
import type { EquipmentPeriod, OverheadItem } from "@/lib/expenses/types";
import { useLanguage } from "@/lib/i18n/client";
import { expensesWords } from "@/lib/i18n/words/expenses";

const EQUIPMENT_PERIODS: EquipmentPeriod[] = ["hour", "day", "week", "month", "once"];

export interface JobOption {
  id: string;
  name: string;
  complete: boolean;
}

/** Which job a cost goes on. Blank means it's shared and split across jobs like overhead. */
function JobSelect({ jobs }: { jobs: JobOption[] }) {
  const ongoing = jobs.filter((j) => !j.complete);
  const complete = jobs.filter((j) => j.complete);
  const t = expensesWords[useLanguage()];
  return (
    <Field label={t.job}>
      <select name="jobId" defaultValue="" className={inputClass}>
        <option value="">{t.sharedOption}</option>
        {ongoing.length > 0 && (
          <optgroup label={t.ongoing}>
            {ongoing.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </optgroup>
        )}
        {complete.length > 0 && (
          <optgroup label={t.complete}>
            {complete.map((j) => (
              <option key={j.id} value={j.id}>
                {j.name}
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </Field>
  );
}

/** Clears the form after a successful save and shows the result. */
function useResettingForm(state: Parameters<typeof useSaved>[0]) {
  const saved = useSaved(state);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (saved) formRef.current?.reset();
  }, [saved]);
  return formRef;
}

// ---- equipment ------------------------------------------------------------------

export function EquipmentForm({ jobs, today }: { jobs: JobOption[]; today: string }) {
  const t = expensesWords[useLanguage()];
  const [state, action, pending] = useActionState(saveEquipment, null);
  const formRef = useResettingForm(state);
  const [per, setPer] = useState<EquipmentPeriod>("day");
  const [rate, setRate] = useState("");
  const [quantity, setQuantity] = useState("");

  const rateNum = Number(rate.replace(/[$,\s]/g, ""));
  const qtyNum = Number(quantity.replace(/[,\s]/g, ""));
  const preview =
    rateNum > 0
      ? per === "once"
        ? t.previewTotal(usd.format(rateNum))
        : qtyNum > 0
          ? t.previewTimes(
              usd.format(rateNum),
              String(qtyNum),
              qtyNum === 1 ? t.unitOne[per] : t.unitMany[per],
              usd.format(rateNum * qtyNum),
            )
          : t.previewOnHand(usd.format(rateNum), t.unitOne[per])
      : null;

  return (
    <form
      ref={formRef}
      action={action}
      onReset={() => {
        setPer("day");
        setRate("");
        setQuantity("");
      }}
      className="grid gap-4 sm:grid-cols-2"
    >
      <div className="sm:col-span-2">
        <Field label={t.equipment}>
          <input name="name" required maxLength={80} className={inputClass} placeholder={t.equipmentPlaceholder} />
        </Field>
      </div>
      <Field label={t.cost}>
        <MoneyInput name="rate" value={rate} onChange={setRate} placeholder="350" />
      </Field>
      <Field label={t.howCharged}>
        <select
          name="per"
          value={per}
          onChange={(e) => setPer(e.target.value as EquipmentPeriod)}
          className={inputClass}
        >
          {EQUIPMENT_PERIODS.map((p) => (
            <option key={p} value={p}>
              {t.equipmentPeriod[p]}
            </option>
          ))}
        </select>
      </Field>
      {per !== "once" && (
        <div>
          <Field label={t.howMany[per]} hint={per === "hour" ? undefined : t.optional}>
            <input
              name="quantity"
              inputMode="decimal"
              required={per === "hour"}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              aria-describedby={per === "hour" ? undefined : "quantity-help"}
              className={inputClass}
            />
          </Field>
          {per !== "hour" && (
            <p id="quantity-help" className="mt-1 text-sm text-slate-600">
              {t.quantityHelp[per]}
            </p>
          )}
        </div>
      )}
      <Field label={per === "once" ? t.date : t.startDate}>
        <input name="start" type="date" required defaultValue={today} className={inputClass} />
      </Field>
      <div className="sm:col-span-2">
        <JobSelect jobs={jobs} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-4 sm:col-span-2">
        <Submit pending={pending}>{t.addEquipment}</Submit>
        {preview && (
          <span className="text-[15px] font-semibold text-slate-700 tabular-nums" aria-live="polite">
            {preview}
          </span>
        )}
        <Message state={state} />
      </div>
    </form>
  );
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** A dollar field with a "$" in front, so it's clear what to type. */
function MoneyInput({
  name,
  placeholder,
  value,
  onChange,
}: {
  name: string;
  placeholder: string;
  value?: string;
  onChange?: (v: string) => void;
}) {
  return (
    <span className="relative block">
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500">
        $
      </span>
      <input
        name={name}
        inputMode="decimal"
        required
        placeholder={placeholder}
        className={`${inputClass} pl-7 tabular-nums`}
        {...(onChange ? { value, onChange: (e: ChangeEvent<HTMLInputElement>) => onChange(e.target.value) } : {})}
      />
    </span>
  );
}

// ---- other expenses ----------------------------------------------------------------

export function ExpenseForm({ jobs, today }: { jobs: JobOption[]; today: string }) {
  const t = expensesWords[useLanguage()];
  const [state, action, pending] = useActionState(saveExpense, null);
  const formRef = useResettingForm(state);

  return (
    <form ref={formRef} action={action} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <Field label={t.whatCost}>
          <input
            name="description"
            required
            maxLength={120}
            className={inputClass}
            placeholder={t.expensePlaceholder}
          />
        </Field>
      </div>
      <Field label={t.howMuch}>
        <MoneyInput name="amount" placeholder="125.40" />
      </Field>
      <Field label={t.date}>
        <input name="date" type="date" required defaultValue={today} max={today} className={inputClass} />
      </Field>
      <div className="sm:col-span-2">
        <JobSelect jobs={jobs} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-4 sm:col-span-2">
        <Submit pending={pending}>{t.addExpense}</Submit>
        <Message state={state} />
      </div>
    </form>
  );
}

export function RemoveEntryButton({ kind, id, label }: { kind: "equipment" | "expenses"; id: string; label: string }) {
  const t = expensesWords[useLanguage()];
  const [state, action, pending] = useActionState(removeEntry, null);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(t.confirmRemoveEntry(label))) e.preventDefault();
      }}
      className="flex items-center gap-2"
    >
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <button
        type="submit"
        disabled={pending}
        className="btn-danger-quiet"
      >
        {pending ? t.removing : t.remove}
      </button>
      {state && !state.ok && <Message state={state} />}
    </form>
  );
}

// ---- overhead ----------------------------------------------------------------------

function OverheadFields({ item }: { item?: OverheadItem }) {
  const t = expensesWords[useLanguage()];
  return (
    <>
      <div className="sm:col-span-2">
        <Field label={t.cost}>
          <input name="name" required maxLength={80} defaultValue={item?.name} className={inputClass} />
        </Field>
      </div>
      <Field label={t.amount}>
        <input name="amount" inputMode="decimal" required defaultValue={item?.amount} className={inputClass} />
      </Field>
      <Field label={t.paid}>
        <select name="per" defaultValue={item?.per ?? "month"} className={inputClass}>
          <option value="week">{t.everyWeek}</option>
          <option value="month">{t.everyMonth}</option>
          <option value="year">{t.everyYear}</option>
        </select>
      </Field>
      <Field label={t.started} hint={t.optional}>
        <input name="from" type="date" defaultValue={item?.from ?? ""} className={inputClass} />
      </Field>
      <Field label={t.endedField} hint={t.optional}>
        <input name="to" type="date" defaultValue={item?.to ?? ""} className={inputClass} />
      </Field>
      <p className="text-sm text-slate-500 sm:col-span-2">
        {t.overheadChangeNote}
      </p>
    </>
  );
}

export function AddOverheadForm() {
  const t = expensesWords[useLanguage()];
  const [state, action, pending] = useActionState(saveOverhead, null);
  const saved = useSaved(state);
  const formRef = useResettingForm(state);
  return (
    <div className="flex flex-col items-start gap-2 has-[form]:w-full">
      <Disclosure label={t.addOverhead} title={t.addOverhead} done={saved}>
        <form ref={formRef} action={action} className="grid gap-3 sm:grid-cols-2">
          <OverheadFields />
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

export function EditOverheadForm({ item }: { item: OverheadItem }) {
  const t = expensesWords[useLanguage()];
  const [state, action, pending] = useActionState(saveOverhead, null);
  const [removeState, removeAction, removing] = useActionState(removeOverhead, null);
  const saved = useSaved(state);
  return (
    <div className="flex flex-col items-end gap-2 has-[form]:w-full has-[form]:items-start">
      <Disclosure label={t.edit} title={t.editItem(item.name)} done={saved}>
        <form action={action} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="id" value={item.id} />
          <OverheadFields item={item} />
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Submit pending={pending}>{t.save}</Submit>
            <button
              type="submit"
              formAction={removeAction}
              disabled={removing}
              onClick={(e) => {
                if (!confirm(t.confirmRemoveOverhead(item.name))) e.preventDefault();
              }}
              className="btn-danger-quiet"
            >
              {removing ? t.removing : t.remove}
            </button>
            <Message state={state?.ok ? null : state} />
            <Message state={removeState?.ok ? null : removeState} />
          </div>
        </form>
      </Disclosure>
      {saved && <Message state={state} />}
    </div>
  );
}
