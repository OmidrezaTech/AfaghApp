import type { Config } from "tailwindcss";

const rgb = (name: string) => `rgb(var(--${name}-rgb) / <alpha-value>)`;

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: rgb("bg"),
        ink: rgb("ink"),
        panel: rgb("panel"),
        panel2: rgb("panel2"),
        line: rgb("line"),
        muted: rgb("muted"),
        brand: rgb("brand"),
        "brand-dark": rgb("brand-dark"),
        accent: rgb("accent"),
        danger: rgb("danger"),
        success: rgb("success"),
        warn: rgb("warn"),
      },
      fontFamily: {
        // Vazirmatn فونت اصلی: هندسه فارسی بهینه، ارتفاع خط مناسب خواندن و سئو
        sans: ["Vazirmatn", "system-ui", "Tahoma", "sans-serif"],
      },
      fontSize: {
        xs: ["0.8125rem", { lineHeight: "1.7" }],
        sm: ["0.9375rem", { lineHeight: "1.8" }],
        base: ["1rem", { lineHeight: "1.85" }],
      },
      // ارتفاع خط پایه برای خواندن راحت متن فارسی
      lineHeight: {
        snug: "1.4",
        normal: "1.8",
        relaxed: "2",
      },
      // عرض کانتینرها — استفاده واقعی از عرض دسکتاپ بدون کشیدگی متن
      maxWidth: {
        // پنل اپ/ادمین: از عرض مانیتور استفاده می‌کند (ستون‌بندی چندستونی)
        shell: "1440px",
        // سایت عمومی: عرض خوانا و استاندارد
        wrap: "1160px",
        // متن و فرم‌های تک‌ستونی
        reading: "68ch",
      },
      screens: {
        xs: "420px",
      },
      spacing: {
        // ناحیه امن گوشی (آیفون) برای نوار پایین و هدر چسبان
        safe: "env(safe-area-inset-bottom, 0px)",
        "safe-t": "env(safe-area-inset-top, 0px)",
      },
      boxShadow: {
        soft: "0 1px 2px rgb(24 24 27 / 0.04), 0 8px 24px -16px rgb(24 24 27 / 0.25)",
        lift: "0 2px 4px rgb(24 24 27 / 0.06), 0 18px 40px -20px rgb(24 24 27 / 0.35)",
        drawer: "-18px 0 50px -20px rgb(24 24 27 / 0.35)",
      },
      keyframes: {
        "drawer-in": {
          from: { transform: "translateX(100%)", opacity: "0.4" },
          to: { transform: "translateX(0)", opacity: "1" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "slide-down": {
          from: { transform: "translateY(-6px)", opacity: "0" },
          to: { transform: "translateY(0)", opacity: "1" },
        },
      },
      animation: {
        "drawer-in": "drawer-in 0.26s cubic-bezier(0.32, 0.72, 0, 1)",
        "fade-in": "fade-in 0.2s ease-out",
        "slide-down": "slide-down 0.2s cubic-bezier(0.32, 0.72, 0, 1)",
      },
    },
  },
  plugins: [],
};
export default config;
