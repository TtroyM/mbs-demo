import "server-only";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { getLanguage } from "@/lib/i18n/server";
import { authWords } from "@/lib/i18n/words/auth";

/**
 * Limits failed sign-in attempts so passwords can't be guessed endlessly.
 *
 *  - Per email: 5 failures in 15 minutes locks that email for 15 minutes.
 *  - Per network address: 20 failures in 15 minutes locks that address,
 *    which stops one person trying many different emails.
 *
 * A successful sign-in clears that email's failures. The lock message is the
 * same whether or not the account exists, so it never reveals who has one.
 *
 * Counts live in the database (table sign_in_limits), so every server
 * shares them.
 */

const WINDOW = "15 minutes";
const LIMITS = { email: 5, ip: 20, invite: 20 } as const;
type Kind = keyof typeof LIMITS;

/** Minutes until this key unlocks, or 0 if it isn't locked. */
async function lockedFor(kind: Kind, id: string): Promise<number> {
  const [row] = await db()`
    select ceil(extract(epoch from locked_until - now()) / 60)::int as minutes
    from sign_in_limits where key = ${`${kind}:${id}`} and locked_until > now()`;
  return (row?.minutes as number | undefined) ?? 0;
}

/** Counts a failure; the one that reaches the limit locks the key for 15 minutes. */
async function fail(kind: Kind, id: string) {
  const sql = db();
  const key = `${kind}:${id}`;
  await sql`
    insert into sign_in_limits (key, failures) values (${key}, array[now()])
    on conflict (key) do update set failures =
      array(select f from unnest(sign_in_limits.failures) f where f > now() - ${WINDOW}::interval) || now()`;
  await sql`
    update sign_in_limits set locked_until = now() + ${WINDOW}::interval, failures = '{}'
    where key = ${key} and cardinality(failures) >= ${LIMITS[kind]}`;
  // Drop stale rows now and then so the table doesn't grow forever.
  if (Math.random() < 0.05) {
    await sql`
      delete from sign_in_limits
      where (locked_until is null or locked_until < now())
        and not exists (select 1 from unnest(failures) f where f > now() - ${WINDOW}::interval)`;
  }
}

/** The requester's address, from the hosting proxy's headers. */
export async function clientAddress(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "unknown";
}

const lockMessage = async (minutes: number) => authWords[await getLanguage()].tooManyAttempts(minutes);

/** Call before checking a password. Returns an error message if this email or address is locked. */
export async function checkSignInAllowed(email: string): Promise<string | null> {
  const [byEmail, byIp] = await Promise.all([lockedFor("email", email), lockedFor("ip", await clientAddress())]);
  const minutes = Math.max(byEmail, byIp);
  return minutes > 0 ? await lockMessage(minutes) : null;
}

export async function recordSignInFailure(email: string): Promise<void> {
  await Promise.all([fail("email", email), fail("ip", await clientAddress())]);
}

export async function recordSignInSuccess(email: string): Promise<void> {
  await db()`delete from sign_in_limits where key = ${`email:${email}`}`;
}

/** Bad invite links or setup codes count against the address too. */
export async function checkInviteAllowed(): Promise<string | null> {
  const minutes = await lockedFor("invite", await clientAddress());
  return minutes > 0 ? await lockMessage(minutes) : null;
}

export async function recordInviteFailure(): Promise<void> {
  await fail("invite", await clientAddress());
}
