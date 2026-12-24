"use strict";
// A photo, full screen. It grows out of its tile and goes back into it, the next one is a swipe away, and two fingers or a double tap zoom in.
const lightbox = (() => {
  const byId = (id) => document.getElementById(id);
  const dialog = byId("viewer"), stage = byId("viewer-stage"), bars = [...dialog.querySelectorAll(".viewer-top,.viewer-foot")];
  const night = "10 4 16", gap = 18;
  let full = byId("full"), beside = byId("beside");
  // `item(n)` describes the photo at n, or nothing past either end. The caller keeps the list.
  let item = () => null, at = 0, tile = null, moved = null, closing = null, sliding = null;
  let zoom = { s: 1, x: 0, y: 0 }, drag = null, pinch = null, tapped = null;
  const fingers = new Map();
  const place = ({ s, x, y }) => "translate(" + x + "px," + y + "px) scale(" + s + ")";
  const clear = "inset(0px round 0px)";

  function words(one) {
    byId("viewer-name").textContent = one.name;
    byId("viewer-count").textContent = one.place ?? "";
    byId("viewer-note").textContent = one.note ?? "";
    byId("viewer-said").textContent = "";
    byId("viewer-actions").replaceChildren(...(one.actions ?? []));
    byId("viewer-back").hidden = !item(at - 1);
    byId("viewer-next").hidden = !item(at + 1);
  }
  async function source(one) {
    return one.image?.src || await Promise.resolve(one.url?.()).catch(() => "") || "";
  }
  // Both neighbours are fetched early, so a swipe never shows an empty frame.
  function ahead() {
    for (const by of [1, -1]) {
      const one = item(at + by);
      if (one) void source(one).then((src) => { if (src && dialog.open) new Image().src = src; });
    }
  }
  // How the photo has to be moved, shrunk and cropped to look exactly like its tile.
  function asTile() {
    const from = tile?.isConnected && tile.getBoundingClientRect(), box = stage.getBoundingClientRect();
    const wide = full.naturalWidth || tile?.naturalWidth, high = full.naturalHeight || tile?.naturalHeight;
    if (!from || !from.width || !wide || from.bottom < 0 || from.top > innerHeight) return null;
    const fit = Math.min(box.width / wide, box.height / high), scale = Math.max(from.width / (wide * fit), from.height / (high * fit));
    const across = Math.max(0, (box.width - from.width / scale) / 2), down = Math.max(0, (box.height - from.height / scale) / 2);
    const corner = parseFloat(getComputedStyle(tile.closest(".photo-cover,.daily-image") ?? tile).borderTopLeftRadius) || 0;
    return {
      transform: place({ s: scale, x: from.left + from.width / 2 - box.left - box.width / 2, y: from.top + from.height / 2 - box.top - box.height / 2 }),
      clipPath: "inset(" + down + "px " + across + "px round " + corner / scale + "px)"
    };
  }
  function dim(amount) {
    dialog.style.backgroundColor = amount === 1 ? "" : "rgb(" + night + " / " + amount + ")";
    for (const bar of bars) bar.style.opacity = amount === 1 ? "" : amount * amount;
  }
  const rest = () => { zoom = { s: 1, x: 0, y: 0 }; full.style.transform = ""; dim(1); };

  function open(start, find, follow) {
    const one = find(start);
    if (!one || !(one.image?.src || one.url)) return;
    item = find; at = start; moved = follow; tile = one.image ?? null;
    closing?.cancel();
    rest();
    full.alt = one.image?.alt || one.name;
    if (one.image?.src) full.src = one.image.src;
    else void source(one).then((src) => { if (item === find && at === start && src) full.src = src; });
    words(one);
    if (!dialog.open) dialog.showModal();
    const from = asTile();
    if (from) play(full, [from, { transform: "none", clipPath: clear }], { duration: 340, easing: easeTray, fill: "none" });
    else play(full, [{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 200, easing: easeOut, fill: "none" });
    play(dialog, [{ backgroundColor: "rgb(" + night + " / 0)" }, { backgroundColor: "rgb(" + night + " / 1)" }], { duration: 240, easing: "ease-out", fill: "none" });
    for (const bar of bars) play(bar, [{ opacity: 0 }, { opacity: 1 }], { duration: 180, delay: 120, fill: "backwards" });
    ahead();
  }
  function close() {
    if (!dialog.open || closing) return;
    sliding?.finish();
    const now = full.style.transform || "none", home = zoom.s === 1 ? asTile() : null, shade = getComputedStyle(dialog).backgroundColor;
    const time = home ? 260 : 170;
    const going = closing = home ? play(full, [{ transform: now, clipPath: clear }, home], { duration: time, easing: easeTray })
      : play(full, [{ transform: now, opacity: 1 }, { transform: now === "none" ? "scale(.96)" : now, opacity: 0 }], { duration: time, easing: "ease-out" });
    const others = [play(dialog, [{ backgroundColor: shade }, { backgroundColor: "rgb(" + night + " / 0)" }], { duration: time, easing: "ease-out" }),
      ...bars.map((bar) => play(bar, [{ opacity: getComputedStyle(bar).opacity }, { opacity: 0 }], { duration: 110 }))];
    going.onfinish = () => dialog.close();
    going.oncancel = () => { closing = null; for (const other of others) other.cancel(); };
  }

  /* The photo beside this one */
  function bring(side) {
    const one = item(at + side), width = stage.clientWidth;
    beside.removeAttribute("src");
    beside.hidden = !one;
    if (!one) return null;
    beside.alt = one.image?.alt || one.name;
    beside.style.transform = "translate(" + side * (width + gap) + "px,0)";
    void source(one).then((src) => { if (src && !beside.hidden) beside.src = src; });
    return one;
  }
  function slide(side, one, from = 0, speed = 0) {
    const width = stage.clientWidth + gap, left = width - Math.abs(from);
    const timing = { duration: Math.max(140, Math.min(300, left / Math.max(1.4, speed))), easing: easeOut };
    const out = play(full, [{ transform: "translate(" + from + "px,0)" }, { transform: "translate(" + -side * width + "px,0)" }], timing);
    const into = play(beside, [{ transform: "translate(" + (from + side * width) + "px,0)" }, { transform: "none" }], timing);
    sliding = out;
    out.onfinish = () => {
      sliding = null;
      // The two pictures trade places, so nothing is loaded or drawn twice.
      [full, beside] = [beside, full];
      full.id = "full";
      beside.id = "beside";
      for (const moving of [out, into]) moving.cancel();
      beside.hidden = true;
      rest();
      at += side;
      tile = one.image?.isConnected ? one.image : null;
      words(one);
      moved?.(at);
      ahead();
    };
  }
  function go(side) {
    if (closing) return;
    sliding?.finish();
    const one = bring(side);
    if (!one) return;
    feel.play("tap");
    rest();
    slide(side, one);
  }

  /* Fingers */
  function settle(from = full.style.transform || "none") {
    const box = stage.getBoundingClientRect();
    if (zoom.s < 1.05) zoom = { s: 1, x: 0, y: 0 };
    else {
      const fit = Math.min(box.width / (full.naturalWidth || 1), box.height / (full.naturalHeight || 1)), s = Math.min(4, zoom.s);
      const most = (shown, room) => Math.max(0, (shown * s - room) / 2), wide = most(full.naturalWidth * fit, box.width), high = most(full.naturalHeight * fit, box.height);
      zoom = { s, x: Math.max(-wide, Math.min(wide, zoom.x)), y: Math.max(-high, Math.min(high, zoom.y)) };
    }
    const to = zoom.s === 1 ? "none" : place(zoom);
    full.style.transform = zoom.s === 1 ? "" : to;
    if (from !== to) play(full, [{ transform: from }, { transform: to }], { duration: 240, easing: easeOut, fill: "none" });
  }
  // Zooming keeps whatever is between the fingers where it is.
  function zoomTo(s, point, base) {
    const box = stage.getBoundingClientRect(), x = point.x - box.left - box.width / 2, y = point.y - box.top - box.height / 2;
    const px = base.point.x - box.left - box.width / 2, py = base.point.y - box.top - box.height / 2;
    zoom = { s, x: x - (px - base.x) / base.s * s, y: y - (py - base.y) / base.s * s };
    full.style.transform = place(zoom);
  }
  const middle = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
  const begin = (event) => ({ x: event.clientX, y: event.clientY, dx: 0, dy: 0, at: event.timeStamp, last: event.clientX, lastY: event.clientY, speed: 0, speedY: 0, from: event.timeStamp, base: { ...zoom }, axis: "", side: 0, one: null });

  stage.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button") || closing) return;
    sliding?.finish();
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    stage.setPointerCapture(event.pointerId);
    if (fingers.size === 2) {
      if (drag?.axis === "x") { beside.hidden = true; full.style.transform = ""; }
      if (drag?.axis === "y") rest();
      const point = middle();
      drag = null;
      pinch = { ...zoom, point, far: point.far };
    } else if (fingers.size === 1) drag = begin(event);
  });
  stage.addEventListener("pointermove", (event) => {
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch && fingers.size === 2) {
      const point = middle();
      return zoomTo(Math.max(.75, Math.min(5, pinch.s * point.far / pinch.far)), point, pinch);
    }
    if (!drag) return;
    const time = Math.max(1, event.timeStamp - drag.at);
    drag.speed = .7 * (event.clientX - drag.last) / time + .3 * drag.speed;
    drag.speedY = .7 * (event.clientY - drag.lastY) / time + .3 * drag.speedY;
    Object.assign(drag, { at: event.timeStamp, last: event.clientX, lastY: event.clientY, dx: event.clientX - drag.x, dy: event.clientY - drag.y });
    const { dx, dy } = drag;
    if (!drag.axis) {
      if (Math.hypot(dx, dy) < 8) return;
      drag.axis = zoom.s > 1 ? "pan" : Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    }
    if (drag.axis === "pan") {
      zoom = { s: zoom.s, x: drag.base.x + dx, y: drag.base.y + dy };
      full.style.transform = place(zoom);
    } else if (drag.axis === "x") {
      const side = dx < 0 ? 1 : -1;
      if (side !== drag.side) { drag.side = side; drag.one = bring(side); }
      // Past the first or last photo it gives a little and comes back.
      drag.shift = drag.one ? dx : dx * .28;
      full.style.transform = "translate(" + drag.shift + "px,0)";
      if (drag.one) beside.style.transform = "translate(" + (dx + side * (stage.clientWidth + gap)) + "px,0)";
    } else {
      full.style.transform = place({ s: Math.max(.7, 1 - Math.abs(dy) / 900), x: dx, y: dy });
      dim(Math.max(.25, 1 - Math.abs(dy) / 420));
    }
  });
  const release = (event) => {
    if (!fingers.delete(event.pointerId)) return;
    if (pinch) {
      if (fingers.size) return;
      pinch = null;
      return settle();
    }
    const was = drag;
    drag = null;
    if (!was || event.type === "pointercancel" && !was.axis) return;
    if (was.axis === "x") {
      const thrown = was.dx + was.speed * 180;
      if (event.type === "pointerup" && was.one && Math.sign(thrown) === -was.side && Math.abs(thrown) > stage.clientWidth * .4) {
        feel.play("tap");
        return slide(was.side, was.one, was.shift, Math.abs(was.speed));
      }
      full.style.transform = "";
      const back = { duration: 240, easing: easeOut };
      play(full, [{ transform: "translate(" + was.shift + "px,0)" }, { transform: "none" }], { ...back, fill: "none" });
      if (was.one) play(beside, [{ transform: beside.style.transform }, { transform: "translate(" + was.side * (stage.clientWidth + gap) + "px,0)" }], { ...back, fill: "none" }).onfinish = () => { if (!drag && !sliding) beside.hidden = true; };
      return;
    }
    if (was.axis === "y") {
      if (event.type === "pointerup" && (Math.abs(was.dy) > 90 || Math.abs(was.speedY) > .6)) return close();
      const from = full.style.transform;
      rest();
      return void play(full, [{ transform: from }, { transform: "none" }], { duration: 240, easing: easeOut, fill: "none" });
    }
    if (was.axis === "pan") return settle();
    // A second tap in the same spot zooms in there, or back out.
    if (event.timeStamp - was.from > 260) return;
    const point = { x: event.clientX, y: event.clientY };
    if (tapped && event.timeStamp - tapped.at < 320 && Math.hypot(point.x - tapped.x, point.y - tapped.y) < 34) {
      tapped = null;
      const from = full.style.transform || "none";
      if (zoom.s > 1) zoom = { s: 1, x: 0, y: 0 }; else zoomTo(2.5, point, { ...zoom, point });
      settle(from);
    } else tapped = { ...point, at: event.timeStamp };
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);

  byId("viewer-back").onclick = () => go(-1);
  byId("viewer-next").onclick = () => go(1);
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") go(-1);
    if (event.key === "ArrowRight") go(1);
  });
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); close(); });
  // Also runs when an action closes it at once to make room for a tray.
  dialog.addEventListener("close", () => {
    const going = closing;
    closing = null;
    going?.cancel();
    sliding?.cancel();
    sliding = drag = pinch = tapped = null;
    fingers.clear();
    for (const image of [full, beside]) { for (const running of image.getAnimations()) running.cancel(); image.removeAttribute("src"); image.style.transform = ""; }
    beside.hidden = true;
    rest();
    item = () => null;
    tile = moved = null;
  });
  dialog.querySelector(".close").onclick = close;
  return { open, close };
})();
