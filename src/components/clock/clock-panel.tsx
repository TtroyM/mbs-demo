"use client";

import { useEffect, useState, useTransition } from "react";
import { punchIn, punchOut } from "@/app/(app)/clock/actions";
import { Icon } from "@/components/ui/icons";
import { MapLink } from "@/components/ui/map-link";
import { LONG_SHIFT_HOURS, type PunchKind } from "@/lib/clock/types";
import { useLanguage } from "@/lib/i18n/client";
import { clockWords } from "@/lib/i18n/words/clock";
import { useMounted, formatClockTime, formatHours } from "./time";

export interface ClockJob {
  id: string;
  name: string;
  address: string | null;
}

export interface OpenShift {
  kind: PunchKind;
  jobName: string | null;
  jobAddress: string | null;
  clockIn: string;
}

type Words = (typeof clockWords)["en"];

class LocationError extends Error {}

/** Where the phone is right now. Asks for permission the first time. */
function currentLocation(t: Words): Promise<{ lat: number; lng: number; accuracy: number | null }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new LocationError(t.locationUnsupported));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null,
        }),
      (err) =>
        reject(
          new LocationError(
            err.code === err.PERMISSION_DENIED
              ? t.locationNeeded
              : err.code === err.TIMEOUT
                ? t.locationTimeout
                : t.locationUnavailable,
          ),
        ),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 },
    );
  });
}

/** Today's date on this phone, YYYY-MM-DD. */
function localToday(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function Elapsed({ since }: { since: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const minutes = Math.max(0, Math.floor((now - Date.parse(since)) / 60_000));
  return (
    <span className="tabular-nums">
      {Math.floor(minutes / 60)}:{String(minutes % 60).padStart(2, "0")}
    </span>
  );
}

/** Clock in (pick a job, Work for owner, or Sidework) or clock out. Location is required both ways. */
export function ClockPanel({ open, jobs }: { open: OpenShift | null; jobs: ClockJob[] }) {
  const lang = useLanguage();
  const t = clockWords[lang];
  const mounted = useMounted();
  const [choice, setChoice] = useState<string>("");
  const [step, setStep] = useState<"idle" | "locating" | "saving">("idle");
  const [message, setMessage] = useState<{ tone: "ok" | "error" | "warn"; text: string } | null>(null);
  const [, startTransition] = useTransition();
  const busy = step !== "idle";

  async function run(action: (loc: { lat: number; lng: number; accuracy: number | null }) => Promise<void>) {
    setMessage(null);
    setStep("locating");
    let loc;
    try {
      loc = await currentLocation(t);
    } catch (err) {
      setStep("idle");
      setMessage({ tone: "error", text: err instanceof LocationError ? err.message : t.locationUnavailable });
      return;
    }
    setStep("saving");
    startTransition(async () => {
      try {
        await action(loc);
      } catch {
        setMessage({ tone: "error", text: t.err.failed });
      } finally {
        setStep("idle");
      }
    });
  }

  function onClockIn() {
    if (!choice) {
      setMessage({ tone: "error", text: t.err.pickSomething });
      return;
    }
    const [kind, jobId] = choice.startsWith("job:") ? ["job", choice.slice(4)] : [choice, null];
    void run(async (loc) => {
      const result = await punchIn({ kind, jobId, workDate: localToday(), ...loc });
      if (result.ok) {
        setChoice("");
        setMessage({ tone: "ok", text: t.clockedIn });
      } else setMessage({ tone: "error", text: result.error });
    });
  }

  function onClockOut() {
    void run(async (loc) => {
      const result = await punchOut(loc);
      if (!result.ok) {
        setMessage({ tone: "error", text: result.error });
        return;
      }
      const hours = result.hours ?? 0;
      setMessage(
        hours > LONG_SHIFT_HOURS
          ? { tone: "warn", text: t.longShift(formatHours(hours, lang)) }
          : { tone: "ok", text: t.clockedOut(formatHours(hours, lang)) },
      );
    });
  }

  const buttonText = (label: string) =>
    step === "locating" ? t.gettingLocation : step === "saving" ? t.saving : label;

  const status = message && (
    <p
      role={message.tone === "error" ? "alert" : "status"}
      className={`mt-3 text-[15px] ${
        message.tone === "error"
          ? "font-semibold text-red-700"
          : message.tone === "warn"
            ? "font-semibold text-amber-800"
            : "text-brand-green-dark"
      }`}
    >
      {message.text}
    </p>
  );

  if (open) {
    const what = open.kind === "job" ? (open.jobName ?? t.jobGone) : t.kind[open.kind];
    return (
      <section className="mb-8 rounded-xl border-2 border-brand-green bg-white p-5 shadow-sm">
        <p className="flex items-center gap-2 text-sm font-semibold tracking-wide text-brand-green uppercase">
          <span aria-hidden className="relative flex h-2.5 w-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-green opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand-green" />
          </span>
          {t.onTheClock}
        </p>
        <h2 className="mt-2 font-display text-3xl leading-tight font-semibold text-slate-900">{what}</h2>
        {open.kind === "job" && open.jobAddress && (
          <p className="mt-1 text-[15px]">
            <MapLink address={open.jobAddress} />
          </p>
        )}
        <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
          <div>
            <dt className="text-sm text-slate-600">{t.inTime}</dt>
            <dd className="text-xl font-semibold text-slate-900">{mounted ? formatClockTime(open.clockIn, lang) : "…"}</dd>
          </div>
          <div>
            <dt className="text-sm text-slate-600">{t.elapsed}</dt>
            <dd className="text-xl font-semibold text-slate-900">{mounted ? <Elapsed since={open.clockIn} /> : "…"}</dd>
          </div>
        </dl>
        <button type="button" onClick={onClockOut} disabled={busy} className="btn-primary mt-5 min-h-14 w-full text-lg sm:w-auto sm:px-10">
          <Icon name="clock" className="h-6 w-6" />
          {buttonText(t.clockOut)}
        </button>
        {status}
      </section>
    );
  }

  const option = (value: string, title: string, hint: string | null) => (
    <li key={value}>
      <label
        className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${
          choice === value ? "border-brand-green bg-brand-green/5 ring-2 ring-brand-green/30" : "border-slate-200 bg-white hover:border-slate-300"
        }`}
      >
        <input
          type="radio"
          name="clock-choice"
          value={value}
          checked={choice === value}
          onChange={() => setChoice(value)}
          disabled={busy}
          className="mt-1 h-5 w-5 shrink-0 accent-brand-green"
        />
        <span className="min-w-0">
          <span className="block font-semibold text-slate-900">{title}</span>
          {hint && <span className="block text-sm text-slate-600">{hint}</span>}
        </span>
      </label>
    </li>
  );

  return (
    <section className="mb-8 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="font-display text-2xl font-semibold text-brand-green-dark">{t.whatAreYouWorkingOn}</h2>
      <p className="mb-4 text-[15px] text-slate-600">{t.pickOne}</p>

      <fieldset className="mb-4">
        <legend className="mb-2 text-sm font-semibold text-slate-700">{t.jobsHeading}</legend>
        {jobs.length === 0 ? (
          <p className="text-[15px] text-slate-600">{t.noJobs}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">{jobs.map((j) => option(`job:${j.id}`, j.name, j.address))}</ul>
        )}
      </fieldset>
      <fieldset className="mb-5">
        <legend className="mb-2 text-sm font-semibold text-slate-700">{t.otherHeading}</legend>
        <ul className="grid gap-2 sm:grid-cols-2">
          {option("owner", t.kind.owner, t.kindHint.owner)}
          {option("sidework", t.kind.sidework, t.kindHint.sidework)}
        </ul>
      </fieldset>

      <button type="button" onClick={onClockIn} disabled={busy} className="btn-primary min-h-14 w-full text-lg sm:w-auto sm:px-10">
        <Icon name="clock" className="h-6 w-6" />
        {buttonText(t.clockIn)}
      </button>
      {status}
    </section>
  );
}
