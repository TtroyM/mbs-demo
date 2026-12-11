// App language. Safe to import from both server and client code.
//
// Each person picks English or Español on the sign-in screen (or from the
// header / phone menu once signed in). The choice lives in a cookie on that
// device, so it applies before sign-in and to every page after.
//
// Wording lives next to each area in src/lib/i18n/words/*.ts, written as
// `defineWords({ en: {...}, es: {...} })`. TypeScript makes sure the Spanish
// side has every key the English side has.
//
//   Server component:  const lang = await getLanguage(); const t = laborWords[lang];
//   Client component:  const t = laborWords[useLanguage()];

export const LANGUAGES = ["en", "es"] as const;
export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_LANGUAGE: Language = "en";
export const LANGUAGE_COOKIE = "mc_lang";
/** One year. */
export const LANGUAGE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export const LANGUAGE_NAMES: Record<Language, string> = { en: "English", es: "Español" };

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (LANGUAGES as readonly string[]).includes(value);
}

/** Locale for Intl / toLocaleDateString. Money stays US dollars in both. */
export function localeFor(lang: Language): string {
  return lang === "es" ? "es-US" : "en-US";
}

/** Widens literal types so the Spanish side can hold different strings. */
type Widen<T> = T extends string
  ? string
  : T extends (...args: infer A) => infer R
    ? (...args: A) => Widen<R>
    : T extends readonly (infer U)[]
      ? readonly Widen<U>[]
      : T extends object
        ? { [K in keyof T]: Widen<T[K]> }
        : T;

/** Declares one area's wording in both languages. Spanish must match English key for key. */
export function defineWords<const T extends object>(words: { en: T; es: Widen<T> }): Record<Language, Widen<T>> {
  return words as Record<Language, Widen<T>>;
}
