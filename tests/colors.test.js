// The couple picks two colors and everything else follows: sky, ground, buttons, words. Whatever they pick, it has to stay readable.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", "site", file), "utf8");
const avatar = read("avatar.js"), at = avatar.indexOf("function mixColor");
globalThis.document ??= { documentElement: { dataset: { theme: "paper" } }, querySelectorAll: () => [] };
const { scenery, sceneryRules, tones, pairColors, readable, onColor, contrast, shades, hours } = new Function(avatar.slice(at, avatar.indexOf("\n}", at) + 2) + "\n" + read("art.js") +
  "\nreturn { scenery, sceneryRules, tones, pairColors, readable, onColor, contrast, shades, hours };")();

// The hard ones, each with each, and many more from a fixed shuffle so a failure can be repeated.
const hard = ["#000000", "#ffffff", "#ffff00", "#00ff00", "#0000ff", "#ff0000", "#00ffff", "#ff00ff", "#808080", "#8636ce", "#f78b64", "#fbcb55", "#ffd6e8", "#111133"];
const pairs = hard.flatMap((a) => hard.map((b) => [a, b]));
let seed = 7;
const next = () => "#" + ((seed = seed * 48271 % 2147483647) % 0xffffff).toString(16).padStart(6, "0");
for (let n = 0; n < 700; n += 1) pairs.push([next(), next()]);
const apart = (a, b) => Math.hypot(...[1, 3, 5].map((n) => parseInt(a.slice(n, n + 2), 16) - parseInt(b.slice(n, n + 2), 16)));

test("words can be read on both people in both styles, and nobody disappears", () => {
  for (const [a, b] of pairs) for (const dark of [false, true]) {
    const drawn = pairColors({ chosen: a, id: "1" }, { chosen: b, id: "2" }, dark), them = readable(drawn.them), me = readable(drawn.me), who = [a, b, dark].join(" ");
    for (const color of [them, me]) {
      assert.ok(contrast(color, onColor(color)) >= 4.5, "words on a person: " + who);
      assert.ok(contrast(color, dark ? "#1e1b20" : "#ffffff") >= (dark ? 3 : 1.3), "a person on a card: " + who);
      if (dark) assert.ok(contrast(shades(color).dusk, "#ffffff") >= 4.5, "white on the dots ground: " + who);
    }
    assert.ok(apart(them, me) >= 50, "two people look the same: " + who);
  }
});
test("the scenery of every pair keeps its words readable at every hour", () => {
  for (const [a, b] of pairs) {
    const drawn = pairColors({ chosen: a, id: "1" }, { chosen: b, id: "2" }, false), them = readable(drawn.them), me = readable(drawn.me);
    for (const hour in hours) {
      const place = scenery(them, me, hour), who = [a, b, hour].join(" ");
      for (const ground of ["page", "sky", "low", "land"]) for (const words of ["ink", "muted"]) assert.ok(contrast(place[ground], place[words]) >= 4.5, words + " on " + ground + ": " + who);
      assert.ok(contrast("#ffffff", place.muted) >= 4.5 && contrast(place.field, place.muted) >= 4.5, "quiet words on a card: " + who);
    }
  }
});
test("a tray and its buttons can be read in anyone's color", () => {
  for (const color of new Set(pairs.flat().map((color) => readable(color)))) {
    const { sheet, key, tile } = tones(color);
    // Fallbacks in styles.css, the darkest quiet word an hour gives, and the red of a button that deletes.
    for (const words of ["#2a1140", "#534367", "#b3261e"]) for (const [name, ground] of [["sheet", sheet], ["key", key]]) assert.ok(contrast(ground, words) >= 4.5, words + " on " + name + " of " + color);
    assert.ok(contrast(tile, "#2a1140") >= 4.5, "words on the tile of " + color);
    assert.ok(apart(sheet, key) >= 12, "a button disappears on the tray of " + color);
  }
});
test("the same place with the lights out: words read, and the ground still belongs to the pair", () => {
  const luma = (hex) => contrast(hex, "#000000");
  for (const [a, b] of pairs) {
    const drawn = pairColors({ chosen: a, id: "1" }, { chosen: b, id: "2" }, true), them = drawn.them, me = drawn.me;
    for (const hour in hours) {
      const place = scenery(them, me, hour, true), who = [a, b, hour].join(" ");
      assert.deepEqual(Object.keys(scenery(them, me, hour)).filter((name) => !(name in place)), [], "a color the dark forgot");
      for (const ground of ["page", "sky", "low", "land", "deep", "card", "field", "bar", "key", "wall"]) for (const words of ["ink", "muted"]) assert.ok(contrast(place[ground], place[words]) >= 4.5, words + " on " + ground + ": " + who);
      assert.ok(contrast(place.card, "#ff9a8f") >= 4.5 && contrast(place.ink, "#0c0b0d") >= 4.5, "red words and the chosen tab: " + who);
      assert.ok(luma(place.land) < 2 && luma(place.sky) < 2, "not dark: " + who);
      assert.ok(contrast(place.far, place.sky) >= 1.25 && contrast(place.field, place.land) >= 1.08, "ridges or buttons disappear: " + who);
    }
  }
});
test("a dark tray and its buttons can be read in anyone's color", () => {
  for (const color of new Set(pairs.flat().map((color) => readable(color)))) {
    const { sheet, key, tile } = tones(color, true);
    for (const words of ["#f8f4f6", "#c6bfc8", "#ff9a8f"]) for (const [name, ground] of [["sheet", sheet], ["key", key]]) assert.ok(contrast(ground, words) >= 4.5, words + " on " + name + " of " + color);
    assert.equal(tile, tones(color).tile);
    assert.ok(apart(sheet, key) >= 12, "a button disappears on the tray of " + color);
  }
});
test("Dots by day has words that read on every ground it names", () => {
  const css = read("styles.css"), rule = css.match(/\[data-dots\]:not\(\[data-dark\]\)\{([^}]*)\}/)[1] + ";", own = (name) => rule.match(new RegExp("--" + name + ":(#[0-9a-f]{3,6});"))[1].replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3");
  for (const ground of ["page", "sky", "low", "land", "card", "field"]) for (const words of ["ink", "muted"]) assert.ok(contrast(own(ground), own(words)) >= 4.5, words + " on " + ground);
});
test("the tabs can be read on the see-through bar, whatever scrolls under it", () => {
  const css = read("styles.css"), veils = [...css.matchAll(/--veil:(#[0-9a-f]{6})([0-9a-f]{2})/g)];
  assert.ok(veils.length >= 3);
  // In the dark the bar is a see-through card, and the card has the pair's color.
  const thin = [...css.matchAll(/--veil:color-mix\(in srgb,var\(--card\) (\d+)%,#0000\)/g)].map(([, share]) => Number(share) / 100);
  assert.equal(thin.length, 3);
  const cards = new Set(["#1e1b20"]);
  for (const [a, b] of pairs) for (const hour in hours) cards.add(scenery(a, b, hour, true).card);
  for (const share of thin) for (const card of cards) {
    const mixed = "#" + [1, 3, 5].map((n) => Math.round(parseInt(card.slice(n, n + 2), 16) * share + 255 * (1 - share)).toString(16).padStart(2, "0")).join("");
    assert.ok(contrast(mixed, "#f8f4f6") >= 4.5, card + " at " + share + " leaves " + mixed);
  }
  for (const [, tint, solid] of veils) {
    const light = tint === "#ffffff", share = parseInt(solid, 16) / 255;
    // The worst thing that can pass below: black under a white bar, white under a dark one.
    const mixed = "#" + [1, 3, 5].map((n) => Math.round(parseInt(tint.slice(n, n + 2), 16) * share + (light ? 0 : 255) * (1 - share)).toString(16).padStart(2, "0")).join("");
    assert.ok(contrast(mixed, light ? "#291241" : "#f8f4f6") >= 4.5, tint + solid + " leaves " + mixed);
  }
});
test("another pair gets another place, and Dots keeps its own ground", () => {
  const rules = sceneryRules("#8636ce", "#f78b64");
  assert.notEqual(rules, sceneryRules("#3f7be8", "#ff6f91"));
  assert.ok(Object.keys(hours).every((hour) => rules.includes(":root:not([data-dark]):not([data-dots])[data-hour=" + hour) && rules.includes(":root[data-dark]:not([data-dots])[data-hour=" + hour)));
  assert.ok(!/undefined|NaN/.test(pairs.slice(0, 200).map(([a, b]) => sceneryRules(a, b)).join("")));
});
