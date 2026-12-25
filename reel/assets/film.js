"use strict";
// The film's own drawing kit. The faces, bodies, hills, icons and colors come from the app's files in assets/app.
// Everything here is a function of the time alone: the same second always gives the same picture.
const Film = (() => {
  const W = 1080, H = 1920;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const mix = (a, b, k) => a + (b - a) * k;
  const ease = {
    line: (k) => k, out: (k) => 1 - (1 - k) ** 4, in: (k) => k ** 3, both: (k) => k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2,
    back: (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2
  };
  // How far something that starts at "from" and takes "long" seconds has come.
  const seg = (t, from, long, how = ease.out) => how(clamp((t - from) / long));
  // A soft spring from 0 to 1. bounce is how far it goes past.
  const spring = (t, from, long = .5, bounce = .5) => { const k = (t - from) / long; return k <= 0 ? 0 : k > 4 ? 1 : 1 - Math.exp(-5 * k * (1.2 - bounce * .6)) * Math.cos(k * 8 * (.4 + bounce * .6)); };
  // A value that moves along [time, value] stops.
  const along = (t, stops, how = ease.both) => {
    let [before, value] = stops[0];
    for (const [at, next] of stops.slice(1)) { if (t < at) return t <= before ? value : mix(value, next, how((t - before) / (at - before))); before = at; value = next; }
    return value;
  };
  const wave = (t, long, shift = 0) => Math.sin((t / long + shift) * Math.PI * 2);
  const chance = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const node = (markup) => { const box = document.createElement("div"); box.innerHTML = markup.trim(); return box.firstElementChild; };
  const place = (one, x, y, s = 1, r = 0, sy = s) => one.setAttribute("transform", "translate(" + x.toFixed(2) + " " + y.toFixed(2) + ") rotate(" + r.toFixed(2) + ") scale(" + s.toFixed(4) + " " + sy.toFixed(4) + ")");

  // The two of them, each with every part a look needs.
  const cast = Object.fromEntries(["him", "her"].map((who) => [who, { color: reelCast[who].color, look: { ...starterLook, ...reelCast[who].look } }]));
  // A color mixed with white, or with black below zero. ink() is what can be read on it.
  const parts = (color) => [1, 3, 5].map((n) => parseInt(color.slice(n, n + 2), 16));
  const tint = (color, k) => "#" + parts(color).map((v) => Math.round(mix(v, k < 0 ? 0 : 255, Math.abs(k))).toString(16).padStart(2, "0")).join("");
  const ink = (color) => { const [r, g, b] = parts(color); return r * .3 + g * .59 + b * .11 > 130 ? "#2a1140" : "#fffaf4"; };
  for (const [who, { color }] of Object.entries(cast)) for (const [name, value] of [["", color], ["-ink", ink(color)], ["-light", tint(color, .6)]]) document.documentElement.style.setProperty("--" + who + name, value);
  const mouths = {
    smile: "M-15 -4Q0 12 15 -4", small: "M-8 0Q0 6 8 0", flat: "M-10 2H10", frown: "M-12 6Q0 -7 12 6", wobble: "M-15 3q5-8 10 0t10 0 10 0", side: "M-6 4Q6 4 13 -4"
  };
  // One person inside an svg. set() poses them: x, y, s place the point between the eyes, look aims the pupils, lid closes the eyes from 0 to 1.
  function person(parent, who, { body = "bust", look = {}, open = false } = {}) {
    const one = cast[who], group = document.createElementNS("http://www.w3.org/2000/svg", "g");
    group.innerHTML = avatarMarkup({ ...one.look, ...look }, one.color, { body });
    parent.append(group);
    const head = group.querySelector(".head"), pupils = group.querySelector(".pupils"), lid = group.querySelector(".lid"), lips = group.querySelector(".lips"), mouth = group.querySelector(".mouth");
    const talk = document.createElementNS("http://www.w3.org/2000/svg", "ellipse");
    talk.setAttribute("fill", "#4a1420");
    lips.after(talk);
    return {
      group, head,
      set({ x, y, s = 1, tilt = 0, nod = 0, lean = 0, look = [0, 0], lid: shut = 0, say = "", talk: wide = 0, squash = 0 }) {
        place(group, x, y, s * (1 + squash * .5), lean, s * (1 - squash));
        head.setAttribute("transform", "translate(0 " + nod.toFixed(2) + ") rotate(" + tilt.toFixed(2) + " 0 50)");
        pupils.setAttribute("transform", "translate(" + (look[0] * 8).toFixed(2) + " " + (look[1] * 8).toFixed(2) + ")");
        lid.setAttribute("transform", "translate(0 " + (clamp(shut) * 50).toFixed(2) + ")");
        lips.setAttribute("visibility", say || wide > .05 ? "hidden" : "inherit");
        mouth.setAttribute("visibility", say && wide <= .05 ? "inherit" : "hidden");
        if (say) mouth.setAttribute("d", mouths[say]);
        mouth.setAttribute("transform", "translate(0 36)");
        talk.setAttribute("visibility", wide > .05 ? "inherit" : "hidden");
        talk.setAttribute("cy", 38); talk.setAttribute("rx", 9 + wide * 5); talk.setAttribute("ry", 2 + wide * 11);
      }
    };
  }
  // Closed at each given moment, for a sixth of a second.
  const blinks = (t, times, rest = 0) => { let shut = rest; for (const at of times) { const k = Math.abs(t - at - .08) / .1; if (k < 1) shut = Math.max(shut, mix(1, rest, ease.both(k))); } return shut; };

  // The app's three-finger hands and noodle arms.
  const hand = (color = INK) => '<g class="hand" stroke="' + color + '">' + fingers + "</g>";
  const arm = (x1, y1, x2, y2, bend = 0) => { const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, long = Math.hypot(x2 - x1, y2 - y1) || 1; return "M" + x1.toFixed(1) + " " + y1.toFixed(1) + "Q" + (mx - (y2 - y1) / long * bend).toFixed(1) + " " + (my + (x2 - x1) / long * bend).toFixed(1) + " " + x2.toFixed(1) + " " + y2.toFixed(1); };

  // The land behind them, in the pair's own colors for that hour. mood "home" is the app's sleepy night.
  function palette(hour, them = cast.him.color, me = cast.her.color) {
    if (hour === "home") return { page: "#33276f", sky: "#3a2c7d", far: "#4d3d98", mid: "#3d2e82", low: "#54439f", land: "#2f2268", deep: "#241a55", tree: "#1d1445", dark: "#120b30", sunlight: "#fbcb55" };
    return scenery(them, me, hour);
  }
  function land(host, hour, { them, me, bottom = 0, size = 1 } = {}) {
    const box = document.createElement("div");
    box.className = "land";
    box.innerHTML = '<svg class="sky" viewBox="0 0 1080 1920"></svg><div class="hills" style="bottom:' + bottom + 'px;transform:scale(' + size + ')">' + worlds.vista() + "</div>";
    for (const [name, color] of Object.entries(palette(hour, them, me))) box.style.setProperty("--" + name, color);
    host.prepend(box);
    const ridges = [...box.querySelectorAll(".ridge")];
    return { box, sky: box.querySelector(".sky"), drift(t) { ridges.forEach((one, n) => { one.style.transform = "translateX(" + (-(t * [5, 8, 13][n] + 60)).toFixed(2) + "px)"; }); } };
  }
  const cloud = (x, y, s, color = "#fff") => '<path class="puff" data-x="' + x + '" data-y="' + y + '" data-s="' + s + '" d="M-120 30a34 34 0 0 1 6-67 52 52 0 0 1 98-22 44 44 0 0 1 74 18 36 36 0 0 1 40 71Z" fill="' + color + '"/>';

  // A scene: draw(t) runs for every frame. The tween moves a value whose setter draws, so jumping to any time draws it too.
  function scene(id, long, draw) {
    let now = -1;
    const clock = { get t() { return now; }, set t(value) { now = value; draw(value); } }, tl = gsap.timeline({ paused: true });
    draw(0);
    tl.fromTo(clock, { t: 0 }, { t: long, duration: long, ease: "none" }, 0);
    window.__timelines = window.__timelines || {};
    window.__timelines[id] = tl;
    return tl;
  }

  // A close look at the app. The window stays where it is and the screen moves inside it, so words above it never cover the app.
  // (fx, fy) is the point of the 390 by 760 screen in the middle of the window. "past" lets it look that far below the screen's end, onto more of the same tray.
  function camera(pane, screen, { x, y, w, h, round = 84 }, z, fx, fy, { past = 0, r = 0, s = 1 } = {}) {
    pane.style.width = w.toFixed(1) + "px"; pane.style.height = h.toFixed(1) + "px"; pane.style.borderRadius = round.toFixed(1) + "px";
    pane.style.transform = "translate(" + x.toFixed(2) + "px," + y.toFixed(2) + "px) rotate(" + r.toFixed(3) + "deg) scale(" + s.toFixed(4) + ")";
    screen.style.transform = "translate(" + clamp(w / 2 - fx * z, Math.min(0, w - 390 * z), 0).toFixed(2) + "px," + clamp(h / 2 - fy * z, Math.min(0, h - (760 + past) * z), 0).toFixed(2) + "px) scale(" + z.toFixed(4) + ")";
  }
  // Where the finger touches. taps: [time, x, y] in the screen's own units, and a fourth number if it may not show before a cut.
  function finger(dot, t, taps) {
    let shown = 0, x = 0, y = 0, s = 1;
    for (const [at, tx, ty, since = 0] of taps) if (t >= since && t > at - .32 && t < at + .2) {
      const come = seg(t, at - .32, .26), press = 1 - Math.abs(clamp((t - at) / .12, -1, 1));
      x = tx + (1 - come) * 34; y = ty + (1 - come) * 52; s = 1.15 - press * .35; shown = Math.min(come * 1.6, 1) * (1 - seg(t, at + .06, .13, ease.line));
    }
    dot.style.opacity = shown.toFixed(3);
    dot.style.transform = "translate(" + x.toFixed(2) + "px," + y.toFixed(2) + "px) scale(" + s.toFixed(3) + ")";
  }

  return { W, H, clamp, mix, ease, seg, spring, along, wave, chance, node, place, cast, tint, person, blinks, hand, arm, land, cloud, palette, scene, camera, finger };
})();
