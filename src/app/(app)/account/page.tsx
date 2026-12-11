import { getCurrentUser } from "@/lib/auth/current-user";
import { ChangePasswordForm } from "@/components/auth/change-password-form";
import { Avatar } from "@/components/ui/avatar";
import { Icon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { getLanguage } from "@/lib/i18n/server";
import { accountWords } from "@/lib/i18n/words/account";
import { commonWords } from "@/lib/i18n/words/common";

export async function generateMetadata() {
  return { title: accountWords[await getLanguage()].title };
}

/** Everyone's own page. No permission needed beyond being signed in. */
export default async function AccountPage() {
  const user = await getCurrentUser();
  const lang = await getLanguage();
  const t = accountWords[lang];
  const c = commonWords[lang];

  return (
    <>
      <PageHeader title={t.title} description={t.description} />

      <div className="grid max-w-4xl gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="space-y-6">
          <section className="flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <Avatar name={user.name} />
            <dl className="min-w-0 text-[15px]">
              <dt className="sr-only">{t.name}</dt>
              <dd className="font-semibold text-slate-900">{user.name}</dd>
              <dt className="sr-only">{t.email}</dt>
              <dd className="text-slate-600 [overflow-wrap:anywhere]">{user.email}</dd>
              <dt className="sr-only">{t.role}</dt>
              <dd className="text-slate-600">{c.roles[user.role]}</dd>
            </dl>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold text-brand-green-dark">
              <Icon name="check" className="h-5 w-5 text-brand-green" />
              {t.savedPasswordsTitle}
            </h2>
            <p className="mt-2 text-[15px] text-slate-600">{t.savedPasswordsBody}</p>
            <p className="mt-3 flex items-start gap-2 text-sm text-slate-500">
              <Icon name="clock" className="mt-0.5 h-4 w-4" />
              {t.signOutTimes}
            </p>
          </section>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 font-display text-2xl font-semibold text-brand-green-dark">{t.changePassword}</h2>
          <ChangePasswordForm email={user.email} />
        </section>
      </div>
    </>
  );
}
