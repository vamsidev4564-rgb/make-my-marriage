import type { NextConfig } from "next";

// Proxy API requests through the web origin so browser session cookies remain
// first-party even when the API is deployed on a separate Vercel project.
const apiOrigin = (
  process.env.API_ORIGIN ??
  (process.env.VERCEL_ENV
    ? "https://make-my-marriage-azure.vercel.app"
    : "http://localhost:8000")
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiOrigin}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
