// The page about the app stands by itself: its own copy of what it draws with, no outside addresses, and words that can be read in any two colors.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { stageLanding } from "../tools/stage-landing.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const folder = () => mkdtempSync(join(tmpdir(), "us-here-landing-"));
const read = (...parts) => readFileSync(join(root, ...parts), "utf8");

test("the staged page has every file it names and nothing from outside", () => {
  const out = folder();
  try {
    const files = stageLanding(out, "https://pair.example/"), page = readFileSync(join(out, "index.html"), "utf8");
    for (const file of files) assert.ok(existsSync(join(out, file)), file + " is missing");
    for (const name of ["index.html", "landing.css", "landing.js"]) assert.ok(!readFileSync(join(out, name), "utf8").includes("../site"), name + " still points into the checkout");
    for (const [, address] of page.matchAll(/(?:src|href)="([^"]+)"/g)) {
      if (address.startsWith("#")) assert.match(page, new RegExp('id="' + address.slice(1) + '"'), address + " leads nowhere");
      else assert.ok(["https://pair.example/#peek", "https://pair.example/us-here.apk"].includes(address) || existsSync(join(out, address)), address + " leads nowhere");
    }
    assert.equal(page.match(/https:\/\/pair\.example\/#peek/g).length, 3);
    assert.equal(page.match(/https:\/\/pair\.example\/us-here\.apk/g).length, 2);
    // A tab icon at the root, and a link preview whose picture has its whole address once the page's own address is known.
    for (const file of ["favicon.ico", "share.jpg"]) assert.ok(existsSync(join(out, file)), file);
    assert.match(page, /property="og:image" content="\.\/share\.jpg"/);
    stageLanding(out, "https://pair.example/", "https://about.example/");
    assert.match(readFileSync(join(out, "index.html"), "utf8"), /property="og:image" content="https:\/\/about\.example\/share\.jpg"/);
    for (const sound of ["boop", "ping"]) assert.ok(existsSync(join(out, "app", "sounds", sound + ".mp3")), sound);
    assert.doesNotMatch(page.match(/Content-Security-Policy" content="([^"]+)"/)[1], /https?:|unsafe-eval/);
    // Staging again empties its own folder first.
    writeFileSync(join(out, "old.txt"), "");
    stageLanding(out, "https://pair.example/");
    assert.ok(!existsSync(join(out, "old.txt")));
  } finally { rmSync(out, { recursive: true }); }
});

test("it never empties a folder it didn't make and never takes a placeholder", () => {
  const out = folder();
  try {
    writeFileSync(join(out, "mine.txt"), "keep");
    assert.throws(() => stageLanding(out, "https://pair.example/"), /something else/);
    assert.equal(readFileSync(join(out, "mine.txt"), "utf8"), "keep");
    assert.throws(() => stageLanding(join(root, "landing"), "https://pair.example/"), /outside the checkout/);
    assert.throws(() => stageLanding(out, "https://YOUR-SITE/"), /siteUrl/);
  } finally { rmSync(out, { recursive: true }); }
});

test("every IDs and helper the page's script asks for is there", () => {
  const page = read("landing", "index.html"), script = read("landing", "landing.js");
  for (const [, id] of script.matchAll(/byId\("([\w-]+)"\)/g)) assert.match(page, new RegExp('id="' + id + '"'), id);
  const drawn = [...page.matchAll(/src="\.\.\/site\/([\w-]+\.js)"/g)].map(([, file]) => read("site", file)).join("\n");
  for (const name of ["createScene", "holderMarkup", "scenery", "tones", "shades", "pairColors", "onColor", "limbColor", "samplePhoto", "icon", "wholePerson", "wearIdea", "avatarMarkup", "drawWidget", "widgetLabel", "widgetSets", "widgetStart", "canvasPen", "worlds", "starterColors", "swatches", "starterLook"]) {
    assert.match(script, new RegExp("\\b" + name + "\\b"), name + " isn't used any more");
    assert.match(drawn, new RegExp("(?:function|const)\\s+" + name + "\\b"), name + " isn't in the files the page loads");
  }
});

test("words can be read on every part of the page, whatever the two colors", () => {
  const avatar = read("site", "avatar.js"), at = avatar.indexOf("function mixColor");
  globalThis.document ??= { documentElement: { dataset: { theme: "paper" } }, querySelectorAll: () => [] };
  const { scenery, tones, pairColors, onColor, contrast, shades } = new Function(avatar.slice(at, avatar.indexOf("\n}", at) + 2) + "\n" + read("site", "art.js") + "\nreturn { scenery, tones, pairColors, onColor, contrast, shades };")();
  const colors = ["#8636ce", "#f78b64", "#ff6f91", "#fbcb55", "#3f9d82", "#3d7be8", "#d8433b", "#7a5a42", "#000000", "#ffffff", "#ffff00", "#00ffff", "#808080"];
  for (const a of colors) for (const b of colors) {
    const { them, me } = pairColors({ color: a, id: "a" }, { color: b, id: "b" }, false), who = a + " " + b;
    const day = scenery(them, me, "day"), dusk = scenery(them, me, "dusk");
    for (const [ground, words, what] of [
      [shades(them).deep, onColor(them), "headline on them, phone"], [shades(me).deep, onColor(me), "colors on you, phone"], [me, onColor(me), "a planned date"],
      [tones(me).sheet, dusk.muted, "the widgets"], [tones(them).sheet, dusk.muted, "things to send"], ["#fffdfa", day.muted, "the map's words"], [tones(me).sheet, scenery(them, me, "dawn").ink, "add yours"]
    ]) assert.ok(contrast(ground, words) >= 4.5, what + ": " + who + " " + contrast(ground, words).toFixed(2));
    for (const hour of ["dawn", "day", "dusk", "night"]) {
      const place = scenery(them, me, hour);
      for (const ground of ["sky", "page", "low"]) for (const words of ["ink", "muted"]) assert.ok(contrast(place[ground], place[words]) >= 4.5, hour + " " + ground + " " + words + ": " + who);
    }
  }
});
