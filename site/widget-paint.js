"use strict";
// Draws the widget. The preview in Us and the iPhone widget run this same file, and Painter.java follows it line by line.
// It only talks to a "pen", so it doesn't care whether that is a canvas or an iPhone.
// pen: box(x, y, w, h, round, color), dot(x, y, r, color), words(text, x, middle, size, color, bold), width(text, size, bold), picture(image, x, y, w, h, round, whole)
const widgetDots = { " ": "0000000000", 0: "3E5149453E", 1: "00427F4000", 2: "4261514946", 3: "2141454B31", 4: "1814127F10", 5: "2745454539", 6: "3C4A494930", 7: "0171090503", 8: "3649494936", 9: "064949291E",
  A: "7E1111117E", B: "7F49494936", C: "3E41414122", D: "7F4141221C", E: "7F49494941", F: "7F09090901", G: "3E4149497A", H: "7F0808087F", I: "00417F4100", J: "2040413F01", K: "7F08142241", L: "7F40404040", M: "7F020C027F",
  N: "7F0408107F", O: "3E4141413E", P: "7F09090906", Q: "3E4151215E", R: "7F09192946", S: "4649494931", T: "01017F0101", U: "3F4040403F", V: "1F2040201F", W: "3F4038403F", X: "6314081463", Y: "0708700807", Z: "6151494543",
  ",": "0050300000", ".": "0060600000", "-": "0808080808", "'": "0005030000", "’": "0005030000", "!": "00005F0000", "&": "3649552250", "?": "0201510906", "+": "08083E0808", ":": "0036360000" };
const widgetFace = ["..#...#..", "...#.#...", ".#######.", "#########", "##..#..##", "##.##.###", "##..#..##", "#########", "#.......#", ".#######."];
// Eyes shut until the photo is in, so it doesn't take a color to see who is missing.
const widgetNap = ["..#...#..", "...#.#...", ".#######.", "#########", "#########", "##..#..##", "#########", "#########", "#.......#", ".#######."];

const widgetIcons = {
  photo: ["...###...", "#########", "#########", "###...###", "##..#..##", "##.###.##", "##..#..##", "###...###", "#########"],
  note: ["#########", "#########", "##.....##", "#########", "##.....##", "#########", "##...####", "#########", "#########"],
  song: ["...######", "...######", "...#....#", "...#....#", "...#....#", ".###..###", "####.####", "####.####", ".##...##."],
  date: [".##...##.", "#########", "#########", "#.......#", "#..#.#..#", "#.#####.#", "#..###..#", "#...#...#", "#########"],
  ask: [".##...##.", "####.####", "#########", "#########", "#########", ".#######.", "..#####..", "...###...", "....#...."]
};
// The one-tap widgets: what they say and the place in the app they open.
const widgetButtons = { photo: ["Photo", "shoot"], note: ["Note", "note"], song: ["Song", "song"], date: ["Date", "plan"], ask: ["Ask", "asks"] };

const hexParts = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const hexLight = (hex) => hexParts(hex).reduce((sum, raw, index) => sum + [.2126, .7152, .0722][index] * (raw / 255 <= .04045 ? raw / 255 / 12.92 : ((raw / 255 + .055) / 1.055) ** 2.4), 0);
const hexGap = (a, b) => (Math.max(hexLight(a), hexLight(b)) + .05) / (Math.min(hexLight(a), hexLight(b)) + .05);
const hexToward = (hex, to, by) => "#" + hexParts(hex).map((part, index) => Math.round(part + (hexParts(to)[index] - part) * by).toString(16).padStart(2, "0")).join("");
const inkOn = (ground) => hexGap(ground, "#2a1140") >= hexGap(ground, "#ffffff") ? "#2a1140" : "#ffffff";
const safeHex = (value, other) => /^#[0-9a-f]{6}$/.test(value ?? "") ? value : other;

const hexGlass = (hex, amount) => hex + Math.round(amount * 255).toString(16).padStart(2, "0");
// A see-through ground lets the wallpaper in only as far as the words stay easy to read, on the whitest and on the blackest one.
function widgetVeil(ground, ink, how) {
  if (!how) return 1;
  let amount = .5;
  while (amount < .94 && Math.min(hexGap(ink, hexToward("#ffffff", ground, amount)), hexGap(ink, hexToward("#000000", ground, amount))) < 4.6) amount += .02;
  return how === "glass" ? amount + (1 - amount) * .55 : amount;
}

function widgetTones(data) {
  const my = safeHex(data.my_color, "#f78b64"), their = safeHex(data.their_color, "#8636ce");
  // "dark-glass" is the dark ground, a little see-through. "dark-clear" is as see-through as the words allow.
  const [chosen, how] = String(data.look.ground ?? "dark").split("-"), full = { dark: "#0c0b0d", paper: "#f1e6fa", theirs: their, mine: my }[chosen] ?? "#0c0b0d";
  const dark = !["paper", "theirs", "mine"].includes(chosen), ink = dark ? "#f8f4f6" : inkOn(full);
  // A color in the middle would have to stay almost solid to be read on. Moved a step toward its own light or dark end, it can let more through.
  const ground = !how || dark || chosen === "paper" ? full : hexToward(full, ink === "#ffffff" ? "#14081f" : "#ffffff", how === "clear" ? .42 : .2), veil = widgetVeil(ground, ink, how);
  const solid = dark ? how ? "#0c0b0d" : "#2f2a33" : chosen === "paper" || how && ink !== "#ffffff" ? "#ffffff" : hexToward(ground, "#14081f", .74), thick = dark ? .46 : .62;
  // Behind glass a tile is never one color, so everything on it is matched to the hardest wallpaper there could be.
  const slot = how ? hexToward(hexToward(hexLight(solid) > .5 ? "#000000" : "#ffffff", ground, veil), solid, thick) : solid;
  // A person's own color, moved until its dots can be read on the tile.
  const clear = (color) => {
    for (let step = 0; step < 24 && hexGap(color, slot) < (hexLight(slot) > .5 ? 3 : 4.5); step += 1) color = hexToward(color, hexLight(slot) > .5 ? "#000000" : "#ffffff", .1);
    return color;
  };
  // In the soft style a tile is the person: their full color once the photo is in, a sleepy shade of it before.
  const awake = (color) => hexGap(color, ground) < 1.3 ? hexLight(ground) > .5 ? hexToward(color, "#2a1140", .2) : hexToward(color, "#ffffff", .32) : color;
  return {
    ground, slot, ink, sheet: how ? hexGlass(ground, veil) : ground, tile: how ? hexGlass(solid, thick) : slot, on: inkOn(slot), soft: how ? ink : hexToward(ink, ground, .18), mine: clear(my), theirs: clear(their), dim: (color) => hexToward(color, slot, .42),
    awake: { mine: awake(my), theirs: awake(their) }, asleep: { mine: hexToward(my, slot, .62), theirs: hexToward(their, slot, .62) }
  };
}
function widgetWords(data) {
  const away = data.next ? Math.round((Date.parse(data.next.day) - Date.parse(data.today)) / 864e5) : -1, next = away >= 0 ? data.next : null;
  const when = !next ? "" : away === 0 ? "Today" : away === 1 ? "Tomorrow" : "In " + away + " days";
  const kept = data.kept ?? 0, days = kept === 1 ? "day kept" : "days kept", promise = data.promise || "No promises open";
  // A promise is never said twice on one widget.
  const long = data.since ? Math.max(0, Math.round((Date.parse(data.today) - Date.parse(data.since)) / 864e5)) : -1;
  const together = long < 0 ? ["", "Add your start date in Us"] : [String(long), long === 1 ? "day together" : "days together"];
  const line = data.look.foot === "promise" && data.look.layout === "promise" ? "date" : data.look.foot;
  const foot = line === "none" ? ["", ""] : line === "since" ? together : line === "promise" ? ["", promise] : line === "kept" ? [String(kept), days] : [when, next ? next.title : "No date planned yet"];
  // The big number counts the days together if that is the bottom line. Otherwise it counts down to the next date, and with none planned what's already kept.
  const count = line === "since" && long >= 0 ? together : next ? [away === 0 ? "Today" : String(away), away === 0 ? next.title : (away === 1 ? "day to " : "days to ") + next.title] : [String(kept), days];
  const note = data.note || "No note from " + (data.their_name || "them") + " yet.", song = data.song?.title || "No songs yet";
  return { foot, count, note, promise, song, from: data.song ? "From " + (data.song.mine ? "you" : data.their_name || "them") : "" };
}
function paintWidget(pen, width, height, data) {
  const tone = widgetTones(data), say = widgetWords(data), layout = data.look.layout, dots = data.look.style === "dots", close = height < 190, edge = close ? 14 : 16, right = width - edge;
  const dotted = (text) => [...text.toUpperCase()].every((letter) => widgetDots[letter]);
  const matrixWidth = (text, step) => text.length * step * 6 - step;
  const matrix = (text, x, middle, step, color) => [...text.toUpperCase()].forEach((letter, at) => {
    for (let column = 0; column < 5; column += 1) for (let row = 0; row < 7; row += 1)
      if (parseInt(widgetDots[letter].slice(column * 2, column * 2 + 2), 16) >> row & 1) pen.dot(x + (at * 6 + column + .5) * step, middle + (row - 3) * step, step * .5, color);
  });
  const fit = (text, size, room, bold) => {
    if (pen.width(text, size, bold) <= room) return text;
    let short = text;
    while (short && pen.width(short + "…", size, bold) > room) short = short.slice(0, -1);
    return short ? short.trimEnd() + "…" : "";
  };
  const lines = (text, size, room) => {
    const made = [""];
    for (const word of text.split(/\s+/)) {
      const longer = made[made.length - 1] ? made[made.length - 1] + " " + word : word;
      if (pen.width(longer, size, true) <= room || !made[made.length - 1]) made[made.length - 1] = longer; else made.push(word);
    }
    return made;
  };
  // Words as large as they can be in their box.
  const passage = (text, x, y, w, h, color, largest) => {
    let size = Math.max(14, Math.min(largest, h / 1.25)), made = lines(text, size, w);
    while (size > 14 && (made.length * size * 1.16 > h || made.some((line) => pen.width(line, size, true) > w))) { size -= 1; made = lines(text, size, w); }
    const most = Math.max(1, Math.floor(h / (size * 1.16))), shown = made.slice(0, most);
    if (made.length > most) shown[most - 1] = fit(shown[most - 1] + " " + made[most], size, w, true).replace(/…?$/, "…");
    const from = y + h / 2 - (shown.length - 1) * size * .58;
    shown.forEach((line, at) => pen.words(fit(line, size, w, true), x, from + at * size * 1.16, size, color, true));
  };
  const corner = (w, h) => dots ? Math.min(20, h / 3) : Math.min(30, h / 3, w / 3);
  // "on" is what the closed eyes are drawn on, if that is not their own tile.
  const face = (x, y, w, h, who, on = tone.asleep[who]) => {
    const lit = Boolean(data[who]);
    if (!dots) {
      const r = Math.min(w * .17, h * .2), cx = x + w / 2, cy = y + h * .46;
      for (const side of [-1, 1]) {
        if (lit) { pen.dot(cx + side * r * .98, cy, r, "#fffaf4"); pen.dot(cx + side * r * .98 + r * (who === "mine" ? -.24 : .24), cy + r * .2, r * .46, "#2a1140"); }
        else pen.box(cx + side * r * 1.05 - r * .78, cy, r * 1.56, r * .34, r * .17, inkOn(on));
      }
      return;
    }
    const step = Math.min(h * .68 / 10, w * .62 / 9), left = x + w / 2 - step * 4.5, up = y + h / 2 - step * 5;
    (lit ? widgetFace : widgetNap).forEach((row, at) => [...row].forEach((dot, column) => { if (dot === "#") pen.dot(left + (column + .5) * step, up + (at + .5) * step, step * .43, lit ? tone[who] : tone.dim(tone[who])); }));
  };
  const slot = (x, y, w, h, who) => {
    const round = corner(w, h);
    pen.box(x, y, w, h, round, dots ? tone.tile : data[who] ? tone.awake[who] : tone.asleep[who]);
    if (data.photos?.[who]) pen.picture(data.photos[who], x, y, w, h, round, false);
    else face(x, y, w, h, who);
  };
  const record = (x, y, r) => {
    if (dots) {
      pen.dot(x, y, r, tone.tile);
      for (const [part, color] of [[.88, tone.dim(tone.on)], [.69, tone.dim(tone.on)], [.5, tone.theirs], [.31, tone.mine], [.1, tone.on]]) {
        const many = Math.max(3, Math.round(part * 27));
        for (let at = 0; at < many; at += 1) pen.dot(x + Math.cos(at / many * Math.PI * 2) * r * part, y + Math.sin(at / many * Math.PI * 2) * r * part, r * .066, color);
      }
      return;
    }
    for (const [part, color] of [[1, "#4a3d59"], [.975, "#17101f"], [.84, "#3a2f47"], [.82, "#17101f"], [.68, "#3a2f47"], [.66, "#17101f"], [.44, tone.awake.theirs], [.24, tone.awake.mine], [.06, "#fffaf4"]]) pen.dot(x, y, r * part, color);
  };
  pen.box(0, 0, width, height, 0, tone.sheet);

  let top = edge, said = say.foot;
  const foot = close ? 38 : 48, narrowSong = layout === "song" && width < 220;
  if (narrowSong) said = ["", say.song];
  // Small widgets give a note or a promise the whole tile.
  const bare = (data.look.foot === "none" || width < 220 && ["note", "promise"].includes(layout)) && layout !== "count" && !narrowSong, bottom = height - (bare ? edge : foot);
  const title = data.look.title, tall = height >= 140, pair = layout === "pair";
  // Two small lights say who has sent today's photo when the big picture doesn't.
  const lights = (x, middle) => { for (const [who, at] of [["theirs", 0], ["mine", 1]]) { pen.dot(x + at * 15, middle, 6, tone.tile); pen.dot(x + at * 15, middle, data[who] ? 4.2 : 2.2, tone[who]); } };
  if (tall && title) {
    const middle = top + (close ? 8 : 11), step = width < 220 ? 1.9 : 2.4, room = right - edge - (pair ? 0 : 34);
    let used;
    if (dots && dotted(title) && matrixWidth(title, step) <= room) { matrix(title, edge, middle, step, tone.ink); used = matrixWidth(title, step); }
    else { const text = fit(title, 19, room, true); pen.words(text, edge, middle, 19, tone.ink, true); used = pen.width(text, 19, true); }
    if (!pair) lights(right - 21, middle);
    else if (right - pen.width(data.date, 14) > edge + used + 10) pen.words(data.date, right - pen.width(data.date, 14), middle, 14, tone.ink);
    top += close ? 27 : 34;
  }
  // Without a name on top, the lights sit at the end of the bottom line.
  const low = !pair && !(tall && title) && !bare, end = low ? right - 38 : right, room = bottom - top, across = right - edge;
  if (low) lights(right - 21, height - foot / 2);

  // A sheet of its own color for words, so a note doesn't look like a promise.
  const sheet = (text, color) => {
    const pad = Math.min(16, room / 6);
    pen.box(edge, top, across, room, corner(across, room), dots ? tone.tile : color);
    passage(text, edge + pad, top + pad * .7, across - pad * 2, room - pad * 1.4, dots ? tone.on : "#2a1140", 32);
  };
  if (layout === "them") slot(edge, top, across, room, "theirs");
  else if (layout === "drawn") {
    const card = hexToward(tone.awake.theirs, "#ffffff", .62);
    pen.box(edge, top, across, room, corner(across, room), dots ? tone.tile : card);
    if (data.drawing) pen.picture(data.drawing, edge, top + 6, across, room - 6, 0, true);
    else { face(edge, top, across / 2, room, "theirs", card); face(edge + across / 2, top, across / 2, room, "mine", card); }
  } else if (layout === "note") sheet(say.note, "#fbe08a");
  else if (layout === "promise") sheet(say.promise, "#b5e3cf");
  else if (layout === "days") {
    // The month so far. Theirs sits high on the left, yours low on the right, and a ring means the day was kept.
    const month = data.month ?? "", [year, now] = data.today.split("-").map(Number), all = new Date(Date.UTC(year, now, 0)).getUTCDate(), pad = 10;
    pen.box(edge, top, across, room, corner(across, room), tone.tile);
    let columns = 7;
    const cell = (many) => Math.min((across - pad * 2) / many, (room - pad * 2) / Math.ceil(all / many));
    for (const many of [8, 11, 16]) if (cell(many) > cell(columns)) columns = many;
    const w = (across - pad * 2) / columns, h = (room - pad * 2) / Math.ceil(all / columns), r = Math.min(w, h) * .4;
    for (let at = 0; at < all; at += 1) {
      const x = edge + pad + (at % columns + .5) * w, y = top + pad + (Math.floor(at / columns) + .5) * h, had = month[at];
      if (!had || had === "n") { pen.dot(x, y, r * (had ? .34 : .2), hexToward(tone.on, tone.slot, had ? .45 : .68)); continue; }
      if (had === "k") { pen.dot(x, y, r * 1.18, tone.on); pen.dot(x, y, r * .98, tone.slot); }
      if (had !== "m") pen.dot(x - r * .27, y - r * .27, r * .6, tone.theirs);
      if (had !== "t") pen.dot(x + r * .27, y + r * .27, r * .6, tone.mine);
    }
  } else if (layout === "song") {
    const r = room / 2;
    if (narrowSong) record(edge + across / 2, top + r, Math.min(r, across / 2));
    else {
      const disc = Math.min(r, across * .24), from = edge + disc * 2 + 16;
      record(edge + disc, top + r, disc);
      passage(say.song, from, top, right - from, room - (say.from ? 24 : 0), tone.ink, 26);
      if (say.from) pen.words(fit(say.from, 15, right - from), from, bottom - 12, 15, tone.soft);
    }
  } else if (layout === "count") {
    const [number, words] = say.count, size = Math.min(room / .84, across / (pen.width(number, 100, true) / 100)), step = Math.min(room / 8, across / (number.length * 6 - 1));
    if (dots) matrix(number, edge, top + room / 2, step, tone.ink); else pen.words(number, edge, top + room / 2, size, tone.ink, true);
    // With room beside the number, the two of you wait there together.
    const from = edge + (dots ? matrixWidth(number, step) : pen.width(number, size, true)) + 18, each = Math.min(room, (right - from - 8) / 2);
    if (each >= 44) {
      slot(right - each * 2 - 8, top + (room - each) / 2, each, each, "mine");
      slot(right - each, top + (room - each) / 2, each, each, "theirs");
    }
    pen.words(fit(words, 17, end - edge, true), edge, height - foot / 2, 17, tone.ink, true);
    return;
  } else {
    const wide = (across - 8) / 2;
    slot(edge, top, wide, room, "mine");
    slot(right - wide, top, wide, room, "theirs");
  }
  if (bare) return;
  const middle = height - foot / 2, [lead, rest] = said;
  let start = edge;
  if (lead && dots) { matrix(lead, start, middle, 1.9, tone.ink); start += matrixWidth(lead, 1.9) + 10; }
  else if (lead) { pen.words(lead, start, middle, 15, tone.ink, true); start += pen.width(lead, 15, true) + 7; }
  // On a narrow widget the countdown stands alone rather than beside two letters of the title.
  if (end - start >= 60) pen.words(fit(rest, 15, end - start), start, middle, 15, lead || data.look.foot === "promise" ? tone.ink : tone.soft);
}

// One button, one job. With room it says its name, otherwise the picture is enough.
function paintButton(pen, width, height, data, kind) {
  const dots = data.look?.style === "dots", my = safeHex(data.my_color, "#f78b64"), their = safeHex(data.their_color, "#8636ce");
  // On glass the button borrows the widget's own ground, and its color moves into the picture.
  const glass = String(data.look?.ground ?? "").includes("-") ? widgetTones(data) : null, own = { photo: my, note: "#fbe08a", song: "#b5e3cf", date: their, ask: "#ffb3cc" }[kind];
  const ink = glass ? glass.ink : dots ? "#f8f4f6" : inkOn(own), ground = glass ? hexToward(own, hexLight(ink) > .5 ? "#14081f" : "#ffffff", .5) : dots ? "#0c0b0d" : own;
  const least = Math.min(width, height), named = least >= 110, s = least * (named ? .44 : .54), x = named ? least * .12 + s / 2 : width / 2, y = named ? least * .13 + s / 2 : height / 2;
  pen.box(0, 0, width, height, 0, glass ? glass.sheet : ground);
  if (named) pen.words(widgetButtons[kind][0], least * .12, height - least * .17, least * .15, ink, true);
  if (dots) {
    const step = s / 9;
    widgetIcons[kind].forEach((row, at) => [...row].forEach((dot, column) => { if (dot === "#") pen.dot(x + (column - 4) * step, y + (at - 4) * step, step * .43, ink); }));
    return;
  }
  const part = (px, py, w, h, round, color) => pen.box(x + px * s, y + py * s, w * s, h * s, round * s, color);
  const heart = (cy, by, color) => {
    for (const side of [-1, 1]) for (let at = 0; at <= 24; at += 1) pen.dot(x + side * .22 * (1 - at / 24) * by * s, y + (cy + by * (-.14 + at / 24 * .5)) * s, by * (.26 - at / 24 * .21) * s, color);
  };
  if (kind === "photo") {
    part(-.5, -.3, 1, .72, .2, ink);
    part(-.19, -.42, .38, .24, .1, ink);
    pen.dot(x, y + .06 * s, .22 * s, ground);
    pen.dot(x, y + .06 * s, .12 * s, ink);
  } else if (kind === "note") {
    part(-.43, -.43, .86, .86, .22, ink);
    for (const [line, long] of [[-.21, .5], [-.03, .5], [.15, .28]]) part(-.25, line, long, .08, .04, ground);
  } else if (kind === "date") {
    part(-.43, -.38, .86, .84, .22, ink);
    for (const side of [-1, 1]) part(side * .2 - .06, -.5, .12, .2, .06, ink);
    part(-.43, -.17, .86, .06, 0, ground);
    heart(.15, .36, ground);
  } else if (kind === "ask") heart(0, 1.05, ink);
  else for (const [by, color] of [[.5, "#17101f"], [.42, "#3a2f47"], [.405, "#17101f"], [.33, "#3a2f47"], [.315, "#17101f"], [.2, their], [.11, my], [.03, "#fffaf4"]]) pen.dot(x, y, by * s, color);
}
function widgetLabel(data) {
  const say = widgetWords(data), state = (who) => data[who] ? "photo is in" : "no photo yet", main = { note: say.note, promise: say.promise, song: say.song }[data.look.layout];
  return "You: " + state("mine") + ". " + (data.their_name || "Them") + ": " + state("theirs") + ". " + (main ? main + " " : "") + (data.look.layout === "count" ? say.count : say.foot).filter(Boolean).join(" ");
}
if (typeof module !== "undefined") module.exports = { paintWidget, paintButton, widgetButtons, widgetWords, widgetTones, widgetLabel };
