import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getCareerLadder, getEmployeeById } from "@/lib/data";
import { formatCurrency } from "@/lib/format";
import type { CareerLevel, CareerStepKind } from "@/lib/types";
import { PageHeader } from "@/components/ui/page-header";
import { sectionPhotos } from "@/lib/photos";
import { AccessDenied } from "@/components/ui/access-denied";
import { getLanguage } from "@/lib/i18n/server";
import type { Language } from "@/lib/i18n";

export async function generateMetadata() {
  return { title: WORDS[await getLanguage()].title };
}

const KIND_CLASSES: Record<CareerStepKind, string> = {
  start: "bg-slate-100 text-slate-700",
  step: "bg-brand-green/10 text-brand-green-dark",
  promotion: "bg-brand-yellow text-brand-brown",
};

// Page wording in each language. The ladder itself comes from the data layer.
// Badge labels say what the step means, so the page needs no legend.
const WORDS = {
  en: {
    title: "Career Ladder",
    colTitle: "Title",
    colToGetHere: "To get here",
    colWhatYouCanDo: "What you can do",
    colRaise: "Raise",
    typical: "Typical",
    youAreHere: "You are here",
    startingWage: "Starting wage",
    setAtHire: "set at hire",
    perHour: "/hr",
    scorecard: "Qualifying job scorecard",
    kinds: { start: "First day", step: "Raise in tier", promotion: "Promotion to new tier" },
  },
  es: {
    title: "Plan de Carrera",
    colTitle: "Puesto",
    colToGetHere: "Cómo llegar aquí",
    colWhatYouCanDo: "Lo que puedes hacer",
    colRaise: "Aumento",
    typical: "Típico",
    youAreHere: "Aquí estás",
    startingWage: "Salario inicial",
    setAtHire: "se fija al contratar",
    perHour: "/hora",
    scorecard: "Tarjeta de evaluación de trabajos",
    kinds: { start: "Primer día", step: "Aumento en tu categoría", promotion: "Ascenso a nueva categoría" },
  },
};

type Words = (typeof WORDS)[Language];

export default async function CareerLadderPage() {
  const user = await getCurrentUser();
  if (!can(user, "career_ladder:view")) return <AccessDenied />;

  // Follows the app language (picked at sign-in or from the header / menu).
  const language: Language = await getLanguage();
  const t = WORDS[language];

  const [ladder, employee] = await Promise.all([
    getCareerLadder(language),
    user.employeeId ? getEmployeeById(user.employeeId) : Promise.resolve(null),
  ]);
  const myLevelId = employee?.careerLevelId ?? null;

  return (
    <div lang={language}>
      <PageHeader photo={sectionPhotos.careerLadder} title={t.title} />

      {ladder.tiers.map((tier) => {
        const levels = ladder.levels.filter((l) => l.tier === tier.id);
        return (
          <section key={tier.id} className="mb-8">
            <div className="mb-3 flex flex-wrap items-baseline gap-x-3 border-b-4 border-brand-green-dark pb-2">
              <h2 className="font-display text-3xl font-semibold text-brand-green-dark">{tier.name}</h2>
              <p className="text-[15px] text-slate-600">{tier.summary}</p>
            </div>

            {tier.callout && (
              <div className="mb-3 max-w-4xl border-l-4 border-brand-yellow bg-white px-4 py-3 text-[15px] text-slate-700">
                <strong className="text-brand-green-dark">{tier.callout.heading}</strong> {tier.callout.body}
              </div>
            )}

            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="hidden grid-cols-[2.5rem_13rem_1fr_1.4fr_7rem] gap-4 border-b border-slate-200 bg-brand-green-dark/5 px-4 py-2 text-sm font-semibold text-brand-green-dark md:grid">
                <span />
                <span>{t.colTitle}</span>
                <span>{t.colToGetHere}</span>
                <span>{t.colWhatYouCanDo}</span>
                <span className="text-right">{t.colRaise}</span>
              </div>
              <ol className="divide-y divide-slate-100">
                {levels.map((level) => (
                  <LevelRow
                    key={level.id}
                    level={level}
                    isMine={level.id === myLevelId}
                    t={t}
                  />
                ))}
              </ol>
            </div>
          </section>
        );
      })}

      <section className="mb-6 rounded-xl border border-slate-200 bg-white shadow-sm p-5">
        <h2 className="mb-2 font-display text-xl font-semibold text-brand-green-dark">{t.scorecard}</h2>
        <p className="mb-4 max-w-4xl text-[15px] text-slate-700">{ladder.scorecard.intro}</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {ladder.scorecard.items.map((item) => (
            <div key={item.title} className="rounded-md border border-slate-200 border-t-4 border-t-brand-green p-3">
              <div className="text-sm font-semibold text-brand-green-dark">{item.title}</div>
              <div className="mt-1 text-xs text-slate-600">{item.description}</div>
            </div>
          ))}
        </div>
      </section>

      <p className="text-xs text-slate-500">{ladder.footnote}</p>
    </div>
  );
}

function LevelRow({
  level,
  isMine,
  t,
}: {
  level: CareerLevel;
  isMine: boolean;
  t: Words;
}) {
  return (
    <li
      className={`grid grid-cols-[2.5rem_1fr] gap-x-4 gap-y-3 px-4 py-4 md:grid-cols-[2.5rem_13rem_1fr_1.4fr_7rem] ${
        isMine ? "bg-brand-yellow/15 ring-2 ring-inset ring-brand-yellow" : ""
      }`}
    >
      {/* The ladder is a real sequence, so the step number earns its place. */}
      <div className="font-display text-2xl leading-none font-semibold text-slate-500 tabular-nums">{level.rank}</div>

      <div>
        <div className="font-semibold text-slate-900">{level.title}</div>
        {level.englishTitle && (
          <div lang="en" className="text-sm text-slate-500">
            {level.englishTitle}
          </div>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${KIND_CLASSES[level.kind]}`}>
            {t.kinds[level.kind]}
          </span>
          {isMine && (
            <span className="rounded bg-brand-green px-1.5 py-0.5 text-xs font-semibold text-white">{t.youAreHere}</span>
          )}
        </div>
        <div className="mt-1 text-sm text-slate-500">
          {t.typical}: {level.typicalTiming}
        </div>
      </div>

      <div className="col-start-2 text-[15px] text-slate-700 md:col-start-auto">
        <span className="block text-sm font-semibold text-slate-500 md:hidden">{t.colToGetHere}</span>
        {level.toGetHere}
      </div>

      <div className="col-start-2 md:col-start-auto">
        <span className="block text-sm font-semibold text-slate-500 md:hidden">{t.colWhatYouCanDo}</span>
        <ul className="list-disc space-y-1 pl-4 text-[15px] text-slate-700">
          {level.responsibilities.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </div>

      <div className="col-start-2 md:col-start-auto md:text-right">
        {level.raisePerHour === null ? (
          <>
            <div className="font-display text-lg font-semibold text-slate-800">{t.startingWage}</div>
            <div className="text-sm text-slate-500">{t.setAtHire}</div>
          </>
        ) : (
          <div className="font-display text-2xl leading-tight font-semibold text-brand-green-dark tabular-nums">
            +{formatCurrency(level.raisePerHour)}
            <span className="ml-1 font-sans text-sm font-normal text-slate-500">{t.perHour}</span>
          </div>
        )}
      </div>
    </li>
  );
}
