/**
 * Which data backend the app talks to.
 *
 * - "supabase": the real server. URL and public (anon) key come from
 *   NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY at build time,
 *   with the production values below as fallback. The anon key is public by
 *   design: every permission is enforced on the server (RLS + SQL functions).
 * - "local": no server at all. Sample data lives in this browser only
 *   (localStorage). Used for demos and testing. Activated when the URL is
 *   empty or the literal "none".
 */

// Supabase project "salonyar" (organization "salonyar"). The publishable key is public by design.
const PRODUCTION_SUPABASE_URL = "https://wmwglrkbyclcrcxfyxmg.supabase.co";
const PRODUCTION_SUPABASE_ANON_KEY = "sb_publishable_AlVdQkuIsQP3i9UrL_uFgw_TqbMIwz2";

const envUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const envKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const SUPABASE_URL = (envUrl ?? PRODUCTION_SUPABASE_URL).trim();
export const SUPABASE_ANON_KEY = (envKey ?? PRODUCTION_SUPABASE_ANON_KEY).trim();

export type BackendMode = "supabase" | "local";

export const BACKEND_MODE: BackendMode =
  SUPABASE_URL && SUPABASE_URL !== "none" && SUPABASE_ANON_KEY ? "supabase" : "local";

/** Folder the site is served from (GitHub Pages project site → "/<repo>"). */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION || "dev";

/** Storage bucket for logos and portfolio photos (migration 005). */
export const MEDIA_BUCKET = "salon-media";
