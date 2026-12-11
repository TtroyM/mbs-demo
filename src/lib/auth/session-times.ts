/**
 * How long a sign-in lasts. Safe to import anywhere (the browser uses the idle
 * time to send a forgotten, open screen back to sign-in).
 *
 * - A sign-in ends 12 hours after it started, however busy the person is
 *   (one workday), so nobody stays signed in on a phone for days.
 * - It ends sooner after 2 hours without using the app.
 */
export const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60;
export const SESSION_IDLE_MS = 2 * 60 * 60 * 1000;

/** The cookie's "last used" time is updated at most this often, not on every request. */
export const SESSION_TOUCH_AFTER_MS = 5 * 60 * 1000;
