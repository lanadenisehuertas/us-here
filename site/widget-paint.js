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
// How solid a ground has to stay so the words on it are easy to read, on the whitest wallpaper and on the blackest one.
function widgetVeil(ground, ink) {
  let amount = .5;
  while (amount < .94 && Math.min(hexGap(ink, hexToward("#ffffff", ground, amount)), hexGap(ink, hexToward("#000000", ground, amount))) < 4.6) amount += .02;
  return amount;
}

function widgetTones(data) {
  const my = safeHex(data.my_color, "#f78b64"), their = safeHex(data.their_color, "#8636ce");
  // "dark-glass" is the dark ground, as see-through as the words on it allow. "dark-clear" has no ground at all, and each word brings its own.
  const [chosen, how] = String(data.look.ground ?? "dark").split("-"), full = { dark: "#0c0b0d", paper: "#f1e6fa", theirs: their, mine: my }[chosen] ?? "#0c0b0d";
  const dark = !["paper", "theirs", "mine"].includes(chosen), ink = dark ? "#f8f4f6" : inkOn(full);
  // A color in the middle would have to stay almost solid to be read on. Moved a step toward its own light or dark end, it can let more through.
  const ground = !how || dark || chosen === "paper" ? full : hexToward(full, ink === "#ffffff" ? "#14081f" : "#ffffff", .42), veil = widgetVeil(ground, ink), free = how === "clear", film = free ? .62 : .8;
  const solid = dark ? how ? "#0c0b0d" : "#2f2a33" : chosen === "paper" || how && ink !== "#ffffff" ? "#ffffff" : hexToward(ground, "#14081f", .74), thick = free ? .78 : dark ? .46 : .62, hardest = hexLight(solid) > .5 ? "#000000" : "#ffffff";
  // Behind glass a tile is never one color, so everything on it is matched to the hardest wallpaper there could be.
  const slot = how ? hexToward(free ? hardest : hexToward(hardest, ground, veil), solid, thick) : solid;
  // A person's own color, moved until its dots can be read on the tile.
  const clear = (color) => {
    for (let step = 0; step < 24 && hexGap(color, slot) < (hexLight(slot) > .5 ? 3 : 4.5); step += 1) color = hexToward(color, hexLight(slot) > .5 ? "#000000" : "#ffffff", .1);
    return color;
  };
  // In the soft style a tile is the person: their full color once the photo is in, a sleepy shade of it before.
  const awake = (color) => hexGap(color, ground) < 1.3 ? hexLight(ground) > .5 ? hexToward(color, "#2a1140", .2) : hexToward(color, "#ffffff", .32) : color;
  return {
    ground, slot, ink, sheet: how ? hexGlass(ground, free ? 0 : veil) : ground, pill: free ? hexGlass(ground, veil) : "", tile: how ? hexGlass(solid, thick) : slot, on: inkOn(slot), soft: how ? ink : hexToward(ink, ground, .18), mine: clear(my), theirs: clear(their), dim: (color) => hexToward(color, slot, .42),
    // A face can be read through more than words can. Under words a color moves toward its own light or dark end instead of turning solid.
    thin: (color) => how ? hexGlass(color, film) : color,
    under(color) {
      const words = inkOn(color), moved = hexToward(color, words === "#ffffff" ? "#14081f" : "#ffffff", free ? .42 : .24);
      return how ? [hexGlass(moved, Math.max(film, widgetVeil(moved, words))), words] : [color, words];
    },
    awake: { mine: awake(my), theirs: awake(their) }, asleep: { mine: hexToward(my, slot, .62), theirs: hexToward(their, slot, .62) }
  };
}
// What a widget shows: one thing, or two of them like "them-note". A word this copy doesn't know turns into the two photos.
const widgetKinds = ["pair", "them", "drawn", "count", "since", "days", "note", "song", "promise"];
const widgetShows = (data) => { const asked = String(data.look.layout).split("-"); return asked.length < 3 && asked.every((kind) => widgetKinds.includes(kind)) ? asked : ["pair"]; };
function widgetWords(data) {
  const away = data.next ? Math.round((Date.parse(data.next.day) - Date.parse(data.today)) / 864e5) : -1, next = away >= 0 ? data.next : null;
  const when = !next ? "" : away === 0 ? "Today" : away === 1 ? "Tomorrow" : "In " + away + " days";
  const kept = data.kept ?? 0, days = kept === 1 ? "day kept" : "days kept", promise = data.promise || "No promises open";
  // A promise is never said twice on one widget.
  const long = data.since ? Math.max(0, Math.round((Date.parse(data.today) - Date.parse(data.since)) / 864e5)) : -1;
  const together = long < 0 ? ["", "Add your start date in Us"] : [String(long), long === 1 ? "day together" : "days together"];
  const line = data.look.foot === "promise" && widgetShows(data).includes("promise") ? "date" : data.look.foot;
  const foot = line === "none" ? ["", ""] : line === "since" ? together : line === "promise" ? ["", promise] : line === "kept" ? [String(kept), days] : [when, next ? next.title : "No date planned yet"];
  // The big number counts the days together if that is the bottom line. Otherwise it counts down to the next date, and with none planned what's already kept.
  const count = line === "since" && long >= 0 ? together : next ? [away === 0 ? "Today" : String(away), away === 0 ? next.title : (away === 1 ? "day to " : "days to ") + next.title] : [String(kept), days];
  const note = data.note || "No note from " + (data.their_name || "them") + " yet.", song = data.song?.title || "No songs yet";
  return { foot: data.hint ? ["", data.hint] : foot, count: data.hint ? [count[0], data.hint] : count, together: long < 0 ? ["?", "Set it in Us"] : together, note, promise, song, from: data.song ? "From " + (data.song.mine ? "you" : data.their_name || "them") : "" };
}
function paintWidget(pen, width, height, data) {
  const tone = widgetTones(data), say = widgetWords(data), [first, second] = widgetShows(data), layout = second ? "" : first, dots = data.look.style === "dots", close = height < 190, edge = close ? 14 : 16, right = width - edge;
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
    pen.box(x, y, w, h, round, dots ? tone.tile : tone.thin(data[who] ? tone.awake[who] : tone.asleep[who]));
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
  // Without a ground, a line of words sits on a small one of its own.
  const inset = tone.pill ? 10 : 0, back = (x, middle, w, size) => { if (tone.pill) pen.box(x, middle - size * .82, w + inset * 2, size * 1.64, size * .82, tone.pill); };

  // Two things need the room, so they leave out the bottom line, and a small widget its name as well.
  const slim = second && width < 220;
  let top = edge, said = say.foot;
  const foot = close ? 38 : 48, narrowSong = layout === "song" && width < 220;
  if (narrowSong) said = ["", say.song];
  // Small widgets give a note or a promise the whole tile.
  const bare = second ? !data.hint : (data.look.foot === "none" && !data.hint || width < 220 && ["note", "promise"].includes(layout)) && !["count", "since"].includes(layout) && !narrowSong, bottom = height - (bare ? edge : foot);
  const title = slim ? "" : data.look.title, tall = height >= 140, pair = first === "pair" || second === "pair";
  // Two small lights say who has sent today's photo when the big picture doesn't.
  const lights = (x, middle) => { for (const [who, at] of [["theirs", 0], ["mine", 1]]) { pen.dot(x + at * 15, middle, 6, tone.tile); pen.dot(x + at * 15, middle, data[who] ? 4.2 : 2.2, tone[who]); } };
  if (tall && title) {
    const middle = top + (close ? 8 : 11), step = width < 220 ? 1.9 : 2.4, room = right - edge - (pair ? 0 : 34) - inset * 2;
    let used;
    if (dots && dotted(title) && matrixWidth(title, step) <= room) { used = matrixWidth(title, step); back(edge, middle, used, 19); matrix(title, edge + inset, middle, step, tone.ink); }
    else { const text = fit(title, 19, room, true); used = pen.width(text, 19, true); back(edge, middle, used, 19); pen.words(text, edge + inset, middle, 19, tone.ink, true); }
    const date = pen.width(data.date, 14), from = right - inset - date;
    if (!pair) lights(right - 21, middle);
    else if (from - inset > edge + used + inset * 2 + 10) { back(from - inset, middle, date, 14); pen.words(data.date, from, middle, 14, tone.ink); }
    top += close ? 27 : 34;
  }
  // Without a name on top, the lights sit at the end of the bottom line.
  const low = !pair && !(tall && title) && !bare, end = low ? right - 38 : right, room = bottom - top, across = right - edge;
  if (low) lights(right - 21, height - foot / 2);

  // Words stand on a sheet in someone's color: a note on theirs, because it is from them, and a promise on yours.
  const sheet = (text, color, x, y, w, h) => {
    const pad = Math.min(16, h / 6), [fill, words] = tone.under(color);
    pen.box(x, y, w, h, corner(w, h), dots ? tone.tile : fill);
    passage(text, x + pad, y + pad * .7, w - pad * 2, h - pad * 1.4, dots ? tone.on : words, 32);
  };
  // The month so far. Theirs sits high on the left, yours low on the right, and a ring means the day was kept.
  const calendar = (edge, top, across, room) => {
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
  };
  // One thing in one box. Two of these make a widget of two things.
  const panel = (kind, x, y, w, h) => {
    if (kind === "them") slot(x, y, w, h, "theirs");
    else if (kind === "pair") {
      const beside = w >= h * .9, pw = beside ? (w - 8) / 2 : w, ph = beside ? h : (h - 8) / 2;
      slot(x, y, pw, ph, "mine");
      slot(x + w - pw, y + h - ph, pw, ph, "theirs");
    } else if (kind === "drawn") {
      const card = hexToward(tone.awake.theirs, "#ffffff", .62);
      pen.box(x, y, w, h, corner(w, h), dots ? tone.tile : tone.thin(card));
      if (data.drawing) pen.picture(data.drawing, x, y + 6, w, h - 6, 0, true);
      else { face(x, y, w / 2, h, "theirs", card); face(x + w / 2, y, w / 2, h, "mine", card); }
    } else if (kind === "note") sheet(say.note, tone.awake.theirs, x, y, w, h);
    else if (kind === "promise") sheet(say.promise, tone.awake.mine, x, y, w, h);
    else if (kind === "days") calendar(x, y, w, h);
    else {
      // A number or a song is about both of you, so it stands on a plain tile.
      const pad = Math.min(12, h / 7);
      pen.box(x, y, w, h, corner(w, h), tone.tile);
      if (kind === "song") {
        const low = w > h * 1.7, r = low ? h / 2 - pad * .8 : Math.min(w / 2 - pad, (h - pad * 1.7 - 20) / 2), from = x + pad + r * 2 + 8;
        record(low ? x + pad * .8 + r : x + w / 2, low ? y + h / 2 : y + pad * .8 + r, r);
        if (low) return passage(say.song, from, y + pad * .6, x + w - pad - from, h - pad * 1.2, tone.on, 22);
        const line = fit(say.song, 14, w - pad * 2, true);
        return pen.words(line, x + (w - pen.width(line, 14, true)) / 2, y + h - pad * .7 - 10, 14, tone.on, true);
      }
      const [number, words] = kind === "since" ? say.together : say.count, free = w - pad * 2, high = h - pad * 1.6 - 18, size = Math.min(high / .8, free / (pen.width(number, 100, true) / 100)), step = Math.min(high / 8, free / (number.length * 6 - 1));
      if (dots) matrix(number, x + pad, y + pad * .8 + high / 2, step, tone.on); else pen.words(number, x + pad, y + pad * .8 + high / 2, size, tone.on, true);
      pen.words(fit(words, 14, free, true), x + pad, y + h - pad * .8 - 8, 14, tone.on, true);
    }
  };
  if (second) {
    const beside = across > room * 1.3, w = beside ? (across - 8) / 2 : across, h = beside ? room : (room - 8) / 2;
    panel(first, edge, top, w, h);
    panel(second, right - w, bottom - h, w, h);
  } else if (!["song", "count", "since"].includes(layout)) panel(first, edge, top, across, room);
  else if (layout === "song") {
    const r = room / 2;
    if (narrowSong) record(edge + across / 2, top + r, Math.min(r, across / 2));
    else {
      const disc = Math.min(r, across * .24), from = edge + disc * 2 + 16, pad = inset * .6;
      record(edge + disc, top + r, disc);
      if (tone.pill) pen.box(from - inset, top, right - from + inset, room, corner(right - from, room), tone.pill);
      passage(say.song, from, top + pad, right - from - inset, room - pad * 2 - (say.from ? 24 : 0), tone.ink, 26);
      if (say.from) pen.words(fit(say.from, 15, right - from - inset), from, bottom - pad - 12, 15, tone.soft);
    }
  } else {
    const [number, words] = layout === "since" ? say.together : say.count, free = across - inset * 2, size = Math.min(room / .84, free / (pen.width(number, 100, true) / 100)), step = Math.min(room / 8, free / (number.length * 6 - 1)), used = (dots ? matrixWidth(number, step) : pen.width(number, size, true)) + inset * 2;
    if (tone.pill) pen.box(edge, top, used, room, corner(used, room), tone.pill);
    if (dots) matrix(number, edge + inset, top + room / 2, step, tone.ink); else pen.words(number, edge + inset, top + room / 2, size, tone.ink, true);
    // With room beside the number, the two of you wait there together.
    const from = edge + used + 18 - inset, each = Math.min(room, (right - from - 8) / 2);
    if (each >= 44) {
      slot(right - each * 2 - 8, top + (room - each) / 2, each, each, "mine");
      slot(right - each, top + (room - each) / 2, each, each, "theirs");
    }
    const line = fit(words, 17, end - edge - inset * 2, true);
    back(edge, height - foot / 2, pen.width(line, 17, true), 17);
    pen.words(line, edge + inset, height - foot / 2, 17, tone.ink, true);
    return;
  }
  if (bare) return;
  const middle = height - foot / 2, [lead, rest] = said, ahead = lead ? dots ? matrixWidth(lead, 1.9) : pen.width(lead, 15, true) : 0, after = edge + inset + (lead ? ahead + (dots ? 10 : 7) : 0);
  // On a narrow widget the countdown stands alone rather than beside two letters of the title.
  let line = end - inset - after >= 60 ? fit(rest, 15, end - inset - after) : "";
  if (line && line !== rest && lead && rest === say.together[1]) line = rest.split(" ")[0];
  const long = line ? after - edge - inset + pen.width(line, 15) : ahead;
  if (long) back(edge, middle, long, 15);
  if (lead && dots) matrix(lead, edge + inset, middle, 1.9, tone.ink); else if (lead) pen.words(lead, edge + inset, middle, 15, tone.ink, true);
  if (line) pen.words(line, after, middle, 15, lead || data.look.foot === "promise" ? tone.ink : tone.soft);
}

// One button, one job. With room it says its name, otherwise the picture is enough.
function paintButton(pen, width, height, data, kind) {
  const dots = data.look?.style === "dots", my = safeHex(data.my_color, "#f78b64"), their = safeHex(data.their_color, "#8636ce");
  // On glass the button borrows the widget's own ground, and its color moves into the picture.
  const glass = String(data.look?.ground ?? "").includes("-") ? widgetTones(data) : null, own = my;
  const ink = glass ? glass.ink : dots ? "#f8f4f6" : inkOn(own), ground = glass ? hexToward(own, hexLight(ink) > .5 ? "#14081f" : "#ffffff", .5) : dots ? "#0c0b0d" : own;
  const least = Math.min(width, height), named = least >= 110, s = least * (named ? .44 : .54), x = named ? least * .12 + s / 2 : width / 2, y = named ? least * .13 + s / 2 : height / 2;
  pen.box(0, 0, width, height, 0, glass ? glass.pill || glass.sheet : ground);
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
  const say = widgetWords(data), state = (who) => data[who] ? "photo is in" : "no photo yet", shown = widgetShows(data), told = { note: say.note, promise: say.promise, song: say.song, count: say.count.join(" "), since: say.together.join(" ") }, main = shown.map((kind) => told[kind]).filter(Boolean).join(" ");
  return "You: " + state("mine") + ". " + (data.their_name || "Them") + ": " + state("theirs") + ". " + main + (shown[1] || ["count", "since"].includes(shown[0]) ? "" : " " + say.foot.filter(Boolean).join(" "));
}
if (typeof module !== "undefined") module.exports = { paintWidget, paintButton, widgetButtons, widgetWords, widgetTones, widgetLabel, widgetShows };
