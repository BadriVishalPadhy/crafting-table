import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";

// Sandpack runs the preview in an iframe served from codesandbox.io; the generated app loads
// Tailwind inside that iframe, so only the frame source needs allowing here.
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://avatars.githubusercontent.com",
  "font-src 'self' data:",
  "connect-src 'self' https://challenges.cloudflare.com https://*.codesandbox.io wss://*.codesandbox.io",
  "frame-src https://*.codesandbox.io https://challenges.cloudflare.com 'self'",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://github.com",
].join("; ");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ...(isProd ? [{ key: "Content-Security-Policy", value: csp }] : []),
];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    return [
      // Published apps are served in a sandboxed iframe from /p/[slug]/frame; they must not inherit the strict CSP.
      { source: "/p/:slug/frame", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }] },
      { source: "/((?!p/).*)", headers: securityHeaders },
    ];
  },
};

export default nextConfig;
