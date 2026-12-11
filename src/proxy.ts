import { NextResponse, type NextRequest } from "next/server";
import {
  readSessionToken,
  SESSION_COOKIE,
  sessionCookieOptions,
  touchSessionToken,
} from "@/lib/auth/session";
import { SESSION_TOUCH_AFTER_MS } from "@/lib/auth/session-times";

/**
 * Proxy (called "middleware" before Next.js 16). Sends anyone without a valid session to /login. This is a first gate only:
 * pages and server actions still check the user and their role themselves.
 *
 * It also keeps a sign-in's "last used" time current (at most every few
 * minutes), so the 2-hour idle limit counts from the person's last request.
 * A sign-in still ends 12 hours after it started, whatever happens here.
 */

const PUBLIC_PATHS = ["/login", "/signup", "/reset-password"];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }

  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  const session = await readSessionToken(cookie);
  if (session) {
    const response = NextResponse.next();
    if (Date.now() - session.lastUsedAt > SESSION_TOUCH_AFTER_MS) {
      response.cookies.set(
        SESSION_COOKIE,
        await touchSessionToken(session),
        sessionCookieOptions(session.expiresAt - Date.now() / 1000),
      );
    }
    return response;
  }

  const loginUrl = new URL("/login", request.url);
  if (pathname !== "/") loginUrl.searchParams.set("next", `${pathname}${search}`);
  // Had a sign-in that ran out: say so on the sign-in page, and clear the old cookie.
  if (cookie) loginUrl.searchParams.set("expired", "1");
  const response = NextResponse.redirect(loginUrl);
  if (cookie) response.cookies.delete(SESSION_COOKIE);
  return response;
}

export const config = {
  // Everything except Next internals and static files.
  matcher: ["/((?!_next/static|_next/image|brand/|favicon\\.ico|icon\\.svg|manifest\\.webmanifest|robots\\.txt|icons/|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
