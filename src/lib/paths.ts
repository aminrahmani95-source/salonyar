import { BASE_PATH } from "./backend/config";

/**
 * Links inside the app. GitHub Pages only serves real files, so salon pages
 * use a query string (?n=<slug>) instead of a folder per salon.
 * next/link adds the site folder (basePath) automatically.
 */
export function salonPublicHref(slug: string): string {
  return `/s/?n=${encodeURIComponent(slug)}`;
}

export function salonAdminHref(slug: string): string {
  return `/s/admin/?n=${encodeURIComponent(slug)}`;
}

/**
 * Short, pretty address for QR codes and sharing: https://…/s/<slug>.
 * The site's 404 page forwards it to the real page (public/404.html).
 */
export function salonShareUrl(slug: string): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}${BASE_PATH}/s/${slug}`;
}

/** Reads the salon slug from ?n=… (or the older /s/<slug> form). */
export function readSlug(search: string, pathname = ""): string {
  const fromQuery = new URLSearchParams(search).get("n");
  if (fromQuery) return fromQuery.trim().toLowerCase();
  const m = /\/s\/([a-z0-9-]+)\/?/.exec(pathname);
  return m && m[1] !== "admin" ? m[1] : "";
}
