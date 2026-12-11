"use client";

import type { ReactNode } from "react";
import type { InvoiceStatus } from "@/lib/types";
import { useLanguage } from "@/lib/i18n/client";
import { commonWords } from "@/lib/i18n/words/common";
import type { IconName } from "@/components/ui/icons";
import { Pill, type Tone } from "@/components/ui/pill";

export function Badge({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
      {children}
    </span>
  );
}

const INVOICE_ICON: Record<InvoiceStatus, IconName | undefined> = {
  draft: undefined,
  sent: "clock",
  overdue: "alert",
  paid: "check",
  void: "minus",
};

const INVOICE_TONE: Record<InvoiceStatus, Tone> = {
  draft: "muted",
  sent: "upcoming",
  overdue: "problem",
  paid: "done",
  void: "muted",
};

/** Invoice status pill. The word always says the status; color backs it up. */
export function StatusBadge({ status }: { status: InvoiceStatus }) {
  const label = commonWords[useLanguage()].invoiceStatus[status];
  return (
    <Pill tone={INVOICE_TONE[status]} icon={INVOICE_ICON[status]}>
      {label}
    </Pill>
  );
}
