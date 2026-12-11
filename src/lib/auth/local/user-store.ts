import "server-only";
import { createHash, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { db, isId, iso, locked, type Tx } from "@/lib/db";
import { getLanguage } from "@/lib/i18n/server";
import { authWords } from "@/lib/i18n/words/auth";
import type { Role } from "../roles";
import type { User } from "../types";

const words = async () => authWords[await getLanguage()];

/**
 * Logins and invites, in the database (tables users, invites). Passwords are
 * stored only as scrypt hashes; invite links only as SHA-256 hashes.
 */

/** What callers see of an invite (never the token or its hash). */
export interface Invite {
  id: string;
  name: string;
  email: string;
  role: Role;
  invitedByName: string;
  expiresAt: string;
}

export const INVITE_DAYS = 7;
/** How long a password reset link works. Short, because it hands over the account. */
export const RESET_HOURS = 24;

const LOCK = "users";

type Row = Record<string, unknown>;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const toUser = (r: Row): User => ({
  id: r.id as string,
  name: r.name as string,
  email: r.email as string,
  role: r.role as Role,
  employeeId: (r.employee_id as string | null) ?? null,
});

const toInvite = (r: Row): Invite => ({
  id: r.id as string,
  name: r.name as string,
  email: r.email as string,
  role: r.role as Role,
  invitedByName: r.invited_by_name as string,
  expiresAt: iso(r.expires_at as Date),
});

const scrypt = promisify(scryptCb) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>;
const KEY_LENGTH = 64;

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, KEY_LENGTH);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltB64, hashB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = await scrypt(password, Buffer.from(saltB64, "base64"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// A real hash to compare against when the email doesn't exist, so failed
// logins take the same time whether or not the account exists.
const dummyHashPromise = hashPassword(randomUUID());

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// ---- users -------------------------------------------------------------------

export async function getUserById(id: string): Promise<User | null> {
  if (!isId(id)) return null;
  const [row] = await db()`select * from users where id = ${id}`;
  return row ? toUser(row) : null;
}

/**
 * The user behind a session, unless the session started before their last
 * password change (a reset signs them out everywhere else).
 */
export async function getUserForSession(id: string, sessionStartedAt: number): Promise<User | null> {
  if (!isId(id)) return null;
  const [row] = await db()`select * from users where id = ${id}`;
  // A removed person's sign-ins stop working right away.
  if (!row || row.removed_at) return null;
  const changed = row.password_changed_at as Date | null;
  if (changed && changed.getTime() > sessionStartedAt) return null;
  return toUser(row);
}

/**
 * Sets a signed-in person's own new password. Stamps password_changed_at, so
 * every other sign-in of theirs (other phones, other computers) ends.
 */
export async function setPassword(userId: string, password: string): Promise<void> {
  if (!isId(userId)) return;
  const passwordHash = await hashPassword(password);
  // The app's clock, not the database's: new sessions are stamped with it too.
  await db()`update users set password_hash = ${passwordHash}, password_changed_at = ${new Date(Date.now())}
    where id = ${userId}`;
}

/** Everyone who can sign in (removed people left out). */
export async function listUsers(): Promise<User[]> {
  return (await db()`select * from users where removed_at is null order by name`).map(toUser);
}

/** Logins that were removed from the app, most recently removed first. */
export async function listRemovedUsers(): Promise<User[]> {
  return (await db()`select * from users where removed_at is not null order by removed_at desc`).map(toUser);
}

/** The login linked to an employee record, removed or not. */
export async function getUserByEmployeeId(employeeId: string): Promise<User | null> {
  if (!isId(employeeId)) return null;
  const [row] = await db()`select * from users where employee_id = ${employeeId}`;
  return row ? toUser(row) : null;
}

/**
 * Demo only: the seeded login for a role (the first one made, if there are several).
 * Only demo addresses count, so this finds nobody on the real database.
 */
export async function findDemoUser(role: Role, domain: string): Promise<User | null> {
  const [row] = await db()`
    select * from users
    where role = ${role} and removed_at is null and email like ${`%@${domain}`}
    order by created_at, email limit 1`;
  return row ? toUser(row) : null;
}

/** Names of the logins with the Foreman role: the only people a job can name as its foreman. */
export async function listForemanNames(): Promise<string[]> {
  return (await db()`select name from users where role = 'foreman' and removed_at is null order by name`).map(
    (r) => r.name as string,
  );
}

/** Returns the user if the email/password match, otherwise null. */
export async function authenticate(email: string, password: string): Promise<User | null> {
  const [found] = await db()`select * from users where email = ${normalizeEmail(email)}`;
  if (!found) {
    await verifyPassword(password, await dummyHashPromise);
    return null;
  }
  const matches = await verifyPassword(password, found.password_hash as string);
  // A removed person can't sign in, even with the right password.
  return matches && !found.removed_at ? toUser(found) : null;
}

export type CreateUserResult = { ok: true; user: User } | { ok: false; error: string };

/**
 * Creates the very first account, which becomes the Owner. Everyone after
 * that joins through an invite (see acceptInvite), with the role the inviter chose.
 */
export async function createUser(input: { name: string; email: string; password: string }): Promise<CreateUserResult> {
  const t = await words();
  const passwordHash = await hashPassword(input.password);
  return locked(LOCK, async (tx) => {
    const [{ count }] = await tx`select count(*)::int as count from users`;
    if (count > 0) return { ok: false, error: t.inviteOnlyAskOwner };
    const [row] = await tx`
      insert into users (name, email, role, password_hash)
      values (${input.name.trim()}, ${normalizeEmail(input.email)}, 'owner', ${passwordHash})
      returning *`;
    return { ok: true, user: toUser(row) };
  });
}

export type UpdateResult = { ok: true } | { ok: false; error: string };

/**
 * Links a user to an employee record (or unlinks with null). An employee can
 * be linked to at most one user. Callers must check the employee exists.
 */
export async function setUserEmployee(userId: string, employeeId: string | null): Promise<UpdateResult> {
  const t = await words();
  if (!isId(userId)) return { ok: false, error: t.userNotFound };
  return locked(LOCK, async (tx) => {
    const [target] = await tx`select id from users where id = ${userId}`;
    if (!target) return { ok: false, error: t.userNotFound };
    if (employeeId) {
      const [other] = await tx`select name from users where employee_id = ${employeeId} and id <> ${userId}`;
      if (other) return { ok: false, error: t.employeeAlreadyLinked(other.name as string) };
    }
    await tx`update users set employee_id = ${employeeId} where id = ${userId}`;
    return { ok: true };
  });
}

export async function setUserRole(userId: string, role: Role): Promise<UpdateResult> {
  const t = await words();
  if (!isId(userId)) return { ok: false, error: t.userNotFound };
  return locked(LOCK, async (tx) => {
    const [target] = await tx`select role from users where id = ${userId}`;
    if (!target) return { ok: false, error: t.userNotFound };
    const [{ owners }] = await tx`select count(*)::int as owners from users where role = 'owner'`;
    if (target.role === "owner" && role !== "owner" && owners === 1) {
      return { ok: false, error: t.needOneOwner };
    }
    await tx`update users set role = ${role} where id = ${userId}`;
    return { ok: true };
  });
}

/**
 * Removes a login from the app, or brings it back. A removed login can't sign in
 * (sessions already open end too) and drops off the lists, but the row stays, so
 * the person's time clock punches and time off stay. Owners can't be removed:
 * change their role first, so the company always has one.
 */
export async function setUserRemoved(userId: string, removed: boolean): Promise<UpdateResult> {
  const t = await words();
  if (!isId(userId)) return { ok: false, error: t.userNotFound };
  return locked(LOCK, (tx) => setUserRemovedIn(tx, userId, removed, t));
}

/** setUserRemoved inside a transaction the caller already holds. */
export async function setUserRemovedIn(
  tx: Tx,
  userId: string,
  removed: boolean,
  t: Awaited<ReturnType<typeof words>>,
): Promise<UpdateResult> {
  const [target] = await tx`select role from users where id = ${userId}`;
  if (!target) return { ok: false, error: t.userNotFound };
  if (removed && target.role === "owner") return { ok: false, error: t.cantRemoveOwner };
  await tx`update users set removed_at = ${removed ? new Date(Date.now()) : null} where id = ${userId}`;
  if (removed) await tx`delete from password_resets where user_id = ${userId}`;
  return { ok: true };
}

// ---- invitations -------------------------------------------------------------

export async function hasAnyUsers(): Promise<boolean> {
  return (await db()`select 1 from users limit 1`).length > 0;
}

export async function listInvites(): Promise<Invite[]> {
  return (await db()`select * from invites where expires_at > now() order by name`).map(toInvite);
}

export type InviteResult = { ok: true; token: string } | { ok: false; error: string };

/**
 * Creates (or replaces) an invite for this email and returns the one-time
 * link token. The token is shown once and never stored in readable form.
 */
export async function createInvite(input: {
  name: string;
  email: string;
  role: Role;
  invitedByName: string;
}): Promise<InviteResult> {
  const t = await words();
  const email = normalizeEmail(input.email);
  const token = randomBytes(32).toString("base64url");
  return locked(LOCK, async (tx) => {
    const [existing] = await tx`select removed_at from users where email = ${email}`;
    if (existing) return { ok: false, error: existing.removed_at ? t.emailRemoved : t.emailTaken };
    await tx`delete from invites where email = ${email} or expires_at <= now()`;
    await tx`
      insert into invites (token_hash, name, email, role, invited_by_name, expires_at)
      values (${hashToken(token)}, ${input.name.trim()}, ${email}, ${input.role}, ${input.invitedByName},
        now() + make_interval(days => ${INVITE_DAYS}))`;
    return { ok: true, token };
  });
}

export async function revokeInvite(id: string): Promise<void> {
  if (!isId(id)) return;
  await db()`delete from invites where id = ${id}`;
}

/** The invite a link token belongs to, if it exists and hasn't expired. */
export async function getInviteByToken(token: string): Promise<Invite | null> {
  if (!token) return null;
  const [row] = await db()`select * from invites where token_hash = ${hashToken(token)} and expires_at > now()`;
  return row ? toInvite(row) : null;
}

/** Turns an invite into an account with the role it was given. The link stops working after this. */
export async function acceptInvite(token: string, input: { name: string; password: string }): Promise<CreateUserResult> {
  const t = await words();
  const passwordHash = await hashPassword(input.password);
  return locked(LOCK, async (tx) => {
    const [invite] = await tx`
      select * from invites where token_hash = ${hashToken(token)} and expires_at > now()`;
    if (!invite) return { ok: false, error: t.inviteExpired };
    await tx`delete from invites where id = ${invite.id as string}`;
    if ((await tx`select 1 from users where email = ${invite.email as string}`).length > 0) {
      return { ok: false, error: t.accountExists };
    }
    const [row] = await tx`
      insert into users (name, email, role, password_hash)
      values (${input.name.trim() || (invite.name as string)}, ${invite.email as string}, ${invite.role as string},
        ${passwordHash})
      returning *`;
    return { ok: true, user: toUser(row) };
  });
}

// ---- password resets ------------------------------------------------------------

export type ResetLinkResult = { ok: true; token: string } | { ok: false; error: string };

/**
 * Makes a one-time password reset link for a user, replacing any earlier one.
 * The caller decides who may reset whom. Returns the token (shown once).
 */
export async function createPasswordReset(userId: string, createdByName: string): Promise<ResetLinkResult> {
  const t = await words();
  if (!isId(userId)) return { ok: false, error: t.userNotFound };
  const token = randomBytes(32).toString("base64url");
  const saved = await db()`
    insert into password_resets (user_id, token_hash, created_by_name, expires_at)
    select id, ${hashToken(token)}, ${createdByName}, now() + make_interval(hours => ${RESET_HOURS})
    from users where id = ${userId} and removed_at is null
    on conflict (user_id) do update set token_hash = excluded.token_hash,
      created_by_name = excluded.created_by_name, created_at = now(), expires_at = excluded.expires_at
    returning id`;
  return saved.length > 0 ? { ok: true, token } : { ok: false, error: t.userNotFound };
}

/** Who a reset link is for, if it exists and hasn't expired. */
export async function getPasswordReset(token: string): Promise<{ name: string; email: string } | null> {
  if (!token) return null;
  const [row] = await db()`
    select u.name, u.email from password_resets r join users u on u.id = r.user_id
    where r.token_hash = ${hashToken(token)} and r.expires_at > now()`;
  return row ? { name: row.name as string, email: row.email as string } : null;
}

/**
 * Sets a new password from a reset link. The link stops working, and every
 * session that started before now stops working too.
 */
export async function redeemPasswordReset(token: string, password: string): Promise<CreateUserResult> {
  const t = await words();
  const passwordHash = await hashPassword(password);
  return locked(LOCK, async (tx) => {
    const [reset] = await tx`
      delete from password_resets where token_hash = ${hashToken(token)} returning user_id, expires_at`;
    if (!reset || (reset.expires_at as Date).getTime() <= Date.now()) return { ok: false, error: t.resetExpired };
    // The app's clock, not the database's: new sessions are stamped with it too.
    const [row] = await tx`
      update users set password_hash = ${passwordHash}, password_changed_at = ${new Date(Date.now())}
      where id = ${reset.user_id as string} and removed_at is null
      returning *`;
    return row ? { ok: true, user: toUser(row) } : { ok: false, error: t.resetExpired };
  });
}
