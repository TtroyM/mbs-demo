"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { SESSION_IDLE_MS } from "@/lib/auth/session-times";

/**
 * The server ends a sign-in after 2 hours without use, but a screen left open
 * on a phone or a shared computer would keep showing whatever was on it. This
 * reloads the page once the idle time has passed, and the server then sends
 * it to sign-in. Checks again whenever the app comes back to the front, since
 * phones pause timers in the background.
 */
export function IdleWatch() {
  const pathname = usePathname();
  const lastActive = useRef(0);

  useEffect(() => {
    lastActive.current = Date.now();
  }, [pathname]);

  useEffect(() => {
    lastActive.current = Date.now();
    const mark = () => {
      lastActive.current = Date.now();
    };
    const check = () => {
      // A little past the server's limit, so the server has certainly ended it.
      if (Date.now() - lastActive.current > SESSION_IDLE_MS + 60_000) window.location.reload();
    };
    const onVisible = () => document.visibilityState === "visible" && check();

    const events = ["pointerdown", "keydown"] as const;
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(check, 60_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, mark));
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, []);

  return null;
}
