import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    // On Vercel unified deployment, root vercel.json routes /api-proxy/* to the Python backend service.
    const explicitBackend = process.env.BACKEND_API_URL || process.env.NEXT_PUBLIC_API_URL;
    if (process.env.VERCEL && !explicitBackend) {
      return [];
    }
    const apiBase = (explicitBackend || "http://127.0.0.1:8000").replace(/\/+$/, "");
    return [
      {
        source: "/api-proxy/:path*",
        destination: `${apiBase}/:path*`,
      },
    ];
  },
};

export default nextConfig;
