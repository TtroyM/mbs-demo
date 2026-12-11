/**
 * Signed session cookie.
 *
 * Uses only Web Crypto so it runs in both the proxy (src/proxy.ts) and server code.
 * The cookie holds `<payload>.<signature>`, where the payload is the user id,
 * when the session started, when it was last used, and an expiry. See
 * session-times.ts for how long a sign-in lasts; the proxy (src/proxy.ts)
 * moves "last used" forward as the person uses the app. A session that started before the
 * user's last password change is refused (see current-user.ts). It does NOT hold the role: the role is looked up fresh on
 * every request, so a role change takes effect immediately.
 */

import { SESSION_IDLE_MS, SESSION_MAX_AGE_SECONDS } from "./session-times";

export { SESSION_MAX_AGE_SECONDS };
export const SESSION_COOKIE = "mc_session";

interface SessionPayload {
  sub: string; // user id
  exp: number; // unix seconds
  iat?: number; // started, unix milliseconds
  seen?: number; // last used, unix milliseconds
}

export interface Session {
  userId: string;
  /** Unix milliseconds. */
  startedAt: number;
  lastUsedAt: number;
  /** Unix seconds. */
  expiresAt: number;
}

/** Cookie settings, shared by sign-in and the proxy's refresh. */
export function sessionCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.max(0, Math.floor(maxAgeSeconds)),
  };
}

const DEV_FALLBACK_SECRET = "dev-only-insecure-secret-change-me-0123456789";

function getSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET must be set (32+ characters) in production. Add it to .env.local.");
  }
  return DEV_FALLBACK_SECRET;
}

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

let keyPromise: Promise<CryptoKey> | null = null;
function getKey(): Promise<CryptoKey> {
  keyPromise ??= crypto.subtle.importKey(
    "raw",
    encoder.encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  return keyPromise;
}

async function sign(payload: SessionPayload): Promise<string> {
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign("HMAC", await getKey(), encoder.encode(body));
  return `${body}.${toBase64Url(new Uint8Array(signature))}`;
}

/** A new sign-in. */
export async function createSessionToken(userId: string): Promise<string> {
  const now = Date.now();
  return sign({ sub: userId, exp: Math.floor(now / 1000) + SESSION_MAX_AGE_SECONDS, iat: now, seen: now });
}

/** The same sign-in, marked as used just now. It still ends at its original time. */
export function touchSessionToken(session: Session): Promise<string> {
  return sign({ sub: session.userId, exp: session.expiresAt, iat: session.startedAt, seen: Date.now() });
}

/** Returns the user id if the token is authentic and unexpired, else null. */
export async function verifySessionToken(token: string | undefined | null): Promise<string | null> {
  return (await readSessionToken(token))?.userId ?? null;
}

/**
 * The session in an authentic token that is still good: not past its expiry,
 * not older than the most a sign-in may last, and used within the idle limit.
 */
export async function readSessionToken(token: string | undefined | null): Promise<Session | null> {
  if (!token) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;

  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      await getKey(),
      fromBase64Url(signature),
      encoder.encode(body),
    );
    if (!valid) return null;

    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as Partial<SessionPayload>;
    if (typeof payload.sub !== "string" || typeof payload.exp !== "number" || typeof payload.iat !== "number") {
      return null;
    }
    const now = Date.now();
    const lastUsedAt = typeof payload.seen === "number" ? payload.seen : payload.iat;
    if (payload.exp < now / 1000) return null;
    // Also covers sign-ins made before these limits, which carried a 7-day expiry.
    if (now - payload.iat > SESSION_MAX_AGE_SECONDS * 1000) return null;
    if (now - lastUsedAt > SESSION_IDLE_MS) return null;
    return { userId: payload.sub, startedAt: payload.iat, lastUsedAt, expiresAt: payload.exp };
  } catch {
    return null;
  }
}
