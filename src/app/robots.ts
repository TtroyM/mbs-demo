import type { MetadataRoute } from "next";

// A private company app: ask every search engine to stay out entirely.
// next.config.ts also sends "X-Robots-Tag: noindex" on every page, so even a
// page someone links to publicly is never listed.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
