"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { isLanguage, LANGUAGE_COOKIE, LANGUAGE_COOKIE_MAX_AGE } from "./index";

/** Saves the language on this device and re-renders every page in it. Works signed in or out. */
export async function setLanguage(value: string): Promise<void> {
  if (!isLanguage(value)) return;
  const jar = await cookies();
  jar.set(LANGUAGE_COOKIE, value, { path: "/", sameSite: "lax", maxAge: LANGUAGE_COOKIE_MAX_AGE });
  jar.delete("mc_ladder_lang");
  revalidatePath("/", "layout");
}
