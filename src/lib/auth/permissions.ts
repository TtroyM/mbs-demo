import type { Role } from "./roles";
import type { User } from "./types";

/**
 * Every permission check in the app goes through `can()`.
 * To change who can do what, edit PERMISSIONS below; don't add role checks
 * like `user.role === "owner"` in pages or components.
 */

export type Permission =
  | "dashboard:view"
  | "employees:view"
  | "employees:edit"
  | "employees:remove"
  | "employees:view_pay"
  | "career_ladder:view"
  | "career_ladder:edit"
  | "invoices:view"
  | "invoices:edit"
  | "calendar:view"
  | "time_off:request"
  | "time_off:approve"
  | "time_off:view_team"
  | "settings:view"
  | "settings:manage_users"
  | "users:link_employee"
  | "users:invite"
  | "users:reset_password"
  | "labor:view"
  | "labor:edit_hours"
  | "labor:manage_jobs"
  | "labor:manage_crew"
  | "labor:view_financials"
  | "profit:view"
  | "expenses:enter"
  | "expenses:view_all"
  | "expenses:manage_all"
  | "overhead:view"
  | "overhead:manage"
  | "clock:view"
  | "clock:punch"
  | "clock:view_all"
  | "clock:view_locations"
  | "clock:edit";

const PERMISSIONS: Record<Permission, readonly Role[]> = {
  "dashboard:view": ["owner", "admin", "bookkeeper", "foreman", "laborer"],

  "employees:view": ["owner", "admin", "bookkeeper", "foreman"],
  "employees:edit": ["owner", "admin"],
  // Remove someone who no longer works here (crew or office), which also ends their login.
  // Their hours and history stay. An Admin can't remove an Admin (checked in the action).
  "employees:remove": ["owner", "admin"],
  "employees:view_pay": ["owner", "admin", "bookkeeper"],

  "career_ladder:view": ["owner", "admin", "bookkeeper", "foreman", "laborer"],
  "career_ladder:edit": ["owner", "admin"],

  "invoices:view": ["owner", "admin", "bookkeeper"],
  "invoices:edit": ["owner", "admin", "bookkeeper"],

  "calendar:view": ["owner", "admin", "bookkeeper", "foreman", "laborer"],
  "time_off:request": ["admin", "bookkeeper", "foreman", "laborer"],
  "time_off:approve": ["owner", "admin"],
  // See who's out on the calendar. Foremen can see it but not approve or deny.
  "time_off:view_team": ["owner", "admin", "foreman"],

  "settings:view": ["owner", "admin"],
  "settings:manage_users": ["owner"],
  "users:link_employee": ["owner", "admin"],
  // Sign-up is invite-only. Admins can invite any role except Owner (checked in the action).
  "users:invite": ["owner", "admin"],
  // Make a one-time reset link for someone who forgot their password. Admins can't reset
  // an Owner or another Admin (checked in the action).
  "users:reset_password": ["owner", "admin"],

  // Labor tab (replaces the cost breakdown spreadsheet).
  // Foremen run the crew's hours (their scorecard is hours against the estimate), so they see
  // and enter hours but never pay, budgets or profit. The bookkeeper reads hours and labor
  // cost for payroll and the books, but doesn't change hours, jobs or the crew.
  "labor:view": ["owner", "admin", "bookkeeper", "foreman"],
  "labor:edit_hours": ["owner", "admin", "foreman"],
  "labor:manage_jobs": ["owner", "admin"], // add jobs, change budget and status
  "labor:manage_crew": ["owner", "admin"], // add people, set pay rates
  // Pay rates, labor cost, budgets, profit and margin. Foremen see hours only.
  "labor:view_financials": ["owner", "admin", "bookkeeper"],
  // Profit and loss page: profit by job and by year.
  "profit:view": ["owner", "admin", "bookkeeper"],

  // Expenses tab. Foremen are the management role: they can log equipment and
  // other expenses, but don't see overhead (it includes a salary).
  "expenses:enter": ["owner", "admin", "bookkeeper", "foreman"],
  // Everyone's entries and the company totals. Foremen see only what they logged.
  "expenses:view_all": ["owner", "admin", "bookkeeper"],
  // Remove anyone's equipment or expense entry (everyone else can remove only their own).
  "expenses:manage_all": ["owner", "admin"],
  "overhead:view": ["owner", "admin", "bookkeeper"],
  "overhead:manage": ["owner", "admin"],

  // Time clock. Field crew clock in and out from their phones (location required);
  // the office sees everyone's shifts. Only the owner and admins see where people were,
  // and only they can fix or remove a shift.
  "clock:view": ["owner", "admin", "bookkeeper", "foreman", "laborer"],
  "clock:punch": ["foreman", "laborer"],
  "clock:view_all": ["owner", "admin", "bookkeeper"],
  "clock:view_locations": ["owner", "admin"],
  "clock:edit": ["owner", "admin"],
};

export function can(user: Pick<User, "role"> | null | undefined, permission: Permission): boolean {
  if (!user) return false;
  return PERMISSIONS[permission].includes(user.role);
}
