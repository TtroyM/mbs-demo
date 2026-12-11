"use client";

import { useState, useTransition } from "react";
import { cancelTimeOff, reviewTimeOff, type ActionResult } from "@/app/(app)/calendar/actions";
import { useLanguage } from "@/lib/i18n/client";
import { calendarWords } from "@/lib/i18n/words/calendar";

export function ReviewButtons({ requestId }: { requestId: string }) {
  const t = calendarWords[useLanguage()];
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);

  const decide = (decision: "approved" | "denied") =>
    startTransition(async () => setResult(await reviewTimeOff(requestId, decision)));

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => decide("approved")}
          className="btn-primary"
        >
          {t.approve}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => decide("denied")}
          className="btn-secondary"
        >
          {t.deny}
        </button>
      </div>
      {result && !result.ok && <p className="text-xs text-red-700">{result.error}</p>}
    </div>
  );
}

export function CancelButton({ requestId }: { requestId: string }) {
  const t = calendarWords[useLanguage()];
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await cancelTimeOff(requestId);
            setError(result.ok ? null : result.error);
          })
        }
        className="btn-danger-quiet"
      >
        {pending ? t.cancelling : t.cancel}
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
