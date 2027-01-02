import type { MetadataRoute } from "next";
import icon192 from "./app-icon/app-icon-192.png";
import icon512 from "./app-icon/app-icon-512.png";
import { siteName } from "./site-name.ts";

/** What a phone needs to put the site on its home screen, where it opens like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: siteName.full,
    short_name: siteName.short,
    lang: "en",
    start_url: "/",
    scope: "/",
    display: "standalone",
    // --paper from globals.css, which a manifest cannot read.
    background_color: "#fdfefc",
    theme_color: "#fdfefc",
    icons: [
      { src: icon192.src, sizes: "192x192", type: "image/png" },
      { src: icon512.src, sizes: "512x512", type: "image/png" },
      // The drawing keeps clear of the edges, so Android may cut the same picture to its own shape.
      { src: icon512.src, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
