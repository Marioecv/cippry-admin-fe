import type { NextConfig } from "next";

// Backend origin for the `/api` proxy. Rewrites are evaluated at build time, so
// BACKEND_URL must be set when building (Docker `--build-arg`) or when running
// `next dev` (e.g. `BACKEND_URL=http://localhost:5001 npm run dev`).
const BACKEND_URL = process.env.BACKEND_URL ?? "https://admin-be.cippry.cl";

const nextConfig: NextConfig = {
  // Self-contained server build for the Docker/Cloud Run image.
  output: "standalone",
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${BACKEND_URL}/:path*`,
      },
    ];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "ik.imagekit.io" },
      { protocol: "https", hostname: "storage.googleapis.com" },
    ],
  },
  compress: false, // crucial para permitir streaming
  // Pin the workspace root so Turbopack ignores lockfiles in parent folders.
  turbopack: {
    root: __dirname,
  },
};

export default nextConfig;
