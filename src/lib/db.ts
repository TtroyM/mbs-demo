import "server-only";
import postgres from "postgres";

/**
 * The database connection (Supabase Postgres), server only.
 *
 * DATABASE_URL is the Supabase "Session pooler" URI (port 5432). It lives in
 * `.env.local` on your computer and in the host's environment settings,
 * never in the repo.
 *
 * Why not the Transaction pooler (port 6543): this driver sends several
 * queries down one connection without waiting, and the Transaction pooler
 * stops answering when it does that, so pages hang. The Session pooler
 * handles it. (Retested Dec 2026: a transaction running alongside other
 * queries still hangs on 6543 and works on 5432.)
 *
 * The Session pooler gives each connection a slot for as long as it is open,
 * and Supabase allows only so many slots (15 on the smallest plan). Vercel
 * freezes idle servers without closing their connections, so the 10-second
 * idle close below doesn't run until the server wakes up. Each server
 * therefore keeps just one connection: 15 servers can run at once instead of
 * 5 with three each. The driver still sends a server's queries down that one
 * connection without waiting, so it stays quick.
 *
 * Values come back the way the app already uses them: dates as
 * "YYYY-MM-DD" strings, money and hours as numbers. Timestamps come back as
 * Date objects; the data modules turn them into ISO strings.
 */

function connect() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Add the Supabase connection string to .env.local.");
  }
  return postgres(url, {
    prepare: false,
    max: 1,
    idle_timeout: 10,
    types: {
      // date: keep "YYYY-MM-DD" instead of a midnight Date in some time zone.
      date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x },
      // numeric: money and hours as plain numbers.
      numeric: { to: 1700, from: [1700], serialize: (x: number) => String(x), parse: (x: string) => Number(x) },
    },
  });
}

export type Sql = ReturnType<typeof connect>;
/** An open transaction, as handed to `locked`. */
export type Tx = postgres.TransactionSql;

// One pool per server process. In development it hangs off globalThis so
// hot reloads don't open a new pool every time.
const g = globalThis as unknown as { __sql?: Sql };

export function db(): Sql {
  return (g.__sql ??= connect());
}

/**
 * Runs `fn` in a transaction that holds a lock named `name` until it ends.
 * Saves that read, check, then write (like "no two jobs with the same name")
 * take turns, even across servers.
 *
 * Inside `fn`, query only through `tx`. Each server has one connection and
 * the transaction holds it, so a `db()` call (or a getX() data function, or
 * getCurrentUser/words) inside `fn` would wait for it forever. Look those up
 * before calling `locked`.
 */
export function locked<T>(name: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db().begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext(${name}))`;
    return fn(tx);
  }) as Promise<T>;
}

/**
 * True if `id` can be a row id. Ids come in from forms and links; checking
 * first means a mangled one reads as "not found" instead of a database error.
 */
export const isId = (id: unknown): id is string =>
  typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

/** Timestamp column to the ISO string the app expects. */
export const iso = (d: Date | string | null): string => (d instanceof Date ? d.toISOString() : String(d ?? ""));
