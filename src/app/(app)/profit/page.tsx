import Link from "next/link";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCostData } from "@/lib/data/expenses";
import { getLaborData } from "@/lib/data/labor";
import { formatDateRange, todayIso } from "@/lib/dates";
import { formatHoursValue, summarize } from "@/lib/labor/calc";
import { profitYears, totals, type CompletedJob, type ProfitYear as Year, type Totals } from "@/lib/labor/profit";
import { formatDate } from "@/lib/format";
import type { Language } from "@/lib/i18n";
import { getLanguage } from "@/lib/i18n/server";
import { profitWords } from "@/lib/i18n/words/profit";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { sectionPhotos } from "@/lib/photos";
import { AccessDenied } from "@/components/ui/access-denied";

type Words = (typeof profitWords)["en"];

export async function generateMetadata() {
  return { title: profitWords[await getLanguage()].title };
}

// Where-the-money-went colors. Checked with the dataviz palette validator
// (lightness, chroma, color-blind separation); overtime's light gold is always labeled.
// Overhead, equipment, expenses and uncovered overhead were added later; every part is labeled in the legend.
const PARTS = [
  { key: "straightPay", color: "var(--color-cost-pay)" },
  { key: "overtimePremium", color: "var(--color-cost-overtime)" },
  { key: "burden", color: "var(--color-cost-burden)" },
  { key: "overhead", color: "var(--color-cost-overhead)" },
  { key: "equipment", color: "var(--color-cost-equipment)" },
  { key: "expenses", color: "var(--color-cost-expenses)" },
  { key: "uncovered", color: "var(--color-cost-uncovered)" },
] as const;
const PROFIT_COLOR = "var(--color-profit)";
const LOSS_COLOR = "var(--color-loss)";

const whole = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const cents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const money = (n: number) => whole.format(n).replace("-", "−");
const pct = (n: number) => `${(n * 100).toFixed(1).replace("-", "−")}%`;

export default async function ProfitPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const user = await getCurrentUser();
  if (!can(user, "profit:view")) return <AccessDenied />;
  const lang = await getLanguage();
  const t = profitWords[lang];

  const today = todayIso();
  const [data, costs] = await Promise.all([getLaborData(), getCostData()]);
  const summary = summarize(data, costs, today);
  const ongoing = summary.jobs.filter((j) => j.job.status === "ongoing");
  const years = profitYears(summary, data, today);

  const { year: yearParam } = await searchParams;
  const selected =
    years.find((y) => y.year === yearParam) ?? years.find((y) => y.jobs.length > 0) ?? years[0];
  const previous = years.find((y) => y.year === String(Number(selected.year) - 1) && y.jobs.length > 0);

  return (
    <>
      <PageHeader
        photo={sectionPhotos.profit}
        title={t.title}
        description={t.description}
      />

      <section aria-labelledby="years-heading" className="mb-10">
        <h2 id="years-heading" className="mb-3 font-display text-2xl font-semibold text-brand-green-dark">
          {t.byYear}
        </h2>
        <YearLedger years={years} selected={selected.year} t={t} />
      </section>

      <section id="year" aria-labelledby="year-heading" className="scroll-mt-6">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="year-heading" className="font-display text-4xl leading-none font-semibold text-slate-900">
            {selected.year}
          </h2>
          <p className="text-[15px] text-slate-600">
            {selected.jobs.length === 0
              ? t.noJobsThisYear
              : t.completedJobs(selected.jobs.length)}
          </p>
        </div>

        {selected.jobs.length === 0 ? (
          <EmptyState
            icon="profit"
            body={
              <>
                {t.emptyYear}
                {selected.uncovered > 0 && t.emptyYearUncovered(money(selected.uncovered))}
              </>
            }
          />
        ) : (
          <>
            <dl className="mb-6 grid grid-cols-2 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:grid-cols-4">
              <Figure label={t.contractValue} value={money(selected.contract)} className="border-r border-b lg:border-b-0" />
              <Figure label={t.totalCosts} value={money(selected.cost)} className="border-b lg:border-r lg:border-b-0" />
              <Figure
                label={selected.profit < 0 ? t.loss : t.profit}
                value={money(selected.profit)}
                tone={selected.profit < 0 ? "loss" : "profit"}
                className="border-r"
              />
              <Figure label={t.margin} value={pct(selected.margin)} tone={selected.profit < 0 ? "loss" : undefined} />
            </dl>

            <div className="mb-10 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div className="rounded-xl border border-slate-200 bg-white shadow-sm p-4 sm:p-5">
                <h3 className="mb-1 font-display text-xl font-semibold text-brand-green-dark">
                  {t.whereMoneyWent}
                </h3>
                <p className="mb-4 text-sm text-slate-600">
                  {selected.profit >= 0
                    ? t.whereProfit
                    : t.whereLoss}
                </p>
                <MoneySplit totals={selected} t={t} />
              </div>

              <div className="rounded-xl border border-slate-200 bg-white shadow-sm p-4 sm:p-5">
                <h3 className="mb-3 font-display text-xl font-semibold text-brand-green-dark">
                  {selected.profit < 0 ? t.whyLost : t.whyMade}
                </h3>
                <ul className="space-y-3 text-[15px] leading-snug text-slate-700">
                  {reasons(selected, previous, t).map((r, i) => (
                    <li key={i} className="flex gap-2.5">
                      <span
                        aria-hidden
                        className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ background: r.tone === "bad" ? LOSS_COLOR : r.tone === "good" ? PROFIT_COLOR : "var(--color-slate-400)" }}
                      />
                      <span>{r.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <h3 className="mb-1 font-display text-2xl font-semibold text-brand-green-dark">{t.profitByJob}</h3>
            <p className="mb-3 text-sm text-slate-600">{t.selectJob}</p>
            <JobBreakdown jobs={selected.jobs} t={t} lang={lang} />
          </>
        )}
      </section>

      {ongoing.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-1 font-display text-2xl font-semibold text-brand-green-dark">{t.stillGoing}</h2>
          <p className="mb-3 text-sm text-slate-600">
            {t.stillGoingIntro}
            {summary.pendingShared > 0 && t.pendingShared(money(summary.pendingShared))}
          </p>
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {ongoing.map((j) => (
              <li key={j.job.id}>
                <Link
                  href={`/labor/jobs/${j.job.id}`}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 hover:bg-brand-green/5"
                >
                  <span className="font-semibold text-slate-900">{j.job.name}</span>
                  <span className="text-sm text-slate-600 tabular-nums">
                    {t.costsOf(money(j.totalCost), money(j.job.budget))}{" "}
                    <span className={j.remaining < 0 ? "font-semibold text-red-700" : "font-semibold text-slate-800"}>
                      {j.remaining < 0 ? t.over(money(-j.remaining)) : t.left(money(j.remaining))}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

// ---- year ledger --------------------------------------------------------------

function YearLedger({ years, selected, t }: { years: Year[]; selected: string; t: Words }) {
  const max = Math.max(1, ...years.map((y) => Math.abs(y.profit)));
  const twoSided = years.some((y) => y.profit < 0);

  return (
    <ul className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      {years.map((y) => {
        const active = y.year === selected;
        const width = `${(Math.abs(y.profit) / max) * (twoSided ? 50 : 100)}%`;
        return (
          <li key={y.year} className="border-b border-slate-100 last:border-b-0">
            <Link
              href={`/profit?year=${y.year}#year`}
              aria-current={active ? "true" : undefined}
              className={`grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[4rem_minmax(0,1fr)_9rem_8rem] ${
                active ? "bg-brand-yellow/15 shadow-[inset_4px_0_0_var(--color-brand-yellow)]" : "hover:bg-slate-50"
              }`}
            >
              <span className="font-display text-2xl leading-none font-semibold text-slate-900">{y.year}</span>
              <span className="relative h-5" title={`${y.year}: ${money(y.profit)}`}>
                {twoSided && <span aria-hidden className="absolute inset-y-0 left-1/2 w-px bg-slate-300" />}
                {y.jobs.length > 0 && (
                  <span
                    aria-hidden
                    className="absolute inset-y-0.5"
                    style={{
                      width,
                      background: y.profit < 0 ? LOSS_COLOR : PROFIT_COLOR,
                      ...(twoSided
                        ? y.profit < 0
                          ? { right: "50%", borderRadius: "4px 0 0 4px" }
                          : { left: "50%", borderRadius: "0 4px 4px 0" }
                        : { left: 0, borderRadius: "0 4px 4px 0" }),
                    }}
                  />
                )}
                {y.jobs.length === 0 && <span className="text-sm text-slate-500">{t.noCompletedJobs}</span>}
              </span>
              <span className="col-start-2 text-sm tabular-nums sm:col-start-auto sm:text-right">
                <span className={`font-semibold ${y.profit < 0 ? "text-red-700" : "text-slate-900"}`}>
                  {y.profit < 0 ? t.lossAmount(money(-y.profit)) : t.profitAmount(money(y.profit))}
                </span>
                {y.jobs.length > 0 && <span className="ml-1 text-slate-500 sm:block sm:ml-0">{t.marginAmount(pct(y.margin))}</span>}
              </span>
              <span className="col-start-2 text-sm text-slate-500 sm:col-start-auto sm:text-right">
                {t.jobs(y.jobs.length)}
                <span className={`ml-1 font-semibold ${active ? "text-brand-green-dark" : "text-brand-green"}`}>
                  {active ? t.showing : t.details}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// ---- where the money went ---------------------------------------------------

function MoneySplit({ totals: t, t: w }: { totals: Totals; t: Words }) {
  const whole = t.profit >= 0 ? t.contract : t.cost;
  const parts = [
    ...PARTS.map((p) => ({ label: w.parts[p.key], color: p.color, amount: t[p.key] })),
    ...(t.profit > 0 ? [{ label: w.profit, color: PROFIT_COLOR, amount: t.profit }] : []),
  ].filter((p) => p.amount > 0);

  return (
    <>
      <div className="flex h-12 w-full gap-0.5" role="img" aria-label={parts.map((p) => `${p.label} ${money(p.amount)}`).join(", ")}>
        {parts.map((p, i) => {
          const share = whole > 0 ? p.amount / whole : 0;
          return (
            <div
              key={p.label}
              title={`${p.label}: ${money(p.amount)} (${pct(share)})`}
              className={`flex items-end px-1.5 pb-1 text-xs font-semibold text-white ${i === 0 ? "rounded-l-md" : ""} ${
                i === parts.length - 1 ? "rounded-r-md" : ""
              }`}
              style={{ width: `${share * 100}%`, background: p.color, minWidth: 4 }}
            >
              {share >= 0.12 && `${Math.round(share * 100)}%`}
            </div>
          );
        })}
      </div>
      <dl className="mt-4 grid gap-y-2 text-[15px]">
        {parts.map((p) => (
          <div key={p.label} className="flex items-center justify-between gap-3">
            <dt className="flex items-center gap-2 text-slate-700">
              <span aria-hidden className="h-3 w-3 rounded-sm" style={{ background: p.color }} />
              {p.label}
            </dt>
            <dd className="tabular-nums text-slate-900">
              {money(p.amount)}
              <span className="ml-2 inline-block w-14 text-right text-sm text-slate-500">
                {pct(whole > 0 ? p.amount / whole : 0)}
              </span>
            </dd>
          </div>
        ))}
        {t.profit < 0 && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-2">
            <dt className="font-semibold text-red-700">{w.overContractBy}</dt>
            <dd className="font-semibold text-red-700 tabular-nums">{money(-t.profit)}</dd>
          </div>
        )}
      </dl>
    </>
  );
}

// ---- reasons ----------------------------------------------------------------

type Reason = { text: string; tone: "good" | "bad" | "neutral" };

/** Plain-language reasons a year came out the way it did, biggest factors first. */
function reasons(y: Year, previous: Year | undefined, t: Words): Reason[] {
  const out: Reason[] = [];
  const share = (n: number) => (y.contract > 0 ? n / y.contract : 0);

  out.push({
    text:
      y.profit >= 0
        ? t.rCostsTook(pct(share(y.cost)), money(y.contract), pct(y.margin), pct(share(y.labor)))
        : t.rCostsCame(money(y.cost), money(y.contract), money(-y.profit)),
    tone: y.profit >= 0 ? "good" : "bad",
  });

  if (y.overhead > 0) {
    out.push({
      text: t.rOverhead(money(y.overhead), pct(share(y.overhead))),
      tone: "neutral",
    });
  }
  if (y.uncovered > 0) {
    out.push({
      text: t.rUncovered(money(y.uncovered)),
      tone: "bad",
    });
  }
  if (y.equipment + y.expenses > 0) {
    out.push({
      text: t.rEquipment(money(y.equipment), money(y.expenses)),
      tone: "neutral",
    });
  }

  const winners = y.jobs.filter((j) => j.remaining >= 0);
  const losers = y.jobs.filter((j) => j.remaining < 0);
  if (winners.length > 0 && y.jobs.length > 1) {
    const best = winners[0];
    out.push({
      text: t.rBest(best.job.name, money(best.remaining), pct(best.margin)),
      tone: "good",
    });
  }
  if (losers.length > 0) {
    out.push({
      text: t.rLostMoney(
        losers.length === 1 ? t.rOneLost(losers[0].job.name) : t.rManyLost(losers.length),
        losers.map((j) => t.rRanOver(j.job.name, money(-j.remaining), money(j.job.budget))).join("; "),
      ),
      tone: "bad",
    });
  }

  if (y.overtimePremium > 0) {
    const share = y.labor > 0 ? y.overtimePremium / y.labor : 0;
    out.push({
      text: t.rOvertime(money(y.overtimePremium), pct(share), formatHoursValue(Math.round(y.overtimeHours * 10) / 10)),
      tone: share >= 0.05 ? "bad" : "neutral",
    });
  } else {
    out.push({ text: t.rNoOvertime, tone: "good" });
  }

  const perHour = y.hours > 0 ? y.labor / y.hours : 0;
  if (previous && previous.hours > 0) {
    const before = previous.labor / previous.hours;
    const change = perHour - before;
    out.push({
      text:
        Math.abs(change) < 0.01
          ? t.rLaborSame(cents.format(perHour), previous.year)
          : change > 0
            ? t.rLaborUp(cents.format(perHour), cents.format(Math.abs(change)), previous.year)
            : t.rLaborDown(cents.format(perHour), cents.format(Math.abs(change)), previous.year),
      tone: change > 0.01 ? "bad" : change < -0.01 ? "good" : "neutral",
    });
    const diff = y.profit - previous.profit;
    out.push({
      text: (diff >= 0 ? t.rProfitUp : t.rProfitDown)(money(Math.abs(diff)), previous.year, money(previous.profit)),
      tone: diff >= 0 ? "good" : "bad",
    });
  } else {
    out.push({
      text: t.rLaborHours(cents.format(perHour), formatHoursValue(Math.round(y.hours * 10) / 10)),
      tone: "neutral",
    });
  }
  return out;
}

// ---- profit by job ----------------------------------------------------------

function JobBreakdown({ jobs, t: w, lang }: { jobs: CompletedJob[]; t: Words; lang: Language }) {
  const max = Math.max(1, ...jobs.map((j) => Math.abs(j.remaining)));
  const twoSided = jobs.some((j) => j.remaining < 0);

  return (
    <ul className="space-y-2">
      {jobs.map((j) => {
        const loss = j.remaining < 0;
        const t = totals([j]);
        return (
          <li key={j.job.id}>
            <details className="group rounded-xl border border-slate-200 bg-white shadow-sm open:border-brand-green/40">
              <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(10rem,14rem)_minmax(0,1fr)_9rem] [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2 font-semibold text-slate-900">
                  <span
                    aria-hidden
                    className="inline-block text-slate-500 transition-transform group-open:rotate-90 motion-reduce:transition-none"
                  >
                    ›
                  </span>
                  {j.job.name}
                </span>
                <span className="relative order-last col-span-2 h-4 sm:order-none sm:col-span-1" aria-hidden>
                  {twoSided && <span className="absolute inset-y-0 left-1/2 w-px bg-slate-300" />}
                  <span
                    className="absolute inset-y-0"
                    style={{
                      width: `${(Math.abs(j.remaining) / max) * (twoSided ? 50 : 100)}%`,
                      background: loss ? LOSS_COLOR : PROFIT_COLOR,
                      ...(twoSided
                        ? loss
                          ? { right: "50%", borderRadius: "4px 0 0 4px" }
                          : { left: "50%", borderRadius: "0 4px 4px 0" }
                        : { left: 0, borderRadius: "0 4px 4px 0" }),
                    }}
                  />
                </span>
                <span className="text-right text-sm tabular-nums">
                  <span className={`block font-semibold ${loss ? "text-red-700" : "text-slate-900"}`}>
                    {loss ? w.lossAmount(money(-j.remaining)) : w.profitAmount(money(j.remaining))}
                  </span>
                  <span className="text-slate-500">{w.marginAmount(pct(j.margin))}</span>
                </span>
              </summary>

              <div className="grid gap-6 border-t border-slate-100 px-4 py-4 lg:grid-cols-2">
                <div>
                  <MoneySplit totals={t} t={w} />
                </div>
                <div className="text-[15px]">
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <Small label={w.contractBudget} value={money(j.job.budget)} />
                    <Small label={w.totalCosts} value={money(j.totalCost)} />
                    <Small label={w.labor} value={money(j.laborCost)} />
                    <Small label={w.parts.overhead} value={money(j.overheadCost)} />
                    <Small label={w.parts.equipment} value={money(j.equipmentCost)} />
                    <Small label={w.parts.expenses} value={money(j.expenseCost)} />
                    <Small label={w.crewHours} value={formatHoursValue(j.totalHours)} />
                    <Small
                      label={w.overtimeHours}
                      value={j.overtimeHours > 0 ? formatHoursValue(Math.round(j.overtimeHours * 10) / 10) : w.none}
                    />
                    <Small label={w.peopleOnJob} value={String(j.lines.length)} />
                    <Small
                      label={w.costPerCrewHour}
                      value={j.totalHours > 0 ? cents.format(j.laborCost / j.totalHours) : w.notAvailable}
                    />
                  </dl>
                  <p className="mt-4 text-sm text-slate-600">
                    {j.first ? formatDateRange(j.first, j.finish, lang) : w.finished(formatDate(j.finish, lang))}.{" "}
                    {loss
                      ? w.costsCameTo(pct(j.totalCost / Math.max(1, j.job.budget)))
                      : w.costsUsed(pct(j.totalCost / Math.max(1, j.job.budget)))}
                  </p>
                  <Link
                    href={`/labor/jobs/${j.job.id}`}
                    className="btn-secondary mt-3"
                  >
                    {w.open(j.job.name)}
                  </Link>
                </div>
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

// ---- small pieces -------------------------------------------------------------

function Figure({
  label,
  value,
  tone,
  className = "",
}: {
  label: string;
  value: string;
  tone?: "profit" | "loss";
  className?: string;
}) {
  return (
    <div className={`border-slate-200 p-4 sm:p-5 ${className}`}>
      <dt className="text-sm font-medium text-slate-600">{label}</dt>
      <dd
        className={`mt-1 font-display text-3xl leading-none font-semibold tabular-nums sm:text-4xl ${
          tone === "loss" ? "text-red-700" : "text-brand-green-dark"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

function Small({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="font-semibold text-slate-900 tabular-nums">{value}</dd>
    </div>
  );
}
