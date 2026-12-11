"use client";

import { useLanguage } from "@/lib/i18n/client";
import { commonWords } from "@/lib/i18n/words/common";

export function AccessDenied() {
  const t = commonWords[useLanguage()];
  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm p-8 text-center">
      <h1 className="text-lg font-semibold">{t.noAccessTitle}</h1>
      <p className="mt-1 text-sm text-slate-500">{t.noAccessBody}</p>
    </div>
  );
}
