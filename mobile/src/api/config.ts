export function resolveApiOrigin(configured: string | undefined, variant: string): string | null {
  if (!configured?.trim()) return null;
  try {
    const url = new URL(configured.trim());
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.pathname !== "/" && url.pathname !== "/api" && url.pathname !== "/api/") return null;
    if (url.protocol === "https:") return url.origin;
    if (url.protocol !== "http:" || variant === "production") return null;
    if (/^(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(url.hostname)) {
      return url.origin;
    }
  } catch {
    return null;
  }
  return null;
}

export const apiOrigin = resolveApiOrigin(
  process.env.EXPO_PUBLIC_API_URL,
  process.env.EXPO_PUBLIC_APP_VARIANT || "development",
);

export function publicLink(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const base = apiOrigin ?? undefined;
    const url = new URL(value, base);
    if (url.username || url.password) return null;
    if (url.protocol === "https:" || (url.protocol === "http:" && url.origin === base)) {
      return url.href;
    }
  } catch {
    return null;
  }
  return null;
}
