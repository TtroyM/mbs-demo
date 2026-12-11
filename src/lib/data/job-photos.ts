import "server-only";
import { db, isId, iso } from "@/lib/db";

/**
 * Job photos (table job_photos). The bytes stay in the database and are served
 * by /api/job-photos/[id] to signed-in people who can see Labor.
 *
 * Until `npm run db:setup` has added the table, reads come back empty instead
 * of breaking the Labor pages. Until it has added the note and batch columns,
 * photos read without them.
 */

export interface JobPhoto {
  id: string;
  jobId: string;
  width: number;
  height: number;
  uploadedByName: string;
  createdAt: string;
  /** What was done that day, typed when the photos were added. May be empty. */
  note: string;
  /** Photos added together share a batch (and its note). Null for photos added before batches. */
  batchId: string | null;
}

/** Upload limits. The phone shrinks photos well under these first. */
export const MAX_PHOTO_BYTES = 700_000;
export const MAX_THUMB_BYTES = 120_000;
export const MAX_PHOTOS_PER_JOB = 60;
export const MAX_NOTE_LENGTH = 2000;

const code = (err: unknown) => (err as { code?: string })?.code;
const missingTable = (err: unknown) => code(err) === "42P01";
const missingColumn = (err: unknown) => code(err) === "42703";

async function orEmpty<T>(read: () => Promise<T>, empty: T): Promise<T> {
  try {
    return await read();
  } catch (err) {
    if (missingTable(err)) return empty;
    throw err;
  }
}

function toPhoto(r: Record<string, unknown>): JobPhoto {
  return {
    id: r.id as string,
    jobId: r.job_id as string,
    width: r.width as number,
    height: r.height as number,
    uploadedByName: r.uploaded_by_name as string,
    createdAt: iso(r.created_at as Date),
    note: (r.note as string | undefined) ?? "",
    batchId: (r.batch_id as string | null | undefined) ?? null,
  };
}

/** A job's photos, newest first. */
export async function getJobPhotos(jobId: string): Promise<JobPhoto[]> {
  if (!isId(jobId)) return [];
  return orEmpty(async () => {
    const sql = db();
    try {
      const rows = await sql`
        select id, job_id, width, height, uploaded_by_name, created_at, note, batch_id
        from job_photos where job_id = ${jobId} order by created_at desc`;
      return rows.map(toPhoto);
    } catch (err) {
      if (!missingColumn(err)) throw err;
      const rows = await sql`
        select id, job_id, width, height, uploaded_by_name, created_at
        from job_photos where job_id = ${jobId} order by created_at desc`;
      return rows.map(toPhoto);
    }
  }, []);
}

/** The newest photo of each job that has one, for the job cards. */
export async function getCoverPhotos(): Promise<Map<string, JobPhoto>> {
  return orEmpty(async () => {
    const rows = await db()`
      select distinct on (job_id) id, job_id, width, height, uploaded_by_name, created_at
      from job_photos order by job_id, created_at desc`;
    return new Map(rows.map((r) => [r.job_id as string, toPhoto(r)]));
  }, new Map());
}

/** The newest photos across every job, newest first, for the dashboard. */
export async function getRecentPhotos(limit: number): Promise<JobPhoto[]> {
  return orEmpty(async () => {
    const rows = await db()`
      select id, job_id, width, height, uploaded_by_name, created_at
      from job_photos order by created_at desc limit ${limit}`;
    return rows.map(toPhoto);
  }, []);
}

/** The JPEG bytes of one photo, or null if there's no such photo. */
export async function getJobPhotoBytes(id: string, size: "full" | "thumb"): Promise<Uint8Array | null> {
  if (!isId(id)) return null;
  return orEmpty(async () => {
    const rows =
      size === "thumb"
        ? await db()`select thumb as bytes from job_photos where id = ${id}`
        : await db()`select image as bytes from job_photos where id = ${id}`;
    return rows[0] ? (rows[0].bytes as Uint8Array) : null;
  }, null);
}

/** The full-size photo with what's needed to name the downloaded file. */
export async function getJobPhotoDownload(
  id: string,
): Promise<{ bytes: Uint8Array; jobName: string; createdAt: string } | null> {
  if (!isId(id)) return null;
  return orEmpty(async () => {
    const [row] = await db()`
      select p.image, p.created_at, j.name as job_name
      from job_photos p join jobs j on j.id = p.job_id
      where p.id = ${id}`;
    return row
      ? { bytes: row.image as Uint8Array, jobName: row.job_name as string, createdAt: iso(row.created_at as Date) }
      : null;
  }, null);
}

export async function addJobPhoto(photo: {
  jobId: string;
  image: Uint8Array;
  thumb: Uint8Array;
  width: number;
  height: number;
  uploadedByName: string;
  note: string;
  batchId: string;
}): Promise<{ ok: true } | { ok: false; reason: "no-job" | "too-many" }> {
  const sql = db();
  const [job] = await sql`select id from jobs where id = ${photo.jobId}`;
  if (!job) return { ok: false, reason: "no-job" };
  const [{ count }] = await sql`select count(*)::int as count from job_photos where job_id = ${photo.jobId}`;
  if (count >= MAX_PHOTOS_PER_JOB) return { ok: false, reason: "too-many" };
  await sql`
    insert into job_photos (job_id, image, thumb, width, height, uploaded_by_name, note, batch_id)
    values (${photo.jobId}, ${Buffer.from(photo.image)}, ${Buffer.from(photo.thumb)},
            ${photo.width}, ${photo.height}, ${photo.uploadedByName}, ${photo.note}, ${photo.batchId})`;
  return { ok: true };
}

/** Sets the note on a group of photos of one job (the photos added together). */
export async function setJobPhotoNote(jobId: string, photoIds: string[], note: string): Promise<void> {
  const ids = photoIds.filter(isId);
  if (!isId(jobId) || ids.length === 0) return;
  const sql = db();
  await sql`update job_photos set note = ${note} where job_id = ${jobId} and id in ${sql(ids)}`;
}

export async function deleteJobPhoto(id: string): Promise<void> {
  if (!isId(id)) return;
  await db()`delete from job_photos where id = ${id}`;
}
