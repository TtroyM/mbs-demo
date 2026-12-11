// Client-safe exports. Server code imports getCurrentUser / getSessionUser from
// "@/lib/auth/current-user" directly so it never ends up in a client bundle.
export { ROLES, ROLE_LABELS, isRole, type Role } from "./roles";
export { can, type Permission } from "./permissions";
export type { User } from "./types";
