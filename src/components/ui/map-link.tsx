"use client";

import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/i18n/client";
import { clockWords } from "@/lib/i18n/words/clock";

type MapsApp = "apple" | "google" | "waze";

const STORAGE_KEY = "maps-app";

/** Directions to an address in each maps app. On a phone, each link opens the app if it's installed. */
export function directionsUrl(app: MapsApp, address: string): string {
  const q = encodeURIComponent(address);
  switch (app) {
    case "apple":
      return `https://maps.apple.com/?daddr=${q}`;
    case "waze":
      return `https://waze.com/ul?q=${q}&navigate=yes`;
    case "google":
      return `https://www.google.com/maps/dir/?api=1&destination=${q}`;
  }
}

function savedApp(): MapsApp | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "apple" || v === "google" || v === "waze" ? v : null;
  } catch {
    return null;
  }
}

const isApple = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);

/**
 * A job address people can tap for directions. The first tap asks which maps
 * app to use (Apple Maps on Apple devices, Google Maps, Waze) and can remember
 * the choice on this phone; after that it opens straight in that app. The
 * small arrow beside it changes the choice. Without JavaScript it's a plain
 * Google Maps link.
 */
export function MapLink({ address, className = "" }: { address: string; className?: string }) {
  const t = clockWords[useLanguage()];
  const [app, setApp] = useState<MapsApp | null>(null);
  const [apple, setApple] = useState(false);
  const [open, setOpen] = useState(false);
  const [remember, setRemember] = useState(true);
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    setApp(savedApp());
    setApple(isApple());
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = (choice: MapsApp) => {
    if (remember) {
      try {
        localStorage.setItem(STORAGE_KEY, choice);
      } catch {}
      setApp(choice);
    }
    setOpen(false);
  };

  const apps: MapsApp[] = apple ? ["apple", "google", "waze"] : ["google", "waze"];

  return (
    <span ref={box} className="relative inline-flex max-w-full items-start gap-1">
      <a
        href={directionsUrl(app ?? "google", address)}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => {
          if (!app) {
            e.preventDefault();
            setOpen((o) => !o);
          }
        }}
        aria-haspopup={app ? undefined : "menu"}
        className={`font-medium text-brand-green underline underline-offset-4 decoration-brand-green/40 hover:decoration-brand-green ${className}`}
      >
        {address}
      </a>
      {app && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label={t.changeMaps}
          aria-haspopup="menu"
          aria-expanded={open}
          className="-my-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      {open && (
        <span
          role="menu"
          className="absolute top-full left-0 z-30 mt-2 flex w-64 flex-col rounded-lg border border-slate-200 bg-white p-2 text-left shadow-lg"
        >
          <span className="px-2 pb-1 text-sm font-semibold text-slate-600">{t.openIn}</span>
          {apps.map((a) => (
            <a
              key={a}
              role="menuitem"
              href={directionsUrl(a, address)}
              target="_blank"
              rel="noreferrer"
              onClick={() => choose(a)}
              className={`flex min-h-11 items-center rounded-md px-2 text-[15px] font-medium text-slate-900 hover:bg-slate-100 ${
                a === app ? "bg-brand-green/10" : ""
              }`}
            >
              {t.maps[a]}
            </a>
          ))}
          <label className="mt-1 flex min-h-11 items-center gap-2 border-t border-slate-100 px-2 pt-1 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-5 w-5 accent-brand-green"
            />
            {t.remember}
          </label>
        </span>
      )}
    </span>
  );
}
