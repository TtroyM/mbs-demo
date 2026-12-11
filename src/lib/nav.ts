import type { Permission } from "@/lib/auth";
import type { IconName } from "@/components/ui/icons";
import type { commonWords } from "@/lib/i18n/words/common";

export interface NavItem {
  href: string;
  /** Key into commonWords[lang].nav. */
  labelKey: keyof (typeof commonWords)["en"]["nav"];
  icon: IconName;
  /** The sidebar only shows items the current user can access. */
  permission: Permission;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", labelKey: "dashboard", icon: "dashboard", permission: "dashboard:view" },
  { href: "/clock", labelKey: "clock", icon: "clock", permission: "clock:view" },
  { href: "/labor", labelKey: "labor", icon: "labor", permission: "labor:view" },
  { href: "/profit", labelKey: "profit", icon: "profit", permission: "profit:view" },
  { href: "/expenses", labelKey: "expenses", icon: "expenses", permission: "expenses:enter" },
  { href: "/calendar", labelKey: "calendar", icon: "calendar", permission: "calendar:view" },
  { href: "/employees", labelKey: "employees", icon: "employees", permission: "employees:view" },
  { href: "/career-ladder", labelKey: "careerLadder", icon: "ladder", permission: "career_ladder:view" },
  { href: "/invoices", labelKey: "invoices", icon: "invoices", permission: "invoices:view" },
  { href: "/settings", labelKey: "settings", icon: "settings", permission: "settings:view" },
];
