"use client";

import { useState } from "react";

export interface DonutSlice {
  key: string;
  label: string;
  amount: number;
  /** A CSS color, from the --color-year-* tokens in globals.css. */
  color: string;
}

const money = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).replace("-", "−");
const pct = (n: number) => `${Math.round(n * 100)}%`;

// Geometry, in viewBox units. The ring is drawn as one stroked circle per slice.
const SIZE = 120;
const R = 46;
const STROKE = 18;
const C = 2 * Math.PI * R;
/** Surface gap between slices: about 2px at the size it's drawn. */
const GAP = 1.2;

/**
 * Where the year's money went, as a donut with a legend. The center shows the
 * headline (profit or loss) until a slice or legend row is hovered or focused,
 * then that slice's amount and share.
 */
export function YearDonut({
  slices,
  whole,
  headline,
  label,
}: {
  slices: DonutSlice[];
  /** What the slices are shares of: contract value, or total cost in a losing year. */
  whole: number;
  headline: { label: string; value: string; note: string; loss: boolean };
  /** Spoken description of the whole chart. */
  label: string;
}) {
  const [active, setActive] = useState<string | null>(null);
  const shown = slices.find((s) => s.key === active);

  let start = 0;
  const arcs = slices.map((s) => {
    const len = whole > 0 ? (s.amount / whole) * C : 0;
    const arc = { ...s, start, len };
    start += len;
    return arc;
  });

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative h-44 w-44 shrink-0">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full -rotate-90" role="img" aria-label={label}>
          {arcs.map((a) => (
            <circle
              key={a.key}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              fill="none"
              stroke={a.color}
              strokeWidth={STROKE}
              strokeDasharray={`${Math.max(a.len - (arcs.length > 1 ? GAP : 0), 0.5)} ${C}`}
              strokeDashoffset={-a.start}
              className="cursor-pointer transition-opacity"
              style={{ opacity: active && active !== a.key ? 0.3 : 1 }}
              onMouseEnter={() => setActive(a.key)}
              onMouseLeave={() => setActive(null)}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
          {shown ? (
            <>
              <span className="text-xs font-medium text-slate-600">{shown.label}</span>
              <span className="font-display text-2xl leading-tight font-semibold text-slate-900 tabular-nums">
                {money(shown.amount)}
              </span>
              <span className="text-xs text-slate-500 tabular-nums">{pct(whole > 0 ? shown.amount / whole : 0)}</span>
            </>
          ) : (
            <>
              <span className={`text-xs font-medium ${headline.loss ? "text-red-700" : "text-slate-600"}`}>
                {headline.label}
              </span>
              <span
                className={`font-display text-2xl leading-tight font-semibold tabular-nums ${
                  headline.loss ? "text-red-700" : "text-brand-green-dark"
                }`}
              >
                {headline.value}
              </span>
              <span className="text-xs leading-tight text-slate-500">{headline.note}</span>
            </>
          )}
        </div>
      </div>

      <dl className="grid w-full gap-1 text-[15px]">
        {slices.map((s) => (
          <div
            key={s.key}
            tabIndex={0}
            onMouseEnter={() => setActive(s.key)}
            onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(s.key)}
            onBlur={() => setActive(null)}
            className={`flex items-center justify-between gap-3 rounded-md px-2 py-1 outline-none focus-visible:ring-2 focus-visible:ring-brand-green ${
              active === s.key ? "bg-slate-100" : ""
            }`}
          >
            <dt className="flex items-center gap-2 text-slate-700">
              <span aria-hidden className="h-3 w-3 shrink-0 rounded-sm" style={{ background: s.color }} />
              {s.label}
            </dt>
            <dd className="text-slate-900 tabular-nums">
              {money(s.amount)}
              <span className="ml-2 inline-block w-10 text-right text-sm text-slate-500">
                {pct(whole > 0 ? s.amount / whole : 0)}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
