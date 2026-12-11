import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getUserForSession } from "./local/user-store";
import { readSessionToken, SESSION_COOKIE } from "./session";
import type { User } from "./types";

/**
 * The signed-in user, or null. The role comes from the user store on every
 * request, so role changes apply immediately (no re-login needed). A session
 * from before the user's last password change no longer counts.
 */
export const getSessionUser = cache(async (): Promise<User | null> => {
  const session = await readSessionToken((await cookies()).get(SESSION_COOKIE)?.value);
  return session ? getUserForSession(session.userId, session.startedAt) : null;
});

/**
 * The signed-in user. Redirects to /login if nobody is signed in.
 * Use this in pages and server actions under the protected app.
 */
export async function getCurrentUser(): Promise<User> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}
