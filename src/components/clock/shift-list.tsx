"use client";

import { useState, useTransition } from "react";
import { fixPunch, removePunch } from "@/app/(app)/clock/actions";
import { Icon } from "@/components/ui/icons";
import { LONG_SHIFT_HOURS, type GeoPoint, type Punch } from "@/lib/clock/types";
import { formatDate } from "@/lib/format";
import { useLanguage } from "@/lib/i18n/client";
import { clockWords } from "@/lib/i18n/words/clock";
import { formatClockTime, formatHours, toLocalInput, useMounted } from "./time";

const pinUrl = (p: GeoPoint) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;
/** Route from where the phone was to the job: shows how far apart they are. */
const compareUrl = (p: GeoPoint, address: string) =>
  `https://www.google.com/maps/dir/?api=1&origin=${p.lat},${p.lng}&destination=${encodeURIComponent(address)}`;

function distanceText(m: number, lang: "en" | "es"): string {
  // Feet and miles, as the crew talks about distance.
  const feet = m * 3.28084;
  if (feet < 1000) return `${Math.round(feet / 10) * 10} ft`;
  return `${(m / 1609.34).toLocaleString(lang === "es" ? "es-US" : "en-US", { maximumFractionDigits: 1 })} mi`;
}

/**
 * Shifts, newest first. With `showPerson` it's the office view (one person's
 * shifts under their name); `showLocations` adds where the phone was;
 * `canEdit` lets the owner or an admin fix times or remove a shift.
 */
export function ShiftList({
  punches,
  showLocations = false,
  canEdit = false,
}: {
  punches: Punch[];
  showLocations?: boolean;
  canEdit?: boolean;
}) {
  return (
    <ul className="divide-y divide-slate-100">
      {punches.map((p) => (
        <ShiftRow key={p.id} punch={p} showLocations={showLocations} canEdit={canEdit} />
      ))}
    </ul>
  );
}

function ShiftRow({ punch: p, showLocations, canEdit }: { punch: Punch; showLocations: boolean; canEdit: boolean }) {
  const lang = useLanguage();
  const t = clockWords[lang];
  const mounted = useMounted();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const what = p.kind === "job" ? (p.jobName ?? t.jobGone) : t.kind[p.kind];
  const time = (iso: string) => (mounted ? formatClockTime(iso, lang) : "…");
  const long = (p.hours ?? 0) > LONG_SHIFT_HOURS;

  function onRemove() {
    if (!window.confirm(t.confirmRemove)) return;
    startTransition(async () => {
      const result = await removePunch(p.id).catch(() => ({ ok: false as const, error: t.err.failed }));
      if (!result.ok) setError(result.error);
    });
  }

  const where = (label: string, compareLabel: string, at: GeoPoint | null) =>
    at ? (
      <span className="inline-flex flex-wrap items-center gap-x-2">
        <a href={pinUrl(at)} target="_blank" rel="noreferrer" className="font-medium text-brand-green underline underline-offset-4">
          {label}
        </a>
        {p.jobAddress && (
          <a
            href={compareUrl(at, p.jobAddress)}
            target="_blank"
            rel="noreferrer"
            className="text-brand-green underline underline-offset-4"
          >
            {compareLabel}
          </a>
        )}
        {at.accuracy !== null && <span className="text-slate-500">({t.accuracy(distanceText(at.accuracy, lang))})</span>}
      </span>
    ) : (
      <span className="font-medium text-amber-800">
        {label}: {t.noLocation}
      </span>
    );

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <p className="font-semibold text-slate-900">{what}</p>
          <p className="text-[15px] text-slate-600 tabular-nums">
            {formatDate(p.workDate, lang)} · {time(p.clockIn)} – {p.clockOut ? time(p.clockOut) : <span className="font-semibold text-brand-green">{t.open}</span>}
          </p>
        </div>
        <p className="text-right">
          <span className="text-lg font-semibold text-slate-900 tabular-nums">
            {p.hours !== null ? `${formatHours(p.hours, lang)} h` : ""}
          </span>
          {long && <span className="block text-sm font-semibold text-amber-800">{t.long}</span>}
        </p>
      </div>

      {showLocations && (
        <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {where(t.mapIn, t.compareIn, p.inAt)}
          {p.clockOut && !(p.editedByName && !p.outAt) && where(t.mapOut, t.compareOut, p.outAt)}
        </p>
      )}
      {p.editedByName && <p className="mt-1 text-sm text-slate-500">{t.edited(p.editedByName)}</p>}

      {canEdit && !editing && (
        <div className="-ml-2 mt-1 flex flex-wrap">
          <button type="button" onClick={() => setEditing(true)} disabled={pending} className="btn-quiet">
            <Icon name="pencil" className="h-4 w-4" />
            {p.clockOut ? t.edit : t.close}
          </button>
          <button type="button" onClick={onRemove} disabled={pending} className="btn-danger-quiet">
            <Icon name="trash" className="h-4 w-4" />
            {t.remove}
          </button>
        </div>
      )}
      {editing && (
        <FixTimes
          punch={p}
          onDone={() => setEditing(false)}
          onError={setError}
        />
      )}
      {error && <p role="alert" className="mt-1 text-[15px] font-semibold text-red-700">{error}</p>}
    </li>
  );
}

function FixTimes({ punch, onDone, onError }: { punch: Punch; onDone: () => void; onError: (e: string | null) => void }) {
  const t = clockWords[useLanguage()];
  const [inValue, setIn] = useState(() => toLocalInput(punch.clockIn));
  const [outValue, setOut] = useState(() => toLocalInput(punch.clockOut ?? new Date().toISOString()));
  const [pending, startTransition] = useTransition();

  function save() {
    onError(null);
    const clockIn = new Date(inValue);
    const clockOut = new Date(outValue);
    if (Number.isNaN(clockIn.getTime()) || Number.isNaN(clockOut.getTime())) {
      onError(t.err.badTimes);
      return;
    }
    startTransition(async () => {
      const result = await fixPunch({
        id: punch.id,
        clockIn: clockIn.toISOString(),
        clockOut: clockOut.toISOString(),
      }).catch(() => ({ ok: false as const, error: t.err.failed }));
      if (result.ok) onDone();
      else onError(result.error);
    });
  }

  return (
    <div className="mt-2 grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-slate-700">{t.inTime}</span>
        <input type="datetime-local" value={inValue} onChange={(e) => setIn(e.target.value)} className="field" />
      </label>
      <label className="block">
        <span className="mb-1 block text-sm font-semibold text-slate-700">{t.outTime}</span>
        <input type="datetime-local" value={outValue} onChange={(e) => setOut(e.target.value)} className="field" />
      </label>
      <div className="flex gap-2">
        <button type="button" onClick={save} disabled={pending} className="btn-primary">
          {t.save}
        </button>
        <button type="button" onClick={onDone} disabled={pending} className="btn-quiet">
          {t.cancel}
        </button>
      </div>
    </div>
  );
}
