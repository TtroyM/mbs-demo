import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/current-user";
import { demoSignIn } from "@/lib/auth/actions";
import type { Role } from "@/lib/auth/roles";
import { LoginForm } from "@/components/auth/auth-form";
import { isDemo } from "@/lib/demo";
import type { Language } from "@/lib/i18n";
import { getLanguage } from "@/lib/i18n/server";
import { authWords } from "@/lib/i18n/words/auth";
import { commonWords } from "@/lib/i18n/words/common";

export async function generateMetadata(): Promise<Metadata> {
  return { title: authWords[await getLanguage()].signInMeta };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; expired?: string }>;
}) {
  if (await getSessionUser()) redirect("/dashboard");
  if (isDemo()) return <DemoSignIn lang={await getLanguage()} />;
  const { next, expired } = await searchParams;
  return <LoginForm next={next} expired={expired === "1"} />;
}

const DEMO_ROLES: readonly Role[] = ["owner", "admin", "bookkeeper", "foreman", "laborer"];

/** Demo only: one button per role, no password. */
function DemoSignIn({ lang }: { lang: Language }) {
  const t = authWords[lang];
  const roles = commonWords[lang].roles;
  return (
    <form action={demoSignIn} className="space-y-4">
      <h1 className="text-lg font-semibold">{t.demoTitle}</h1>
      <p className="text-sm text-slate-600">{t.demoIntro}</p>
      <div className="grid gap-2">
        {DEMO_ROLES.map((role) => (
          <button
            key={role}
            type="submit"
            name="role"
            value={role}
            className="flex min-h-14 w-full flex-col items-start rounded-lg border border-slate-200 px-4 py-2 text-left transition hover:border-brand-green hover:bg-brand-green/5 focus-visible:outline-2 focus-visible:outline-brand-green"
          >
            <span className="font-semibold text-slate-900">
              {t.demoAs} {roles[role]}
            </span>
            <span className="text-sm text-slate-600">{t.demoRoleHint[role]}</span>
          </button>
        ))}
      </div>
    </form>
  );
}
