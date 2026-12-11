// Role definitions. Safe to import from both server and client code.

export const ROLES = ["owner", "admin", "bookkeeper", "foreman", "laborer"] as const;

export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  bookkeeper: "Bookkeeper",
  foreman: "Foreman",
  laborer: "Laborer",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}
