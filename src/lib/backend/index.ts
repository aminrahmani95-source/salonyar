import { BACKEND_MODE } from "./config";
import { LocalBackend } from "./local";
import { Outbox } from "./outbox";
import { SupabaseBackend } from "./supabase";
import type { Backend } from "./types";

let backend: Backend | null = null;
let outbox: Outbox | null = null;

/** The one backend instance for this page (real server or local sample data). */
export function getBackend(): Backend {
  if (!backend) backend = BACKEND_MODE === "supabase" ? new SupabaseBackend() : new LocalBackend();
  return backend;
}

export function getOutbox(): Outbox {
  if (!outbox) outbox = new Outbox();
  return outbox;
}

export { BACKEND_MODE } from "./config";
export { errorMessage, isNetworkError } from "./errors";
export type { Backend } from "./types";
