import type { NextConfig } from "next";

const security = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    serverActions: {
      bodySizeLimit: "1mb",
      // Behind a reverse proxy with a different public host, list it here (Origin check = CSRF protection).
      allowedOrigins: process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(",") : undefined,
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: security },
      // Patient data must never land in shared caches.
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/login/:file+", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, immutable" }] },
      { source: "/print/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      // The login illustration is static and safe to cache.
    ];
  },
};

export default nextConfig;
