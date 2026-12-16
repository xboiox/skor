import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";

/**
 * Baseline security headers (docs/SECURITY.md). The CSP restricts framing, forms and plugins
 * without needing per-request nonces for Next.js inline scripts.
 */
const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  // Screen Wake Lock stays allowed for our own pages (scoring screen).
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  ...(isProduction
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  // Self-contained server for the production Docker image (Dockerfile sets NEXT_OUTPUT).
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  // Replace / Add / Remove became one Edit players menu; old links keep working (query passes on).
  async redirects() {
    return [
      { source: "/t/:slug/admin/replace", destination: "/t/:slug/admin/players", permanent: false },
      { source: "/t/:slug/admin/add", destination: "/t/:slug/admin/players/new", permanent: false },
      { source: "/t/:slug/admin/remove", destination: "/t/:slug/admin/players", permanent: false },
    ];
  },
};

export default nextConfig;
