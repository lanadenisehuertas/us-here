"use strict";
// Our story as a short film: the two of you hop from place to place, the photos jump out where they were taken, then stay on the map.
// Every frame is drawn from one number, the time, so the phone's screen and the saved video always show the same thing.
// atlas.js hands in the stops with their photos, the two people and how to fetch a photo. Nothing in here is sent anywhere.
const journey = (() => {
  const beat = .5, wide = 390;
  const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
  const mix = (from, to, share) => from + (to - from) * share;
  const inOut = (x) => x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2;
  const out = (x) => 1 - (1 - x) ** 3;
  // Goes past the mark and comes back once.
  const over = (x, by = 1.9) => 1 + (by + 1) * (x - 1) ** 3 + by * (x - 1) ** 2;
  const share = (now, start, long) => clamp((now - start) / long);

  const world = ([latitude, longitude]) => {
    const sine = Math.sin(clamp(latitude, -85, 85) * Math.PI / 180);
    return { x: longitude / 360 + .5, y: .5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI) };
  };

  /* The map's own look. Every tile is recolored once: water, green, land, roads and names keep their shape and lose the noise. */
  const paints = {
    paper: { water: [164, 214, 248], land: [255, 243, 226], green: [200, 233, 190], road: [255, 255, 255], ink: [104, 72, 138], depth: .62 },
    dark: { water: [38, 28, 74], land: [20, 18, 22], green: [30, 38, 32], road: [92, 80, 104], ink: [214, 200, 228], depth: .6 },
    dots: { water: [208, 211, 219], land: [243, 242, 244], green: [226, 229, 226], road: [255, 255, 255], ink: [66, 60, 72], depth: .62 }
  };
  // A map uses few different colors, so each one is worked out once and then looked up.
  const known = new Map();
  function painted(paint, r, g, b) {
    const light = r * .3 + g * .59 + b * .11;
    const wet = clamp((b - r - 14) / 30), leafy = clamp((g - Math.max(r, b) + 1) / 18) * (1 - wet), warm = clamp((r - b - 34) / 60) * clamp((light - 130) / 40), dark = clamp((206 - light) / 150) * (1 - wet * .55) * (1 - leafy * .5);
    let color = 255 << 24;
    for (let c = 0; c < 3; c += 1) {
      let value = mix(mix(paint.land[c], paint.green[c], leafy), paint.water[c], wet);
      value = mix(value, paint.road[c], warm);
      color |= Math.round(mix(value, paint.ink[c], dark * paint.depth)) << (c * 8);
    }
    return color >>> 0;
  }
  function recolor(image, paint) {
    const canvas = document.createElement("canvas"), size = canvas.width = canvas.height = 256, context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(image, 0, 0, size, size);
    const picture = context.getImageData(0, 0, size, size), { data } = picture, dots = new Uint32Array(data.buffer);
    if (!known.has(paint)) known.set(paint, new Uint32Array(1 << 18));
    const table = known.get(paint);
    for (let n = 0; n < dots.length; n += 1) {
      const dot = dots[n], key = dot >>> 2 & 63 | (dot >>> 10 & 63) << 6 | (dot >>> 18 & 63) << 12;
      dots[n] = table[key] ||= painted(paint, dot & 255, dot >>> 8 & 255, dot >>> 16 & 255);
    }
    context.putImageData(picture, 0, 0);
    return canvas;
  }

  const picture = (url, cross) => new Promise((resolve, reject) => {
    const image = new Image();
    if (cross) image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("picture"));
    image.src = url;
  });
  // Ready to be drawn hundreds of times. A canvas that was read from lies in slow memory, and a vector picture is worked out anew each time.
  const still = async (canvas) => { try { return await createImageBitmap(canvas); } catch { return canvas; } };
  async function figure(person) {
    const url = URL.createObjectURL(new Blob([wholePerson(person).replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg" width="496" height="848"')], { type: "image/svg+xml" }));
    try {
      const image = await picture(url), canvas = document.createElement("canvas");
      canvas.width = 372;
      canvas.height = 636;
      canvas.getContext("2d").drawImage(image, 0, 0, 372, 636);
      return await still(canvas);
    } finally { URL.revokeObjectURL(url); }
  }
  function rounded(context, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + w, y, x + w, y + h, radius);
    context.arcTo(x + w, y + h, x, y + h, radius);
    context.arcTo(x, y + h, x, y, radius);
    context.arcTo(x, y, x + w, y, radius);
    context.closePath();
  }
  // Whatever kind of picture it is, if this phone can show it, it opens one way or the other.
  async function open(blob) {
    try { return await createImageBitmap(blob); } catch {}
    const url = URL.createObjectURL(blob);
    try { return await picture(url); } finally { URL.revokeObjectURL(url); }
  }
  // A print with its white edge and shadow, drawn once. It keeps the photo's own shape, within reason.
  const pad = 26, sharp = 2.6;
  async function print(blob) {
    const photo = await open(blob), ratio = clamp(photo.width / photo.height, .76, 1.3);
    const w = ratio >= 1 ? 262 : 292 * ratio, h = w / ratio, canvas = document.createElement("canvas");
    canvas.width = Math.round((w + pad * 2) * sharp);
    canvas.height = Math.round((h + pad * 2) * sharp);
    const context = canvas.getContext("2d");
    context.scale(sharp, sharp);
    context.save();
    context.shadowColor = "#2a114066";
    context.shadowBlur = 18 * sharp;
    context.shadowOffsetY = 9 * sharp;
    context.fillStyle = "#fffdfa";
    rounded(context, pad, pad, w, h, 26);
    context.fill();
    context.restore();
    rounded(context, pad + 9, pad + 9, w - 18, h - 18, 18);
    context.clip();
    const scale = Math.max((w - 18) / photo.width, (h - 18) / photo.height);
    context.imageSmoothingQuality = "high";
    context.drawImage(photo, pad + w / 2 - photo.width * scale / 2, pad + h / 2 - photo.height * scale / 2, photo.width * scale, photo.height * scale);
    photo.close?.();
    return { canvas: await still(canvas), w: w + pad * 2, h: h + pad * 2 };
  }

  // stops: [{ at, name, when, photos: [path], who }]. totals: the lines on the last plate. load(path) gives a blob.
  function create({ stops, people, title, totals, load, tiles, credit, look }) {
    const dark = look === "dark", paint = paints[look], face = "Gabarito, sans-serif", spots = stops.map(({ at }) => world(at));
    const plate = dark ? "#1b181c" : "#fffdfa", ink = dark ? "#fffaf4" : INK, quiet = dark ? "#cdc3d3" : "#66527a";
    // The first color fills the screen behind both of them: a shade of one of theirs that neither of them drowns in.
    const field = [people.them, people.me].map(({ color }) => tones(color).tile).find((shade) => !tooClose(shade, people.them.color) && !tooClose(shade, people.me.color)) ?? "#fffaf4";
    const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) || 1e-9;

    /* The timeline. Everything lands on a beat of the tune underneath. */
    const scenes = [], cues = [];
    let clock = 4 * beat;
    stops.forEach((stop, index) => {
      const next = spots[index + 1], reach = [spots[index - 1], next].filter(Boolean).map((other) => apart(other, spots[index])), nearest = Math.min(...reach) * 40075;
      const count = Math.max(1, Math.min(3, stop.photos.length)), scene = { arrive: clock, cards: stop.photos.slice(0, 3).map((_, n) => clock + .08 + n * beat), zoom: nearest > 60 ? 10.3 : nearest > 9 ? 12.3 : 13.6 };
      scene.leave = clock + (count - 1) * beat + 3 * beat;
      if (next) {
        const far = apart(next, spots[index]) * 40075;
        scene.hops = far > 160 ? 4 : far > 12 ? 3 : 2;
        clock = scene.leave + scene.hops * beat;
      }
      scenes.push(scene);
    });
    const finale = scenes.at(-1).leave, length = finale + 9 * beat;
    scenes.forEach((scene, index) => {
      cues.push([scene.arrive, "land"], ...scene.cards.map((at, n) => [at + .04, "card", index * 2 + n]));
      if (scene.hops) { cues.push([scene.leave, "fly"]); for (let n = 1; n < scene.hops; n += 1) cues.push([scene.leave + n * beat, "hop", n]); }
      cues.push([scene.leave + .36, "pin"]);
    });
    cues.push([1.02 * beat, "land"], [3 * beat, "iris"], [finale + 3 * beat, "reveal"]);
    for (let n = 2; n * beat / 2 < length - 2 * beat; n += 1) cues.push([n * beat / 2, "tune", n]);
    cues.sort((a, b) => a[0] - b[0]);

    /* The way from one stop to the next bends a little, so going back doesn't draw over going there. */
    const legs = spots.slice(1).map((to, index) => {
      const from = spots[index], bend = .14, middle = { x: (from.x + to.x) / 2 - (to.y - from.y) * bend, y: (from.y + to.y) / 2 + (to.x - from.x) * bend };
      return (at) => ({ x: (1 - at) ** 2 * from.x + 2 * at * (1 - at) * middle.x + at * at * to.x, y: (1 - at) ** 2 * from.y + 2 * at * (1 - at) * middle.y + at * at * to.y });
    });
    const paths = legs.map((leg) => Array.from({ length: 33 }, (_, n) => leg(n / 32)));

    /* Where the pair is and how close the camera stands, at any time */
    function whole(tall) {
      const xs = spots.map(({ x }) => x), ys = spots.map(({ y }) => y), box = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
      const zoom = Math.min(13, Math.log2((wide - 130) / Math.max(1e-9, Math.max(...xs) - Math.min(...xs)) / 256), Math.log2(tall * .36 / Math.max(1e-9, Math.max(...ys) - Math.min(...ys)) / 256));
      return { zoom, x: box.x, y: box.y + tall * .31 / (256 * 2 ** zoom) };
    }
    function camera(now, tall) {
      let index = scenes.findIndex((scene) => now < scene.leave + (scene.hops ?? 0) * beat);
      if (index < 0) index = scenes.length - 1;
      const scene = scenes[index], here = spots[index];
      if (now >= finale) {
        const goal = whole(tall), go = inOut(share(now, finale + .2, 1.5)), zoom = mix(scene.zoom, goal.zoom, go), from = 2 ** -scene.zoom, to = 2 ** -goal.zoom;
        const slide = Math.abs(from - to) < 1e-9 ? go : (2 ** -zoom - from) / (to - from);
        return { x: mix(here.x, goal.x, slide), y: mix(here.y, goal.y, slide), zoom, pair: here, index, going: 0, still: go >= 1 };
      }
      if (now <= scene.leave || !scene.hops) return { ...here, zoom: scene.zoom + (index ? 0 : mix(1.1, 0, out(share(now, 2.6 * beat, 1)))) + .1 * share(now, scene.arrive, scene.leave - scene.arrive), pair: here, index, going: 0, still: now >= scene.arrive };
      const going = share(now, scene.leave, scene.hops * beat), at = inOut(going), next = scenes[index + 1], start = scene.zoom + .1, level = mix(start, next.zoom, at);
      const fits = Math.log2(230 / (apart(here, spots[index + 1]) * 256)), middle = Math.min((start + next.zoom) / 2 - .4, fits), spot = legs[index](at);
      return { ...spot, zoom: level - Math.max(0, (start + next.zoom) / 2 - middle) * Math.sin(Math.PI * at) ** .8, pair: spot, index, going, at, still: false };
    }

    /* Map tiles, the coarse ones first, so there is always something under the fine ones */
    const store = new Map();
    const levelOf = (cam) => clamp(Math.round(cam.zoom + (cam.still ? .3 : -.4)), 2, 17);
    function* seen(cam, tall, level) {
      const size = 256 * 2 ** (cam.zoom - level), span = 2 ** level, left = cam.x * span - wide / 2 / size, top = cam.y * span - tall * .74 / size;
      for (let y = Math.max(0, Math.floor(top)); y <= Math.min(span - 1, Math.floor(top + tall / size)); y += 1) for (let x = Math.floor(left); x <= Math.floor(left + wide / size); x += 1) yield [x, y, (x - left) * size, (y - top) * size, size];
    }
    const keyOf = (level, x, y) => level + "/" + (((x % 2 ** level) + 2 ** level) % 2 ** level) + "/" + y;
    function needs(tall) {
      const keys = new Map();
      for (let now = 0; now < length; now += .15) {
        const cam = camera(now, tall), level = levelOf(cam);
        for (const deep of cam.still ? [Math.max(2, level - 1), level] : [level]) for (const [x, y] of seen(cam, tall, deep)) if (!keys.has(keyOf(deep, x, y))) keys.set(keyOf(deep, x, y), now);
      }
      return keys;
    }

    /* Getting everything */
    const prints = stops.map(() => []), figures = {};
    let closed = false, waiting = [];
    async function many(list, at, run) {
      const work = [...list];
      await Promise.all(Array.from({ length: at }, async () => { while (work.length && !closed) await run(work.shift()); }));
    }
    // progress(share). until: only what the first seconds need. The rest keeps loading and the film waits for it if it must.
    async function ready(tall, progress = () => {}, until = Infinity) {
      const wanted = [...needs(tall)].filter(([key]) => !store.has(key)), photos = stops.flatMap((stop, index) => stop.photos.slice(0, 3).map((path, n) => [index, n, path])).filter(([index, n]) => prints[index][n] === undefined);
      const total = wanted.length + photos.length + 2, soon = (index) => scenes[index].arrive < until;
      let done = 0;
      const step = () => progress(Math.min(1, ++done / total));
      const people2 = ["them", "me"].map(async (who) => { figures[who] ??= await figure(people[who]).catch(() => null); step(); });
      const photo = async ([index, n, path]) => { prints[index][n] = null; const made = await load(path).then(print).catch(() => null); if (!closed) prints[index][n] = made ?? false; step(); };
      const tile = async ([key]) => {
        const [z, x, y] = key.split("/");
        store.set(key, null);
        try { store.set(key, await still(recolor(await picture(tiles.replace("{z}", z).replace("{x}", x).replace("{y}", y).replace("{s}", "a").replace("{r}", ""), true), paint))); } catch { store.set(key, false); }
        step();
      };
      const first = [...people2, many(photos.filter(([index]) => soon(index)), 3, photo), many(wanted.filter(([, at]) => at < until), 6, tile), document.fonts?.load("900 40px Gabarito").catch(() => {})];
      await Promise.all(first);
      const rest = Promise.all([many(photos.filter(([index]) => !soon(index)), 2, photo), many(wanted.filter(([, at]) => at >= until), 4, tile)]);
      waiting.push(rest);
      if (until === Infinity) await rest;
    }
    // Everything for a picture of another height too, the parts already on their way included.
    const all = async (tall) => { await ready(tall); await Promise.all(waiting); };
    // The photos of a stop are in, or known not to come.
    const settled = (now) => { const next = scenes.findIndex((scene) => scene.arrive + .1 > now && scene.arrive - .1 < now); return next < 0 || stops[next].photos.slice(0, 3).every((_, n) => prints[next][n] !== null && prints[next][n] !== undefined); };

    /* At the end every pin shows its photo in full: prints that would cover each other slide apart, and their stems stay on the spot. */
    const placed = new Map();
    function spread(tall) {
      if (placed.has(tall)) return placed.get(tall);
      const goal = whole(tall), scale = 256 * 2 ** goal.zoom, spot = ({ x, y }) => ({ x: wide / 2 + (x - goal.x) * scale, y: tall * .74 + (y - goal.y) * scale });
      const marks = spots.map(spot), last = marks.map((one, n) => !marks.some((other, later) => later > n && Math.hypot(other.x - one.x, other.y - one.y) < 14)), at = marks.map((one) => ({ x: one.x, y: one.y - 58 })), kept = at.map((_, n) => n).filter((n) => last[n]);
      for (let round = 0; round < 160; round += 1) {
        for (const a of kept) for (const b of kept) {
          if (a >= b) continue;
          const dx = at[b].x - at[a].x || .5 * (b - a), dy = at[b].y - at[a].y || .3, needX = 72 - Math.abs(dx), needY = 80 - Math.abs(dy);
          if (needX <= 0 || needY <= 0) continue;
          // Whichever way out is shorter.
          if (needX < needY) { at[a].x -= Math.sign(dx) * needX / 4; at[b].x += Math.sign(dx) * needX / 4; } else { at[a].y -= Math.sign(dy) * needY / 4; at[b].y += Math.sign(dy) * needY / 4; }
        }
        for (const n of kept) { at[n].x = clamp(at[n].x + (marks[n].x - at[n].x) * .01, 44, wide - 44); at[n].y = clamp(at[n].y + (marks[n].y - 58 - at[n].y) * .01, 92, tall * .56); }
      }
      placed.set(tall, at.map((one, n) => last[n] ? { x: one.x - marks[n].x, y: one.y - marks[n].y } : null));
      return placed.get(tall);
    }

    /* Drawing */
    function say(context, text, x, y, size, weight, most, color, align = "center") {
      context.font = weight + " " + size + "px " + face;
      const width = context.measureText(text).width, fits = Math.min(size, size * most / width);
      if (fits < size) context.font = weight + " " + fits + "px " + face;
      context.fillStyle = color;
      context.textAlign = align;
      context.textBaseline = "alphabetic";
      context.fillText(text, x, y);
      return Math.min(width, most);
    }
    function rope(context, points, thick) {
      const line = (color, width, dash) => {
        context.beginPath();
        points.forEach(({ x, y }, n) => n ? context.lineTo(x, y) : context.moveTo(x, y));
        context.strokeStyle = color;
        context.lineWidth = width;
        context.setLineDash(dash);
        context.stroke();
      };
      context.lineCap = "round";
      context.lineJoin = "round";
      line("#fffdfa", thick + 5, []);
      line(people.them.color, thick, []);
      context.lineCap = "butt";
      line(people.me.color, thick, [13, 13]);
      context.setLineDash([]);
    }
    function walker(context, who, x, y, { up = 0, squash = 0, tilt = 0, size = 1 }) {
      const image = figures[who], tall = 122 * size;
      context.fillStyle = "#2a1140";
      context.globalAlpha = .26 * (1 - Math.min(.7, up / 120));
      context.beginPath();
      context.ellipse(x, y, 25 * size * (1 - Math.min(.4, up / 160) + squash * .5), 6.5 * size, 0, 0, 7);
      context.fill();
      context.globalAlpha = 1;
      if (!image) return;
      context.save();
      context.translate(x, y - up + 3);
      context.rotate(tilt);
      context.scale(1 + squash * .6, 1 - squash);
      context.drawImage(image, -tall * 248 / 424 / 2, -tall, tall * 248 / 424, tall);
      context.restore();
    }
    // Up and down once, flat for a moment where it lands.
    function hop(at, high) {
      if (at <= 0 || at >= 1) return { up: 0, squash: 0 };
      const air = clamp((at - .14) / .74), up = 4 * air * (1 - air) * high;
      return { up, squash: at < .14 ? Math.sin(at / .14 * Math.PI) * .16 : at > .88 ? Math.sin((at - .88) / .12 * Math.PI) * .2 : -.1 * Math.sin(air * Math.PI) };
    }

    function draw(context, width, height, now) {
      const k = width / wide, tall = height / k, cam = camera(now, tall), ground = tall * .74, scale = 256 * 2 ** cam.zoom, scene = scenes[cam.index], after = now - scene.arrive;
      const on = ({ x, y }) => ({ x: wide / 2 + (x - cam.x) * scale, y: ground + (y - cam.y) * scale });
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.imageSmoothingEnabled = true;
      context.fillStyle = "rgb(" + paint.land + ")";
      context.fillRect(0, 0, width, height);
      // The map gives a little when they land.
      const bump = after > 0 && after < .3 ? 1 + .022 * Math.sin(after / .3 * Math.PI) : 1;
      context.setTransform(k * bump, 0, 0, k * bump, width / 2 * (1 - bump), ground * k * (1 - bump));
      // From fine to coarse, until one covers everything. What lies under that one would cost most of the time and nobody would see it.
      const best = levelOf(cam), layers = [];
      for (let level = best; level >= Math.max(2, best - 3); level -= 1) {
        const tiles = [...seen(cam, tall, level)].map(([x, y, ...spot]) => [store.get(keyOf(level, x, y)), ...spot]);
        layers.unshift(tiles);
        if (tiles.every(([tile]) => tile) && (bump === 1 || layers.length > 1)) break;
      }
      for (const [tile, left, top, size] of layers.flat()) {
        // Whole pixels, so no seams show between tiles.
        if (tile) { const l = Math.floor(left * k) / k, t = Math.floor(top * k) / k; context.drawImage(tile, l, t, Math.ceil((left + size) * k) / k - l, Math.ceil((top + size) * k) / k - t); }
      }

      const walked = now >= finale ? paths.length : cam.index;
      for (let n = 0; n < walked; n += 1) rope(context, paths[n].map(on), 5);
      if (cam.going) rope(context, [...paths[cam.index].filter((_, n) => n / 32 < cam.at), cam.pair].map(on), 5);

      /* Photos that stay behind as pins */
      const end = now >= finale, pair = on(cam.pair);
      stops.forEach((_, index) => {
        const { leave } = scenes[index], face = prints[index].filter(Boolean).at(-1), spot = on(spots[index]);
        // Only the last visit to a place holds its pin.
        if (!face || now < leave + .36 || spots.some((other, later) => later > index && now > scenes[later].leave + .36 && Math.hypot(on(other).x - spot.x, on(other).y - spot.y) < 14)) return;
        if (spot.x < -60 || spot.x > wide + 60 || spot.y < -20 || spot.y > tall + 90) return;
        const close = end ? 1 : clamp((Math.hypot(spot.x - pair.x, spot.y - pair.y) - 34) / 40), grown = over(share(now, leave + .36, .28), 2.6) * (end ? 1 : close), apart = end ? over(share(now, finale + 1.2 + index * .03, .5), 1.4) : 0;
        if (grown > .02) pin(context, face, spot.x, spot.y, grown, index, apart, spread(tall)[index]);
      });

      /* A ring runs out from under them */
      if (after > 0 && after < .5 && now > 4 * beat - .01) {
        context.strokeStyle = "#fffdfa";
        context.globalAlpha = 1 - after / .5;
        context.lineWidth = 7 * (1 - after / .5) + 1;
        context.beginPath();
        context.ellipse(wide / 2, ground, 30 + 90 * out(after / .5), (30 + 90 * out(after / .5)) * .42, 0, 0, 7);
        context.stroke();
        context.globalAlpha = 1;
      }

      const iris = share(now, 3 * beat, beat * 1.1);
      if (iris < 1) opening(context, tall, now, iris, ground);

      if (end) closing(context, tall, now);

      /* The two of them */
      // For the end they jump down onto the plate, out of the way of the photos.
      const down = share(now, finale + 2.4 * beat, 1.1 * beat), small = end ? mix(1, .8, down) : 1, seat = { x: wide / 2, y: tall * .765 - 43 };
      for (const [who, side, late] of [["them", -1, 0], ["me", 1, .07]]) {
        let pose = { up: 0, squash: 0 };
        const stand = end ? { x: mix(pair.x, seat.x, inOut(down)), y: mix(pair.y, seat.y, inOut(down)) } : pair, x = stand.x + side * 30 * small;
        if (now < 4 * beat) {
          const fall = share(now, .12 + late * 1.6, .4), settle = share(now, .52 + late * 1.6, .26);
          pose = { up: (1 - fall ** 2) * (ground + 40), squash: settle > 0 && settle < 1 ? Math.sin(settle * Math.PI * 2) * .2 * (1 - settle) : fall < 1 ? -.12 : 0 };
        } else if (cam.going) {
          const step = (cam.going * scene.hops * beat - late) / beat;
          pose = { ...hop(step < 0 ? 0 : step % 1, 58), tilt: clamp((spots[cam.index + 1].x - spots[cam.index].x) * scale / 200, -1, 1) * .1 * Math.sin(Math.PI * cam.going) };
        } else if (!end) {
          // Each photo makes them jump.
          const last = scene.cards.filter((at) => now >= at + late).at(-1);
          pose = hop(last === undefined ? 0 : share(now, last + late, .36), 20);
        } else pose = down < 1 ? { up: 4 * down * (1 - down) * 90, squash: -.1 * Math.sin(down * Math.PI) } : hop(share(now, finale + 4 * beat + late * 2.4, .46), 30);
        walker(context, who, x, stand.y, { ...pose, size: small });
      }

      if (now >= 4 * beat - .01) {
        cards(context, tall, now, cam.index, pair);
        if (!end || now < finale + .3) label(context, tall, now, cam.index);
      }
      context.globalAlpha = 1;
      if (iris >= 1 && credit) {
        context.font = "650 9px " + face;
        const across = context.measureText(credit).width + 14;
        context.fillStyle = plate + "d9";
        rounded(context, 8, tall - 22, across, 16, 8);
        context.fill();
        say(context, credit, 15, tall - 10.500, 9, 650, wide, quiet, "left");
      }
    }
    function pin(context, { canvas, w, h }, x, y, grown, index, apart, away) {
      const size = 62 / Math.max(w - pad * 2, h - pad * 2) * grown;
      context.save();
      context.translate(x, y);
      context.strokeStyle = people[stops[index].who].color;
      context.lineCap = "round";
      context.lineWidth = 6 * grown;
      context.beginPath();
      context.moveTo(0, 0);
      const dx = away ? away.x * apart : 0, dy = away ? mix(0, away.y + 58, apart) : 0;
      context.lineTo(dx, dy - 26 * grown);
      context.stroke();
      context.translate(dx, dy);
      context.rotate((index % 2 ? 1 : -1) * .05);
      context.drawImage(canvas, -w * size / 2, -18 * grown - (h - pad) * size, w * size, h * size);
      context.restore();
    }
    // The photos of one stop: out of the ground at their feet, big in the middle, then back down as a pin.
    function cards(context, tall, now, index, pair) {
      const { cards: times, leave } = scenes[index], home = { x: wide / 2, y: tall * .335 }, room = Math.min(1, tall * .43 / 292), shown = prints[index].map((face, n) => [face, times[n]]).filter(([face]) => face);
      shown.forEach(([face, at], n) => {
        const grown = share(now, at, .4), away = share(now, leave + (shown.length - 1 - n) * .05, .32);
        if (!grown || away >= 1) return;
        const later = shown[n + 1]?.[1], back = later === undefined ? 0 : over(share(now, later, .34), 1.2), side = n % 2 ? 1 : -1, turned = [-.045, .05, -.02][n % 3];
        const spot = { x: home.x + back * side * 62, y: home.y + back * 6 - Math.sin(now * 2.1 + n) * 2 * (1 - away), size: room * mix(1, .8, back), turn: mix(turned, side * .17, back) };
        const up = over(grown, 1.7), fast = out(grown), down = away ** 2.4;
        const x = mix(mix(pair.x, spot.x, fast), pair.x, down), y = mix(mix(pair.y - 40, spot.y, up), pair.y - 44, down) - Math.sin(away * Math.PI) * 26;
        const size = mix(mix(.12, spot.size, up), 62 / 290, down);
        context.save();
        context.translate(x, y);
        context.rotate(mix(spot.turn - (1 - fast) * .9 * side, 0, down));
        context.drawImage(face.canvas, -face.w * size / 2, -face.h * size / 2, face.w * size, face.h * size);
        context.restore();
      });
    }
    function label(context, tall, now, index) {
      const { arrive, leave } = scenes[index], { name, when } = stops[index], grown = over(share(now, arrive + .1, .34), 1.8), gone = share(now, leave, .22);
      if (grown <= 0 || gone >= 1) return;
      context.save();
      context.translate(wide / 2, tall * .845 + gone ** 2 * tall * .2);
      context.scale(mix(.6, 1, grown), mix(.6, 1, grown));
      context.globalAlpha = share(now, arrive + .1, .08);
      context.font = "900 27px " + face;
      const most = wide - 84, across = Math.max(150, Math.min(most, context.measureText(name).width), Math.min(most, when.length * 8)) + 44;
      context.fillStyle = plate;
      rounded(context, -across / 2, -36, across, 72, 26);
      context.fill();
      say(context, name, 0, -2, 27, 900, most, ink);
      say(context, when, 0, 20, 15, 650, most, quiet);
      context.restore();
    }
    // The first seconds: their color, the title, and a hole that opens onto the map around their feet.
    function opening(context, tall, now, iris, ground) {
      context.fillStyle = field;
      context.beginPath();
      context.rect(-20, -20, wide + 40, tall + 40);
      if (iris > 0) { const reach = Math.hypot(wide, tall) * iris ** 1.8 + 70 * out(clamp(iris * 5)); context.moveTo(wide / 2 + reach, ground - 40); context.arc(wide / 2, ground - 40, reach, 0, Math.PI * 2, true); }
      context.fill("evenodd");
      if (iris > 0) return;
      const on = onColor(field);
      title.lines.forEach((text, n) => {
        // The first frame is what a chat shows before anyone presses play, so the title is already there.
        const up = share(now, -.4 + n * beat / 2, .34);
        if (!up) return;
        context.save();
        context.translate(wide / 2, tall * (.24 + n * .085));
        context.scale(mix(.5, 1, over(up)), mix(.5, 1, over(up)));
        context.rotate((1 - over(up)) * -.12);
        context.globalAlpha = Math.min(1, up * 4);
        say(context, text, 0, 0, 58, 900, wide - 56, on);
        context.restore();
      });
      context.globalAlpha = share(now, -.2 + title.lines.length * beat / 2, .2);
      say(context, title.when, wide / 2, tall * (.24 + title.lines.length * .085) - tall * .025, 19, 700, wide - 60, on);
      context.globalAlpha = 1;
    }
    function closing(context, tall, now) {
      const up = share(now, finale + 3 * beat, .4);
      if (!up) return;
      context.save();
      context.translate(wide / 2, tall * .765);
      context.scale(mix(.6, 1, over(up)), mix(.6, 1, over(up)));
      context.globalAlpha = Math.min(1, up * 4);
      context.fillStyle = plate;
      rounded(context, -(wide - 48) / 2, -44, wide - 48, 92, 30);
      context.fill();
      say(context, totals.big, 0, -3, 29, 900, wide - 90, ink);
      say(context, totals.small, 0, 25, 16, 650, wide - 90, quiet);
      context.restore();
    }

    return {
      length, scenes, cues, ready, all, draw, settled, needs,
      // How many photos really came in, stop by stop.
      get shown() { return prints.map((list) => list.filter(Boolean).length); },
      free() {
        closed = true;
        for (const tile of store.values()) tile?.close?.();
        store.clear();
        for (const list of prints) for (const one of list) if (one?.canvas.close) one.canvas.close(); else if (one) one.canvas.width = one.canvas.height = 0;
        prints.forEach((list) => { list.length = 0; });
      }
    };
  }

  /* Saving the slow way, for browsers without the encoders reel.js needs. The phone films its own canvas while it plays, sound included, so a video takes as long as the story. */
  // The simplest H.264 comes first: it starts at once, where the finer one can lose the first seconds.
  const kinds = ["video/mp4;codecs=avc1.42E028,mp4a.40.2", "video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  const kind = () => window.MediaRecorder && HTMLCanvasElement.prototype.captureStream ? kinds.find((type) => MediaRecorder.isTypeSupported(type)) ?? "" : "";
  // The first recording after a while can lose its first seconds, because the encoder is still waking up. This one is thrown away. It runs while the photos load.
  function warm() {
    const canvas = document.createElement("canvas"), context = canvas.getContext("2d"), type = kind();
    canvas.width = 720;
    canvas.height = 1280;
    return new Promise((resolve) => {
      let recorder = null, stream = null, turn = 0;
      // The picture has to change, or nothing comes out.
      const timer = setInterval(() => { turn += 1; context.fillStyle = "hsl(" + turn * 23 % 360 + " 70% 60%)"; context.fillRect(turn * 37 % 720, 0, 300, 1280); }, 33);
      const end = () => { clearInterval(timer); clearTimeout(limit); try { if (recorder?.state !== "inactive") recorder?.stop(); } catch {} stream?.getTracks().forEach((track) => track.stop()); resolve(); };
      const limit = setTimeout(end, 12000);
      try {
        stream = canvas.captureStream(30);
        recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 7e6 });
        recorder.ondataavailable = ({ data }) => { if (data.size) end(); };
        recorder.onerror = end;
        recorder.start(250);
      } catch { end(); }
    });
  }
  function record(canvas, sound) {
    const type = kind(), stream = canvas.captureStream(30), parts = [];
    for (const track of sound?.getAudioTracks() ?? []) stream.addTrack(track);
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 7e6, audioBitsPerSecond: 128e3 });
    let rolling = false;
    const done = new Promise((resolve, reject) => {
      recorder.onstop = () => { stream.getVideoTracks().forEach((track) => track.stop()); const blob = new Blob(parts, { type: type.split(";")[0] }); if (blob.size > 2000) resolve(blob); else reject(new Error("empty")); };
      recorder.onerror = () => reject(new Error("recorder"));
    });
    done.catch(() => {});
    recorder.ondataavailable = ({ data }) => { if (data.size) parts.push(data); };
    // The story begins a breath after the recorder does, so that its first jump is on film. One that never says it began gets three seconds.
    let later = setTimeout(() => { rolling = true; }, 3000);
    recorder.onstart = () => { clearTimeout(later); later = setTimeout(() => { rolling = true; }, 300); };
    recorder.start(250);
    return { done, get rolling() { return rolling; }, stop() { clearTimeout(later); if (recorder.state !== "inactive") recorder.stop(); else stream.getVideoTracks().forEach((track) => track.stop()); }, hold(paused) { if (recorder.state === (paused ? "recording" : "paused")) recorder[paused ? "pause" : "resume"](); } };
  }
  // The map in the app wears the same colors as the film. Leaflet asks for one tile at a time and gets a painted one.
  function tile(coords, done) {
    const holder = document.createElement("div"), url = this.getTileUrl(coords), look = this.options.look();
    holder.className = "tile";
    picture(url, true).then((image) => { holder.append(recolor(image, paints[look])); done(null, holder); }, () => {
      // A map server that doesn't let its pictures be painted is shown as it is, toned by the style sheet.
      picture(url).then((image) => { image.alt = ""; holder.classList.add("raw"); holder.append(image); done(null, holder); }, (problem) => done(problem, holder));
    });
    return holder;
  }
  return { create, record, warm, kind, tile };
})();
