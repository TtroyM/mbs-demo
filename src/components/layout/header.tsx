import Link from "next/link";
import type { User } from "@/lib/auth";
import { signOut } from "@/lib/auth/actions";
import { getLanguage } from "@/lib/i18n/server";
import { commonWords } from "@/lib/i18n/words/common";
import { LanguageSwitch } from "@/components/language-switch";
import { Avatar } from "@/components/ui/avatar";

export async function Header({ user }: { user: User }) {
  const t = commonWords[await getLanguage()];

  return (
    <header className="hidden print:hidden h-14 items-center lg:flex justify-end border-b-4 border-brand-yellow bg-white px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3">
        <LanguageSwitch />
        {/* Name and avatar open My account (change password). */}
        <Link
          href="/account"
          title={t.myAccount}
          className="ml-2 flex min-h-11 items-center gap-3 rounded-lg px-2 hover:bg-brand-green/5"
        >
          <span className="text-right text-sm leading-tight">
            <span className="block font-semibold">{user.name}</span>
            <span className="block text-slate-500">{t.roles[user.role]}</span>
          </span>
          <Avatar name={user.name} />
        </Link>
        <form action={signOut}>
          <button
            type="submit"
            className="btn-secondary ml-1"
          >
            {t.signOut}
          </button>
        </form>
      </div>
    </header>
  );
}
