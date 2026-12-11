import type { MetadataRoute } from "next";

// Lets people add the app to their phone's home screen (or install it on a
// desktop). It opens full screen like a native app, starting on the dashboard.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "May Building Solutions",
    short_name: "May Building",
    description: "May Building Solutions LLC operations: jobs, labor, expenses, and profit.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#344d30",
    theme_color: "#344d30",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
