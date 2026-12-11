import type { ReactNode } from "react";

/**
 * Remounts on every page change (layouts don't), so each page eases in instead
 * of snapping. Pure CSS; turned off for anyone who asks their device for less motion.
 */
export default function AppTemplate({ children }: { children: ReactNode }) {
  return <div className="animate-page-in">{children}</div>;
}
