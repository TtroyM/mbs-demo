// File names for downloaded job photos. Safe to import from server and client code.

/** "Smith Barn #2" -> "Smith-Barn-2". Plain letters and numbers only, so every phone and computer takes it. */
export function fileSafe(name: string): string {
  const safe = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return safe || "job";
}

/** "Smith-Barn-2026-12-02-1a2b3c4d.jpg": job, day added, and a piece of the id so names never clash. */
export function photoFileName(jobName: string, createdAt: string, id: string): string {
  return `${fileSafe(jobName)}-${createdAt.slice(0, 10)}-${id.replace(/-/g, "").slice(0, 8)}.jpg`;
}
