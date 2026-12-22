// Minimal pass-through Service Worker for PWA installability on Android & desktop Chrome.
// Never intercepts navigation or cross-origin requests so domain redirects (e.g. old vercel.app -> reg.genxrunning.com)
// never cause blank white screens.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  if (req.mode === "navigate") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
});
