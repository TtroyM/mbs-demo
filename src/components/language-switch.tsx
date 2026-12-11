"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LANGUAGE_NAMES, LANGUAGES } from "@/lib/i18n";
import { setLanguage } from "@/lib/i18n/actions";
import { useLanguage } from "@/lib/i18n/client";

/**
 * English / Español toggle for the whole app. Shown on the sign-in screen and,
 * once signed in, in the header (desktop) and the menu (phone). The choice is
 * remembered on this device.
 *
 * light: on white (header). dark: on the brand green (sign-in screen, phone menu).
 */
export function LanguageSwitch({ tone = "light" }: { tone?: "light" | "dark" }) {
  const current = useLanguage();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const shell = tone === "dark" ? "border-green-50/30 bg-brand-green-deep/40" : "border-slate-300 bg-white";
  const idle =
    tone === "dark"
      ? "text-green-50/85 hover:bg-brand-green hover:text-white"
      : "text-slate-600 hover:bg-slate-50 hover:text-brand-green-dark";
  const active = tone === "dark" ? "bg-brand-yellow text-brand-green-deep" : "bg-brand-green text-white";

  return (
    <div
      role="group"
      // Both words, so someone who only reads the other language still finds it.
      aria-label="Language / Idioma"
      aria-busy={pending || undefined}
      className={`inline-flex rounded-md border p-0.5 ${shell} ${pending ? "opacity-70" : ""}`}
    >
      {LANGUAGES.map((lang) => {
        const isActive = lang === current;
        return (
          <button
            key={lang}
            type="button"
            lang={lang}
            aria-pressed={isActive}
            disabled={pending}
            onClick={() => {
              if (isActive) return;
              startTransition(async () => {
                await setLanguage(lang);
                router.refresh();
              });
            }}
            className={`inline-flex min-h-10 items-center rounded px-3.5 text-[15px] font-semibold transition-colors duration-150 ${
              isActive ? active : idle
            }`}
          >
            {LANGUAGE_NAMES[lang]}
          </button>
        );
      })}
    </div>
  );
}
