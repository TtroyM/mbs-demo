import type { ReactNode } from "react";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { NAV_ITEMS } from "@/lib/nav";
import { Sidebar } from "@/components/layout/sidebar";
import { Header } from "@/components/layout/header";
import { IdleWatch } from "@/components/layout/idle-watch";
import { getLanguage } from "@/lib/i18n/server";
import { commonWords } from "@/lib/i18n/words/common";
import { authWords } from "@/lib/i18n/words/auth";
import { isDemo } from "@/lib/demo";

/** Shell for every signed-in page. Redirects to /login if signed out. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  const lang = await getLanguage();
  const t = commonWords[lang];
  const navItems = NAV_ITEMS.filter((item) => can(user, item.permission)).map((item) => ({
    href: item.href,
    icon: item.icon,
    label: t.nav[item.labelKey],
  }));

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <a
        href="#main"
        className="sr-only z-50 print:hidden rounded-md bg-brand-yellow px-4 py-3 font-semibold text-brand-green-deep focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t.skipToContent}
      </a>
      <IdleWatch />
      <Sidebar items={navItems} user={{ name: user.name, role: t.roles[user.role] }} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header user={user} />
        {isDemo() && (
          <p className="bg-brand-yellow/30 px-4 py-2 text-center text-sm font-medium text-brand-brown print:hidden">
            {authWords[lang].demoBanner}
          </p>
        )}
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl flex-1 pt-6 pr-[max(1rem,env(safe-area-inset-right))] pb-[max(2rem,calc(var(--tabbar)+1.5rem))] pl-[max(1rem,env(safe-area-inset-left))] focus:outline-none sm:px-6 lg:px-8"
        >{children}</main>
      </div>
    </div>
  );
}
