/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // عکس‌های پروفایل/آپلودی از پروکسی همان دامنه می‌آیند؛ بهینه‌ساز تصویر لازم نیست
  images: { unoptimized: true },
  async rewrites() {
    const api = process.env.API_PROXY_TARGET || "http://backend:8000";
    return [
      { source: "/api/:path*", destination: `${api}/api/:path*` },
      { source: "/uploads/:path*", destination: `${api}/uploads/:path*` },
    ];
  },
};

export default nextConfig;
