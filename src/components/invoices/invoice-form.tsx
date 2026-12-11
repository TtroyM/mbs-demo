"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveInvoice } from "@/app/(app)/invoices/actions";
import { Field, inputClass, Message, Submit } from "@/components/labor/forms";
import type { Company, Invoice } from "@/lib/types";
import { useLanguage } from "@/lib/i18n/client";
import { invoiceWords } from "@/lib/i18n/words/invoices";

export interface InvoiceJobOption {
  id: string;
  name: string;
  client?: string;
  address?: string;
  company?: Company;
  /** Contract budget. */
  budget: number;
  /** Already billed on other invoices for this job (not counting void ones). */
  billed: number;
  complete: boolean;
}

interface Line {
  key: number;
  description: string;
  quantity: string;
  price: string;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const toNumber = (v: string, blank = 0) => {
  const n = Number(v.replace(/[$,\s]/g, ""));
  return v.trim() === "" ? blank : Number.isFinite(n) ? n : 0;
};

export function InvoiceForm({
  invoice,
  jobs,
  defaultNumber,
  today,
  defaultDue,
}: {
  invoice?: Invoice;
  jobs: InvoiceJobOption[];
  defaultNumber: string;
  today: string;
  /** Today + 30 days, for new invoices. */
  defaultDue: string;
}) {
  const t = invoiceWords[useLanguage()];
  const [state, action, pending] = useActionState(saveInvoice, null);
  const [jobId, setJobId] = useState(invoice?.jobId ?? "");
  const [billTo, setBillTo] = useState(invoice?.billTo ?? "");
  const [address, setAddress] = useState(invoice?.billToAddress ?? "");
  const [company, setCompany] = useState<Company>(invoice?.company ?? "main");
  let nextKey = 0;
  const [lines, setLines] = useState<Line[]>(() =>
    invoice
      ? invoice.lineItems.map((li) => ({
          key: nextKey++,
          description: li.description,
          quantity: String(li.quantity),
          price: li.unitPrice ? String(li.unitPrice) : "",
        }))
      : [{ key: nextKey++, description: "", quantity: "1", price: "" }],
  );

  const job = jobs.find((j) => j.id === jobId);
  const total = lines.reduce((s, l) => s + toNumber(l.quantity, 1) * toNumber(l.price), 0);

  const pickJob = (id: string) => {
    setJobId(id);
    const j = jobs.find((x) => x.id === id);
    if (!j) return;
    // Fill in from the job, without overwriting anything already typed.
    if (!billTo.trim() && j.client) setBillTo(j.client);
    if (!address.trim() && j.address) setAddress(j.address);
    if (j.company) setCompany(j.company);
  };

  const setLine = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  return (
    <form action={action} className="grid gap-6">
      {invoice?.id && <input type="hidden" name="id" value={invoice.id} />}

      <fieldset className="grid gap-4 rounded-xl border border-slate-200 bg-white shadow-sm p-4 sm:grid-cols-2 sm:p-5">
        <legend className="px-1 font-display text-xl font-semibold text-brand-green-dark">{t.details}</legend>
        <Field label={t.job}>
          <select name="jobId" value={jobId} onChange={(e) => pickJob(e.target.value)} className={inputClass}>
            <option value="">{t.notTiedToJob}</option>
            <optgroup label={t.ongoing}>
              {jobs
                .filter((j) => !j.complete)
                .map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name}
                  </option>
                ))}
            </optgroup>
            <optgroup label={t.complete}>
              {jobs
                .filter((j) => j.complete)
                .map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name}
                  </option>
                ))}
            </optgroup>
          </select>
        </Field>
        <Field label={t.invoiceNumber}>
          <input name="number" required maxLength={30} defaultValue={invoice?.number ?? defaultNumber} className={inputClass} />
        </Field>
        {job && (
          <p className="rounded-md bg-brand-green/5 px-3 py-2 text-[15px] text-slate-700 sm:col-span-2">
            {t.billedSoFarOn(job.name)} <strong className="tabular-nums">{usd.format(job.billed)}</strong> {t.ofThe}{" "}
            <span className="tabular-nums">{usd.format(job.budget)}</span>
            {t.contract && ` ${t.contract}`}
            {job.budget > 0 && (
              <>
                , <strong className="tabular-nums">{usd.format(Math.max(0, job.budget - job.billed))}</strong> {t.leftToBill}
              </>
            )}
            .
          </p>
        )}
        <Field label={t.billTo}>
          <input
            name="billTo"
            required
            maxLength={120}
            value={billTo}
            onChange={(e) => setBillTo(e.target.value)}
            placeholder={t.clientName}
            className={inputClass}
          />
        </Field>
        <Field label={t.billingCompany}>
          <select
            name="company"
            value={company}
            onChange={(e) => setCompany(e.target.value as Company)}
            className={inputClass}
          >
            <option value="main">{t.mainCompany}</option>
            <option value="subsidiary">{t.subsidiary}</option>
          </select>
        </Field>
        <div className="sm:col-span-2">
          <Field label={t.billingAddress} hint={t.optional}>
            <input
              name="billToAddress"
              maxLength={200}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        <Field label={t.invoiceDate}>
          <input name="issueDate" type="date" required defaultValue={invoice?.issueDate ?? today} className={inputClass} />
        </Field>
        <Field label={t.dueDate}>
          <input name="dueDate" type="date" required defaultValue={invoice?.dueDate ?? defaultDue} className={inputClass} />
        </Field>
      </fieldset>

      <fieldset className="rounded-xl border border-slate-200 bg-white shadow-sm p-4 sm:p-5">
        <legend className="px-1 font-display text-xl font-semibold text-brand-green-dark">{t.whatYoureBillingFor}</legend>
        <ul className="divide-y divide-slate-100">
          {lines.map((l, i) => {
            const amount = toNumber(l.quantity, 1) * toNumber(l.price);
            return (
              <li key={l.key} className="grid grid-cols-2 gap-3 py-3 first:pt-0 sm:grid-cols-[minmax(0,1fr)_6rem_9rem_8rem_auto] sm:items-end">
                <div className="col-span-2 sm:col-span-1">
                  <Field label={t.line(i + 1)}>
                    <input
                      name="liDescription"
                      maxLength={200}
                      value={l.description}
                      onChange={(e) => setLine(l.key, { description: e.target.value })}
                      placeholder={t.lineExample}
                      className={inputClass}
                    />
                  </Field>
                </div>
                <Field label={t.qty}>
                  <input
                    name="liQuantity"
                    inputMode="decimal"
                    value={l.quantity}
                    onChange={(e) => setLine(l.key, { quantity: e.target.value })}
                    className={`${inputClass} text-right tabular-nums`}
                  />
                </Field>
                <Field label={t.priceEach}>
                  <span className="relative block">
                    <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500">
                      $
                    </span>
                    <input
                      name="liPrice"
                      inputMode="decimal"
                      value={l.price}
                      onChange={(e) => setLine(l.key, { price: e.target.value })}
                      className={`${inputClass} pl-7 text-right tabular-nums`}
                    />
                  </span>
                </Field>
                <div className="flex min-h-11 items-center justify-between gap-2 sm:block sm:text-right">
                  <span className="text-sm text-slate-600 sm:hidden">{t.amount}</span>
                  <span className="font-semibold tabular-nums">{usd.format(amount)}</span>
                </div>
                <div className="flex justify-end">
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                      className="btn-danger-quiet"
                      aria-label={t.removeLine(i + 1)}
                    >
                      {t.remove}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t-2 border-brand-green-dark/20 pt-3">
          <button
            type="button"
            onClick={() =>
              setLines((ls) => [...ls, { key: Math.max(0, ...ls.map((x) => x.key)) + 1, description: "", quantity: "1", price: "" }])
            }
            className="btn-secondary"
            disabled={lines.length >= 50}
          >
            {t.addLine}
          </button>
          <div className="text-right">
            <span className="text-sm text-slate-600">{t.total} </span>
            <span className="font-display text-3xl font-semibold text-brand-green-dark tabular-nums">{usd.format(total)}</span>
          </div>
        </div>
      </fieldset>

      <fieldset className="rounded-xl border border-slate-200 bg-white shadow-sm p-4 sm:p-5">
        <legend className="px-1 font-display text-xl font-semibold text-brand-green-dark">{t.notes}</legend>
        <Field label={t.notesLabel} hint={t.optional}>
          <textarea
            name="notes"
            rows={3}
            maxLength={1000}
            defaultValue={invoice?.notes ?? ""}
            placeholder={t.notesPlaceholder}
            className={inputClass}
          />
        </Field>
      </fieldset>

      <div className="sticky bottom-[var(--tabbar)] z-10 -mx-1 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-brand-ground/95 px-1 pt-3 pb-3 lg:pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        <Submit pending={pending}>{invoice?.id ? t.saveInvoice : t.createInvoice}</Submit>
        <Link href={invoice?.id ? `/invoices/${invoice.id}` : "/invoices"} className="btn-quiet">
          {t.cancel}
        </Link>
        <Message state={state} />
      </div>
    </form>
  );
}
