"use strict";
// The page about the app. Everything on it is drawn by the app's own files, so it always shows what the app really does:
// the two characters, the land and its hours, the clothes, the garden and the widgets. Pick two colors and all of it follows.
const calmMotion = matchMedia("(prefers-reduced-motion: reduce)");
const easeOut = "cubic-bezier(.23,1,.32,1)";

(() => {
  const byId = (id) => document.getElementById(id), all = (what, from = document) => [...from.querySelectorAll(what)];
  const node = (tag, className = "", text = "") => Object.assign(document.createElement(tag), { className, textContent: text });
  const move = (what, frames, options) => calmMotion.matches ? null : what.animate(frames, { easing: easeOut, ...options });
  const pictures = {};
  const picture = (kind) => {
    const image = node("img");
    pictures[kind] ??= URL.createObjectURL(samplePhoto(kind));
    return Object.assign(image, { src: pictures[kind], alt: "", draggable: false });
  };
  const chosen = { them: starterColors[0], me: starterColors[1] }, names = ["Purple", "Orange", "Pink", "Yellow", "Green", "Blue", "Red", "Brown"];
  let color = { ...chosen };

  /* The place */
  for (const inside of all("[data-sky]")) inside.insertAdjacentHTML("afterbegin", worlds.paper());
  const scene = createScene(byId("stage"));

  /* The two of them hold the day. Yours goes in, and the cover comes off theirs. */
  const mine = byId("daily-mine"), theirs = byId("daily-theirs");
  let posted = false;
  function showDay() {
    mine.replaceChildren();
    if (posted) mine.append(picture("coffee")); else mine.insertAdjacentHTML("beforeend", icon("camera") + "<span>Add yours</span>");
    mine.setAttribute("aria-label", posted ? "Take your photo out again" : "Add your photo");
    theirs.toggleAttribute("data-covered", !posted);
    // Whoever hasn't sent theirs yet hangs back, as in the app.
    scene.know({ mine: posted, theirs: true });
  }
  theirs.append(picture("flowers"));
  theirs.insertAdjacentHTML("beforeend", '<span class="cover">' + icon("lock") + "<b>After yours</b></span>");
  mine.onclick = () => {
    posted = !posted;
    showDay();
    if (!posted) return void feel.play("fold");
    feel.play("shutter");
    setTimeout(() => feel.play("reveal"), 420);
    // It comes out of the bottom edge, like the print in the app, and drops into its place.
    move(mine.firstElementChild, [{ transform: "translateY(112%) rotate(5deg)" }, { transform: "translateY(-4%) rotate(-1deg)", offset: .7 }, { transform: "none" }], { duration: 620 });
    setTimeout(() => scene.cheer(), calmMotion.matches ? 0 : 420);
  };
  showDay();
  scene.go("today");

  /* Clothes. Ready-made people: nobody real is drawn here. */
  const outfits = {
    them: [["curls", "black", "s6", "sunday coffee"], ["afro", "espresso", "s7", "beach day"], ["spikes", "black", "s3", "band practice"], ["waves", "honey", "s2", "library date"], ["fringe", "black", "s4", "2009 forever"]],
    me: [["bob", "auburn", "s2", "market run"], ["fringe", "black", "s4", "scene kid"], ["waves", "honey", "s3", "rainy walk"], ["curls", "black", "s6", "dress up"], ["bob", "black", "s4", "front row"]]
  };
  const worn = { them: 0, me: 0 };
  function dress(who) {
    const [hair, hairColor, skin, idea] = outfits[who][worn[who] % outfits[who].length];
    byId("model-" + who).innerHTML = wholePerson({ color: color[who], look: { ...starterLook, ...wearIdea(idea), hair, hairColor, skin } });
  }
  for (const who of ["them", "me"]) byId("model-" + who).onclick = ({ currentTarget }) => {
    worn[who] += 1;
    dress(who);
    feel.play("wear");
    move(currentTarget.firstElementChild, [{ transform: "scale(1.04,.95)" }, { transform: "scale(.985,1.02)", offset: .5 }, { transform: "none" }], { duration: 340 });
  };

  /* The map, the string of photos across it, and the trip */
  const stops = [["beach", 640, 640], ["noodles", 830, 430], ["flowers", 1030, 610], ["coffee", 1190, 390], ["night", 1330, 560]];
  const whose = ["them", "me", "me", "them", "them"];
  const route = "M640 640C700 520 760 440 830 430S960 560 1030 610 1120 430 1190 390 1290 460 1330 560";
  byId("land").innerHTML = '<svg viewBox="0 0 1440 900" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><rect width="1440" height="900" class="sea"/>' +
    '<path class="ground" d="M-20 300C160 210 330 300 470 250S760 120 930 190 1260 90 1460 170V920H560C600 800 520 740 420 760S180 820 120 720 60 560-20 560Z"/>' +
    '<path class="park" d="M700 700C760 640 880 660 910 730S860 860 780 850 640 770 700 700ZM1080 250c60-50 180-50 220 10s-30 110-110 100-160-70-110-110Z"/>' +
    '<path class="river" d="M930 190C910 300 990 330 960 440S860 560 900 660 1000 800 960 920"/>' +
    '<path class="street" d="M470 250C560 420 700 380 830 430S1010 300 1190 390 1380 330 1460 360M640 640C780 600 900 720 1030 610S1240 600 1330 560 1420 640 1460 640M830 430C800 560 720 600 640 640 600 700 640 820 620 920M1190 390C1160 500 1090 560 1030 610 1040 720 1120 800 1100 920M1330 560C1300 700 1340 800 1320 920"/>' +
    '<path class="trace" d="' + route + '"/><path class="trip" pathLength="1" d="' + route + '"/>' +
    stops.map(([, x, y], n) => '<g class="spot" data-n="' + n + '" transform="translate(' + x + " " + y + ')"><g><circle r="17"/><circle r="8" class="of-' + whose[n] + '"/></g></g>').join("") + "</svg>";
  const line = byId("line");
  line.innerHTML = '<svg viewBox="0 0 1000 120" preserveAspectRatio="none"><path d="M0 0Q500 210 1000 0" vector-effect="non-scaling-stroke"/></svg>';
  stops.forEach(([kind], n) => {
    const hung = node("div", "hung"), at = (n + 1) / (stops.length + 1);
    // On the same curve as the string: 210 * 2 * t * (1 - t) of 120.
    hung.style.cssText = "left:" + at * 100 + "%;top:" + 420 * at * (1 - at) / 120 * 100 + "%;--lean:" + [-3, 2, -1.5, 3, -2][n] + "deg;--peg:var(--" + whose[n] + ")";
    hung.append(node("i"), picture(kind));
    line.append(hung);
  });
  const trip = byId("trip");
  let travelling = 0;
  trip.onclick = () => {
    clearTimeout(travelling);
    const path = document.querySelector(".trip"), long = calmMotion.matches ? 1 : 5200;
    for (const running of document.getAnimations()) if (running.id === "trip") running.cancel();
    path.animate([{ strokeDashoffset: 1, opacity: 1 }, { strokeDashoffset: 0, opacity: 1 }], { duration: long, easing: "cubic-bezier(.45,.05,.55,.95)", fill: "forwards", id: "trip" });
    // Where the line is when it reaches each stop, measured on the path itself.
    const whole = path.getTotalLength(), marks = stops.map(([, x, y]) => {
      let best = 0, near = Infinity;
      for (let n = 0; n <= 120; n += 1) { const at = path.getPointAtLength(whole * n / 120), far = Math.hypot(at.x - x, at.y - y); if (far < near) { near = far; best = n / 120; } }
      return best;
    });
    marks.forEach((at, n) => {
      const when = long * (at < .5 ? Math.sqrt(at / 2) : 1 - Math.sqrt((1 - at) / 2));
      move(all(".spot>g")[n], [{ transform: "none" }, { transform: "scale(1.9)", offset: .3 }, { transform: "none" }], { duration: 620, delay: when, id: "trip" });
      move(all(".hung", line)[n], [{ rotate: "0deg" }, { rotate: "11deg", scale: 1.14, offset: .2 }, { rotate: "-7deg", offset: .5 }, { rotate: "3deg", offset: .76 }, { rotate: "0deg" }], { duration: 1500, delay: when, easing: "ease-in-out", id: "trip" });
    });
    feel.play("fly");
    marks.forEach((at, n) => setTimeout(() => feel.cue("card", n), calmMotion.matches ? 0 : long * (at < .5 ? Math.sqrt(at / 2) : 1 - Math.sqrt((1 - at) / 2))));
    trip.textContent = "Travelling";
    travelling = setTimeout(() => { trip.textContent = "Play it again"; }, long + 200);
  };

  /* The real widgets, painted by the file the phones use */
  let shownLook = 0;
  const day = (away) => new Date(Date.now() + away * 864e5).toISOString().slice(0, 10);
  const drawing = document.createElement("canvas"), snaps = {};
  const widgetLooks = widgetSets.filter(([name]) => ["Daily", "Love letter", "Mixtape", "Day count", "Next up", "Our month"].includes(name));
  function paintWidgets() {
    const today = new Date().toISOString().slice(0, 10), date = Number(today.slice(8));
    const facts = {
      mine: true, theirs: true, photos: { mine: snaps.coffee, theirs: snaps.flowers }, my_color: chosen.me, their_color: chosen.them, their_name: "them", today,
      date: new Date().toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }), next: { title: "Night market, then the pier", day: day(5) }, kept: 23, since: day(-412),
      note: "Your jacket’s still here. I’m keeping it.", song: { title: "Gymnopédie No. 1", mine: false }, promise: "Watch the first sunrise of the year together.",
      month: Array.from({ length: date }, (_, n) => "kbkbmkbtkkbnbkkbmkbkbbktkbkbkkb"[n]).join(""), drawing
    };
    const look = { ...widgetStart, ...widgetLooks[shownLook][1] };
    for (const [id, style] of [["widget-round", "soft"], ["widget-dots", "dots"]]) {
      const canvas = byId(id), data = { ...facts, look: { ...look, style, ...(style === "dots" ? { ground: "dark" } : {}) } };
      drawWidget(canvas, 338, 158, data);
      canvas.setAttribute("aria-label", (style === "dots" ? "Android: " : "iPhone: ") + widgetLabel(data));
    }
    for (const [n, button] of [...byId("looks").children].entries()) button.setAttribute("aria-pressed", String(n === shownLook));
  }
  widgetLooks.forEach(([name], n) => {
    const button = node("button", "", name);
    button.type = "button";
    button.onclick = () => {
      shownLook = n;
      paintWidgets();
      feel.play("pick");
      for (const canvas of all(".phone canvas")) move(canvas, [{ transform: "scale(.95)" }, { transform: "none" }], { duration: 260 });
    };
    byId("looks").append(button);
  });
  for (const apps of all(".apps")) apps.append(...Array.from({ length: 20 }, () => node("i")));
  for (const kind of ["coffee", "flowers"]) { const image = picture(kind); image.decode().then(() => { snaps[kind] = image; paintWidgets(); }, () => {}); }
  document.fonts.load("800 20px Gabarito").then(() => { canvasPen.widths.clear(); paintWidgets(); }, () => {});
  // Both of them as one small picture, for the widgets that show them.
  let sketched = 0;
  function sketch() {
    const mark = sketched += 1, bust = (who, x) => {
      const [hair, hairColor, skin, idea] = outfits[who][0];
      return '<g transform="translate(' + x + ' 60) scale(.8)">' + avatarMarkup({ ...starterLook, ...wearIdea(idea), hair, hairColor, skin }, color[who], { body: "bust", y: .15 }) + "</g>";
    };
    const url = URL.createObjectURL(new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300" viewBox="0 0 300 150">' + bust("them", 82) + bust("me", 218) + "</svg>"], { type: "image/svg+xml" }));
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      if (mark !== sketched) return;
      drawing.width = 600;
      drawing.height = 300;
      drawing.getContext("2d").drawImage(image, 0, 0, 600, 300);
      paintWidgets();
    };
    image.src = url;
  }

  /* Things to send. The words below each one are its state, as in the app. */
  document.querySelector(".hug .art").innerHTML = '<svg viewBox="0 0 48 44" aria-hidden="true"><path d="M3 44V26a12 12 0 0 1 24-3v21Z" fill="var(--them)"/><path d="M21 44V28a12 12 0 0 1 24 0v16Z" fill="var(--me)"/><path d="M8 34q14 6 25-1" fill="none" stroke="color-mix(in srgb,var(--them) 58%,#14081f)" stroke-width="6" stroke-linecap="round"/><path d="M11 23q2 3 5 0M19 23q2 3 5 0M28 25q2 3 5 0M36 25q2 3 5 0" fill="none" stroke="#fffaf4" stroke-width="2.4" stroke-linecap="round"/></svg>';
  document.querySelector(".song .art").innerHTML = '<span class="platter"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#17101f"/>' +
    [47, 43.5, 40, 36.5, 33, 29.5].map((r, n) => '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="#fff" stroke-opacity="' + (n % 2 ? .07 : .15) + '" stroke-width=".8"/>').join("") +
    '<path d="M50 50 22 8A50 50 0 0 1 50 0ZM50 50l28 42a50 50 0 0 1-28 8Z" fill="#fff" opacity=".1"/><clipPath id="label"><circle cx="50" cy="50" r="21"/></clipPath><g clip-path="url(#label)"><path d="M29 29h42v26Q50 41 29 55Z" fill="var(--them)"/><path d="M29 55Q50 41 71 55V71H29Z" fill="var(--me)"/></g><circle cx="50" cy="50" r="3" fill="#fffaf4"/></svg></span>';
  for (const thing of all(".thing")) {
    const said = thing.querySelector("small"), before = said.textContent, art = thing.querySelector(".art");
    let back = 0;
    said.setAttribute("aria-live", "polite");
    thing.onclick = () => {
      const on = thing.toggleAttribute("data-on");
      said.textContent = on ? said.dataset.after : before;
      clearTimeout(back);
      if (!on) return void feel.play("fold");
      feel.play(thing.matches(".hug") ? "heart" : thing.matches(".note") ? "send" : thing.matches(".song") ? "dance" : "success");
      if (thing.matches(".hug")) move(art, [{ transform: "none" }, { transform: "scale(1.1,.94)", offset: .3 }, { transform: "scale(.97,1.04)", offset: .6 }, { transform: "none" }], { duration: 620 });
      if (thing.matches(".date")) move(art, [{ transform: "none" }, { transform: "rotate(-5deg)", offset: .3 }, { transform: "rotate(3deg)", offset: .65 }, { transform: "none" }], { duration: 560 });
      // The note flies off, and a moment later there is room for the next one.
      if (thing.matches(".note")) {
        move(art, [{ transform: "none", opacity: 1 }, { transform: "scale(.5,.3) rotate(-14deg)", opacity: 1, offset: .3 }, { transform: "translate(60vw,-60vh) scale(.28,.12) rotate(-26deg)", opacity: 1, offset: .99 }, { opacity: 0, transform: "translate(60vw,-60vh) scale(.28,.12)" }], { duration: 1150, easing: "cubic-bezier(.5,0,.6,1)" });
        back = setTimeout(() => { thing.removeAttribute("data-on"); said.textContent = before; move(art, [{ transform: "translateY(18px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 360 }); }, 2600);
      }
    };
  }

  /* The garden: tap a sprout and it opens */
  const bed = byId("bed"), narrow = matchMedia("(max-width: 900px)");
  let kinds = [], spots = [];
  // A phone shows the middle of the bed only, so nothing grows where nobody can reach it.
  function sow() {
    kinds = narrow.matches ? ["keep", "forever", "kept", "keep"] : ["keep", "kept", "forever", "keep", "kept", "keep", "forever", "keep"];
    spots = narrow.matches ? [130, 178, 230, 273] : [26, 74, 126, 178, 226, 274, 326, 374];
  }
  sow();
  narrow.addEventListener("change", () => { sow(); plantBed(); });
  function plantBed() {
    bed.innerHTML = worlds.bed(kinds.map((kind, n) => ({ n, kind, x: spots[n] })), [color.me, color.them]);
    for (const plant of all(".plant", bed)) {
      const n = Number(plant.dataset.n);
      if (kinds[n] !== "keep") continue;
      plant.setAttribute("tabindex", "0");
      plant.setAttribute("role", "button");
      plant.setAttribute("aria-label", "Keep this promise");
      plant.onkeydown = (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); keep(true); } };
      plant.onclick = () => keep(false);
      // Only the keyboard goes on to the next sprout. A finger or a mouse leaves no ring behind.
      const keep = (held) => {
        feel.play("bloom");
        kinds[n] = "kept";
        // Only this plant changes. Drawing the whole bed again started every other plant's sway over, so the whole garden jumped.
        for (const name of ["tabindex", "role", "aria-label"]) plant.removeAttribute(name);
        plant.onkeydown = plant.onclick = null;
        const grown = plant.querySelector(".grown");
        grown.innerHTML = worlds.plant("kept", [color.me, color.them], n);
        // The sprout is gone, so the keyboard goes on to the next one. A finger leaves nothing focused: Safari would keep the flower focused.
        if (held) (all(".plant[role=button]", bed).find((one) => Number(one.dataset.n) > n) ?? bed.querySelector(".plant[role=button]"))?.focus({ preventScroll: true });
        else if (document.activeElement === plant) plant.blur();
        bloom(grown);
      };
    }
  }

  // It opens the way a kept promise opens in the app: the stem springs up from its own spot on the ground and the shade under it spreads,
  // then the petals unfold from the middle, one after another, and the heart comes last.
  function bloom(grown) {
    const spring = "cubic-bezier(.3,1.3,.5,1)";
    move(grown, [{ transform: "scale(1.1,.4)" }, { transform: "none" }], { duration: 460, easing: spring });
    const shade = grown.querySelector(".under"), heart = grown.querySelector(".heartwood");
    if (shade) move(shade, [{ transform: "scale(1.7,1.4)" }, { transform: "none" }], { duration: 420 });
    grown.querySelectorAll(".petal").forEach((petal, i) => move(petal, [{ transform: "scale(0)" }, { transform: "none" }], { duration: 340, delay: 60 + (i % 6) * 28 + (i > 5 ? 70 : 0), easing: spring, fill: "backwards" }));
    if (heart) move(heart, [{ transform: "scale(0)" }, { transform: "none" }], { duration: 280, delay: 300, easing: spring, fill: "backwards" });
  }

  /* Night. The code types itself in when the night arrives, and the four steps follow it. */
  const code = document.querySelector(".code");
  for (const letter of "K7QM2XPA") code.append(node("b", "", letter));
  const drawStep = {
    code: (place) => { place.innerHTML = '<span class="slip">' + [..."K7QM2XPA"].map((letter) => "<i>" + letter + "</i>").join("") + "</span>"; },
    mark: (place) => { place.innerHTML = dayMark("var(--them)", "var(--me)", false); },
    home: (place) => { place.innerHTML = '<span class="mini">' + Array.from({ length: 9 }, (_, n) => "<i>" + (n === 4 ? dayMark("var(--them)", "var(--me)", false) : "") + "</i>").join("") + "</span>"; },
    pair: (place) => { const duo = node("span", "duo"); duo.append(picture("flowers"), picture("coffee")); place.replaceChildren(duo); }
  };
  for (const step of all(".step")) drawStep[step.dataset.step](step.querySelector(".draw"));
  if (!calmMotion.matches) new IntersectionObserver((seen, watch) => {
    if (!seen.some((one) => one.isIntersecting)) return;
    watch.disconnect();
    all("b", code).forEach((letter, n) => move(letter, [{ transform: "translateY(10px) scale(.6)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 300, delay: 120 + n * 90, fill: "backwards" }));
    all(".step").forEach((step, n) => move(step, [{ transform: "translateY(28px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 520, delay: 700 + n * 140, fill: "backwards" }));
  }, { threshold: .35 }).observe(byId("start"));

  /* Questions: one answer at a time. */
  const talk = document.querySelector(".talk");
  for (const summary of all("summary", talk)) summary.insertAdjacentHTML("beforeend", icon("plus"));
  talk.addEventListener("toggle", ({ target }) => {
    if (!target.open) return;
    for (const other of all("details[open]", talk)) if (other !== target) other.open = false;
    move(target.querySelector("p"), [{ transform: "translateY(-8px) scale(.94)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260 });
  }, true);
  talk.addEventListener("click", ({ target }) => { if (target.closest("summary") && !target.closest("details").open) feel.play("open"); });

  /* Sound, on or off for this browser. */
  const sound = byId("sound");
  sound.innerHTML = icon("sound");
  const showSound = () => sound.setAttribute("aria-pressed", String(feel.on.sound));
  sound.onclick = () => { feel.set("sound", !feel.on.sound); showSound(); };
  showSound();
  const asleep = '<path d="M-42 5q17 15 34 0M8 5q17 15 34 0M-10 44q10 8 20 0" fill="none" stroke-width="6" stroke-linecap="round"/>';
  const paintSleepers = () => {
    byId("sleepers").innerHTML = '<svg viewBox="0 0 1440 420" preserveAspectRatio="xMidYMax slice"><g class="dozing"><circle cx="470" cy="700" r="560" fill="var(--them)"/><g transform="translate(560 250) rotate(7) scale(1.5)" stroke="var(--limb-them)">' + asleep + '</g></g><g class="dozing later"><circle cx="1010" cy="760" r="560" fill="var(--me)"/><g transform="translate(900 312) rotate(-7) scale(1.5)" stroke="var(--limb-me)">' + asleep + "</g></g></svg>";
  };

  /* Two colors, and everything follows */
  function paintPlace() {
    color = pairColors({ color: chosen.them, id: "a" }, { color: chosen.me, id: "b" }, false);
    const root = document.documentElement.style;
    for (const who of ["them", "me"]) {
      const shade = shades(color[who]), { sheet, key, tile } = tones(color[who]);
      for (const [name, value] of Object.entries({ "": color[who], "-sheet": sheet, "-key": key, "-tile": tile, ...Object.fromEntries(Object.entries(shade).map(([part, value]) => ["-" + part, value])) })) root.setProperty("--" + who + name, value);
      root.setProperty("--on-" + who, onColor(color[who]));
      root.setProperty("--limb-" + who, limbColor(color[who]));
    }
    for (const place of all("[data-hour]")) for (const [name, value] of Object.entries(scenery(color.them, color.me, place.dataset.hour))) place.style.setProperty("--" + name, value);
    for (const place of all("[data-holder]")) {
      all(".holder", place).forEach((one) => one.remove());
      const who = place.dataset.holder;
      for (const one of who === "both" ? ["them", "me"] : [who]) {
        // The head is behind the tray and the fingers are in front of it, so they are two drawings on the same spot.
        const head = node("div", "holder " + one), grip = node("div", "holder grip " + one);
        for (const half of [head, grip]) {
          half.setAttribute("aria-hidden", "true");
          half.innerHTML = holderMarkup({ color: color[one], hair: one === "me" ? "tuft" : "none" });
        }
        head.firstElementChild.lastElementChild.remove();
        while (grip.firstElementChild.childElementCount > 1) grip.firstElementChild.firstElementChild.remove();
        place.prepend(head);
        place.append(grip);
      }
    }
    document.querySelector("meta[name=theme-color]").content = scenery(color.them, color.me, "dawn").sky;
    scene.dress({ them: { color: color.them, hair: "none" }, me: { color: color.me, hair: "tuft" } });
    dress("them");
    dress("me");
    plantBed();
    paintSleepers();
    sketch();
    paintWidgets();
  }
  for (const field of all("#colors fieldset")) {
    const who = field.dataset.who;
    swatches.forEach((value, n) => {
      const label = node("label"), input = node("input");
      Object.assign(input, { type: "radio", name: "color-" + who, value, checked: value === chosen[who] });
      input.setAttribute("aria-label", names[n]);
      input.onchange = () => { chosen[who] = value; paintPlace(); scene.boop(who); feel.play("pick"); };
      label.style.setProperty("--c", value);
      label.style.setProperty("--on", onColor(value));
      label.append(input);
      field.append(label);
    });
  }
  paintPlace();

  /* Their eyes follow the pointer. */
  let seen = 0;
  if (matchMedia("(hover: hover) and (pointer: fine)").matches) document.querySelector(".hero").addEventListener("pointermove", (event) => {
    if (event.timeStamp - seen < 90) return;
    seen = event.timeStamp;
    byId("stage").dispatchEvent(new PointerEvent("pointerdown", { clientX: event.clientX, clientY: event.clientY }));
  }, { passive: true });

  /* Each part of the day slides over the one before. A part taller than the screen is read to its end first.
     What is covered or far away stands still. */
  const parts = all(".hour");
  const fit = () => { for (const part of parts) part.style.setProperty("--stick", Math.min(0, innerHeight - part.offsetHeight) + "px"); };
  // Each part stays a moment after it is read, so it doesn't slip away. A part that sticks says nothing about its own place, but the parts before it do.
  const placeOf = (n) => parts.slice(0, n).reduce((sum, part) => sum + part.offsetHeight + parseFloat(getComputedStyle(part).marginBottom), 0);
  const covered = new Map();
  let asked = 0;
  function rest() {
    asked = 0;
    const tops = parts.map((part) => part.getBoundingClientRect().top);
    parts.forEach((part, n) => {
      part.toggleAttribute("data-rest", tops[n] > innerHeight || (tops[n + 1] ?? innerHeight) <= 0);
      // Under the next part nobody sees the land, so it isn't drawn. Buttons stay, or the Tab key couldn't go back to them.
      part.toggleAttribute("data-under", (tops[n + 1] ?? innerHeight) <= 0);
      // Nobody has to hold a tray that has arrived at the top.
      part.toggleAttribute("data-top", tops[n] < 20);
      // The part underneath sinks back a little while the next one slides over it.
      const cover = calmMotion.matches ? 0 : Math.round(Math.min(1, Math.max(0, (innerHeight - (tops[n + 1] ?? innerHeight)) / innerHeight)) * 100) / 100;
      if (covered.get(part) !== cover) { covered.set(part, cover); part.style.setProperty("--cover", cover); }
    });
  }
  // The Tab key can land on something the next part already lies over. Then the page goes back to where it can be seen.
  document.querySelector("main").addEventListener("focusin", ({ target }) => requestAnimationFrame(() => {
    const n = parts.indexOf(target.closest(".hour")), spot = target.getBoundingClientRect(), next = parts[n + 1]?.getBoundingClientRect().top ?? innerHeight;
    if (n < 0 || spot.bottom <= Math.min(next, innerHeight) && spot.top >= 0) return;
    const place = placeOf(n), inside = spot.top - parts[n].getBoundingClientRect().top;
    const middle = place + inside + spot.height / 2 - innerHeight / 2, last = place + parts[n].offsetHeight - parseFloat(parts[n].style.getPropertyValue("--stick")) - inside - spot.height - 24;
    scrollTo(0, Math.min(Math.max(place, middle), last));
  }));
  // A link on the page goes to its part, and the keyboard goes with it.
  document.addEventListener("click", (event) => {
    const link = event.target.closest?.('a[href^="#"]'), goal = link && document.getElementById(link.hash.slice(1));
    if (!goal) return;
    event.preventDefault();
    feel.play("tap");
    scrollTo({ top: placeOf(parts.indexOf(goal)), behavior: calmMotion.matches ? "auto" : "smooth" });
    const head = goal.querySelector("h2");
    head.tabIndex = -1;
    head.focus({ preventScroll: true });
  });
  new ResizeObserver(() => { fit(); rest(); }).observe(document.body);
  addEventListener("scroll", () => { asked ||= requestAnimationFrame(rest); }, { passive: true });
  fit();
  rest();
})();
