import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "آفاق‌اپ | خدمات اداری",
    short_name: "آفاق‌اپ",
    description: "مدیریت سفارش‌ها و خدمات اداری آفاق‌اپ",
    lang: "fa",
    dir: "rtl",
    start_url: "/launch",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    background_color: "#f7f8fa",
    theme_color: "#f7f8fa",
    icons: [
      {
        src: "/afagh-icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/afagh-icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
