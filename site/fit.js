"use strict";
// How big everything is and how much moves behind it. It runs before the first paint, so nothing jumps.
const comfort = (() => {
  const page = document.documentElement, scales = { small: 1.12, large: .87 }, words = { small: "90%", large: "118%" };
  const read = (key) => { try { return localStorage.getItem("us-here-" + key) ?? ""; } catch { return ""; } };
  let size = read("size"), still = read("still"), slow = false;

  // The page is laid out a bit wider or narrower than the phone, and the phone scales it to fit. So every part keeps its proportions.
  // Never narrower than 320, because two photos have to fit side by side.
  // Computers and tablets don't scale a page that way. There the words grow instead, and with them everything that is measured in words.
  const desk = Math.min(screen.width, screen.height) >= 700 || matchMedia("(hover: hover) and (pointer: fine)").matches;
  function apply() {
    page.style.fontSize = desk && words[size] || "";
    const own = Math.min(screen.width, screen.height), across = /^landscape/.test(screen.orientation?.type) ? Math.max(screen.width, screen.height) : own;
    const view = document.querySelector('meta[name="viewport"]'), width = scales[size] && !desk ? Math.round(Math.max(320 / own, scales[size]) * across) : 0;
    const wanted = (width ? "width=" + width : "width=device-width, initial-scale=1") + ", viewport-fit=cover, interactive-widget=resizes-content";
    if (view.content !== wanted) view.content = wanted;
    page.toggleAttribute("data-small", size === "small" && width > 0);
  }
  // Phones with little memory or few cores say so. iPhones don't, and don't need it.
  const modest = navigator.deviceMemory <= 3 || navigator.deviceMemory && navigator.hardwareConcurrency <= 4 || navigator.connection?.saveData === true;
  const calm = () => still ? still === "yes" : modest || slow;
  const settle = () => page.toggleAttribute("data-still", calm());

  // Or it turns out slow: under about 33 pictures a second for a whole second, twice in a row. Measured once people and photos are there.
  function watch() {
    if (calm() || still || document.visibilityState !== "visible") return;
    let last = 0, seen = [], bad = 0;
    const step = (now) => {
      if (document.visibilityState !== "visible") return;
      if (last) seen.push(now - last);
      last = now;
      if (seen.length === 30) {
        bad = seen.sort((a, b) => a - b)[15] > 30 ? bad + 1 : 0;
        if (bad === 2) { slow = true; return void settle(); }
        if (!bad) return;
        seen = [];
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  apply();
  settle();
  screen.orientation?.addEventListener?.("change", apply);
  return {
    size: () => size,
    calm,
    watch,
    resize(next) { size = next; apply(); },
    keepStill(on) { still = on ? "yes" : "no"; settle(); }
  };
})();
