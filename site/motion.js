"use strict";
// Trays, the undo message, and the photo printer. Everything can be interrupted.
const calmMotion = matchMedia("(prefers-reduced-motion: reduce)");
const easeTray = "cubic-bezier(.32,.72,0,1)";
const easeOut = "cubic-bezier(.23,1,.32,1)";
// Paper settles, people bounce. Only the two characters use this one.
const easeSpring = "cubic-bezier(.3,1.3,.5,1)";

function play(node, frames, options) {
  if (!calmMotion.matches) return node.animate(frames, { fill: "both", ...options });
  // With less motion, nothing travels but a fade still says that something changed.
  const fades = frames.some((frame) => "opacity" in frame);
  return node.animate(fades ? frames.map(({ opacity = 1, offset }) => offset == null ? { opacity } : { opacity, offset }) : frames,
    { fill: "both", ...options, duration: fades ? Math.min(options.duration, 150) : 1, delay: 0, iterations: 1 });
}

/* The land stands still while something else moves. It is slow enough that nobody sees it wait, and older phones keep up. */
const settleLand = (() => {
  const page = document.documentElement;
  let timer = 0, until = 0;
  return (time = 300) => {
    const now = performance.now();
    if (now + time <= until) return;
    until = now + time;
    if (!timer) page.dataset.moving = "";
    clearTimeout(timer);
    timer = setTimeout(() => { timer = 0; delete page.dataset.moving; }, time);
  };
})();
addEventListener("scroll", () => settleLand(), { passive: true, capture: true });

// The page knows that a tray is open without the style sheet looking through all of it for every picture.
new MutationObserver(() => document.documentElement.toggleAttribute("data-tray", Boolean(document.querySelector("dialog[open]"))))
  .observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });

/* Trays. A character holds each one up from behind its top edge. */
const trays = {
  dress(dialog, person, mood, whole) {
    let holder = dialog.querySelector(".holder");
    if (!holder) {
      holder = document.createElement("div");
      holder.className = "holder";
      dialog.prepend(holder);
    }
    holder.innerHTML = holderMarkup(person, mood, whole);
    this.tint(dialog, person.color);
  },
  // The sheet is the paper of whoever holds it, also while a new color is being tried on.
  tint(dialog, color) {
    for (const [part, shade] of Object.entries(tones(color))) dialog.style.setProperty("--" + part, shade);
  },
  open(dialog, person, mood) {
    if (person) this.dress(dialog, person, mood);
    dialog.leaving?.cancel();
    const swapping = this.swapping;
    this.swapping = false;
    if (!dialog.open) dialog.showModal();
    // Start on the title, so a screen reader names the tray and no button looks preselected.
    const title = dialog.querySelector(".tray-head h2");
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
    dialog.style.transform = "";
    dialog.querySelector(".tray-body").scrollTop = 0;
    if (!swapping) feel.play("open");
    if (!swapping) play(dialog, [{ transform: "translateY(calc(100% + 90px))" }, { transform: "none" }], { duration: 380, easing: easeTray, fill: "none" });
    const holder = dialog.querySelector(".holder");
    if (holder) play(holder, [{ transform: "translate(-50%, 70%)" }, { transform: "translate(-50%, 0)" }],
      { duration: 420, delay: swapping ? 0 : 90, easing: easeSpring, fill: "backwards" });
  },
  // Going from one tray to the next keeps the backdrop and skips the second entrance.
  swap(from) {
    this.swapping = from.open;
    from.stepped = from.open;
    if (from.open) from.close();
  },
  // Closing a half-written form by accident offers a way back, and a new one keeps its words until it is saved.
  drafts: [],
  // Something typed and not saved, in any form, open or closed.
  unsaved() { return this.drafts.some((draft) => draft.unsaved()); },
  draft(dialog, form, alive) {
    const words = () => JSON.stringify([[...new FormData(form)].filter(([, value]) => typeof value === "string"),
      [...form.querySelectorAll("[type=file]")].flatMap((input) => [...input.files].map((file) => file.name + file.size))]);
    let before = null;
    const unsaved = () => before !== null && words() !== before;
    dialog.addEventListener("close", () => {
      // The step to another tray, like the question before deleting, isn't leaving.
      const stepped = dialog.stepped;
      dialog.stepped = false;
      if (!stepped && alive() && unsaved()) toast.show("Not saved yet.", "Keep writing", () => trays.open(dialog));
    });
    const draft = { start() { before = words(); }, done() { before = null; }, unsaved };
    this.drafts.push(draft);
    return draft;
  },
  close(dialog) {
    if (!dialog.open || dialog.leaving) return;
    dialog.classList.add("leaving");
    const leaving = play(dialog, [{ transform: dialog.style.transform || "none" }, { transform: "translateY(calc(100% + 90px))" }],
      { duration: 230, easing: "cubic-bezier(.4,0,.7,.4)" });
    dialog.leaving = leaving;
    leaving.onfinish = () => { dialog.close(); leaving.cancel(); };
    leaving.oncancel = () => {
      if (dialog.leaving === leaving) dialog.leaving = null;
      dialog.classList.remove("leaving");
    };
  },
  // Only the handle and title drag, so the tray's own content still scrolls.
  prepare(dialog, busy = () => false) {
    const grip = dialog.querySelector(".tray-head");
    let start = null;
    grip.addEventListener("pointerdown", (event) => {
      if (event.target.closest("button") || busy()) return;
      start = { y: event.clientY, at: event.timeStamp, last: event.clientY, speed: 0 };
      grip.setPointerCapture(event.pointerId);
    });
    grip.addEventListener("pointermove", (event) => {
      if (!start) return;
      const gap = Math.max(1, event.timeStamp - start.at);
      start.speed = .7 * (event.clientY - start.last) / gap + .3 * start.speed;
      start.last = event.clientY;
      start.at = event.timeStamp;
      const moved = event.clientY - start.y;
      dialog.style.transform = "translateY(" + (moved > 0 ? moved : moved * .12) + "px)";
    });
    const release = () => {
      if (!start) return;
      const moved = start.last - start.y, fast = start.speed > .55;
      start = null;
      if (moved > dialog.offsetHeight * .35 || (fast && moved > 24)) return this.close(dialog);
      const from = dialog.style.transform;
      dialog.style.transform = "";
      if (from) play(dialog, [{ transform: from }, { transform: "none" }], { duration: 240, easing: easeOut, fill: "none" });
    };
    grip.addEventListener("pointerup", release);
    grip.addEventListener("pointercancel", release);
    dialog.addEventListener("click", (event) => { if (event.target === dialog && !busy()) this.close(dialog); });
    dialog.addEventListener("cancel", (event) => { event.preventDefault(); if (!busy()) this.close(dialog); });
    dialog.addEventListener("close", () => { dialog.style.transform = ""; });
    dialog.querySelector(".close").addEventListener("click", () => { if (!busy()) this.close(dialog); });
  }
};

/* A long list arrives a page at a time, as its end comes near. "first" is how much stands there at once, and "root" is what scrolls. */
function inPages(box, list, draw, { size = 40, first = size, root = null } = {}) {
  box.pages?.disconnect();
  const end = document.createElement(box.matches("ul, ol") ? "li" : "i");
  end.className = "page-end";
  end.setAttribute("aria-hidden", "true");
  let at = 0;
  const next = (count) => {
    end.before(...list.slice(at, at + count).map((one, n) => draw(one, at + n)));
    box.drawn = at = Math.min(at + count, list.length);
    if (at < list.length) return true;
    watch.disconnect();
    end.remove();
  };
  const watch = new IntersectionObserver((seen) => {
    if (!seen.some((entry) => entry.isIntersecting) || !next(size)) return;
    // Asked again, because an end that is still in reach says nothing new by itself.
    watch.unobserve(end);
    watch.observe(end);
  }, { root, rootMargin: "700px" });
  box.pages = watch;
  box.replaceChildren(end);
  if (next(first)) watch.observe(end);
}

/* One short message at a time, with an optional undo. */
const toast = {
  show(text, action, run) {
    const box = document.getElementById("toast");
    clearTimeout(this.timer);
    box.replaceChildren(Object.assign(document.createElement("span"), { textContent: text }));
    if (action) {
      const button = Object.assign(document.createElement("button"), { type: "button", textContent: action });
      button.onclick = () => { this.hide(); run(); };
      box.append(button);
    }
    box.classList.add("up");
    this.timer = setTimeout(() => this.hide(), action ? 7000 : 3600);
  },
  hide() {
    clearTimeout(this.timer);
    document.getElementById("toast").classList.remove("up");
  }
};

/* A photo just taken is held up in front of everything, then glides into its tile and becomes it. The card is the tile, only larger:
   same shape, same white edge, same corners. So nothing changes when one takes the other's place. */
const printer = {
  box: document.getElementById("print"), run: 0, kept: null,
  // The picture on this phone, for the tile that shows it.
  has(path) { return this.kept?.path === path ? this.kept.url : ""; },
  size(tile) {
    const to = tile?.getBoundingClientRect(), shape = to?.width ? to.width / to.height : .8;
    const wide = Math.min(innerWidth * .74, innerHeight * .56 * shape, 330);
    this.scale = to?.width ? to.width / wide : .55;
    this.box.style.setProperty("--wide", wide + "px");
    this.box.style.setProperty("--shape", shape);
    this.box.style.setProperty("--k", 1 / this.scale);
  },
  keep(url, path) {
    if (this.kept) URL.revokeObjectURL(this.kept.url);
    this.kept = { url, path };
  },
  async show(url, path, tile, land) {
    const mine = ++this.run, { box } = this, sheet = box.querySelector(".print-sheet"), image = document.getElementById("upload-preview");
    this.clear();
    this.run = mine;
    const before = this.kept;
    this.kept = { url, path };
    this.tile = tile;
    image.src = url;
    await image.decode().catch(() => {});
    if (before) URL.revokeObjectURL(before.url);
    if (this.run !== mine) return;
    this.size(tile);
    box.dataset.state = "sending";
    box.hidden = false;
    settleLand(1500);
    play(box.querySelector(".print-shade"), [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
    play(sheet, [{ opacity: 0, transform: "translateY(26px) scale(.9)" }, { opacity: 1, transform: "none" }], { duration: 340, easing: easeOut });
    if (!tile) return;
    await new Promise((resolve) => setTimeout(resolve, calmMotion.matches ? 350 : 760));
    if (this.run === mine) await this.fly(mine, land);
  },
  async fly(mine, land) {
    const { box, tile } = this, sheet = box.querySelector(".print-sheet"), card = box.querySelector(".print-photo");
    box.dataset.state = "landing";
    const from = card.getBoundingClientRect(), to = tile.getBoundingClientRect();
    if (to.width && from.width && !calmMotion.matches) {
      const dx = to.left + to.width / 2 - from.left - from.width / 2, dy = to.top + to.height / 2 - from.top - from.height / 2, time = { duration: 560 };
      play(box.querySelector(".print-shade"), [{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: 90, easing: "ease-in-out" });
      // Sideways and down on two clocks, so it curves the way a hand would set it down.
      play(sheet, [{ transform: "none" }, { transform: "translateX(" + dx + "px)" }], { ...time, easing: "cubic-bezier(.45,.05,.3,1)" });
      const down = play(card, [{ transform: "none" }, { transform: "translateY(" + dy + "px) scale(" + this.scale + ")" }], { ...time, easing: "cubic-bezier(.55,0,.2,1)" });
      await down.finished.catch(() => {});
    }
    if (this.run !== mine) return;
    land?.();
    // The tile's own picture has to be painted before the card lets go.
    await tile.querySelector("img")?.decode?.().catch(() => {});
    await new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); setTimeout(resolve, 120); });
    if (this.run === mine && box.dataset.state === "landing") this.clear();
  },
  // It comes back up with the reason and a way to try again.
  fail() {
    const { box } = this, away = box.hidden || box.dataset.state === "landing";
    this.run += 1;
    for (const running of box.getAnimations({ subtree: true })) running.cancel();
    if (this.kept && !document.getElementById("upload-preview").src) document.getElementById("upload-preview").src = this.kept.url;
    box.dataset.state = "failed";
    box.hidden = false;
    if (!away) return;
    play(box.querySelector(".print-shade"), [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
    play(box.querySelector(".print-sheet"), [{ opacity: 0, transform: "translateY(26px) scale(.9)" }, { opacity: 1, transform: "none" }], { duration: 340, easing: easeOut });
  },
  // The picture stays for its tile until the next one comes, or until someone signs out.
  clear(all = false) {
    const { box } = this;
    this.run += 1;
    for (const running of box.getAnimations({ subtree: true })) running.cancel();
    box.hidden = true;
    document.getElementById("upload-preview").removeAttribute("src");
    if (all && this.kept) { URL.revokeObjectURL(this.kept.url); this.kept = null; }
  }
};

/* Standing people blink, breathe and shift their weight now and then. One short movement at a time, so nothing runs while they're still. */
let idleTurn = 0;
setInterval(() => {
  if (document.visibilityState !== "visible" || calmMotion.matches) return;
  const lids = [...document.querySelectorAll(".whole .lid")].filter((lid) => lid.getClientRects().length);
  const lid = lids[Math.floor(Math.random() * lids.length)];
  const chests = [...document.querySelectorAll(".breath")].filter((chest) => chest.getClientRects().length);
  const chest = chests[++idleTurn % chests.length], lean = idleTurn % 4 < 2 ? 1.2 : -1.2;
  if (chest && !chest.getAnimations().length) play(chest, [{ transform: "none" }, { transform: "scale(1.014,.982) rotate(" + lean + "deg)" }, { transform: "none" }], { duration: 1500, easing: "ease-in-out", fill: "none" });
  if (lid) play(lid, [{ transform: "none" }, { transform: "translateY(48px)" }, { transform: "none" }], { duration: 170, fill: "none" });
}, 2600);

// iOS keeps fixed elements behind the keyboard, so trays move up by the covered height.
if (window.visualViewport) {
  const lift = () => {
    const covered = Math.max(0, innerHeight - visualViewport.height - visualViewport.offsetTop);
    document.documentElement.style.setProperty("--keyboard", (visualViewport.scale > 1.01 || covered < 80 ? 0 : covered) + "px");
  };
  visualViewport.addEventListener("resize", lift);
  visualViewport.addEventListener("scroll", lift);
}
