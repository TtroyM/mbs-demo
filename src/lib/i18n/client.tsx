"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_LANGUAGE, type Language } from "./index";

const LanguageContext = createContext<Language>(DEFAULT_LANGUAGE);

/** Set once in the root layout from the server's getLanguage(). */
export function LanguageProvider({ language, children }: { language: Language; children: ReactNode }) {
  return <LanguageContext.Provider value={language}>{children}</LanguageContext.Provider>;
}

/** The current app language, for client components. */
export function useLanguage(): Language {
  return useContext(LanguageContext);
}
