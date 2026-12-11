"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { IconName } from "@/components/ui/icons";
import { useLanguage } from "@/lib/i18n/client";
import { commonWords } from "@/lib/i18n/words/common";
import { LanguageSwitch } from "@/components/language-switch";
import { Icon } from "@/components/ui/icons";
import { signOut } from "@/lib/auth/actions";
import { sidebarTexture } from "@/lib/photos";
import { Avatar } from "@/components/ui/avatar";

/** Phone tabs, in this order, from whichever of these the person can open. */
const TAB_PREFERENCE = ["/dashboard", "/labor", "/clock", "/calendar", "/expenses", "/invoices"];
const TAB_COUNT = 3;

/**
 * Desktop: a fixed green rail with the full logo.
 * Phone and tablet: a slim green bar at the top with the logo, and a tab bar
 * at the bottom (under the thumb) with the three main pages plus Menu. Menu
 * opens a full panel with every page and the signed-in person (name, role,
 * sign out), so the page itself gets the whole screen.
 */
export function Sidebar({
  items,
  user,
}: {
  items: { href: string; label: string; icon: IconName }[];
  user: { name: string; role: string };
}) {
  const t = commonWords[useLanguage()];
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Close the phone menu after navigating.
  useEffect(() => setOpen(false), [pathname]);

  // While the menu is open: Escape closes it, and the page behind does not scroll.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const tabs = [
    ...TAB_PREFERENCE.flatMap((href) => items.filter((i) => i.href === href)),
    ...items.filter((i) => !TAB_PREFERENCE.includes(i.href)),
  ].slice(0, TAB_COUNT);
  const onATab = tabs.some((tab) => isActive(tab.href));

  const links = items.map((item) => {
    const active = isActive(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={`flex min-h-11 items-center gap-3 rounded-md border-l-4 px-3 text-[15px] font-medium transition-colors duration-150 ${
          active
            ? "border-brand-yellow bg-brand-green-deep text-white"
            : "border-transparent text-green-50/80 hover:bg-brand-green hover:text-white"
        }`}
      >
        <Icon name={item.icon} className={`h-5 w-5 ${active ? "text-brand-yellow" : "text-green-50/70"}`} />
        {item.label}
      </Link>
    );
  });

  return (
    <>
      {/* Phone and tablet */}
      <div className="sticky top-0 z-40 print:hidden border-b-4 border-brand-yellow bg-brand-green-dark pt-[env(safe-area-inset-top)] text-white lg:hidden">
        <div className="flex items-center justify-between gap-3 py-2 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
            <Image src="/brand/logo-green.svg" alt="" width={44} height={36} loading="eager" />
            <span className="font-display text-lg leading-tight font-semibold">May Building Solutions</span>
          </Link>
        </div>
        {open && (
          <>
            <div
              id="mobile-nav"
              className="absolute inset-x-0 top-full flex h-[calc(100dvh-100%-var(--tabbar))] flex-col overflow-y-auto overscroll-contain border-t border-green-50/15 bg-brand-green-dark px-3 pt-3 pb-4 shadow-xl"
            >
              <nav aria-label={t.mainNav} className="mb-3 flex flex-col gap-1">
                {links}
              </nav>
              <div className="mt-auto mb-3 px-3">
                <LanguageSwitch tone="dark" />
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-green-50/15 px-3 pt-3">
                <Link href="/account" className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg hover:bg-brand-green">
                  <Avatar name={user.name} />
                  <span className="min-w-0 leading-tight">
                    <span className="block truncate font-semibold">{user.name}</span>
                    <span className="block text-sm text-green-50/75">
                      {user.role} · {t.myAccount}
                    </span>
                  </span>
                </Link>
                <form action={signOut}>
                  <button type="submit" className="btn border border-green-50/30 text-white hover:bg-brand-green">
                    {t.signOut}
                  </button>
                </form>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Phone and tablet: tabs along the bottom, where a thumb reaches. */}
      <nav
        aria-label={t.mainNav}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] shadow-[0_-4px_16px_rgb(0_0_0/0.06)] backdrop-blur print:hidden lg:hidden"
      >
        <ul className="grid h-16 grid-cols-4">
          {tabs.map((tab) => {
            const active = !open && isActive(tab.href);
            return (
              <li key={tab.href}>
                <Link
                  href={tab.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={`relative flex h-full flex-col items-center justify-center gap-1 px-1 text-[11px] leading-tight font-semibold ${
                    active ? "text-brand-green-dark" : "text-slate-500 hover:text-brand-green-dark"
                  }`}
                >
                  {active && <span aria-hidden className="absolute inset-x-5 top-0 h-1 rounded-b bg-brand-yellow" />}
                  <span
                    className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                      active ? "bg-brand-green/12" : ""
                    }`}
                  >
                    <Icon name={tab.icon} className="h-5 w-5" />
                  </span>
                  <span className="max-w-full truncate">{tab.label}</span>
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              aria-expanded={open}
              aria-controls="mobile-nav"
              onClick={() => setOpen((o) => !o)}
              className={`relative flex h-full w-full flex-col items-center justify-center gap-1 px-1 text-[11px] leading-tight font-semibold ${
                open || !onATab ? "text-brand-green-dark" : "text-slate-500 hover:text-brand-green-dark"
              }`}
            >
              {(open || !onATab) && <span aria-hidden className="absolute inset-x-5 top-0 h-1 rounded-b bg-brand-yellow" />}
              <span
                className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                  open || !onATab ? "bg-brand-green/12" : ""
                }`}
              >
                <Icon name={open ? "close" : "menu"} className="h-5 w-5" />
              </span>
              <span>{open ? t.close : t.menu}</span>
            </button>
          </li>
        </ul>
      </nav>

      {/* Desktop */}
      <aside className="relative isolate hidden print:hidden w-56 shrink-0 flex-col overflow-hidden bg-brand-green-dark text-white lg:flex">
        {/* A steel frame fading up from the bottom of the rail: texture, not a picture to look at. */}
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[28rem] [mask-image:linear-gradient(to_top,black,transparent)]">
          <Image src={sidebarTexture} alt="" fill sizes="224px" className="object-cover opacity-25 mix-blend-luminosity" />
        </div>
        <Link href="/dashboard" className="flex flex-col items-center px-5 pt-6 pb-5">
          <Image src="/brand/logo-green.svg" alt="May Building Solutions LLC" width={140} height={114} loading="eager" />
        </Link>
        <div className="mx-5 mb-4 h-1 rounded-full bg-brand-yellow" />
        <nav aria-label={t.mainNav} className="flex flex-col gap-1 px-3">
          {links}
        </nav>
        <div className="mt-auto px-5 py-4 text-xs text-green-50/75">© May Building Solutions LLC</div>
      </aside>
    </>
  );
}
