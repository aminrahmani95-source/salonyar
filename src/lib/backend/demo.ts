import { LocalBackend } from "./local";

/**
 * Throwaway sample data kept only in memory (never the real server), so
 * visitors can try the salon panel and the booking page freely. Closing or
 * refreshing the page starts over.
 */
export function createDemoBackend(signedInAsSalonOwner: boolean): LocalBackend {
  const mem = new Map<string, string>();
  const backend = new LocalBackend({
    store: {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => void mem.set(k, v),
      removeItem: (k) => void mem.delete(k),
    },
  });
  if (signedInAsSalonOwner) void backend.signIn("09121111111", "111111");
  return backend;
}
