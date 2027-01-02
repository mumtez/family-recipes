import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // We make our own photo sizes, and the optimizer has had serious security bugs.
  // Without the 0 it would still try to make a cache folder whenever someone asks for its address.
  images: { unoptimized: true, maximumDiskCacheSize: 0 },
  // How much of a request Next keeps in memory for proxy.ts, before anyone knows who sent it. It cuts
  // off the rest without a word, so this is a little more than the 1 MB that a form may have: one that
  // is too large still arrives large enough to be refused. Photos do not go through proxy.ts.
  experimental: { proxyClientMaxBodySize: "1100kb" },
  // Headers that never change. The Content Security Policy is made per request in proxy.ts.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Strict-Transport-Security", value: "max-age=63072000" },
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=()" },
      ],
    },
    // The addresses that proxy.ts leaves out. They answer with no page.
    ...["/recipes/:id/photos/upload", "/people/:id/photo/upload", "/meals/:id/photos/upload"].map((source) => ({
      source,
      headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'" }],
    })),
  ],
};

export default config;
