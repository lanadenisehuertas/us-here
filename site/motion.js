"use strict";
// Trays, the undo message and the note that folds itself up. Everything can be interrupted.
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
    dialog.paper = color;
    for (const [part, shade] of Object.entries(tones(color, isDark()))) dialog.style.setProperty("--" + part, shade);
  },
  // The phone can go dark while a tray is open.
  repaint() { for (const dialog of document.querySelectorAll("dialog[open]")) if (dialog.paper) this.tint(dialog, dialog.paper); },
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
    const box = document.getElementById("toast"), host = document.querySelector("#grid-sheet[open]") ?? document.body;
    clearTimeout(this.timer);
    // Over the full-screen gallery the note has to be inside it, or the gallery covers it and its Undo can't be tapped.
    if (box.parentElement !== host) host.append(box);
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

/* Drawing dozens of small pictures at once stops the phone for a moment. So the ones near the screen come first, a few at a time,
   and the rest follow in short slices with room between them, so a quick scroll finds them ready.
   A picture that is drawn again waits its turn too, and keeps its old look until then. */
const whenNear = (() => {
  const draws = new WeakMap(), due = new Set(), rest = new Set();
  let frame = 0, pause = 0;
  function draw(node) {
    const how = draws.get(node);
    draws.delete(node);
    rest.delete(node);
    eye.unobserve(node);
    if (!how || !node.isConnected) return false;
    how();
    return true;
  }
  function quiet() {
    const start = performance.now();
    if (!frame) for (const node of rest) if (draw(node) && performance.now() - start > 5) break;
    if (rest.size) pause = setTimeout(quiet, 24);
  }
  function work(start) {
    frame = 0;
    for (const node of due) {
      due.delete(node);
      draw(node);
      if (performance.now() - start > 8) break;
    }
    if (due.size) wake();
  }
  const wake = () => { frame ||= requestAnimationFrame(() => work(performance.now())); };
  const eye = new IntersectionObserver((seen) => {
    for (const { target, isIntersecting } of seen) if (isIntersecting && draws.has(target)) due.add(target);
    if (due.size) wake();
  }, { rootMargin: "160px", scrollMargin: "160px" });
  return (node, how) => {
    draws.set(node, how);
    eye.observe(node);
    rest.add(node);
    // Someone trying on one thing after the other shouldn't have the whole closet drawn each time.
    clearTimeout(pause);
    pause = setTimeout(quiet, 300);
  };
})();

/* A note that was sent leaves as a paper plane: the words lift off the field, fold up and fly out over the tray.
   It hangs above the tray in the browser's top layer. A browser that has none sends the note without it. */
function foldAway(field) {
  const from = field.getBoundingClientRect(), box = document.createElement("div");
  if (calmMotion.matches || !from.width || !box.showPopover) return;
  box.className = "folding";
  box.popover = "manual";
  box.setAttribute("aria-hidden", "true");
  box.innerHTML = '<p></p><svg viewBox="0 0 100 80"><path class="far" d="M4 38 96 4 52 46Z"/><path class="keel" d="M36 44 96 4 44 72Z"/><path class="near" d="M36 44 96 4 66 68Z"/></svg>';
  const [paper, plane] = box.children, middle = from.top + from.height / 2, up = Math.max(innerHeight * .2, middle - innerHeight * .24);
  const type = getComputedStyle(field);
  paper.textContent = field.value;
  for (const rule of ["font", "padding", "borderRadius"]) paper.style[rule] = type[rule];
  paper.style.width = from.width + "px";
  paper.style.height = from.height + "px";
  box.style.left = from.left + from.width / 2 + "px";
  box.style.top = middle + "px";
  document.body.append(box);
  box.showPopover();
  const lift = "translateY(" + (up - middle) + "px)";
  play(paper, [{ transform: "none", opacity: 1, easing: easeOut }, { transform: lift + " scale(.74) rotate(-3deg)", opacity: 1, offset: .5, easing: "ease-in" }, { transform: lift + " scale(.3,.12) rotate(-16deg)", opacity: 1, offset: .92 }, { transform: lift + " scale(.24,.1) rotate(-16deg)", opacity: 0 }], { duration: 620 });
  play(plane, [{ transform: lift + " scale(.6,.3) rotate(6deg)", opacity: 0 }, { transform: lift + " scale(.6,.3) rotate(6deg)", opacity: 1, offset: .08, easing: easeOut }, { transform: lift + " scale(1) rotate(8deg)", opacity: 1, offset: .42, easing: "cubic-bezier(.5,0,.8,.5)" }, { transform: "translate(" + -innerWidth * .1 + "px," + (up - middle + 16) + "px) rotate(10deg)", opacity: 1, offset: .56, easing: "cubic-bezier(.4,0,.9,.6)" }, { transform: "translate(" + innerWidth * .75 + "px," + (-middle - 90) + "px) scale(.8) rotate(-14deg)", opacity: 1 }], { duration: 980, delay: 450 }).onfinish = () => box.remove();
}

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
