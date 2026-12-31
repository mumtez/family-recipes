import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // We make our own photo sizes, and the optimizer has had serious security bugs.
  // Without the 0 it would still try to make a cache folder whenever someone asks for its address.
  images: { unoptimized: true, maximumDiskCacheSize: 0 },
  // Next cuts a longer request short without a word. A photo has at most 15 MB, and the form
  // around it a little more, so anything too large still arrives large enough to be refused.
  experimental: { proxyClientMaxBodySize: "16mb" },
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
  ],
};

export default config;
