"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { removeJobPhoto, saveJobPhotoNote, uploadJobPhoto } from "@/app/(app)/labor/photo-actions";
import { Icon } from "@/components/ui/icons";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDate } from "@/lib/format";
import { useLanguage } from "@/lib/i18n/client";
import { photoWords } from "@/lib/i18n/words/photos";
import { fileSafe, photoFileName } from "@/lib/photo-files";
import { makeZip, type ZipEntry } from "@/lib/zip";

export interface PhotoInfo {
  id: string;
  uploadedByName: string;
  createdAt: string;
  /** What was done that day. May be empty. */
  note: string;
  /** Photos added together share a batch. Null for photos added before batches. */
  batchId: string | null;
}

// Sizes the phone shrinks each photo to before sending. Re-drawing the photo on
// a canvas also leaves behind all of its metadata, including GPS location.
// The server's limits (lib/data/job-photos.ts) sit a little above these.
const FULL_EDGE = 1600;
const THUMB_EDGE = 480;
const FULL_TARGET_BYTES = 650_000;
const MAX_NOTE_LENGTH = 2000;

const fullUrl = (id: string) => `/api/job-photos/${id}`;
const thumbUrl = (id: string) => `/api/job-photos/${id}?size=thumb`;
const downloadUrl = (id: string) => `/api/job-photos/${id}?download=1`;

class PhotoError extends Error {
  constructor(public kind: "notImage" | "unreadable" | "tooBig") {
    super(kind);
  }
}

function toJpeg(bitmap: ImageBitmap, edge: number, quality: number): Promise<{ blob: Blob; w: number; h: number }> {
  const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new PhotoError("unreadable");
  ctx.drawImage(bitmap, 0, 0, w, h);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve({ blob, w, h }) : reject(new PhotoError("unreadable"))),
      "image/jpeg",
      quality,
    ),
  );
}

/** Shrinks a photo to a viewing copy and a card thumbnail. */
async function prepare(file: File) {
  const looksLikePhoto = file.type.startsWith("image/") || /\.(heic|heif|jpe?g|png|webp)$/i.test(file.name);
  if (!looksLikePhoto) throw new PhotoError("notImage");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file); // turns the photo upright from its camera orientation
  } catch {
    throw new PhotoError("unreadable");
  }
  try {
    let full = await toJpeg(bitmap, FULL_EDGE, 0.82);
    for (const [edge, q] of [
      [FULL_EDGE, 0.7],
      [1280, 0.7],
      [1024, 0.65],
    ] as const) {
      if (full.blob.size <= FULL_TARGET_BYTES) break;
      full = await toJpeg(bitmap, edge, q);
    }
    if (full.blob.size > FULL_TARGET_BYTES) throw new PhotoError("tooBig");
    const thumb = await toJpeg(bitmap, THUMB_EDGE, 0.75);
    return { full, thumb };
  } finally {
    bitmap.close();
  }
}

/** Photos added together, with their note. Older photos without a batch group by day and person. */
interface PhotoGroup {
  key: string;
  date: string;
  uploadedByName: string;
  note: string;
  /** Each photo with its place in the full list (for the viewer). */
  items: { photo: PhotoInfo; index: number }[];
}

function groupPhotos(photos: PhotoInfo[]): PhotoGroup[] {
  const groups = new Map<string, PhotoGroup>();
  photos.forEach((photo, index) => {
    const date = photo.createdAt.slice(0, 10);
    const key = photo.batchId ?? `${date}|${photo.uploadedByName}`;
    let g = groups.get(key);
    if (!g) {
      g = { key, date, uploadedByName: photo.uploadedByName, note: photo.note, items: [] };
      groups.set(key, g);
    }
    if (!g.note && photo.note) g.note = photo.note;
    g.items.push({ photo, index });
  });
  return [...groups.values()];
}

/** Saves a file the browser already has, the way a download link would. */
function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** On a phone that can share files, saving goes through the share sheet ("Save to Photos"). */
function canShareFiles(files: File[]): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.canShare === "function" &&
    window.matchMedia("(pointer: coarse)").matches &&
    navigator.canShare({ files })
  );
}

type Status = { tone: "info" | "ok" | "error"; text: string } | null;

export function JobPhotos({
  jobId,
  jobName,
  photos,
  canAdd,
  canRemove,
}: {
  jobId: string;
  jobName: string;
  photos: PhotoInfo[];
  canAdd: boolean;
  canRemove: boolean;
}) {
  const lang = useLanguage();
  const t = photoWords[lang];
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const [viewing, setViewing] = useState<number | null>(null);
  const [staged, setStaged] = useState<File[] | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [shareFiles, setShareFiles] = useState<File[] | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // One batch per set of picked photos, kept if a retry is needed, so they stay together with their note.
  const batchId = useRef("");
  const groups = useMemo(() => groupPhotos(photos), [photos]);

  function onPick(files: FileList | null) {
    if (!files || files.length === 0) return;
    setStaged([...files]);
    batchId.current = crypto.randomUUID();
    setStatus(null);
    setShareFiles(null);
    if (input.current) input.current.value = "";
  }

  function cancelStaged() {
    setStaged(null);
    setDraft("");
  }

  async function onUpload() {
    if (!staged) return;
    const list = staged;
    const note = draft.trim();
    setBusy(true);
    let added = 0;
    try {
      for (const [i, file] of list.entries()) {
        setStatus({ tone: "info", text: t.adding(i + 1, list.length) });
        let prepared;
        try {
          prepared = await prepare(file);
        } catch (err) {
          const kind = err instanceof PhotoError ? err.kind : "unreadable";
          setStatus({ tone: "error", text: t.err[kind] });
          return;
        }
        const fd = new FormData();
        fd.set("jobId", jobId);
        fd.set("image", prepared.full.blob, "photo.jpg");
        fd.set("thumb", prepared.thumb.blob, "thumb.jpg");
        fd.set("width", String(prepared.full.w));
        fd.set("height", String(prepared.full.h));
        fd.set("note", note);
        fd.set("batchId", batchId.current);
        let result;
        try {
          result = await uploadJobPhoto(fd);
        } catch {
          result = { ok: false as const, error: t.err.failed };
        }
        if (!result.ok) {
          setStatus({ tone: "error", text: result.error });
          return;
        }
        added++;
      }
      setStatus({ tone: "ok", text: t.added(added) });
      setStaged(null);
      setDraft("");
    } finally {
      setBusy(false);
      // Photos that made it in stay in; take them off the list so a retry doesn't add them twice.
      if (added > 0) setStaged((s) => (s && s.length > added ? s.slice(added) : s));
    }
  }

  function onRemove(id: string) {
    if (!window.confirm(t.confirmRemove)) return;
    setViewing(null);
    startTransition(async () => {
      const result = await removeJobPhoto(id);
      if (!result.ok) setStatus({ tone: "error", text: result.error });
    });
  }

  /** Downloads photos: one as a .jpg, several as one .zip with their notes, or to the phone's photos. */
  async function onDownload(list: PhotoInfo[]) {
    setShareFiles(null);
    const phone = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    if (list.length === 1 && !phone) {
      const a = document.createElement("a");
      a.href = downloadUrl(list[0].id);
      a.download = photoFileName(jobName, list[0].createdAt, list[0].id);
      document.body.append(a);
      a.click();
      a.remove();
      return;
    }

    setBusy(true);
    try {
      const entries: ZipEntry[] = [];
      for (const [i, p] of list.entries()) {
        setStatus({ tone: "info", text: t.preparing(i + 1, list.length) });
        const res = await fetch(fullUrl(p.id));
        if (!res.ok) throw new Error(String(res.status));
        entries.push({
          name: photoFileName(jobName, p.createdAt, p.id),
          data: new Uint8Array(await res.arrayBuffer()),
          date: new Date(p.createdAt),
        });
      }

      const files = entries.map((e) => new File([e.data as BlobPart], e.name, { type: "image/jpeg" }));
      if (canShareFiles(files)) {
        // Sharing needs a fresh tap, so offer a button rather than opening the sheet after the wait.
        setShareFiles(files);
        setStatus({ tone: "ok", text: t.shareReadyIntro });
        return;
      }

      const ids = new Set(list.map((p) => p.id));
      const notes = groups
        .filter((g) => g.note && g.items.some((it) => ids.has(it.photo.id)))
        .map((g) => `${t.notesFileEntry(formatDate(g.date, lang), g.uploadedByName)}\n${g.note}`);
      if (notes.length > 0) {
        const text = `${t.notesFileHeading(jobName)}\n\n${notes.join("\n\n")}\n`;
        entries.push({ name: t.notesFileName, data: new TextEncoder().encode(text) });
      }
      saveBlob(makeZip(entries), `${fileSafe(jobName)}-photos.zip`);
      setStatus({ tone: "ok", text: t.downloaded(list.length) });
    } catch {
      setStatus({ tone: "error", text: t.err.downloadFailed });
    } finally {
      setBusy(false);
    }
  }

  async function onShare() {
    if (!shareFiles) return;
    try {
      await navigator.share({ files: shareFiles, title: jobName });
      setShareFiles(null);
      setStatus(null);
    } catch (err) {
      if ((err as Error)?.name !== "AbortError") setStatus({ tone: "error", text: t.err.downloadFailed });
    }
  }

  return (
    <section aria-labelledby="photos-heading" className="mb-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h3 id="photos-heading" className="font-display text-2xl font-semibold text-brand-green-dark">
          {t.title}
          {photos.length > 0 && (
            <span className="ml-2 font-sans text-base font-normal text-slate-500">{t.count(photos.length)}</span>
          )}
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          {photos.length > 1 && (
            <button type="button" onClick={() => onDownload(photos)} disabled={busy} className="btn-secondary">
              <Icon name="download" className="h-5 w-5" />
              {t.downloadAll}
            </button>
          )}
          {canAdd && !staged && (
            <label
              className={`btn-primary cursor-pointer has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-brand-yellow ${busy ? "pointer-events-none opacity-60" : ""}`}
            >
              <Icon name="camera" className="h-5 w-5" />
              {t.add}
              <input
                ref={input}
                type="file"
                accept="image/*"
                multiple
                disabled={busy}
                className="sr-only"
                onChange={(e) => onPick(e.target.files)}
              />
            </label>
          )}
        </div>
      </div>

      {staged && (
        <StagedPhotos
          files={staged}
          note={draft}
          onNote={setDraft}
          busy={busy}
          onUpload={onUpload}
          onCancel={cancelStaged}
          onPick={onPick}
        />
      )}

      <div role="status" aria-live="polite" className={status || shareFiles ? "mb-3" : "sr-only"}>
        {status && (
          <p
            className={`text-[15px] ${
              status.tone === "error"
                ? "font-semibold text-red-700"
                : status.tone === "ok"
                  ? "text-brand-green-dark"
                  : "text-slate-600"
            }`}
          >
            {status.text}
          </p>
        )}
        {shareFiles && (
          <button type="button" onClick={onShare} className="btn-primary mt-2">
            <Icon name="download" className="h-5 w-5" />
            {t.shareReady(shareFiles.length)}
          </button>
        )}
      </div>

      {photos.length === 0 ? (
        !staged && <EmptyState compact icon="camera" body={canAdd ? t.empty : t.emptyViewOnly} />
      ) : (
        <ol className="space-y-4">
          {groups.map((g) => (
            <li key={g.key} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
              <div className="mb-2 flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">{formatDate(g.date, lang)}</p>
                  <p className="text-sm text-slate-600">
                    {t.groupLine(g.uploadedByName, g.items.length)}
                  </p>
                </div>
                <div className="-mr-2 flex flex-wrap items-center">
                  {canAdd && editing !== g.key && (
                    <button type="button" onClick={() => setEditing(g.key)} className="btn-quiet">
                      <Icon name="pencil" className="h-4 w-4" />
                      {g.note ? t.editNote : t.addNote}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDownload(g.items.map((it) => it.photo))}
                    disabled={busy}
                    className="btn-quiet"
                  >
                    <Icon name="download" className="h-4 w-4" />
                    {t.downloadThese(g.items.length)}
                  </button>
                </div>
              </div>

              {editing === g.key ? (
                <NoteEditor
                  jobId={jobId}
                  photoIds={g.items.map((it) => it.photo.id)}
                  note={g.note}
                  onDone={(text) => {
                    setEditing(null);
                    if (text !== null) setStatus({ tone: "ok", text });
                  }}
                />
              ) : (
                g.note && <p className="mb-3 text-[15px] whitespace-pre-line text-slate-800">{g.note}</p>
              )}

              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {g.items.map(({ photo, index }) => (
                  <li key={photo.id}>
                    <button
                      type="button"
                      onClick={() => setViewing(index)}
                      className="group relative block aspect-[4/3] w-full overflow-hidden rounded-lg bg-slate-200 shadow-sm ring-1 ring-slate-900/5"
                    >
                      {/* Served by our own route, already sized for cards, so a plain img is right here. */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={thumbUrl(photo.id)}
                        alt={t.photoAlt(jobName, photos.length - index)}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
                      />
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}

      {viewing !== null && photos[viewing] && (
        <Viewer
          photos={photos}
          index={viewing}
          jobName={jobName}
          onIndex={setViewing}
          onClose={() => setViewing(null)}
          onRemove={canRemove ? onRemove : undefined}
        />
      )}
    </section>
  );
}

/** Photos picked but not sent yet: small previews, the day's note, and the button to add them. */
function StagedPhotos({
  files,
  note,
  onNote,
  busy,
  onUpload,
  onCancel,
  onPick,
}: {
  files: File[];
  note: string;
  onNote: (v: string) => void;
  busy: boolean;
  onUpload: () => void;
  onCancel: () => void;
  onPick: (files: FileList | null) => void;
}) {
  const lang = useLanguage();
  const t = photoWords[lang];
  const [previews, setPreviews] = useState<string[]>([]);

  useEffect(() => {
    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [files]);

  return (
    <div className="mb-4 rounded-xl border border-brand-green/30 bg-white p-4 shadow-sm">
      <p className="mb-2 font-semibold text-slate-900">{t.ready(files.length)}</p>
      <ul className="mb-4 flex flex-wrap gap-2">
        {previews.map((src, i) => (
          <li key={src} className="h-16 w-16 overflow-hidden rounded-md bg-slate-200 ring-1 ring-slate-900/5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={files[i]?.name ?? ""} className="h-full w-full object-cover" />
          </li>
        ))}
      </ul>
      <label htmlFor="photo-note" className="mb-1 block font-medium text-slate-800">
        {t.noteLabel}
      </label>
      <p id="photo-note-hint" className="mb-2 text-sm text-slate-600">
        {t.noteHint}
      </p>
      <textarea
        id="photo-note"
        aria-describedby="photo-note-hint"
        value={note}
        onChange={(e) => onNote(e.target.value)}
        maxLength={MAX_NOTE_LENGTH}
        rows={3}
        placeholder={t.notePlaceholder}
        disabled={busy}
        className="field mb-3 min-h-24"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={onUpload} disabled={busy} className="btn-primary">
          <Icon name="camera" className="h-5 w-5" />
          {t.upload(files.length)}
        </button>
        <label className={`btn-secondary cursor-pointer has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-brand-yellow ${busy ? "pointer-events-none opacity-60" : ""}`}>
          {t.chooseDifferent}
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={busy}
            className="sr-only"
            onChange={(e) => onPick(e.target.files)}
          />
        </label>
        <button type="button" onClick={onCancel} disabled={busy} className="btn-quiet">
          {t.cancel}
        </button>
      </div>
    </div>
  );
}

/** Edits the note on a group of photos. onDone gets the message to show, or null when cancelled. */
function NoteEditor({
  jobId,
  photoIds,
  note,
  onDone,
}: {
  jobId: string;
  photoIds: string[];
  note: string;
  onDone: (message: string | null) => void;
}) {
  const lang = useLanguage();
  const t = photoWords[lang];
  const [text, setText] = useState(note);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const id = `note-${photoIds[0]}`;

  function save() {
    const fd = new FormData();
    fd.set("jobId", jobId);
    fd.set("note", text);
    for (const p of photoIds) fd.append("photoId", p);
    startTransition(async () => {
      let result;
      try {
        result = await saveJobPhotoNote(fd);
      } catch {
        result = { ok: false as const, error: t.err.noteFailed };
      }
      if (result.ok) onDone(t.noteSaved);
      else setError(result.error);
    });
  }

  return (
    <div className="mb-3">
      <label htmlFor={id} className="sr-only">
        {t.noteLabel}
      </label>
      <textarea
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={MAX_NOTE_LENGTH}
        rows={3}
        placeholder={t.notePlaceholder}
        disabled={pending}
        autoFocus
        className="field mb-2 min-h-24"
      />
      {error && <p className="mb-2 text-[15px] font-semibold text-red-700">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={save} disabled={pending} className="btn-primary">
          {t.saveNote}
        </button>
        <button type="button" onClick={() => onDone(null)} disabled={pending} className="btn-quiet">
          {t.cancel}
        </button>
      </div>
    </div>
  );
}

/** Full-screen photo with previous/next. Arrow keys move, Escape closes. */
function Viewer({
  photos,
  index,
  jobName,
  onIndex,
  onClose,
  onRemove,
}: {
  photos: PhotoInfo[];
  index: number;
  jobName: string;
  onIndex: (i: number) => void;
  onClose: () => void;
  onRemove?: (id: string) => void;
}) {
  const lang = useLanguage();
  const t = photoWords[lang];
  const dialog = useRef<HTMLDialogElement>(null);
  const photo = photos[index];
  const go = useCallback(
    (step: number) => onIndex((index + step + photos.length) % photos.length),
    [index, photos.length, onIndex],
  );

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [go]);

  const navButton =
    "flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-2xl text-white hover:bg-white/20";

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && dialog.current.close()}
      aria-label={t.photoAlt(jobName, photos.length - index)}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/90 p-0 text-white backdrop:bg-black/70"
    >
      <div className="flex h-full flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <p className="min-w-0 text-sm text-white/80">
            {t.addedBy(photo.uploadedByName, formatDate(photo.createdAt.slice(0, 10), lang))}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href={downloadUrl(photo.id)}
              download={photoFileName(jobName, photo.createdAt, photo.id)}
              className="btn border border-white/30 text-white hover:bg-white/10"
            >
              <Icon name="download" className="h-4 w-4" />
              <span className="max-sm:sr-only">{t.download}</span>
            </a>
            {onRemove && (
              <button type="button" onClick={() => onRemove(photo.id)} className="btn border border-white/30 text-white hover:bg-white/10">
                <Icon name="trash" className="h-4 w-4" />
                <span className="max-sm:sr-only">{t.remove}</span>
              </button>
            )}
            <form method="dialog">
              <button type="submit" aria-label={t.close} className={navButton}>
                <Icon name="close" />
              </button>
            </form>
          </div>
        </div>
        {photo.note && (
          <p className="mx-4 mb-2 max-h-24 overflow-y-auto text-[15px] whitespace-pre-line text-white/90">{photo.note}</p>
        )}
        <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={photo.id}
            src={fullUrl(photo.id)}
            alt={t.photoAlt(jobName, photos.length - index)}
            className="max-h-full max-w-full animate-page-in rounded-md object-contain"
          />
        </div>
        {photos.length > 1 && (
          <div className="flex items-center justify-center gap-6 py-3">
            <button type="button" onClick={() => go(-1)} aria-label={t.previous} className={navButton}>
              ‹
            </button>
            <span className="text-sm text-white/80 tabular-nums">
              {index + 1} / {photos.length}
            </span>
            <button type="button" onClick={() => go(1)} aria-label={t.next} className={navButton}>
              ›
            </button>
          </div>
        )}
        <a
          href={fullUrl(photo.id)}
          target="_blank"
          rel="noopener"
          className="pb-3 text-center text-sm text-white/80 underline underline-offset-4"
        >
          {t.open}
        </a>
      </div>
    </dialog>
  );
}
