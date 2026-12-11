import type { NextRequest } from "next/server";
import { can } from "@/lib/auth";
import { getSessionUser } from "@/lib/auth/current-user";
import { getJobPhotoBytes, getJobPhotoDownload } from "@/lib/data/job-photos";
import { photoFileName } from "@/lib/photo-files";

/**
 * One job photo as a JPEG. ?size=thumb gives the small copy for cards;
 * ?download=1 gives the full photo as a file to save, named after the job.
 * Only for signed-in people who can see Labor. A photo never changes once
 * saved (a new one gets a new id), so the browser may keep it for a long time,
 * but only in its own private cache, never a shared one.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user || !can(user, "labor:view")) return new Response("Not found", { status: 404 });

  const { id } = await params;
  const headers = {
    "Content-Type": "image/jpeg",
    "Cache-Control": "private, max-age=31536000, immutable",
  };

  if (request.nextUrl.searchParams.get("download") === "1") {
    const photo = await getJobPhotoDownload(id);
    if (!photo) return new Response("Not found", { status: 404 });
    const name = photoFileName(photo.jobName, photo.createdAt, id);
    return new Response(Buffer.from(photo.bytes), {
      headers: { ...headers, "Content-Disposition": `attachment; filename="${name}"` },
    });
  }

  const size = request.nextUrl.searchParams.get("size") === "thumb" ? "thumb" : "full";
  const bytes = await getJobPhotoBytes(id, size);
  if (!bytes) return new Response("Not found", { status: 404 });

  return new Response(Buffer.from(bytes), {
    headers: { ...headers, "Content-Disposition": "inline" },
  });
}
