import type { StaticImageData } from "next/image";
import type { ReactNode } from "react";
import { PhotoBanner } from "@/components/ui/photo-banner";

/**
 * Page title set like a job-site sign: tall condensed type, the one loud element on each page.
 * Main sections pass a job photo and get a slim photo banner; forms and detail pages stay plain.
 */
export function PageHeader({
  title,
  description,
  photo,
  action,
}: {
  title: string;
  description?: string;
  photo?: StaticImageData;
  action?: ReactNode;
}) {
  if (photo) return <PhotoBanner photo={photo} title={title} description={description} action={action} />;

  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="font-display text-4xl leading-none font-semibold text-brand-green-dark sm:text-[2.75rem]">
          {title}
        </h1>
        {/* Short yellow marker under the title, the same stripe as on the sign-in page. */}
        <div aria-hidden className="mt-3 h-1 w-12 rounded-full bg-brand-yellow" />
        {description && <p className="mt-3 max-w-prose text-[15px] text-slate-600">{description}</p>}
      </div>
      {action}
    </div>
  );
}
