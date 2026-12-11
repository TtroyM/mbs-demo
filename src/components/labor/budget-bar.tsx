import { formatCurrency } from "@/lib/format";
import type { Language } from "@/lib/i18n";
import { laborWords } from "@/lib/i18n/words/labor";

/**
 * How much of a job's contract budget its costs have used: labor, overhead
 * share, equipment and other expenses. The empty track is what's left. Green
 * while there's healthy room, yellow when margin gets thin, red once costs
 * pass the budget.
 */
export const THIN_MARGIN = 0.25;

export function budgetTone(margin: number, budget: number) {
  if (budget > 0 && margin < 0) return "over" as const;
  if (budget > 0 && margin < THIN_MARGIN) return "thin" as const;
  return "healthy" as const;
}

export function BudgetBar({
  budget,
  cost,
  margin,
  lang,
}: {
  budget: number;
  cost: number;
  margin: number;
  lang: Language;
}) {
  const t = laborWords[lang];
  const tone = budgetTone(margin, budget);
  const used = budget > 0 ? Math.min(1, cost / budget) : 0;
  const remaining = budget - cost;

  return (
    <div>
      <div
        className="h-3 overflow-hidden rounded-full bg-slate-200"
        role="img"
        aria-label={t.budgetAria(Math.round(used * 100))}
      >
        <div
          className={`h-full rounded-full ${
            tone === "over" ? "bg-red-600" : tone === "thin" ? "bg-brand-yellow" : "bg-brand-green"
          }`}
          style={{ width: `${Math.max(used * 100, cost > 0 ? 2 : 0)}%` }}
        />
      </div>
      <div className="mt-1.5 flex flex-wrap justify-between gap-x-4 text-sm tabular-nums">
        <span className="text-slate-600">
          {t.costsOf(formatCurrency(cost), formatCurrency(budget))}
        </span>
        <span
          className={`font-semibold ${
            tone === "over" ? "text-red-700" : tone === "thin" ? "text-brand-brown" : "text-brand-green-dark"
          }`}
        >
          {remaining < 0 ? t.overBudgetBy(formatCurrency(-remaining)) : t.left(formatCurrency(remaining))}
          {budget > 0 && ` (${(margin * 100).toFixed(1)}%)`}
        </span>
      </div>
    </div>
  );
}
