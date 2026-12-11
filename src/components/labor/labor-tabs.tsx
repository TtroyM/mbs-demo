"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/lib/i18n/client";
import { laborWords } from "@/lib/i18n/words/labor";

export function LaborTabs({ tabs }: { tabs: { href: string; label: string; short?: string }[] }) {
  const pathname = usePathname();
  const t = laborWords[useLanguage()];
  return (
    <nav aria-label={t.tabsLabel} className="mb-6 flex overflow-x-auto overflow-y-hidden border-b border-slate-300 sm:gap-1">
      {tabs.map((tab) => {
        // Job pages live under Overview.
        const active =
          tab.href === "/labor"
            ? pathname === "/labor" || pathname.startsWith("/labor/jobs")
            : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px flex min-h-11 flex-1 items-center justify-center border-b-4 px-2 text-[15px] font-semibold whitespace-nowrap transition-colors duration-150 sm:flex-none sm:px-3 ${
              active
                ? "border-brand-yellow text-brand-green-dark"
                : "border-transparent text-slate-500 hover:text-brand-green-dark"
            }`}
          >
            {tab.short ? (
              <>
                <span className="sm:hidden">{tab.short}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </>
            ) : (
              tab.label
            )}
          </Link>
        );
      })}
    </nav>
  );
}
