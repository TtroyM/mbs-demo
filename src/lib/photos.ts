import type { StaticImageData } from "next/image";
import steelFrameRed from "@/assets/photos/steel-frame-red.jpg";
import steelFrameTexture from "@/assets/photos/steel-frame-texture.jpg";
import bannerCanopy from "@/assets/photos/banner-canopy.jpg";
import bannerPavilion from "@/assets/photos/banner-pavilion.jpg";
import bannerSteelSky from "@/assets/photos/banner-steel-sky.jpg";
import bannerSunsetBuild from "@/assets/photos/banner-sunset-build.jpg";
import bannerTwoStory from "@/assets/photos/banner-two-story.jpg";
import bannerWarehouse from "@/assets/photos/banner-warehouse.jpg";

/*
 * Our own job photos, used as backdrops. Each was resized, compressed and
 * stripped of all metadata (no GPS location) before being added. Imported
 * statically, so Next.js serves small WebP/AVIF copies with a blur placeholder.
 * To add one: drop a prepared JPEG in src/assets/photos and import it here.
 */

/** Sign-in page backdrop: red steel frame against the sky. */
export const signInPhoto = steelFrameRed;

/** Faint steel texture at the foot of the desktop menu. */
export const sidebarTexture = steelFrameTexture;

/**
 * Slim banner at the top of each main section. Each page keeps its own photo so
 * people learn to recognize where they are. Settings stays plain on purpose.
 */
export const sectionPhotos = {
  labor: bannerSunsetBuild,
  profit: bannerWarehouse,
  expenses: bannerCanopy,
  calendar: bannerTwoStory,
  employees: bannerPavilion,
  careerLadder: bannerSteelSky,
  invoices: steelFrameRed,
} satisfies Record<string, StaticImageData>;

/** Dashboard banners. One per day, so the app feels alive without loading more. */
const BANNERS: StaticImageData[] = [
  bannerSunsetBuild,
  bannerPavilion,
  bannerTwoStory,
  bannerSteelSky,
  bannerWarehouse,
  bannerCanopy,
];

/** The banner for a given day (YYYY-MM-DD). Same all day, changes at midnight. */
export function bannerFor(isoDate: string): StaticImageData {
  const day = Math.floor(Date.parse(`${isoDate}T00:00:00Z`) / 86_400_000);
  return BANNERS[((day % BANNERS.length) + BANNERS.length) % BANNERS.length];
}
