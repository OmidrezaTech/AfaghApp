import { fileURLToPath } from "node:url";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: "standalone",
  distDir: process.env.NEXT_DIST_DIR || ".next",
  turbopack: { root: fileURLToPath(new URL(".", import.meta.url)) },
  // عکس‌های پروفایل/آپلودی از پروکسی همان دامنه می‌آیند؛ بهینه‌ساز تصویر لازم نیست
  images: { unoptimized: true },
  async rewrites() {
    const api = process.env.API_PROXY_TARGET || "http://backend:8000";
    return [
      { source: "/api/:path*", destination: `${api}/api/:path*` },
      { source: "/uploads/:path*", destination: `${api}/uploads/:path*` },
      { source: "/socket.io/:path*", destination: `${api}/socket.io/:path*` },
      { source: "/docs/:path*", destination: `${api}/docs/:path*` },
      { source: "/openapi.json", destination: `${api}/openapi.json` },
    ];
  },
};

export default nextConfig;
