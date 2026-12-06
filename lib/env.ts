/**
 * Environment normalization helpers safe for both client and server.
 * Only reads NEXT_PUBLIC_* variables — never touches server-only secrets.
 */

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

export function getAppUrl(fallbackOrigin?: string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    return normalizeBaseUrl(configured);
  }
  if (fallbackOrigin?.trim()) {
    return normalizeBaseUrl(fallbackOrigin);
  }
  if (typeof window !== "undefined" && window.location?.origin) {
    return normalizeBaseUrl(window.location.origin);
  }
  return "http://localhost:3000";
}
