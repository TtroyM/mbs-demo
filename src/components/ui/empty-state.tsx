import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icons";

/**
 * What a list shows when there's nothing in it yet: an icon, one plain line on
 * what will show up here, and the button to get started where there is one.
 * `compact` is for small panels inside a page; the default is for main lists.
 */
export function EmptyState({
  icon,
  title,
  body,
  action,
  compact = false,
}: {
  icon: IconName;
  title?: string;
  body?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white/70 text-center ${
        compact ? "px-4 py-5" : "px-6 py-10"
      }`}
    >
      <span
        aria-hidden
        className={`flex items-center justify-center rounded-full bg-brand-green/10 text-brand-green ring-4 ring-brand-green/5 ${
          compact ? "h-10 w-10" : "h-14 w-14"
        }`}
      >
        <Icon name={icon} className={compact ? "h-5 w-5" : "h-7 w-7"} />
      </span>
      {title && <p className={`mt-3 font-semibold text-slate-800 ${compact ? "text-[15px]" : "text-lg"}`}>{title}</p>}
      {body && <p className={`max-w-md text-[15px] ${title ? "mt-1 text-slate-600" : "mt-3 text-slate-700"}`}>{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
