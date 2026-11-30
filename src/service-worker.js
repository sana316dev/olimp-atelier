import { receivePhotos } from "./photo-inbox";
const assets = [
  "/",
  "/manifest.webmanifest",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
];
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((c) => c.addAll(assets))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("olimp-atelier-") && k !== CACHE_NAME)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (event) => {
  const u = new URL(event.request.url);
  if (u.origin !== self.location.origin) return;
  if (event.request.method === "POST" && u.pathname === "/recevoir-photos") {
    event.respondWith(
      (async () => {
        const redirect = new URL("/", u);
        try {
          const len = Number(event.request.headers.get("content-length") || 0);
          if (len > 50 * 1024 * 1024) throw Error("limit");
          const form = await event.request.formData();
          const id = await receivePhotos(
            form.getAll("photos").filter((f) => typeof f !== "string"),
          );
          redirect.searchParams.set("photos-partagees", id);
        } catch (ex) {
          redirect.searchParams.set(
            "reception",
            ex.message === "setup" ? "activer" : "format",
          );
        }
        return Response.redirect(redirect.href, 303);
      })(),
    );
    return;
  }
  if (
    event.request.method === "GET" &&
    (assets.includes(u.pathname) || u.pathname === "/index.html")
  )
    event.respondWith(
      fetch(event.request).catch(() =>
        caches.match(u.pathname === "/index.html" ? "/" : u.pathname),
      ),
    );
});
