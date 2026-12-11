import { localeFor, type Language } from "@/lib/i18n";
import { commonWords } from "@/lib/i18n/words/common";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatCurrency(amount: number): string {
  return usd.format(amount);
}

/** Formats an ISO date (YYYY-MM-DD) without timezone shifting. */
export function formatDate(isoDate: string, lang: Language = "en"): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(localeFor(lang), {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** "in_progress" -> "In progress" */
export function formatStatus(status: string): string {
  const s = status.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** English labels. In the UI use commonWords[lang].timeOffType instead. */
export const TIME_OFF_TYPE_LABELS = {
  vacation: "Vacation",
  sick: "Sick",
  unpaid: "Unpaid",
} as const satisfies Record<import("@/lib/types").TimeOffType, string>;

/** 16 -> "16 hrs (2 days)" / "16 h (2 días)" */
export function formatHours(hours: number, lang: Language = "en"): string {
  const t = commonWords[lang];
  const days = hours / 8;
  const dayText = Number.isInteger(days) ? `${days} ${days === 1 ? t.day : t.days}` : `${days.toFixed(1)} ${t.days}`;
  return `${hours} ${t.hrs} (${dayText})`;
}
