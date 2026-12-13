/* سالن‌یار — service worker
 * Makes the app installable and lets already-visited pages open without internet.
 * - Pages: network first, cached copy when offline.
 * - Built files (/_next/static, fonts, icons): cache first (their names change every build).
 * - Supabase / other servers: never cached (always live data).
 * - Empty answers (GitHub sometimes sends an empty file right after an upload)
 *   are never stored, so a broken copy can never stick.
 */
const VERSION = "salonyar-v2"; // v2: old caches (which may hold empty files) are thrown away
const SCOPE = new URL(self.registration.scope).pathname; // e.g. /salonyar/

/** Store a copy only when the answer is OK and not empty. */
function storeIfGood(req, res) {
  if (!res.ok) return;
  res
    .clone()
    .arrayBuffer()
    .then((buf) => {
      if (buf.byteLength === 0) return;
      const copy = new Response(buf, { status: res.status, statusText: res.statusText, headers: res.headers });
      return caches.open(VERSION).then((c) => c.put(req, copy));
    })
    .catch(() => undefined);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((c) => c.addAll([SCOPE, SCOPE + "manifest.webmanifest"]).catch(() => undefined))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          storeIfGood(req, res);
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match(SCOPE)))
    );
    return;
  }

  if (/\/_next\/static\/|\.(woff2?|png|svg|ico|webmanifest)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            storeIfGood(req, res);
            return res;
          })
      )
    );
  }
});
