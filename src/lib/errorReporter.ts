import { getBackend } from "./backend";
import { APP_VERSION } from "./backend/config";

const sent = new Set<string>();
let count = 0;

/**
 * Sends an error to the server (table client_error_reports) so the platform
 * owner can see problems that happened on other people's phones. At most 20
 * different errors per page visit; never throws.
 */
export function reportClientError(context: string, error: unknown, extra: Record<string, unknown> = {}): void {
  try {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    const key = `${context}|${message}`;
    if (sent.has(key) || count >= 20) return;
    sent.add(key);
    count++;
    const stack = error instanceof Error && error.stack ? error.stack.slice(0, 1500) : undefined;
    void getBackend().reportError(context, message, { ...extra, stack, appVersion: APP_VERSION });
  } catch {
    /* ignore */
  }
}

let installed = false;

export function installGlobalErrorReporting(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (e) => {
    // ignore noise from browser extensions and cross-origin scripts
    if (!e.error && /^Script error/.test(e.message)) return;
    reportClientError("window.error", e.error ?? e.message, { source: e.filename, line: e.lineno });
  });
  window.addEventListener("unhandledrejection", (e) => {
    reportClientError("unhandledrejection", e.reason);
  });
}
