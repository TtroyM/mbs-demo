import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/icons";

export type Tone = "upcoming" | "waiting" | "done" | "problem" | "muted";

const TONE_CLASSES: Record<Tone, string> = {
  upcoming: "bg-brand-green/10 text-brand-green-dark ring-1 ring-inset ring-brand-green/30", // waiting on someone
  waiting: "bg-brand-yellow/40 text-brand-brown ring-1 ring-inset ring-brand-yellow", // needs someone to act
  done: "bg-brand-green text-white",
  problem: "bg-red-100 text-red-800 ring-1 ring-inset ring-red-300",
  muted: "bg-transparent text-slate-600 ring-1 ring-inset ring-slate-300",
};

/**
 * Status pill: the word always says the status; color and icon back it up, so
 * it still reads for someone who can't tell green from red. `live` adds a
 * softly pulsing dot for things happening right now (an ongoing job).
 */
export function Pill({
  tone,
  icon,
  live = false,
  size = "sm",
  children,
}: {
  tone: Tone;
  icon?: IconName;
  live?: boolean;
  size?: "sm" | "md";
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-semibold whitespace-nowrap ${
        size === "md" ? "px-2.5 py-0.5 text-sm" : "px-2 py-0.5 text-xs"
      } ${TONE_CLASSES[tone]}`}
    >
      {live && (
        <span aria-hidden className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-yellow opacity-75 motion-reduce:hidden" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-yellow" />
        </span>
      )}
      {icon && <Icon name={icon} className={size === "md" ? "h-4 w-4" : "h-3.5 w-3.5"} />}
      {children}
    </span>
  );
}
