"use strict";

importScripts("./music-links.js");

self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  const receiver = new URL("./share-music", self.registration.scope);
  if (event.request.method !== "POST" || event.request.url !== receiver.href) return;
  event.respondWith((async () => {
    const destination = new URL("./", self.registration.scope);
    try {
      const form = await event.request.formData();
      const music = readMusicLink([form.get("url"), form.get("text"), form.get("title")].join(" "));
      if (!music || music.url.length > 1024) throw new Error("No supported music link");
      destination.hash = new URLSearchParams({ song: music.url }).toString();
    } catch {
      destination.hash = "share=unsupported";
    }
    return Response.redirect(destination.href, 303);
  })());
});
