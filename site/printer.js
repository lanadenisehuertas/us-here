"use strict";
// A photo on its way: the phone prints it out of its top edge, two hands catch it, shake it while the picture comes up, and toss it into its tile.
// Everything on screen follows from the time alone, so a tap can jump ahead and a failed upload can stop it anywhere.
const printer = (() => {
  const box = document.getElementById("print"), shade = box.querySelector(".print-shade"), card = box.querySelector(".print-card"), paper = box.querySelector(".print-paper");
  const look = box.querySelector(".print-photo"), milk = box.querySelector(".print-milk"), ghost = box.querySelector(".print-ghost"), line = box.querySelector(".print-line");
  const photo = document.getElementById("upload-preview"), pictures = [photo, box.querySelector(".print-real"), ghost];
  const arms = box.querySelector(".print-arms"), limbs = [...arms.querySelectorAll("path.arm")], hands = [...arms.querySelectorAll("g")];
  for (const hand of hands) hand.innerHTML = fingers;
  const clamp = (value) => Math.max(0, Math.min(1, value)), part = (time, from, to) => clamp((time - from) / (to - from));
  const out = (x) => 1 - (1 - x) ** 3, both = (x) => x * x * (3 - 2 * x), mix = (a, b, x) => a + (b - a) * x;
  // The white edge around the picture, and the wide strip under it.
  const edge = 12, strip = 58;
  // When each thing is over, in milliseconds. A second photo right behind the first one skips the shaking.
  const slow = { fed: 540, caught: 790, shaken: 1470, tossed: 1760, landed: 2290 }, quick = { fed: 330, caught: 520, shaken: 520, tossed: 640, landed: 1100 };
  let run = 0, kept = null, tile = null, frame = 0, plan = slow, pace = 1, scale = .55, last = -1e6, size = null, seen = [];

  function measure() {
    const to = tile?.getBoundingClientRect(), shape = to?.width ? to.width / to.height : .8;
    const wide = Math.min(innerWidth * .64, (innerHeight * .62 - strip - edge) * shape, 290);
    scale = to?.width ? to.width / wide : .55;
    size = { wide, high: wide / shape, full: wide / shape + edge + strip };
    for (const [name, value] of [["--wide", wide + "px"], ["--shape", shape], ["--k", 1 / scale]]) box.style.setProperty(name, value);
  }
  // Where the paper is, how it leans and how far the picture has come up.
  function pose(time) {
    const at = { x: 0, y: 0, lean: 0, size: 1, tile: 0, paper: 1, grip: 0, milk: 0, ghost: 0 }, above = -(size.top + size.full);
    if (time < plan.fed) {
      // A small motor: three pushes with a breath in between.
      const step = plan.fed / 3, turn = Math.min(2, Math.floor(time / step)), push = out(clamp((time - turn * step) / (step * .8)));
      at.y = above + size.full * .72 * (turn + push) / 3;
      at.x = push < 1 ? Math.sin(time / 11) * .8 : 0;
    } else if (time < plan.caught) {
      const fall = part(time, plan.fed, plan.caught);
      at.y = mix(above + size.full * .72, 0, fall * fall);
      at.lean = -4 * fall;
    } else {
      // Caught: the hands give way a little. Then three quick wags, each smaller than the last.
      const since = time - plan.caught, wag = plan.shaken - plan.caught;
      at.y = 20 * Math.exp(-since / 110) * Math.sin(since / 48);
      at.lean = mix(-4, -2.5, clamp(since / 300)) + (wag && since < wag ? 10 * Math.sin(since / wag * Math.PI * 6) * (1 - since / wag) ** .7 : 0);
    }
    // With words under the print the hands let go again, so they don't lie across them.
    at.grip = out(part(time, plan.fed - 190, plan.caught)) * (box.hasAttribute("data-words") ? 1 - out(part(time, plan.shaken - 120, plan.tossed)) : 1);
    at.milk = 1 - both(part(time, plan.caught, mix(plan.caught, plan.shaken, .75) + 90));
    at.ghost = 1 - both(part(time, mix(plan.caught, plan.shaken, .3), plan.shaken + 180));
    if (time > plan.tossed && size.to) {
      // A short swing back, then across and down on two clocks, the way a hand throws.
      const back = Math.sin(part(time, plan.tossed, plan.tossed + 150) * Math.PI), fly = part(time, plan.tossed + 90, plan.landed);
      const over = both(fly), down = fly < .5 ? 2 * fly * fly : 1 - (1 - fly) ** 2 * 2;
      at.x = size.to.x * over;
      at.y += size.to.y * down + back * 14 - Math.sin(fly * Math.PI) * 26;
      at.lean = mix(at.lean, 0, both(clamp(fly * 1.1))) - back * 5 + Math.sin(fly * Math.PI) * 7;
      at.size = mix(1, size.to.size, both(fly));
      // Halfway there it trades its paper edge for the tile's own.
      at.tile = size.to.tile ? part(fly, .3, .42) : 0;
      at.paper = size.to.tile ? 1 - part(fly, .42, .72) : 1;
      at.grip *= 1 - out(part(time, plan.tossed + 110, plan.tossed + 420));
    }
    return at;
  }
  function paint(time) {
    const at = pose(time);
    card.style.transform = "translate(" + at.x.toFixed(2) + "px," + at.y.toFixed(2) + "px) rotate(" + at.lean.toFixed(3) + "deg) scale(" + at.size.toFixed(4) + ")";
    look.style.opacity = at.tile;
    paper.style.opacity = at.paper;
    milk.style.opacity = at.milk;
    ghost.style.opacity = at.ghost;
    // The hands hold the paper's lower corners. Once they let go, they drop out of sight.
    const turn = at.lean * Math.PI / 180, held = time <= plan.tossed + 110 || !size.to, foot = innerHeight + 60;
    if (held) seen = [-1, 1].map((side) => {
      const x = side * size.wide * .34, y = -6;
      return { x: innerWidth / 2 + at.x + x * Math.cos(turn) - y * Math.sin(turn), y: size.top + size.full + at.y + x * Math.sin(turn) + y * Math.cos(turn), turn: at.lean };
    });
    hands.forEach((hand, index) => {
      const side = index ? 1 : -1, spot = seen[index], y = mix(foot, spot.y, at.grip), x = spot.x + side * (1 - at.grip) * 34, from = innerWidth / 2 + side * size.wide * .3;
      hand.setAttribute("transform", "translate(" + x.toFixed(1) + " " + y.toFixed(1) + ") rotate(" + (180 + spot.turn).toFixed(1) + ") scale(1.5) translate(0 -8)");
      limbs[index].setAttribute("d", "M" + x.toFixed(1) + " " + (y + 8).toFixed(1) + "C" + (x + side * 6).toFixed(1) + " " + mix(y, foot, .35).toFixed(1) + " " + (from + side * 62).toFixed(1) + " " + mix(y, foot, .55).toFixed(1) + " " + from.toFixed(1) + " " + (foot + 30));
    });
    arms.style.visibility = at.grip > .01 ? "visible" : "hidden";
  }
  function rest(shown) {
    cancelAnimationFrame(frame);
    frame = 0;
    if (shown) paint(plan.tossed);
  }
  // Plays up to a moment and says whether it was still the same photo.
  function until(mine, from, to) {
    return new Promise((resolve) => {
      let time = from, before = performance.now();
      const step = (now) => {
        if (run !== mine) return resolve(false);
        // A slow moment is made up for in part, so the print never leaps.
        time = Math.min(to, time + Math.max(0, Math.min(100, now - before)) * pace);
        before = now;
        paint(time);
        if (time >= to) return resolve(true);
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
      // A hidden page draws nothing, and the photo still has to land.
      setTimeout(() => { if (run === mine && document.hidden) { cancelAnimationFrame(frame); paint(to); resolve(true); } }, to - from + 300);
    });
  }
  // Someone in a hurry taps, and it all goes four times as fast.
  addEventListener("pointerdown", () => { if (!box.hidden) pace = 4; }, { passive: true });

  function aim() {
    const to = tile.getBoundingClientRect();
    // The picture inside the paper has to meet the tile, not the paper itself. The paper grows and leans from the middle of its lower edge.
    if (to.width) size.to = { tile: true, size: scale, x: to.left + to.width / 2 - innerWidth / 2, y: to.top + to.height / 2 - size.top - size.full + (strip + size.high / 2) * scale };
  }
  return {
    // The picture on this phone, for the tile that shows it.
    has(path) { return kept?.path === path ? kept.url : ""; },
    keep(url, path) {
      if (kept) URL.revokeObjectURL(kept.url);
      kept = { url, path };
    },
    async show(url, path, to, land, words = "") {
      this.clear();
      const mine = ++run, before = kept;
      kept = { url, path };
      tile = to;
      for (const picture of pictures) picture.src = url;
      line.textContent = words;
      await Promise.all(pictures.map((picture) => picture.decode().catch(() => {})));
      if (before) URL.revokeObjectURL(before.url);
      if (run !== mine) return;
      measure();
      plan = performance.now() - last < 9000 ? quick : slow;
      box.dataset.state = "sending";
      box.toggleAttribute("data-words", !tile);
      box.hidden = false;
      size.top = card.offsetTop + card.offsetParent.offsetTop;
      size.to = null;
      pace = 1;
      settleLand(2400);
      if (calmMotion.matches) {
        paint(plan.tossed);
        arms.style.visibility = "hidden";
        play(card, [{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
        if (!tile) return;
        await new Promise((resolve) => setTimeout(resolve, 450));
      } else {
        paint(0);
        if (!tile) play(shade, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
        scene.watch(innerWidth / 2, 0);
        const middle = setTimeout(() => { if (run === mine) scene.watch(innerWidth / 2, size.top + size.full / 2); }, plan.caught);
        if (!(await until(mine, 0, plan.tossed))) return void clearTimeout(middle);
        if (!tile) return;
        // Measured now, because the page may have moved since.
        aim();
        const at = tile.getBoundingClientRect();
        scene.watch(at.left + at.width / 2, at.top + at.height / 2);
        if (!(await until(mine, plan.tossed, plan.landed))) return;
      }
      if (run !== mine) return;
      last = performance.now();
      box.dataset.state = "landing";
      land?.();
      // The tile's own picture has to be painted before the print lets go.
      await tile.querySelector("img")?.decode?.().catch(() => {});
      await new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); setTimeout(resolve, 120); });
      if (run !== mine || box.dataset.state !== "landing") return;
      this.clear();
      play(tile, [{ transform: "none" }, { transform: "translateY(5px) scale(.985)" }, { transform: "none" }], { duration: 260, easing: "ease-out", fill: "none" });
    },
    // A photo of theirs that comes in while you watch: it is pushed into its tile in the same three steps.
    async feed(tile) {
      const path = tile.dataset.path, moving = [...tile.querySelectorAll("img,.veil")], [image] = moving;
      if (!image || calmMotion.matches) return;
      for (const node of moving) node.style.opacity = 0;
      await Promise.race([image.decode().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 6000))]);
      for (const node of moving) node.style.opacity = "";
      if (tile.dataset.path !== path) return;
      const steps = [[-103, 0], [-68, .26], [-68, .34], [-34, .6], [-34, .68], [0, 1]].map(([up, offset]) => ({ transform: "translateY(" + up + "%)", offset, easing: "ease-out" }));
      for (const node of moving) play(node, steps, { duration: 760, fill: "none" });
    },
    // The sheet over their photo comes off the way the backing of an instant print does: a corner first, then all of it drops.
    peel(cover) {
      if (!cover || calmMotion.matches) return;
      const seen = { opacity: 1, visibility: "visible" };
      play(cover, [{ ...seen, transform: "none", easing: "ease-out" }, { ...seen, transform: "rotate(-7deg) translate(-2%,2%)", offset: .34, easing: "cubic-bezier(.5,0,.9,.5)" }, { ...seen, transform: "rotate(20deg) translate(30%,130%)" }], { duration: 640, fill: "none" });
    },
    // Sent for another day: no tile to land in, so it leaves over the top.
    async leave() {
      const mine = run;
      if (box.hidden || calmMotion.matches) return this.clear();
      size.to = { tile: false, size: .8, x: innerWidth * .3, y: -size.top - size.full * 1.3 };
      box.dataset.state = "landing";
      play(shade, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: "ease-in-out" });
      if (await until(mine, plan.tossed, plan.landed)) this.clear();
    },
    // It comes back up with the reason and a way to try again.
    fail() {
      const away = box.hidden || box.dataset.state === "landing";
      run += 1;
      if (kept && !photo.src) for (const picture of pictures) picture.src = kept.url;
      box.dataset.state = "failed";
      box.setAttribute("data-words", "");
      box.hidden = false;
      measure();
      size.top = card.offsetTop + card.offsetParent.offsetTop;
      size.to = null;
      rest(true);
      play(shade, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
      if (away) play(card, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
    },
    // The picture stays for its tile until the next one comes, or until someone signs out.
    clear(all = false) {
      run += 1;
      rest(false);
      if (!box.hidden) {
        for (const running of box.getAnimations({ subtree: true })) running.cancel();
        box.hidden = true;
      }
      for (const picture of pictures) picture.removeAttribute("src");
      if (all && kept) { URL.revokeObjectURL(kept.url); kept = null; }
    }
  };
})();
