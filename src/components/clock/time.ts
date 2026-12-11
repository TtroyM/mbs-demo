"use client";

import { useEffect, useState } from "react";
import { localeFor, type Language } from "@/lib/i18n";

// Clock times show in the phone's or computer's own time zone, so they're only
// filled in once the page is running in the browser (the server doesn't know
// the time zone).

export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

/** "7:02 AM" */
export function formatClockTime(iso: string, lang: Language): string {
  return new Date(iso).toLocaleTimeString(localeFor(lang), { hour: "numeric", minute: "2-digit" });
}

/** "8.25" */
export function formatHours(hours: number, lang: Language): string {
  return hours.toLocaleString(localeFor(lang), { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

/** For a datetime-local input: "2026-12-02T07:02" in this browser's time zone. */
export function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
