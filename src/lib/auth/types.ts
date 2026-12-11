import type { Role } from "./roles";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** Links an app user to an employee record, if they are one. */
  employeeId: string | null;
}
