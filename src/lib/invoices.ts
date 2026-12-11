import type { Company } from "@/lib/types";

/**
 * Names printed at the top of an invoice for each billing company.
 * Change these if the legal names differ.
 */
export const COMPANY_NAMES: Record<Company, string> = {
  main: "May Construction LLC",
  subsidiary: "May Building Solutions LLC",
};

export const COMPANY_SHORT: Record<Company, string> = {
  main: "May Construction",
  subsidiary: "May Building Solutions",
};
