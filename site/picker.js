"use strict";
// Photos in an open album: save all, choose some, save or delete those, the way a phone's own photo app does it.
const onApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
const photoTypes = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif", gif: "image/gif", avif: "image/avif" };
const manyPhotos = (count) => count === 1 ? "1 photo" : count + " photos";

function createPicker({ store, mine, remove, changed }) {
  const byId = (id) => document.getElementById(id), grid = byId("memory-photos"), message = byId("memory-message");
  const links = new Set(), chosen = new Set();
  let photos = [], picking = false, job = null;

  function download(file) {
    const url = URL.createObjectURL(file), link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
    links.add(url);
    setTimeout(() => { URL.revokeObjectURL(url); links.delete(url); }, 60000);
  }
  // An iPhone puts pictures in Photos only through its share sheet, a few at a time. Everywhere else they are plain downloads.
  function stop() {
    if (job) finish(job, "");
  }
  function finish(work, text) {
    if (job !== work) return;
    job = null;
    work.button.textContent = work.label;
    work.button.disabled = false;
    for (const id of ["save-all", "pick-save", "pick-start"]) byId(id).disabled = false;
    work.say(text);
    show();
  }
  async function save(wanted, button, say = (text) => { message.textContent = text; }) {
    if (job) return job.button === button && job.ready.length ? hand(job) : undefined;
    if (!wanted.length) return;
    const work = job = { button, say, label: button.textContent, left: [...wanted], ready: [], total: wanted.length, done: 0, missed: 0 };
    say("");
    for (const id of ["save-all", "pick-save", "pick-start"]) byId(id).disabled = true;
    await gather(work);
  }
  async function gather(work) {
    let size = 0;
    work.button.disabled = true;
    while (work.left.length && work.ready.length < 20 && size < 12e7) {
      work.button.textContent = work.total === 1 ? "Getting it…" : "Getting " + (work.done + work.missed + work.ready.length + 1) + " of " + work.total + "…";
      const photo = work.left.shift();
      const { data, error } = await store().download(photo.original_path).then((result) => result, (failure) => ({ error: failure }));
      if (job !== work) return;
      if (error || !data) { work.missed += 1; continue; }
      const file = new File([data], photo.filename, { type: photoTypes[photo.filename.split(".").pop().toLowerCase()] ?? data.type });
      if (onApple && navigator.canShare?.({ files: [file] })) { work.ready.push(file); size += file.size; continue; }
      // The Android app puts it straight into the gallery. Elsewhere it is a download. Inside the app a download goes nowhere, so a failed save counts as missed.
      const saved = native.here ? await native.save(file) : (download(file), true);
      if (job !== work) return;
      if (!saved) { work.missed += 1; continue; }
      work.done += 1;
      // Browsers drop downloads that start in the same instant.
      if (work.left.length) await new Promise((next) => setTimeout(next, 300));
      if (job !== work) return;
    }
    if (work.ready.length) await hand(work);
    else over(work);
  }
  async function hand(work) {
    const files = work.ready;
    work.button.disabled = true;
    try {
      await navigator.share({ files });
    } catch (error) {
      if (job !== work) return;
      if (error.name === "AbortError") return finish(work, work.done ? manyPhotos(work.done) + " saved." : "");
      // Loading took longer than one tap counts for, so the sheet needs a second one.
      work.button.textContent = "Save " + (files.length === 1 ? "it" : files.length) + " now";
      work.button.disabled = false;
      return;
    }
    if (job !== work) return;
    work.done += files.length;
    work.ready = [];
    if (work.left.length) await gather(work); else over(work);
  }
  function over(work) {
    if (!work.done) return finish(work, navigator.onLine ? "Couldn’t " + (native.here ? "save " : "get ") + (work.total === 1 ? "this photo" : "these photos") + ". Try again." : "No connection. Try again when you’re online.");
    finish(work, manyPhotos(work.done) + (native.here ? " saved to your gallery." : " saved.") + (work.missed ? " " + manyPhotos(work.missed) + " didn’t " + (native.here ? "save." : "load.") : ""));
    if (picking && !work.missed) end();
  }

  function show() {
    const own = photos.filter((photo) => chosen.has(photo.id) && mine(photo)), all = chosen.size === photos.length;
    grid.classList.toggle("picking", picking);
    byId("album-bar").hidden = !photos.length;
    byId("album-count").textContent = picking ? (chosen.size ? chosen.size + " selected" : "Tap photos") : manyPhotos(photos.length);
    byId("save-all").hidden = byId("pick-start").hidden = picking;
    byId("pick-all").hidden = byId("pick-end").hidden = !picking;
    byId("pick-all").textContent = all ? "Select none" : "Select all";
    byId("pick-bar").hidden = !picking;
    byId("memory-actions").hidden = picking;
    if (!job) {
      byId("save-all").textContent = photos.length === 1 ? "Save" : "Save all";
      byId("pick-save").textContent = chosen.size ? "Save " + chosen.size : "Save";
      byId("pick-save").disabled = !chosen.size;
    }
    byId("pick-delete").textContent = own.length ? "Delete " + own.length : "Delete";
    byId("pick-delete").disabled = !own.length;
    byId("pick-hint").textContent = chosen.size > own.length ? own.length ? "Only yours can be deleted." : "These are theirs, so only they can delete them." : "";
    [...grid.querySelectorAll(".photo-cover")].forEach((cover, at) => {
      if (picking) { cover.setAttribute("role", "checkbox"); cover.setAttribute("aria-checked", String(chosen.has(photos[at]?.id))); }
      else { cover.setAttribute("role", "button"); cover.removeAttribute("aria-checked"); }
    });
  }
  function end() {
    picking = false;
    chosen.clear();
    show();
  }
  byId("pick-start").onclick = () => { picking = true; message.textContent = ""; show(); };
  byId("pick-end").onclick = () => { stop(); end(); };
  byId("pick-all").onclick = () => { if (chosen.size === photos.length) chosen.clear(); else for (const photo of photos) chosen.add(photo.id); show(); };
  byId("save-all").onclick = () => void save(photos, byId("save-all"));
  byId("pick-save").onclick = () => void save(photos.filter((photo) => chosen.has(photo.id)), byId("pick-save"));
  byId("pick-delete").onclick = () => {
    const own = photos.filter((photo) => chosen.has(photo.id) && mine(photo));
    if (!own.length) return;
    stop();
    remove(own);
  };
  byId("memory-dialog").addEventListener("close", () => { stop(); end(); });

  return {
    save, stop,
    // The other phone may change the album while photos are being chosen, so what is still there stays chosen.
    render(next) {
      photos = next;
      for (const id of [...chosen]) if (!photos.some((photo) => photo.id === id)) chosen.delete(id);
      show();
    },
    // True when the tap was a choice and not a look.
    tap(photo, always) {
      if (!picking && !always) return false;
      picking = true;
      if (job) return true;
      if (!chosen.delete(photo.id)) chosen.add(photo.id);
      changed();
      show();
      return true;
    },
    clear() { stop(); photos = []; end(); for (const url of links) URL.revokeObjectURL(url); links.clear(); }
  };
}
