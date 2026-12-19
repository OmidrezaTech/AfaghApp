import type { ConfigContext, ExpoConfig } from "expo/config";

export default function configure({ config }: ConfigContext): ExpoConfig {
  const variant = process.env.EXPO_PUBLIC_APP_VARIANT || "development";
  if (!["development", "test", "production"].includes(variant)) {
    throw new Error("Set EXPO_PUBLIC_APP_VARIANT to development, test or production.");
  }
  const production = variant === "production";

  return {
    ...config,
    name: production ? "آفاق‌اپ" : `آفاق‌اپ (${variant === "test" ? "آزمایشی" : "توسعه"})`,
    slug: "afaghapp",
    scheme: production ? "afaghapp" : `afaghapp-${variant}`,
    android: {
      ...config.android,
      package: `ir.afaghapp.android${production ? "" : `.${variant}`}`,
    },
    plugins: [
      "expo-router",
      "expo-localization",
      "./plugins/with-persian-rtl.cjs",
      "expo-font",
      "expo-system-ui",
      ["expo-splash-screen", {
        image: "./assets/logo.png",
        imageWidth: 112,
        backgroundColor: "#ffffff",
      }],
      "expo-secure-store",
      ["expo-sqlite", { useSQLCipher: true }],
      "./plugins/with-sqlcipher-runtime.cjs",
      ["expo-build-properties", { android: { usesCleartextTraffic: !production } }],
      ["expo-image-picker", { microphonePermission: false }],
    ],
  };
}
