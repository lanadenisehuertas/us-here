"use strict";

importScripts("./music-links.js", "./plan-links.js");

// The app shell only: static files from this folder. Signed URLs, photos and account data are never cached.
// tools/stage.mjs replaces "dev" with a fingerprint of all shell files, so any change makes a new, complete copy.
const shellVersion = "dev";
const shellName = "us-here-shell-" + shellVersion;
const shellFiles = [
  "./", "./styles.css", "./fit.js", "./config.js", "./music-links.js", "./plan-links.js", "./plan-guess.js", "./native.js", "./places.js", "./art.js", "./avatar.js", "./wardrobe.js", "./feel.js", "./record.js", "./since.js", "./picker.js", "./dresser.js", "./mood.js", "./welcome.js", "./motion.js", "./printer.js", "./viewer.js", "./grid.js", "./link.js", "./account.js", "./intro.js", "./poke.js", "./scene.js", "./days.js", "./worlds.js",
  "./promises.js", "./plans.js", "./notices.js", "./asks.js", "./questions.js", "./match.js", "./past.js", "./next.js", "./far.js", "./backup.js", "./widget-paint.js", "./widget.js", "./iphone-widget.js", "./whereabouts.js", "./journey.js", "./reel.js", "./atlas.js", "./preview.js", "./app.js", "./manifest.webmanifest", "./icon-192.png", "./apple-touch-icon.png",
  "./sounds/boop.mp3", "./sounds/ping.mp3",
  "./vendor/gabarito.woff2", "./vendor/doto.woff2", "./vendor/supabase.js", "./vendor/leaflet.js", "./vendor/leaflet.css"
];
const shellUrls = new Set(shellFiles.map((file) => new URL(file, self.registration.scope).href));

self.addEventListener("install", (event) => event.waitUntil((async () => {
  const cache = await caches.open(shellName);
  await cache.addAll(shellFiles.map((file) => new Request(file, { cache: "reload" })));
  await self.skipWaiting();
})()));
self.addEventListener("activate", (event) => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith("us-here-shell-") && name !== shellName) await caches.delete(name);
  await self.clients.claim();
})()));

// A published copy opens from the phone at once. The next version is saved whole in the background and used from the next open on.
// While working on the app there is no fingerprint, so the network comes first and the saved copy covers no or very slow connections.
async function shellResponse(request, url) {
  const cache = await caches.open(shellName);
  const saved = await cache.match(url);
  if (saved && shellVersion !== "dev") return saved;
  const fresh = fetch(request).then((response) => {
    if (response.ok && !response.redirected) void cache.put(url, response.clone());
    return response;
  });
  if (!saved) return fresh;
  fresh.catch(() => {});
  const late = new Promise((resolve) => setTimeout(resolve, 3000, saved));
  return Promise.race([fresh.catch(() => saved), late]);
}

// Messages come from supabase/functions/notify. They hold words only, never a photo or a link.
const placeFrom = (name) => ["ahead", "shoot", "ask", "promises", "question", "us", "days"].includes(name) ? name : "today";
self.addEventListener("push", (event) => {
  let notice = {};
  try { notice = event.data.json(); } catch {}
  const words = (value, fallback) => typeof value === "string" && value ? value.slice(0, 120) : fallback;
  // iPhones turn notifications off for an app that receives a message and shows nothing, so there is always one.
  event.waitUntil(self.registration.showNotification(words(notice?.title, "Us, Here"), {
    body: words(notice?.body, "Open the app to see."), tag: words(notice?.tag, "us-here"), icon: "./icon-192.png", badge: "./icon-badge.png",
    data: { open: placeFrom(notice?.open) }
  }));
});
self.addEventListener("notificationclick", (event) => {
  const open = placeFrom(event.notification.data?.open);
  event.notification.close();
  event.waitUntil((async () => {
    const [page] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (!page) return self.clients.openWindow("./#open=" + open);
    page.postMessage({ open });
    return page.focus();
  })());
});

// A photo shared from another app waits here, in memory only, until the page asks for it once.
let heldPhoto = null;
self.addEventListener("message", (event) => {
  if (event.data?.give !== "photo") return;
  event.ports[0]?.postMessage(heldPhoto);
  heldPhoto = null;
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const receiver = new URL("./share-music", self.registration.scope);
  if (request.method === "POST" && request.url === receiver.href) {
    event.respondWith((async () => {
      const destination = new URL("./", self.registration.scope);
      try {
        const form = await request.formData(), photo = form.get("photo");
        if (photo && typeof photo !== "string" && photo.size) {
          heldPhoto = photo;
          destination.hash = "share=photo";
          return Response.redirect(destination.href, 303);
        }
        const shared = [form.get("url"), form.get("text"), form.get("title")].join(" ");
        const music = readMusicLink(shared), plan = readPlanLink(shared);
        if (music && music.url.length <= 1024) destination.hash = new URLSearchParams({ song: music.url }).toString();
        else if (plan) destination.hash = new URLSearchParams({ plan: plan.url }).toString();
        else throw new Error("No link");
      } catch {
        destination.hash = "share=unsupported";
      }
      return Response.redirect(destination.href, 303);
    })());
    return;
  }
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  url.hash = url.search = "";
  if (url.href === new URL("./index.html", self.registration.scope).href) url.pathname = url.pathname.slice(0, -10);
  if (shellUrls.has(url.href)) event.respondWith(shellResponse(request, url.href));
});
