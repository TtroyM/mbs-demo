import { formatHoursValue } from "@/lib/labor/calc";
import type { Language } from "@/lib/i18n";
import { laborWords } from "@/lib/i18n/words/labor";

/**
 * Crew hours against the job's estimate: the foreman's scorecard measure
 * ("crew hours within 10% of the estimate"). Hours only, never dollars, so
 * every role that sees Labor can see it.
 *   green: at or under the estimate
 *   yellow: up to 10% over (still passes)
 *   red: more than 10% over
 */
export const HOURS_TOLERANCE = 0.1;

export function HoursBar({ hours, estimate, lang }: { hours: number; estimate: number; lang: Language }) {
  const t = laborWords[lang];
  const used = hours / estimate;
  const tone = used > 1 + HOURS_TOLERANCE ? "over" : used > 1 ? "close" : "ok";
  const diff = Math.round(Math.abs(estimate - hours) * 10) / 10;

  return (
    <div>
      <div
        className="h-3 overflow-hidden rounded-full bg-slate-200"
        role="img"
        aria-label={t.hoursAria(Math.round(used * 100))}
      >
        <div
          className={`h-full rounded-full ${
            tone === "over" ? "bg-red-600" : tone === "close" ? "bg-brand-yellow" : "bg-brand-green"
          }`}
          style={{ width: `${Math.max(Math.min(used, 1) * 100, hours > 0 ? 2 : 0)}%` }}
        />
      </div>
      <div className="mt-1.5 flex flex-wrap justify-between gap-x-4 text-sm tabular-nums">
        <span className="text-slate-600">
          {t.hoursOfEstimate(formatHoursValue(Math.round(hours * 10) / 10), formatHoursValue(estimate))}
        </span>
        <span
          className={`font-semibold ${
            tone === "over" ? "text-red-700" : tone === "close" ? "text-brand-brown" : "text-brand-green-dark"
          }`}
        >
          {hours <= estimate
            ? t.hrsLeft(formatHoursValue(diff))
            : t.hrsOver(formatHoursValue(diff), tone === "close")}
        </span>
      </div>
    </div>
  );
}
