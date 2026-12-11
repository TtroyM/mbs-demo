"use server";

import { revalidatePath } from "next/cache";
import { can } from "@/lib/auth";
import { getCurrentUser } from "@/lib/auth/current-user";
import { isId } from "@/lib/db";
import {
  addJobPhoto,
  deleteJobPhoto,
  MAX_NOTE_LENGTH,
  MAX_PHOTO_BYTES,
  MAX_THUMB_BYTES,
  setJobPhotoNote,
} from "@/lib/data/job-photos";
import { getLanguage } from "@/lib/i18n/server";
import { photoWords } from "@/lib/i18n/words/photos";
import { authWords } from "@/lib/i18n/words/auth";
import { isDemo } from "@/lib/demo";

// The phone shrinks and re-encodes each photo as JPEG before sending it (see
// components/labor/job-photos.tsx). The server still checks everything.

export type PhotoResult = { ok: true } | { ok: false; error: string };

/** A real JPEG starts with FF D8 FF. */
const isJpeg = (b: Uint8Array) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

async function bytes(formData: FormData, name: string, max: number): Promise<Uint8Array | "missing" | "too-big"> {
  const file = formData.get(name);
  if (!(file instanceof File) || file.size === 0) return "missing";
  if (file.size > max) return "too-big";
  return new Uint8Array(await file.arrayBuffer());
}

/** The day's note: trimmed, line breaks kept, capped in length. Null if too long. */
function note(formData: FormData): string | null {
  const text = String(formData.get("note") ?? "").replace(/\r\n?/g, "\n").trim();
  return text.length <= MAX_NOTE_LENGTH ? text : null;
}

function dimension(formData: FormData, name: string): number | null {
  const n = Number(formData.get(name));
  return Number.isInteger(n) && n > 0 && n <= 4000 ? n : null;
}

export async function uploadJobPhoto(formData: FormData): Promise<PhotoResult> {
  const t = photoWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "labor:edit_hours")) return { ok: false, error: t.err.notAllowed };
  // A public demo doesn't take pictures from strangers.
  if (isDemo()) return { ok: false, error: authWords[await getLanguage()].demoOff };

  const jobId = String(formData.get("jobId") ?? "");
  if (!isId(jobId)) return { ok: false, error: t.err.noJob };

  const image = await bytes(formData, "image", MAX_PHOTO_BYTES);
  const thumb = await bytes(formData, "thumb", MAX_THUMB_BYTES);
  if (image === "too-big" || thumb === "too-big") return { ok: false, error: t.err.tooBig };
  if (image === "missing" || thumb === "missing" || !isJpeg(image) || !isJpeg(thumb)) {
    return { ok: false, error: t.err.notImage };
  }
  const width = dimension(formData, "width");
  const height = dimension(formData, "height");
  if (!width || !height) return { ok: false, error: t.err.notImage };
  const text = note(formData);
  if (text === null) return { ok: false, error: t.err.noteTooLong };
  const batchId = String(formData.get("batchId") ?? "");
  if (!isId(batchId)) return { ok: false, error: t.err.failed };

  const saved = await addJobPhoto({ jobId, image, thumb, width, height, uploadedByName: user.name, note: text, batchId });
  if (!saved.ok) return { ok: false, error: saved.reason === "too-many" ? t.err.tooMany : t.err.noJob };

  revalidatePath("/labor", "layout");
  return { ok: true };
}

export async function removeJobPhoto(photoId: string): Promise<PhotoResult> {
  const t = photoWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "labor:manage_jobs")) return { ok: false, error: t.err.notAllowedRemove };
  if (isDemo()) return { ok: false, error: authWords[await getLanguage()].demoOff };
  await deleteJobPhoto(photoId);
  revalidatePath("/labor", "layout");
  return { ok: true };
}

/** Changes the note on photos that were added together. */
export async function saveJobPhotoNote(formData: FormData): Promise<PhotoResult> {
  const t = photoWords[await getLanguage()];
  const user = await getCurrentUser();
  if (!can(user, "labor:edit_hours")) return { ok: false, error: t.err.notAllowedNote };
  const jobId = String(formData.get("jobId") ?? "");
  if (!isId(jobId)) return { ok: false, error: t.err.noJob };
  const text = note(formData);
  if (text === null) return { ok: false, error: t.err.noteTooLong };
  const ids = formData.getAll("photoId").map(String).filter(isId);
  if (ids.length === 0) return { ok: false, error: t.err.failed };
  await setJobPhotoNote(jobId, ids, text);
  revalidatePath("/labor", "layout");
  return { ok: true };
}
