"use strict";
// The dressing tray. A person stands on a stage, one piece is changed at a time, and the camera goes to that piece.
// partner() is whoever is being dressed. save(look) stores it. Nobody can dress themselves: avatars.sql refuses it.
function createDresser({ partner, save }) {
  const byId = (id) => document.getElementById(id);
  const sheet = byId("dress-sheet"), stage = byId("dress-stage"), portrait = byId("dress-svg"), figureBox = byId("dress-figure"), tiles = byId("dress-parts"), palette = byId("dress-colors");
  const groups = byId("dress-groups"), subs = byId("dress-tabs"), message = byId("dress-message"), expand = byId("dress-expand");
  const say = (id) => id.replace(/^s(?=\d)/, "tone ").replace(/([a-z])([A-Z0-9])/g, "$1 $2").toLowerCase();
  const cameras = {
    body: [-124, -132, 248, 428], head: [-116, -130, 232, 236], hair: [-128, -130, 256, 330], face: [-86, -62, 172, 150], eyes: [-80, -76, 160, 140], top: [-116, 6, 232, 212], legs: [-106, 106, 212, 192], feet: [-100, 152, 200, 146]
  };
  const landing = { Body: "Body", Face: "Eyes", Hair: "Front", Clothes: "Tops", Extras: "Hats" };
  const groupGlyphs = {
    Body: '<circle cx="12" cy="6" r="4.2"/><path d="M5 21v-5a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v5Z"/>',
    Face: '<path d="M4 5a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v10a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7Zm5 3.400a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800Zm6 0a1.900 1.900 0 1 0 0 3.800 1.900 1.900 0 0 0 0-3.800ZM8.500 15.500q3.500 3.600 7 0Z" fill-rule="evenodd"/>',
    Hair: '<path d="M3 22V10a9 9 0 0 1 18 0v12h-5V12q-5 0-7-3-1 2-1 4v9Z"/>',
    Clothes: '<path d="m8 3-6 4 2.500 5L7 11v10h10V11l2.500 1L22 7l-6-4q-4 4-8 0Z"/>',
    Extras: '<path d="M2 8h20v3q-1 5-5 5-4.500 0-4.500-4h-1q0 4-4.500 4-4 0-5-5Z"/>'
  };
  let draft = null, group = "Clothes", sub = "Tops", colorKey = null, camera = [...cameras.body], cameraFrame = 0, live = null, blinkTimer = 0, saving = false;
  const lastSub = { ...landing };
  // The style each piece had before its color was taken off.
  const before = new Map();

  for (const name of lookGroups) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.group = name;
    button.innerHTML = '<svg class="glyph" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">' + groupGlyphs[name] + "</svg><span>" + name + "</span>";
    button.onclick = () => go(name, lastSub[name]);
    groups.append(button);
  }

  const partsHere = () => lookParts.filter((part) => part.group === group && part.sub === sub);
  const choicesHere = () => partsHere().filter((part) => part.choices);
  function colorsHere() {
    const own = partsHere().filter((part) => part.colors), more = (alsoColors[sub] ?? []).map(partFor);
    if (sub === "Body" || sub === "Ideas") return own;
    // A second color has nothing to color while its piece is off. The first one brings the piece back.
    const main = choicesHere()[0];
    return [...more, ...(main && draft.look[main.key] === "none" ? own.filter((part) => colorOf[part.key] || !own.some((one) => colorOf[one.key] === main.key)) : own)];
  }

  /* Drawing */
  // The person keeps still while clothes change. Only what was picked is different, so it's easy to compare.
  function drawFigure() {
    figureBox.innerHTML = avatarMarkup(draft.look, partner().color, { y: .1 });
  }
  function aim(view, instantly) {
    const goal = cameras[view] ?? cameras.body, from = [...camera], began = performance.now();
    cancelAnimationFrame(cameraFrame);
    if (goal.every((value, index) => value === from[index]) && !instantly) return;
    const step = (now) => {
      const at = instantly || calmMotion.matches ? 1 : Math.min(1, (now - began) / 420), ease = 1 - (1 - at) ** 3;
      camera = goal.map((value, index) => from[index] + (value - from[index]) * ease);
      portrait.setAttribute("viewBox", camera.map((value) => value.toFixed(1)).join(" "));
      if (at < 1) cameraFrame = requestAnimationFrame(step);
    };
    step(began);
  }
  function blink() {
    clearTimeout(blinkTimer);
    blinkTimer = setTimeout(() => {
      const lid = figureBox.querySelector(".lid");
      if (sheet.open && lid && !calmMotion.matches) lid.animate([{ transform: "none" }, { transform: "translateY(48px)" }, { transform: "none" }], { duration: 190 });
      if (sheet.open) blink();
    }, 2400 + Math.random() * 2600);
  }

  const swatchTone = (part, id) => {
    const { color } = partner(), look = draft.look, skin = isCustom(look.skin) ? customHex(look.skin) : skinTones[look.skin] === "own" ? color : skinTones[look.skin];
    if (isCustom(id)) return customHex(id);
    if (id === "natural") return mixColor(skin, "#d9304f", .62);
    if (id === "auto") return "linear-gradient(135deg,var(--card) 46%,var(--ink) 47% 53%,var(--card) 54%)";
    if (part.colors[id] === "own") return part.key === "cheekColor" ? mixColor(skin, "#c8402f", .26) : color;
    return part.colors[id];
  };
  const wordFor = (part, id) => isCustom(id) ? "your own" : id === "own" ? (part.key === "cheekColor" ? "natural" : "their color") : id === "auto" ? "matching" : say(id);

  // A color can be taken off if it can be none itself, like lips, or if its piece can go and is on this tab.
  const canGo = (part) => Boolean(part.colors.none) || partsHere().some((piece) => piece.key === colorOf[part.key]);
  const isOff = (part) => part.colors.none ? draft.look[part.key] === "none" : Boolean(colorOf[part.key]) && draft.look[colorOf[part.key]] === "none";
  function putBack(part) {
    if (part.colors.none || !isOff(part)) return {};
    const piece = partFor(colorOf[part.key]), last = before.get(piece.key);
    return choose(piece, last && last !== "none" ? last : partIds(piece).find((id) => id !== "none"));
  }
  function drawPalette() {
    const parts = colorsHere(), scroll = palette.querySelector(".swatch-grid")?.scrollTop ?? 0, kept = palette.dataset.key;
    palette.hidden = !parts.length;
    if (!parts.length) return palette.replaceChildren();
    const part = parts.find((item) => item.key === colorKey) ?? parts[0], now = draft.look[part.key];
    colorKey = part.key;
    palette.dataset.key = part.key;
    const pieces = [];
    if (parts.length > 1) {
      const pick = document.createElement("div");
      pick.className = "color-pick";
      pick.setAttribute("role", "group");
      pick.setAttribute("aria-label", "Which color");
      for (const item of parts) {
        const button = action("", () => { colorKey = item.key; feel.play("tap"); drawPalette(); });
        button.style.setProperty("--tone", swatchTone(item, draft.look[item.key]));
        button.classList.toggle("no-color", isOff(item));
        button.setAttribute("aria-label", item.label);
        button.setAttribute("aria-pressed", String(item === part));
        pick.append(button);
      }
      pieces.push(pick);
    }
    const grid = document.createElement("div");
    grid.className = "swatch-grid";
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", part.label);
    // Any color at all, from the phone's own picker.
    const own = document.createElement("label"), input = document.createElement("input"), off = isOff(part);
    own.className = "any-color" + (isCustom(now) && !off ? " picked" : "");
    input.type = "color";
    const plain = swatchTone(part, now);
    input.value = /^#[0-9a-f]{6}$/i.test(plain) ? plain : "#8636ce";
    input.setAttribute("aria-label", part.label + ": mix your own");
    input.oninput = () => wear({ [part.key]: toCustom(input.value), ...putBack(part) }, { live: part.key });
    input.onchange = () => { live = null; drawPalette(); drawTiles(true); };
    own.append(input);
    if (canGo(part)) {
      const none = action("", () => {
        if (isOff(part)) return;
        if (part.colors.none) return wear({ [part.key]: "none" });
        before.set(colorOf[part.key], draft.look[colorOf[part.key]]);
        wear({ [colorOf[part.key]]: "none" });
      });
      none.className = "no-color";
      none.setAttribute("aria-label", part.label + ": none");
      none.setAttribute("aria-pressed", String(off));
      grid.append(none);
    }
    grid.append(own);
    if (isCustom(now)) own.style.setProperty("--tone", customHex(now));
    for (const id of partIds(part).filter((one) => one !== "none")) {
      const button = action("", () => { if (off || draft.look[part.key] !== id) wear({ [part.key]: id, ...putBack(part) }); });
      button.style.setProperty("--tone", swatchTone(part, id));
      button.setAttribute("aria-label", part.label + ": " + wordFor(part, id));
      button.setAttribute("aria-pressed", String(!off && now === id));
      grid.append(button);
    }
    palette.replaceChildren(...pieces, grid);
    if (kept === part.key) grid.scrollTop = scroll;
    else grid.querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "center" });
  }

  // The look is handed in, because a tile can be drawn after the draft was saved and is gone.
  function tileMarkup(part, id, look, color) {
    // Hats and tall hair hide each other, so a part is shown without what would cover it.
    const clear = part.group === "Hair" ? { hat: "none", glasses: "none" } : ["eyes", "face"].includes(part.view) ? { hat: "none", hair: "middle", beard: "none", ...(part.key === "glasses" ? {} : { glasses: "none" }) } : {};
    if (part.key === "mouth" && look.lipColor === "none" && hasLips(id)) clear.lipColor = "natural";
    const tile = { ...look, ...clear, ...(part.tile ?? {}), [part.key]: id }, pieces = part.alone || part.crop === "waist" ? tilePieces(part) : null;
    // A pattern needs something to be printed on.
    if (part.key === "print" || part.key === "topFabric") tile.top ||= "tee";
    if (part.key === "outerFabric" && look.outer !== "none") tile.outer = look.outer;
    if (part.key === "neckFabric" && look.neck !== "none") tile.neck = look.neck;
    if (["dressFabric", "under"].includes(part.key) && look.dress !== "none") tile.dress = look.dress;
    if (part.key === "pin" && look.outer === "tied") tile.outer = "none";
    const body = pieces || part.crop === "build" || part.crop === "hairback" ? true : "bust";
    return '<svg viewBox="' + (crops[part.crop === "hand" && ["guitar", "balloon", "skateboard"].includes(id) ? "tall" : part.crop] ?? crops.head) + '" aria-hidden="true">' + avatarMarkup(tile, color, { body, alone: pieces ?? false, y: .1 }) + "</svg>";
  }
  function drawTiles(worn = false) {
    const scroll = tiles.dataset.tab === sub ? tiles.scrollTop : 0, focused = tiles.contains(document.activeElement) ? document.activeElement.getAttribute("aria-label") : null, sections = [];
    // Dozens of dressed-up heads are the slow part. The ones on screen are drawn right away, the rest when they come near.
    const shown = new Set();
    // Asking where things are is slow while a tray opens, so it is only asked after a tap on a piece.
    if (worn && tiles.dataset.tab === sub) {
      const frame = tiles.getBoundingClientRect();
      for (const one of tiles.querySelectorAll(".parts button")) { const at = one.getBoundingClientRect(); if (at.bottom > frame.top - 20 && at.top < frame.bottom + 20) shown.add(one.getAttribute("aria-label")); }
    }
    const wearing = draft.look, { color } = partner();
    let first = shown.size ? 0 : 12;
    const fill = (button, markup) => { if (first-- > 0 || shown.has(button.getAttribute("aria-label"))) button.insertAdjacentHTML("afterbegin", markup()); else whenNear(button, () => button.insertAdjacentHTML("afterbegin", markup())); };
    tiles.dataset.tab = sub;
    if (sub === "Ideas") {
      const grid = element("div", "", "parts wide");
      for (const id of Object.keys(ideas)) {
        const button = action(id, () => wear(wearIdea(id)));
        const look = { ...wearing, ...wearIdea(id) };
        button.setAttribute("aria-label", id);
        button.classList.add("waits");
        fill(button, () => { button.classList.remove("waits"); return '<svg viewBox="-112 40 224 256" aria-hidden="true">' + avatarMarkup(look, color) + "</svg>"; });
        grid.append(button);
      }
      sections.push(element("p", "Pick one to start from.", "part-name"), action("Surprise me with a whole look", () => wear(shuffleLook(draft.look)), "surprise"), grid);
      if (partner().look) sections.push(action("Take it all off and go back to plain", () => void run(null, "Plain again."), "undress"));
    }
    for (const part of choicesHere()) {
      const now = draft.look[part.key], title = element("p", part.label, "part-name"), grid = element("div", "", "parts" + (part.crop === "build" || part.crop === "hairback" || part.crop === "dress" ? " tall" : ""));
      title.append(element("span", say(now === "none" ? "off" : now)));
      grid.setAttribute("role", "group");
      grid.setAttribute("aria-label", part.label);
      for (const id of partIds(part)) {
        const button = action("", () => { if (draft.look[part.key] !== id) wear(choose(part, id)); });
        button.setAttribute("aria-label", part.label + ": " + (id === "none" ? "none" : say(id)));
        button.setAttribute("aria-pressed", String(now === id));
        if (id === "none") button.innerHTML = '<svg class="nothing" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="8"/><path d="m6.500 17.500 11-11"/></svg>';
        else fill(button, () => tileMarkup(part, id, wearing, color));
        grid.append(button);
      }
      sections.push(title, grid);
      const { look } = draft;
      if (part.key === "legs" && look.legs !== "none" && look.dress === "none" && !bottoms[look.bottom].skirt && !["shorts", "cutoffs", "jorts"].includes(look.bottom)) title.after(element("p", "These show with shorts, skirts and dresses.", "quiet"));
    }
    tiles.replaceChildren(...sections);
    tiles.scrollTop = scroll;
    if (focused) tiles.querySelector('[aria-label="' + CSS.escape(focused) + '"]')?.focus({ preventScroll: true });
  }
  // Picking a piece takes off whatever would hide it, so a tap always shows on the figure.
  function choose(part, id) {
    const change = { [part.key]: id }, { look } = draft;
    if (part.key === "mouth" && look.lipColor === "none" && hasLips(id)) change.lipColor = "natural";
    if (part.key === "top" && look.dress !== "none") change.dress = "none";
    if (part.key === "bottom" && look.dress !== "none") change.under = "bottoms";
    if (["pin", "outerFabric"].includes(part.key) && look.outer === "none" && part.key === "outerFabric" && id !== "solid") change.outer = "flannel";
    if (part.key === "neckFabric" && look.neck === "none" && id !== "solid") change.neck = "scarf";
    if (["dressFabric", "under"].includes(part.key) && look.dress === "none") change.dress = "sundress";
    return change;
  }

  function buttons() {
    byId("dress-back").disabled = !draft.past.length;
    byId("dress-forward").disabled = !draft.future.length;
    message.textContent = "";
  }
  function wear(change, { live: key = null } = {}) {
    // Dragging through the color picker is one step back, not a hundred.
    if (!key || live !== key) {
      draft.past.push(draft.look);
      if (draft.past.length > 80) draft.past.shift();
      feel.play("wear");
    }
    live = key;
    draft.future = [];
    draft.look = { ...draft.look, ...change };
    draft.touched = true;
    drawFigure();
    if (!key) { drawPalette(); drawTiles(true); }
    buttons();
  }
  function travel(from, to) {
    if (!draft[from].length) return;
    draft[to].push(draft.look);
    draft.look = draft[from].pop();
    live = null;
    feel.play("tap");
    drawFigure();
    drawPalette();
    drawTiles();
    buttons();
  }
  function go(nextGroup, nextSub, quietly) {
    const moved = nextGroup !== group || nextSub !== sub;
    group = nextGroup;
    sub = lastSub[group] = nextSub;
    if (moved) colorKey = null;
    for (const button of groups.children) button.setAttribute("aria-pressed", String(button.dataset.group === group));
    const names = [...subsOf(group), ...(group === "Clothes" ? ["Ideas"] : [])];
    subs.replaceChildren(...names.map((name) => {
      const button = action(name, () => go(group, name));
      button.setAttribute("aria-pressed", String(name === sub));
      return button;
    }));
    const picked = subs.querySelector("[aria-pressed=true]");
    subs.scrollLeft = picked.offsetLeft - subs.clientWidth / 2 + picked.offsetWidth / 2;
    if (!quietly && moved) feel.play("tap");
    byId("dress-shuffle").setAttribute("aria-label", sub === "Ideas" ? "Shuffle everything" : "Shuffle " + sub.toLowerCase());
    drawPalette();
    drawTiles();
    if (moved && !quietly) play(tiles, [{ opacity: .35 }, { opacity: 1 }], { duration: 130, easing: "ease-out", fill: "none" });
    aim(sub === "Ideas" ? "body" : (choicesHere()[0] ?? partsHere()[0]).view, quietly === true);
  }

  // Tapping the person goes straight to what was touched.
  stage.addEventListener("click", (event) => {
    if (event.target.closest("button,label,input,#dress-colors") || !draft) return;
    const part = poke.react(portrait, event, partner().color), gown = draft.look.dress !== "none";
    const place = { hair: ["Hair", "Front"], eyes: ["Face", "Eyes"], nose: ["Face", "Mouth"], cheek: ["Face", "Mouth"], hand: ["Clothes", gown ? "Dresses" : "Tops"], belly: ["Clothes", gown ? "Dresses" : "Tops"], knees: ["Clothes", gown ? "Dresses" : "Bottoms"], feet: ["Clothes", "Shoes"] }[part];
    if (place) go(place[0], place[1], "still");
  });

  function size(full, quietly) {
    const before = stage.getBoundingClientRect();
    sheet.dataset.size = full ? "full" : "tray";
    expand.setAttribute("aria-pressed", String(full));
    expand.setAttribute("aria-label", full ? "Back to the small tray" : "Fill the screen");
    expand.innerHTML = icon(full ? "shrink" : "grow");
    remember("dress-size", full ? "full" : "tray");
    if (quietly || calmMotion.matches) return;
    const after = stage.getBoundingClientRect();
    play(byId("dress-svg"), [{ transform: "translateY(" + (before.bottom - after.bottom) + "px) scale(" + before.height / after.height + ")" }, { transform: "none" }], { duration: 300, easing: easeTray, fill: "none" });
  }

  expand.onclick = () => { feel.play("pop"); size(sheet.dataset.size !== "full"); };
  byId("dress-back").onclick = () => travel("past", "future");
  byId("dress-forward").onclick = () => travel("future", "past");
  byId("dress-shuffle").onclick = () => {
    if (sub === "Ideas") return wear(shuffleLook(draft.look));
    const keys = [...new Set([...partsHere(), ...colorsHere()].map((part) => part.key))];
    wear(shuffleLook(draft.look, keys));
  };
  byId("save-look").onclick = async () => {
    if (saving) return;
    const said = (partner().name || "They") + (partner().name ? " has" : " have") + " a new look.";
    await run(draft.look, said);
  };
  async function run(look, said) {
    saving = true;
    byId("save-look").disabled = true;
    message.textContent = "Saving…";
    try {
      await save(look && packLook(look), said);
      draft = null;
    } catch (error) {
      message.textContent = error.message;
      feel.play("error");
    } finally {
      saving = false;
      byId("save-look").disabled = false;
    }
  }
  // Escape and the back gesture leave the full screen first, then the tray.
  sheet.addEventListener("cancel", (event) => {
    if (sheet.dataset.size !== "full") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    size(false);
  });

  return {
    sheet,
    busy: () => saving,
    open(where) {
      const { name, look } = partner();
      // An unsaved look is still here when the tray opens again.
      draft ??= { look: look ?? { ...starterLook }, past: [], future: [] };
      byId("dress-title").textContent = "Dress " + (name || "them");
      size(preference("dress-size", "tray") === "full" || innerHeight < 480, true);
      trays.tint(sheet, partner().color);
      trays.open(sheet);
      drawFigure();
      go(where?.[0] ?? group, where?.[1] ?? sub, true);
      buttons();
      blink();
    },
    clear() { draft = null; before.clear(); if (sheet.open) sheet.close(); }
  };
}
