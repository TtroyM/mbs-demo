import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { DEFAULT_LANGUAGE, isLanguage, LANGUAGE_COOKIE, type Language } from "./index";

/** The career ladder's own toggle, from before the whole app could switch. Still honored once. */
const OLD_LADDER_COOKIE = "mc_ladder_lang";

/**
 * The language for this request: the person's saved choice, otherwise the
 * browser's preferred language (Spanish phones start in Spanish), otherwise English.
 */
export const getLanguage = cache(async (): Promise<Language> => {
  const jar = await cookies();
  const saved = jar.get(LANGUAGE_COOKIE)?.value ?? jar.get(OLD_LADDER_COOKIE)?.value;
  if (isLanguage(saved)) return saved;

  const accept = (await headers()).get("accept-language") ?? "";
  const first = accept.split(",")[0]?.trim().slice(0, 2).toLowerCase();
  return isLanguage(first) ? first : DEFAULT_LANGUAGE;
});
