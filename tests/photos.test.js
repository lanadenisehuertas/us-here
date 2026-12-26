const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const { readPlace } = require("../site/whereabouts.js");
const { paintWidget, paintButton, widgetButtons, widgetWords, widgetTones } = require("../site/widget-paint.js");

// A tiny photo header with a place in it, in either byte order.
function photo(little, south, west, whole = [14, 121]) {
  const view = new DataView(new ArrayBuffer(200)), base = 16;
  const short = (at, value) => view.setUint16(base + at, value, little), long = (at, value) => view.setUint32(base + at, value, little);
  [0x45, 0x78, 0x69, 0x66].forEach((byte, at) => view.setUint8(10 + at, byte));
  short(0, little ? 0x4949 : 0x4d4d); short(2, 42); long(4, 8);
  short(8, 1); short(10, 0x8825); short(12, 4); long(14, 1); long(18, 26);
  const row = (n, name, kind, many) => { const at = 28 + n * 12; short(at, name); short(at + 2, kind); long(at + 4, many); return at + 8; };
  short(26, 4);
  view.setUint8(base + row(0, 1, 2, 2), south ? 83 : 78);
  long(row(1, 2, 5, 3), 90);
  view.setUint8(base + row(2, 3, 2, 2), west ? 87 : 69);
  long(row(3, 4, 5, 3), 114);
  [[90, whole[0]], [114, whole[1]]].forEach(([at, value]) => [value, 1, whole[0] ? 30 : 0, 1, 0, 1].forEach((number, n) => long(at + n * 4, number)));
  return view.buffer;
}
test("a photo's own place is read in both byte orders and all four corners", () => {
  assert.deepEqual(readPlace(photo(true, false, false)), [14.5, 121.5]);
  assert.deepEqual(readPlace(photo(false, true, true)), [-14.5, -121.5]);
});
test("no place, zeros and broken files are all simply no place", () => {
  assert.equal(readPlace(photo(true, false, false, [0, 0])), null);
  assert.equal(readPlace(new ArrayBuffer(0)), null);
  assert.equal(readPlace(photo(true, false, false).slice(0, 80)), null);
  assert.equal(readPlace(new Uint8Array(500).fill(0x45).buffer), null);
});

const data = (look) => ({ day: "2026-12-22", today: "2026-12-22", month: "kbmtnkbmtnkbmtnkbmtnkb", note: "Your jacket is still at my place and I am keeping it", song: { title: "A song with a long name", mine: false }, mine: true, theirs: false, my_color: "#f78b64", their_color: "#8636ce", their_name: "", next: { title: "A very long evening at the night market", day: "2026-12-26" }, date: "Tue, Dec 22", kept: 3, promise: "", photos: null, drawing: null, look: { layout: "pair", ground: "dark", foot: "date", title: "us, here", ...look } });
const kinds = ["pair", "them", "drawn", "count", "since", "days", "note", "song", "promise"], layouts = [...kinds, ...kinds.flatMap((one) => kinds.filter((other) => other !== one).map((other) => one + "-" + other))];
test("every widget stays inside its edges at every size", () => {
  for (const [width, height] of [[148, 148], [160, 180], [170, 170], [328, 110], [329, 155], [364, 170], [380, 400]])
    for (const layout of layouts) for (const style of ["soft", "dots"]) for (const ground of ["dark", "mine-clear"]) for (const foot of layout.includes("-") ? ["none"] : ["date", "promise", "kept", "none", "since"]) for (const title of ["us, here", "", "ñ & me forever"]) {
      const inside = (x, y, name) => assert.ok(x >= -.5 && y >= -.5 && x <= width + .5 && y <= height + .5, [name, width, height, layout, style, foot, title, x, y].join(" "));
      const wide = (text, size) => [...text].length * size * .6;
      paintWidget({
        width: wide,
        dot(x, y, r) { inside(x - r, y - r, "dot"); inside(x + r, y + r, "dot"); },
        box(x, y, w, h) { assert.ok(w > 0 && h > 0, "empty box"); inside(x, y, "box"); inside(x + w, y + h, "box"); },
        picture(_image, x, y, w, h) { inside(x, y, "picture"); inside(x + w, y + h, "picture"); },
        words(text, x, middle, size) { if (!text) return; inside(x, middle - size * .4, "words"); inside(x + wide(text, size), middle + size * .4, text); }
      }, width, height, data({ layout, style, ground, foot, title }));
    }
});
const { daysTogether, nextMark } = require("../site/since.js");
test("days together and the next month or year", () => {
  assert.equal(daysTogether("2025-08-05", "2026-08-05"), 365);
  assert.equal(daysTogether(null, "2026-08-05"), null);
  assert.deepEqual(nextMark("2025-08-05", "2026-08-05"), { left: 0, yearly: true, words: "1 year" });
  assert.deepEqual(nextMark("2025-08-05", "2026-08-06"), { left: 30, yearly: false, words: "13 months" });
  assert.deepEqual(nextMark("2026-01-31", "2026-02-10"), { left: 18, yearly: false, words: "1 month" });
  assert.deepEqual(nextMark("2024-02-29", "2026-02-28"), { left: 0, yearly: true, words: "2 years" });
  assert.deepEqual(nextMark("2026-12-22", "2026-12-22"), { left: 31, yearly: false, words: "1 month" });
  assert.equal(nextMark("2027-01-01", "2026-12-22"), null);
});
test("every one-tap button draws inside its edges, small and named", () => {
  for (const kind of Object.keys(widgetButtons)) for (const style of ["soft", "dots"]) for (const [width, height] of [[56, 56], [72, 90], [148, 148], [170, 170]]) {
    let drawn = 0;
    const inside = (x, y) => { drawn += 1; assert.ok(x >= -.5 && y >= -.5 && x <= width + .5 && y <= height + .5, [kind, style, width, x, y].join(" ")); };
    paintButton({ dot(x, y, r) { inside(x - r, y - r); inside(x + r, y + r); }, box(x, y, w, h) { inside(x, y); inside(x + w, y + h); }, words(text, x, middle, size) { inside(x, middle - size / 2); inside(x + text.length * size * .6, middle + size / 2); } }, width, height, data({ style }), kind);
    assert.ok(drawn > 5);
  }
});
test("see-through widgets stay readable on any wallpaper", () => {
  const parts = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)), over = (top, under) => { const thick = top.length > 7 ? parseInt(top.slice(7), 16) / 255 : 1; return parts(top).map((part, at) => part * thick + under[at] * (1 - thick)); };
  const light = (color) => color.reduce((sum, raw, at) => sum + [.2126, .7152, .0722][at] * (raw / 255 <= .04045 ? raw / 255 / 12.92 : ((raw / 255 + .055) / 1.055) ** 2.4), 0);
  const gap = (a, b) => (Math.max(light(a), light(b)) + .05) / (Math.min(light(a), light(b)) + .05);
  for (const color of ["#f78b64", "#8636ce", "#ff6fa5", "#f2c230", "#3f7fd6", "#2a9d8f", "#111111", "#ffffff"]) for (const ground of ["dark", "paper", "theirs", "mine"]) for (const how of ["glass", "clear"]) {
    const tone = widgetTones({ ...data({ ground: ground + "-" + how }), my_color: color, their_color: color });
    for (const wall of [[255, 255, 255], [0, 0, 0], [120, 160, 210], [240, 120, 60]]) {
      const bottom = over(tone.sheet, wall), sheet = over(tone.pill || tone.sheet, wall), tile = over(tone.tile, bottom), name = [color, ground, how, wall].join(" ");
      assert.ok(gap(parts(tone.ink), sheet) >= 4.5, name + " words " + gap(parts(tone.ink), sheet));
      assert.ok(gap(parts(tone.on), tile) >= 4.5, name + " tile " + gap(parts(tone.on), tile));
      assert.ok(Math.min(gap(parts(tone.mine), tile), gap(parts(tone.theirs), tile)) >= 2.9, name + " dots");
    }
    // A note or a promise stands on a person's color, and a face on a thinner one.
    for (const wall of [[255, 255, 255], [0, 0, 0]]) { const [fill, words] = tone.under(color); assert.ok(gap(parts(words), over(fill, over(tone.sheet, wall))) >= 4.5, [color, ground, how, wall, "sheet"].join(" ")); }
    const thick = (hex) => parseInt(hex.slice(7), 16) / 255;
    assert.ok(how === "clear" ? thick(tone.sheet) === 0 && thick(tone.pill) < .95 : thick(tone.sheet) < .95 && !tone.pill, "lets something through");
    assert.ok(thick(tone.thin(color)) <= .8);
  }
});
test("the iPhone script makes every widget, with and without a connection", async () => {
  // A stand-in for Scriptable: it answers any call and remembers the links and words it was given.
  const run = async (family, wanted, saved, reply, at) => {
    const seen = { urls: [], words: [], images: 0, asked: [] }, held = new Map(Object.entries(saved ?? {}));
    const thing = () => new Proxy(function () {}, {
      get: (_, key) => key === Symbol.toPrimitive ? () => 0 : key === "then" ? undefined : key === "addRefreshButton" ? () => { seen.button = true; } : key === "addText" ? (text) => (seen.words.push(text), thing()) : key === "drawTextInRect" ? (text) => { seen.words.push(text); } : key === "getImage" ? () => (seen.images += 1, thing()) : thing(),
      set: (_, key, value) => { if (key === "url") seen.urls.push(value); if (key === "refreshAfterDate") seen.next = value; return true; }, apply: () => thing(), construct: () => thing()
    });
    const context = vm.createContext({
      ...(at ? { Date: class extends Date { constructor(...given) { super(...(given.length ? given : [at])); } static now() { return at; } } } : {}),
      console, JSON, Intl, Promise, config: { runsInApp: false, runsInWidget: !/^accessory/.test(family), runsInAccessoryWidget: /^accessory/.test(family), widgetFamily: family }, args: { widgetParameter: wanted },
      Keychain: { contains: (key) => held.has(key), get: (key) => held.get(key), set: (key, value) => held.set(key, value), remove: (key) => held.delete(key) },
      // A project from before widget-6.sql answers 404 for the snapshot of all of them, and one from before widget-5.sql for the one with more in it too.
      Request: class { constructor(url) { this.url = url; this.response = { statusCode: !reply ? 500 : reply.older?.test(url) ? 404 : 200 }; } async loadString() { seen.asked.push(this.url.replace("https://db.test", "") + " " + (this.body ?? "")); if (!reply) throw new Error("offline"); return JSON.stringify(reply); } async loadImage() { return thing(); } },
      Script: { setWidget() { seen.set = true; }, complete() {} },
      ...Object.fromEntries(["ListWidget", "DrawContext", "Size", "Rect", "Point", "Path", "Color", "Font", "Image", "Data", "SFSymbol", "Device", "DateFormatter", "Alert", "LinearGradient", "Safari", "Pasteboard", "URLScheme"].map((name) => [name, thing()]))
    });
    const read = (name) => fs.readFileSync("site/" + name, "utf8");
    const script = read("iphone-widget.js").replace("__SITE__", "https://app.test/").replace("__URL__", "https://db.test").replace("__KEY__", "key").replace("__ZONE__", "Asia/Manila");
    await vm.runInContext("(async () => {" + read("widget-paint.js") + "\n" + script + "\n})()", context);
    assert.ok(seen.set, family + " " + wanted);
    return seen;
  };
  const session = { "us-here-session": JSON.stringify({ access: "a", refresh: "b", until: Date.now() + 9e6 }) }, today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
  const reply = { day: today, mine: null, theirs: null, my_color: "#f78b64", their_color: "#8636ce", their_name: "Kai", next: null, kept: 4, look: { layout: "note", ground: "dark", foot: "date", title: "us, here", style: "soft" }, note: "Hello you" };
  for (const family of ["small", "medium", "large", "accessoryCircular", "accessoryRectangular", "accessoryInline"]) for (const word of ["", "photo", "Note ", "song", "date", "ask", "buttons", "nonsense"]) {
    await run(family, word, session, reply);
    await run(family, word, session, null);
    await run(family, word, {}, null);
  }
  assert.deepEqual((await run("medium", "buttons", session, reply)).urls, ["shoot", "note", "song", "plan", "asks"].map((name) => "https://app.test/#open=" + name));
  assert.deepEqual((await run("small", "Note", {}, null)).urls, ["https://app.test/#open=note"]);
  assert.ok((await run("medium", "", session, reply)).words.includes("Hello you"));
  // When it asks for the next refresh: soon while a photo is missing, later once both are in, and right after midnight. Never "whenever", not even offline.
  const until = { "us-here-session": JSON.stringify({ access: "a", refresh: "b", until: 9e15 }) }, clock = (time) => Date.parse("2027-01-04T" + time + ":00+08:00");
  const wait = async (time, answer, kept = until, family = "medium") => ((await run(family, "", kept, answer, clock(time))).next - clock(time)) / 60000;
  const both = { ...reply, mine: "m", theirs: "t" };
  assert.deepEqual([await wait("14:00", reply), await wait("14:00", both), await wait("03:00", reply), await wait("23:52", both), await wait("14:00", reply, until, "accessoryRectangular")], [15, 30, 60, 9, 15]);
  assert.deepEqual([await wait("14:00", null), await wait("14:00", null, {}), await wait("23:59", null)], [10, 10, 2]);
  // The refresh button is only there for whoever added it.
  assert.ok((await run("medium", "", { ...session, "us-here-button": "yes" }, reply)).button);
  assert.ok(!(await run("medium", "", session, reply)).button);
  // See-through, with and without the blurry wallpaper, wherever it sits.
  const wall = { "us-here-wall": JSON.stringify({ colors: "6fa8f5".repeat(24 * 52), picture: "AAAA" }) }, clear = { ...reply, look: { ...reply.look, layout: "pair", ground: "mine-clear" } };
  for (const family of ["small", "medium", "large"]) for (const word of ["top", "bottom right", "photo middle", "buttons bottom"]) {
    await run(family, word, { ...session, ...wall }, clear);
    await run(family, word, session, clear);
  }
  // Without the wallpaper it stays solid and says what to do.
  assert.ok((await run("medium", "", session, clear)).words.includes("Tap to add your wallpaper"));
  assert.ok(!(await run("medium", "", { ...session, ...wall }, clear)).words.includes("Tap to add your wallpaper"));
  assert.deepEqual((await run("small", "bottom right note", session, clear)).urls, ["https://app.test/#open=note"]);
  // What the script's own menu keeps for each size, and a word on one widget that wins over it.
  const sizes = { ...session, "us-here-sizes": JSON.stringify({ small: "song bottom right", medium: "buttons" }) };
  assert.deepEqual((await run("small", "", sizes, reply)).urls, ["https://app.test/#open=song"]);
  assert.deepEqual((await run("small", "ask", sizes, reply)).urls, ["https://app.test/#open=asks"]);
  assert.equal((await run("medium", "", sizes, reply)).urls.length, 5);
  assert.ok((await run("large", "", sizes, reply)).words.includes("Hello you"));
  // Several widgets of one size: a word on each one picks what it shows, and the project sends what that needs.
  const plain = { ...reply, look: { ...reply.look, layout: "pair" } }, asked = (seen) => seen.asked.filter((line) => line.startsWith("/rest/"));
  for (const [word, also] of [["month", "days"], ["Letter", "note"], ["countdown", "count"], ["together", "since"], ["record", "song"], ["promise", "promise"], ["them", "them"], ["both", "pair"]]) {
    for (const family of ["small", "medium", "large"]) assert.deepEqual(asked(await run(family, word, session, plain)), ['/rest/v1/rpc/widget_snapshot_all {"p_also":"' + also + '"}'], word);
  }
  assert.ok((await run("medium", "letter", session, plain)).words.includes("Hello you"));
  assert.ok(!(await run("medium", "", session, plain)).words.includes("Hello you"));
  assert.deepEqual(asked(await run("small", "", { ...session, "us-here-sizes": JSON.stringify({ small: "month" }) }, plain)), ['/rest/v1/rpc/widget_snapshot_all {"p_also":"days"}']);
  // "their photo" is the photo of them, not the photo button.
  assert.deepEqual((await run("small", "them photo", session, plain)).urls, ["https://app.test/"]);
  // Without widget-5.sql it shows what the app picked, never an empty note.
  const older = await run("medium", "letter", session, { ...plain, older: /_(with|all)$/ });
  assert.deepEqual(asked(older), ['/rest/v1/rpc/widget_snapshot_all {"p_also":"note"}', '/rest/v1/rpc/widget_snapshot_with {"p_also":"note"}', "/rest/v1/rpc/widget_snapshot {}"]);
  assert.ok(!older.words.some((words) => /No note/.test(words)));
  // Between the two, it still asks for the one thing.
  assert.ok((await run("medium", "letter", session, { ...plain, older: /_all$/ })).words.includes("Hello you"));
  // Several widgets with looks of their own: the number says which one. A number that isn't there, or no longer, is the first one.
  const several = { ...plain, looks: { 2: { layout: "note", ground: "paper", foot: "none", title: "two", style: "soft" }, 3: { layout: "song-note", ground: "mine", foot: "none", title: "three", style: "soft" } }, song: { title: "A tune", mine: false } };
  for (const family of ["small", "medium", "large"]) {
    assert.ok((await run(family, "2", session, several)).words.join(" ").includes("Hello you"), family);
    assert.ok(!(await run(family, "", session, several)).words.join(" ").includes("Hello you"), family);
    assert.ok(!(await run(family, "5", session, several)).words.join(" ").includes("Hello you"), family);
  }
  assert.ok((await run("large", "2 bottom", session, several)).words.includes("two"));
  assert.ok((await run("medium", "", { ...session, "us-here-sizes": JSON.stringify({ medium: "3 top" }) }, several)).words.includes("three"));
  // It knows its number without a connection too, from what was kept, and on a project that has only one.
  assert.ok((await run("medium", "2", { ...session, "us-here-last": JSON.stringify(several) }, null)).words.includes("two"));
  await run("medium", "2", session, { ...plain, older: /_(with|all)$/ });
  // Offline it still draws, from what it kept.
  await run("medium", "month", session, null);
});
test("the second store takes originals, and the first one steps in", async () => {
  const context = vm.createContext({ console: { warn() {} }, fetch: async () => ({ ok: context.up, blob: async () => "photo" }) });
  vm.runInContext(fs.readFileSync("site/far.js", "utf8"), context);
  const near = [], asked = [], id = "00000000-0000-4000-8000-00000000000a";
  const bucket = { upload: async (path) => { near.push(path); return { error: null }; }, download: async (path) => ({ data: path }) };
  const client = { functions: { invoke: async (_name, { body }) => { asked.push(body); return { data: { url: "https://store.test/x" } }; } } };
  const store = context.createFarStore(client, bucket, { on: true });
  context.up = true;
  assert.equal(await store.keep(id, id, id, { size: 5 }, "image/jpeg"), id + "/far/" + id + "/" + id + "-original");
  assert.deepEqual([near.length, asked.length], [0, 2]);
  assert.equal((await store.download(id + "/far/" + id + "/" + id + "-original")).data, "photo");
  assert.equal((await store.download("near")).data, "near");
  context.up = false;
  assert.equal(await store.keep(id, id, id, { size: 5 }, "image/jpeg"), id + "/" + id + "/" + id + "-original");
  assert.ok((await store.download(id + "/far/x")).error);
  await context.createFarStore(client, bucket, { on: false }).keep(id, id, id, { size: 5 }, "image/jpeg");
  assert.equal(near.length, 2);
});
