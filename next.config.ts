import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/**
 * Content Security Policy: the browser only runs scripts, styles, images and
 * fonts that come from this app itself, so injected code from anywhere else
 * is refused.
 *
 * Next.js puts small inline scripts in each page, which is why script-src
 * allows 'unsafe-inline'; development also needs 'unsafe-eval' and a
 * websocket for live reload. The browser never talks to the database directly
 * (only the server does), so connect-src stays 'self'.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "manifest-src 'self'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // Never show this app inside another site's frame (blocks clickjacking). Older browsers read this one.
  { key: "X-Frame-Options", value: "DENY" },
  // Don't let the browser guess file types.
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Other sites only learn the domain a visitor came from, never the page (no job or invoice ids).
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // This app never needs these device features, except location for the time clock, and only on
  // its own pages (self), never inside anything embedded. Photos come in through the file picker,
  // which doesn't need camera access.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Private company app: search engines must never list any page of it.
  { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
  // HTTPS only, for two years, once the site is served over HTTPS.
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  // Don't advertise which framework runs the site.
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
