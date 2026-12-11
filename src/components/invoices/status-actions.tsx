"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { changeInvoiceStatus, deleteInvoice } from "@/app/(app)/invoices/actions";
import { Field, inputClass, Message } from "@/components/labor/forms";
import type { InvoiceState } from "@/lib/types";
import { useLanguage } from "@/lib/i18n/client";
import { invoiceWords } from "@/lib/i18n/words/invoices";

/** The next steps for an invoice, by where it is: draft → sent → paid, or void. */
export function InvoiceActions({
  id,
  number,
  status,
  today,
  canEdit,
}: {
  id: string;
  number: string;
  status: InvoiceState;
  today: string;
  canEdit: boolean;
}) {
  const t = invoiceWords[useLanguage()];
  const [state, action, pending] = useActionState(changeInvoiceStatus, null);
  const [deleteState, deleteAction, deleting] = useActionState(deleteInvoice, null);
  const [paying, setPaying] = useState(false);

  const print = (
    <button type="button" onClick={() => window.print()} className="btn-secondary">
      {t.printOrPdf}
    </button>
  );
  if (!canEdit) return <div className="flex flex-wrap gap-2 print:hidden">{print}</div>;

  // Each status change is its own small form with the status in a hidden field,
  // so it never depends on which button the browser reports as the submitter.
  const set = (to: InvoiceState, label: string, style = "btn-secondary", confirmText?: string) => (
    <form
      action={action}
      onSubmit={(e) => {
        if (confirmText && !confirm(confirmText)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={to} />
      <button type="submit" disabled={pending} className={style}>
        {label}
      </button>
    </form>
  );

  return (
    <div className="grid gap-3 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        {status === "draft" && (
          <>
            {set("sent", t.markAsSent, "btn-primary")}
            <Link href={`/invoices/${id}/edit`} className="btn-secondary">
              {t.edit}
            </Link>
          </>
        )}
        {status === "sent" && (
          <>
            <button type="button" onClick={() => setPaying(true)} className="btn-primary" disabled={paying}>
              {t.markAsPaid}
            </button>
            <Link href={`/invoices/${id}/edit`} className="btn-secondary">
              {t.edit}
            </Link>
            {set("draft", t.backToDraft, "btn-quiet")}
          </>
        )}
        {status === "paid" && set("sent", t.undoPaid, "btn-quiet", t.confirmUnpaid(number))}
        {status === "void" && set("draft", t.restoreAsDraft, "btn-secondary")}
        {print}
        {(status === "sent" || status === "paid") &&
          set("void", t.voidButton, "btn-danger-quiet", t.confirmVoid(number))}
      </div>

      {paying && status === "sent" && (
        <form action={action} className="flex flex-wrap items-end gap-3 rounded-lg border-2 border-brand-green/30 bg-white p-4">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="status" value="paid" />
          <div className="w-48">
            <Field label={t.paymentCameInOn}>
              <input name="paidDate" type="date" required defaultValue={today} max={today} className={inputClass} />
            </Field>
          </div>
          <button type="submit" disabled={pending} className="btn-primary">
            {pending ? t.saving : t.savePayment}
          </button>
          <button type="button" onClick={() => setPaying(false)} className="btn-quiet">
            {t.cancel}
          </button>
        </form>
      )}

      {status === "draft" && (
        <form
          action={deleteAction}
          onSubmit={(e) => {
            if (!confirm(t.confirmDelete(number))) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={id} />
          <button type="submit" disabled={deleting} className="btn-danger-quiet -ml-2">
            {deleting ? t.deleting : t.deleteDraft}
          </button>
          <Message state={deleteState} />
        </form>
      )}
      <Message state={state} />
    </div>
  );
}
