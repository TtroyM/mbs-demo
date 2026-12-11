/**
 * Demo mode: the public showcase copy of the app, running on its own database
 * of made-up data (filled by scripts/db-seed-demo.mjs and reset every night).
 *
 * Turned on only by DEMO_MODE=1 in the demo deployment's settings. It is never
 * set on the real app. When it is on:
 *  - the sign-in page offers one-click "try it as..." buttons for each role,
 *  - every page shows a "sample data" banner,
 *  - things that would let one visitor lock out or change the accounts the
 *    next visitor uses (invites, password changes and reset links, role changes,
 *    re-linking or removing logins) and photo uploads are turned off.
 */

/** Demo logins all use this reserved domain, so they can never match a real person. */
export const DEMO_EMAIL_DOMAIN = "demo.example";

export function isDemo(): boolean {
  return process.env.DEMO_MODE === "1";
}

/** True for a login the demo seed made. */
export function isDemoEmail(email: string): boolean {
  return email.toLowerCase().endsWith(`@${DEMO_EMAIL_DOMAIN}`);
}
