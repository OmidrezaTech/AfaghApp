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
        danger: rgb("danger"),
        success: rgb("success"),
        warn: rgb("warn"),
      },
      fontFamily: {
        sans: ["BYekan", "Vazirmatn", "Tahoma", "Arial", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
