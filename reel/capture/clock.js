"use strict";
// Stops time in the real app, so a film can be taken of it one frame at a time. Loaded before anything else on the page.
// Only the capture server adds this file. The app itself knows nothing about it.
(() => {
  const RealDate = Date, start = Number(new URLSearchParams(location.search).get("at")) || RealDate.now();
  let now = 0, made = 0;
  const jobs = new Map(), frames = new Map(), seen = new WeakMap();
  class StillDate extends RealDate { constructor(...given) { if (given.length) super(...given); else super(start + now); } static now() { return start + now; } }
  window.Date = StillDate;
  performance.now = () => now;
  window.setTimeout = (run, after = 0, ...more) => { jobs.set(++made, { at: now + Math.max(0, Number(after) || 0), run: () => run(...more) }); return made; };
  window.setInterval = (run, every, ...more) => { const id = ++made; jobs.set(id, { at: now + every, every: Math.max(4, every), run: () => run(...more) }); return id; };
  window.clearTimeout = window.clearInterval = (id) => { jobs.delete(id); };
  window.requestAnimationFrame = (run) => { frames.set(++made, run); return made; };
  window.cancelAnimationFrame = (id) => { frames.delete(id); };
  // A film never blinks at random: the same numbers come every time.
  let seed = 7;
  Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  for (const [name, value] of [["visibilityState", "visible"], ["hidden", false]]) Object.defineProperty(document, name, { get: () => value });
  // A tab in the background gets one timer a second, but its messages arrive at once.
  const post = new MessageChannel(), waiting = [];
  post.port1.onmessage = () => waiting.shift()?.();
  const breathe = () => new Promise((done) => { waiting.push(done); post.port2.postMessage(0); });
  const animate = (by) => {
    for (const one of document.getAnimations()) {
      if (!seen.has(one)) { one.pause(); seen.set(one, 0); one.currentTime = 0; continue; }
      if (one.playState === "finished" || one.playState === "idle") continue;
      const at = seen.get(one) + by * (one.playbackRate || 1), end = one.effect?.getComputedTiming().endTime ?? Infinity;
      seen.set(one, at);
      if (at >= end) one.finish(); else { one.currentTime = at; if (one.playState === "running") one.pause(); }
    }
  };
  async function step(by = 1000 / 30) {
    const goal = now + by;
    for (;;) {
      const next = [...jobs].filter(([, job]) => job.at <= goal).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!next) break;
      const [id, job] = next;
      now = Math.max(now, job.at);
      if (job.every) job.at = now + job.every; else jobs.delete(id);
      try { job.run(); } catch (problem) { console.error(problem); }
      await breathe();
    }
    now = goal;
    const due = [...frames.values()];
    frames.clear();
    for (const run of due) try { run(now); } catch (problem) { console.error(problem); }
    await breathe();
    animate(by);
    await breathe();
    return now;
  }
  const spot = (what) => { const node = typeof what === "string" ? [...document.querySelectorAll(what)].find((one) => one.getClientRects().length) : what, box = node.getBoundingClientRect(); return { node, x: box.left + box.width / 2, y: box.top + box.height / 2, w: box.width, h: box.height }; };
  window.stillTime = {
    step, async run(ms) { for (let left = ms; left > 0; left -= 1000 / 30) await step(); return now; },
    spot: (what) => { const { x, y, w, h } = spot(what); return [x, y, w, h]; },
    tap(what) {
      const { node, x, y, w, h } = spot(what), at = { bubbles: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0 };
      node.dispatchEvent(new PointerEvent("pointerdown", at));
      node.dispatchEvent(new PointerEvent("pointerup", at));
      node.click();
      return [x, y, w, h];
    },
    type(what, text) { const { node } = spot(what); node.value = text; node.dispatchEvent(new Event("input", { bubbles: true })); return true; },
    async photo(kind) { const picture = samplePhoto(kind), url = URL.createObjectURL(picture), image = new Image(); image.src = url; await image.decode(); const sheet = document.createElement("canvas"); sheet.width = 960; sheet.height = 1200; sheet.getContext("2d").drawImage(image, 0, 0, 960, 1200); const blob = await new Promise((done) => sheet.toBlob(done, "image/jpeg", .94)), files = new DataTransfer(); files.items.add(new File([blob], kind + ".jpg", { type: "image/jpeg" })); const input = document.getElementById("daily-file"); input.files = files.files; input.dispatchEvent(new Event("change", { bubbles: true })); return true; }
  };
  // The song search asks Apple's catalog. The film gets one made-up song instead and no sound.
  const realFetch = window.fetch.bind(window);
  window.fetch = (address, ...more) => {
    if (!String(address).startsWith("https://itunes.apple.com/")) return realFetch(address, ...more);
    const { title, artist } = reelCast.song;
    return Promise.resolve(new Response(JSON.stringify({ results: [{ trackId: 1, trackName: title, artistName: artist, previewUrl: "https://audio-ssl.itunes.apple.com/none.m4a", trackViewUrl: "https://music.apple.com/us/album/sample/1?i=1", artworkUrl100: "" }] }), { headers: { "Content-Type": "application/json" } }));
  };
  HTMLMediaElement.prototype.play = function () { void breathe().then(() => { this.dispatchEvent(new Event("play")); this.dispatchEvent(new Event("playing")); }); return Promise.resolve(); };
  try { for (const key of ["us-here-intro", "us-here-welcomed-preview"]) localStorage.setItem(key, "yes"); } catch {}
})();
