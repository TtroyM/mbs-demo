"use server";

import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentUser } from "./current-user";
import { getEmployeeById, setEmployeeRemoved } from "@/lib/data/employees";
import { timingSafeEqual } from "node:crypto";
import {
  acceptInvite,
  authenticate,
  createInvite,
  createPasswordReset,
  createUser,
  getUserById,
  hasAnyUsers,
  normalizeEmail,
  revokeInvite,
  setPassword,
  findDemoUser,
  setUserEmployee,
  setUserRemoved,
  setUserRole,
  redeemPasswordReset,
} from "./local/user-store";
import {
  checkInviteAllowed,
  checkSignInAllowed,
  recordInviteFailure,
  recordSignInFailure,
  recordSignInSuccess,
} from "./rate-limit";
import { can } from "./permissions";
import { isRole } from "./roles";
import { createSessionToken, SESSION_COOKIE, SESSION_MAX_AGE_SECONDS, sessionCookieOptions } from "./session";
import { getLanguage } from "@/lib/i18n/server";
import { authWords } from "@/lib/i18n/words/auth";
import { settingsWords } from "@/lib/i18n/words/settings";
import { DEMO_EMAIL_DOMAIN, isDemo } from "@/lib/demo";

/**
 * Sign in / sign up / sign out. Accounts live in the database's users table
 * (see lib/auth/local/user-store.ts); sessions are signed cookies (session.ts).
 */

export type AuthFormState = { error: string; email?: string; name?: string } | null;

const MIN_PASSWORD_LENGTH = 10;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Only allow redirects to paths inside this app. */
function safeNext(value: FormDataEntryValue | null): string {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/dashboard";
}

async function startSession(userId: string): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, await createSessionToken(userId), sessionCookieOptions(SESSION_MAX_AGE_SECONDS));
}

export async function signIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const t = authWords[await getLanguage()];
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: t.enterEmailAndPassword, email };

  const key = normalizeEmail(email);
  const locked = await checkSignInAllowed(key);
  if (locked) return { error: locked, email };

  const user = await authenticate(email, password);
  if (!user) {
    await recordSignInFailure(key);
    return { error: t.wrongCredentials, email };
  }

  await recordSignInSuccess(key);
  await startSession(user.id);
  redirect(safeNext(formData.get("next")));
}

/**
 * Demo only: one click signs in as the seeded login for a role, no password.
 * Does nothing on the real app (DEMO_MODE isn't set there, and it has no demo logins).
 */
export async function demoSignIn(formData: FormData): Promise<void> {
  if (!isDemo()) redirect("/login");
  const role = formData.get("role");
  const user = isRole(role) ? await findDemoUser(role, DEMO_EMAIL_DOMAIN) : null;
  if (!user) redirect("/login");
  await startSession(user.id);
  redirect("/dashboard");
}

/** Password rules, shared by invite sign-up and first-owner setup. Returns an error or null. */
function passwordProblem(password: string, confirm: string, t: (typeof authWords)["en"]): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return t.passwordTooShort(MIN_PASSWORD_LENGTH);
  if (password.length > 200) return t.passwordTooLong;
  if (password !== confirm) return t.passwordsDontMatch;
  return null;
}

/** Constant-time compare, so the setup code can't be guessed a character at a time. */
function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Sign-up is by invitation only. With an invite link, the person sets their
 * name and password and gets the role they were invited with. The only other
 * way in is setting up the very first account (the Owner) on a new install,
 * which in production needs the SETUP_CODE from the server settings.
 */
export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const t = authWords[await getLanguage()];
  const name = String(formData.get("name") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");
  const token = String(formData.get("invite") ?? "");
  const keep = { name };

  const locked = await checkInviteAllowed();
  if (locked) return { error: locked, ...keep };
  if (!name) return { error: t.enterYourName, ...keep };
  if (name.length > 100) return { error: t.nameTooLong, ...keep };
  const problem = passwordProblem(password, confirm, t);
  if (problem) return { error: problem, ...keep };

  if (token) {
    const result = await acceptInvite(token, { name, password });
    if (!result.ok) {
      await recordInviteFailure();
      return { error: result.error, ...keep };
    }
    await startSession(result.user.id);
    redirect("/dashboard");
  }

  // First-owner setup.
  const email = String(formData.get("email") ?? "").trim();
  if (await hasAnyUsers()) return { error: t.inviteOnlyUseLink, ...keep };
  if (!EMAIL_PATTERN.test(email) || email.length > 254) return { error: t.enterValidEmail, email, ...keep };
  const required = process.env.SETUP_CODE ?? "";
  if (process.env.NODE_ENV === "production") {
    if (required.length < 16) return { error: t.setupOff, ...keep };
    if (!sameSecret(String(formData.get("setupCode") ?? ""), required)) {
      await recordInviteFailure();
      return { error: t.setupCodeWrong, email, ...keep };
    }
  }
  const result = await createUser({ name, email, password });
  if (!result.ok) return { error: result.error, email, ...keep };
  await startSession(result.user.id);
  redirect("/dashboard");
}

/** A full link to a page of this site, at the address it is being used from. */
async function appLink(pathAndQuery: string): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}${pathAndQuery}`;
}

/**
 * Sets a new password from a reset link, then signs the person in. Bad
 * links count toward the same lockout as bad invite links.
 */
export async function resetPassword(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const t = authWords[await getLanguage()];
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  const locked = await checkInviteAllowed();
  if (locked) return { error: locked };
  const problem = passwordProblem(password, confirm, t);
  if (problem) return { error: problem };

  const result = await redeemPasswordReset(token, password);
  if (!result.ok) {
    await recordInviteFailure();
    return { error: result.error };
  }
  await recordSignInSuccess(result.user.email);
  await startSession(result.user.id);
  redirect("/dashboard");
}

export type ChangePasswordState = { ok: true; message: string } | { ok: false; error: string } | null;

/**
 * Anyone signed in can change their own password. They must give the current
 * one (wrong guesses count toward the same lockout as signing in). Every other
 * sign-in of theirs ends; this one carries on with a fresh session.
 */
export async function changeMyPassword(_prev: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const t = authWords[await getLanguage()];
  const user = await getCurrentUser();
  if (isDemo()) return { ok: false, error: t.demoOff };
  const current = String(formData.get("currentPassword") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  const key = normalizeEmail(user.email);
  const locked = await checkSignInAllowed(key);
  if (locked) return { ok: false, error: locked };
  if (!(await authenticate(user.email, current))) {
    await recordSignInFailure(key);
    return { ok: false, error: t.currentPasswordWrong };
  }
  const problem = passwordProblem(password, confirm, t);
  if (problem) return { ok: false, error: problem };
  if (password === current) return { ok: false, error: t.passwordSameAsOld };

  await setPassword(user.id, password);
  await recordSignInSuccess(key);
  await startSession(user.id);
  return { ok: true, message: t.passwordChanged };
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export type UserUpdateState = { ok: boolean; message: string } | null;

/** Owner and Admin: link a user to an employee record, or unlink them. */
export async function updateUserEmployee(_prev: UserUpdateState, formData: FormData): Promise<UserUpdateState> {
  const t = authWords[await getLanguage()];
  const actor = await getCurrentUser();
  if (!can(actor, "users:link_employee")) return { ok: false, message: t.cantLinkEmployees };
  if (isDemo()) return { ok: false, message: t.demoOff };

  const userId = String(formData.get("userId") ?? "");
  const employeeId = String(formData.get("employeeId") ?? "") || null;
  if (employeeId && !(await getEmployeeById(employeeId))) return { ok: false, message: t.employeeNotFound };

  const result = await setUserEmployee(userId, employeeId);
  if (!result.ok) return { ok: false, message: result.error };

  revalidatePath("/", "layout");
  return { ok: true, message: employeeId ? t.employeeLinked : t.employeeUnlinked };
}

/** Owner only: change another user's role. */
export async function updateUserRole(_prev: UserUpdateState, formData: FormData): Promise<UserUpdateState> {
  const t = authWords[await getLanguage()];
  const actor = await getCurrentUser();
  if (!can(actor, "settings:manage_users")) return { ok: false, message: t.cantManageUsers };
  if (isDemo()) return { ok: false, message: t.demoOff };

  const userId = String(formData.get("userId") ?? "");
  const role = formData.get("role");
  if (!isRole(role)) return { ok: false, message: t.unknownRole };

  const result = await setUserRole(userId, role);
  if (!result.ok) return { ok: false, message: result.error };

  revalidatePath("/", "layout");
  return { ok: true, message: t.roleUpdated };
}

// ---- invitations ---------------------------------------------------------------

export type InviteState = { ok: true; link: string; name: string } | { ok: false; error: string } | null;

/** Owner or Admin invites someone. Only an Owner can invite another Owner. */
export async function inviteUser(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const t = authWords[await getLanguage()];
  const actor = await getCurrentUser();
  if (!can(actor, "users:invite")) return { ok: false, error: t.onlyOwnerAdminInvite };
  if (isDemo()) return { ok: false, error: t.demoOff };

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const role = String(formData.get("role") ?? "");
  if (!name || name.length > 100) return { ok: false, error: t.enterTheirName };
  if (!EMAIL_PATTERN.test(email) || email.length > 254) return { ok: false, error: t.enterValidEmail };
  if (!isRole(role)) return { ok: false, error: t.chooseRole };
  if (role === "owner" && actor.role !== "owner") return { ok: false, error: t.onlyOwnerInvitesOwner };

  const result = await createInvite({ name, email, role, invitedByName: actor.name });
  if (!result.ok) return result;

  revalidatePath("/settings");
  return { ok: true, name, link: await appLink(`/signup?invite=${encodeURIComponent(result.token)}`) };
}

export async function cancelInvite(_prev: UserUpdateState, formData: FormData): Promise<UserUpdateState> {
  const t = authWords[await getLanguage()];
  const actor = await getCurrentUser();
  if (!can(actor, "users:invite")) return { ok: false, message: t.onlyOwnerAdminCancel };
  await revokeInvite(String(formData.get("id") ?? ""));
  revalidatePath("/settings");
  return { ok: true, message: t.inviteCancelled };
}

/**
 * Owner or Admin removes someone's sign-in (they left), or brings it back (form field
 * `restore`). A login linked to an employee record removes that person entirely, the
 * same as Remove on the Employees page; their hours and history stay either way.
 * Nobody removes themselves or an Owner, and only an Owner removes or restores an Admin.
 */
export async function setUserAccess(_prev: UserUpdateState, formData: FormData): Promise<UserUpdateState> {
  const t = settingsWords[await getLanguage()];
  const actor = await getCurrentUser();
  if (!can(actor, "employees:remove")) return { ok: false, message: t.cantRemoveUsers };
  // Each demo login is someone's "try it as..." button, so they stay.
  if (isDemo()) return { ok: false, message: authWords[await getLanguage()].demoOff };

  const restore = formData.get("restore") === "1";
  const target = await getUserById(String(formData.get("userId") ?? ""));
  if (!target) return { ok: false, message: t.userGone };
  if (target.id === actor.id) return { ok: false, message: t.cantRemoveYourself };
  if (target.role === "owner" && !restore) return { ok: false, message: t.cantRemoveOwner };
  if (target.role === "admin" && actor.role !== "owner") return { ok: false, message: t.onlyOwnerRemovesAdmin };

  const result = target.employeeId
    ? await setEmployeeRemoved(target.employeeId, !restore)
    : await setUserRemoved(target.id, !restore);
  if (!result.ok) return { ok: false, message: result.error };
  revalidatePath("/", "layout");
  return { ok: true, message: restore ? t.accessRestored : t.accessRemoved };
}

// ---- password reset links ------------------------------------------------------

export type ResetLinkState = { ok: true; link: string; name: string } | { ok: false; error: string } | null;

/**
 * Owner or Admin makes a one-time reset link for someone who forgot their
 * password. Only an Owner can reset an Owner's or another Admin's password,
 * so nobody can take over an account with more access than their own.
 */
export async function createResetLink(_prev: ResetLinkState, formData: FormData): Promise<ResetLinkState> {
  const t = settingsWords[await getLanguage()];
  const actor = await getCurrentUser();
  if (!can(actor, "users:reset_password")) return { ok: false, error: t.cantResetUsers };
  if (isDemo()) return { ok: false, error: authWords[await getLanguage()].demoOff };

  const target = await getUserById(String(formData.get("userId") ?? ""));
  if (!target) return { ok: false, error: t.userGone };
  if (actor.role !== "owner" && target.id !== actor.id) {
    if (target.role === "owner") return { ok: false, error: t.onlyOwnerResetsOwner };
    if (target.role === "admin") return { ok: false, error: t.onlyOwnerResetsAdmin };
  }

  const result = await createPasswordReset(target.id, actor.name);
  if (!result.ok) return result;
  return { ok: true, name: target.name, link: await appLink(`/reset-password?token=${encodeURIComponent(result.token)}`) };
}
