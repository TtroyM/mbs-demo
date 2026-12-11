import Image, { type StaticImageData } from "next/image";
import type { ReactNode } from "react";

/**
 * One of our own job photos behind a page title, washed in brand green so white
 * text always reads, with the hazard stripe from the logo along the bottom.
 * The dashboard uses the tall size; section pages use the slim one so the
 * photo sets the mood without pushing the work down the screen.
 */
export function PhotoBanner({
  photo,
  eyebrow,
  title,
  description,
  action,
  size = "slim",
}: {
  photo: StaticImageData;
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** A button or link shown at the right on wide screens, under the text on phones. */
  action?: ReactNode;
  size?: "tall" | "slim";
}) {
  return (
    <section className="relative isolate mb-6 overflow-hidden rounded-xl bg-brand-green-deep text-white shadow-lg shadow-brand-green-deep/20 print:bg-transparent print:text-brand-green-dark print:shadow-none">
      <Image
        src={photo}
        alt=""
        fill
        placeholder="blur"
        fetchPriority="high"
        loading="eager"
        sizes="(min-width: 1280px) 1216px, (min-width: 1024px) calc(100vw - 288px), 100vw"
        className="-z-20 object-cover print:hidden"
      />
      <div
        aria-hidden
        className="absolute inset-0 -z-10 print:hidden bg-gradient-to-r from-brand-green-deep/95 via-brand-green-deep/75 to-brand-green-deep/10"
      />
      <div
        className={`flex flex-col gap-4 px-5 sm:flex-row sm:items-end sm:justify-between sm:px-8 ${
          size === "tall" ? "py-8 sm:py-12 lg:py-16" : "py-6 sm:py-8"
        }`}
      >
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-1 text-sm font-semibold tracking-wider text-brand-yellow uppercase">{eyebrow}</p>
          )}
          <h1
            className={`font-display leading-none font-semibold drop-shadow-sm ${
              size === "tall" ? "text-4xl sm:text-5xl" : "text-4xl sm:text-[2.75rem]"
            }`}
          >
            {title}
          </h1>
          {description && <p className="mt-3 max-w-prose text-[15px] text-green-50/90 print:text-slate-600">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {/* Job-site hazard stripe, from the stripes in the logo. */}
      <div
        aria-hidden
        className="h-1.5 print:hidden bg-[repeating-linear-gradient(-45deg,var(--color-brand-yellow)_0_10px,var(--color-brand-green-deep)_10px_20px)]"
      />
    </section>
  );
}
