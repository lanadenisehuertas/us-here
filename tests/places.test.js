const test = require("node:test");
const assert = require("node:assert/strict");
const { readMapSpot, readPlanLink } = require("../site/plan-links.js");
const { readTakenDay: readDay } = require("../site/whereabouts.js");

test("a long map link gives its name and its spot", () => {
  assert.deepEqual(readMapSpot("https://www.google.com/maps/place/Sample+Park/@14.5,121.1,17z/data=!3m1!3d14.51!4d121.11"), { name: "Sample Park", coords: [14.51, 121.11] });
  assert.deepEqual(readMapSpot("https://maps.google.com/?q=14.5,121.1").coords, [14.5, 121.1]);
  assert.deepEqual(readMapSpot("https://maps.apple.com/?ll=14.5,121.1&q=Sample%20Cafe"), { name: "Sample Cafe", coords: [14.5, 121.1] });
  // Out of the world, or no spot at all.
  assert.equal(readMapSpot("https://maps.google.com/?q=95,121.1").coords, null);
  assert.equal(readMapSpot("https://www.google.com/maps/search/?api=1&query=Sample+Cafe").coords ?? null, null);
});
test("a post isn't a map, and a map look-alike isn't either", () => {
  assert.equal(readMapSpot("https://www.instagram.com/reel/abc/"), null);
  assert.equal(readMapSpot("https://google.com.example.net/maps/place/X/@1.5,2.5,3z"), null);
  assert.equal(readMapSpot("javascript:alert(1)"), null);
  assert.equal(readPlanLink("https://maps.app.goo.gl/abc").kind, "maps");
});

// A photo header that only says when it was taken.
function taken(words, little = true) {
  const view = new DataView(new ArrayBuffer(160)), base = 16, short = (at, value) => view.setUint16(base + at, value, little), long = (at, value) => view.setUint32(base + at, value, little);
  [0x45, 0x78, 0x69, 0x66].forEach((byte, at) => view.setUint8(10 + at, byte));
  short(0, little ? 0x4949 : 0x4d4d); short(2, 42); long(4, 8);
  short(8, 1); short(10, 0x8769); short(12, 4); long(14, 1); long(18, 26);
  short(26, 1); short(28, 0x9003); short(30, 2); long(32, 20); long(36, 50);
  [...words].forEach((letter, at) => view.setUint8(base + 50 + at, letter.charCodeAt(0)));
  return view.buffer;
}
test("a photo knows its own day", () => {
  assert.equal(readDay(taken("2026:12:20 18:30:00")), "2026-12-20");
  assert.equal(readDay(taken("2026:12:20 18:30:00", false)), "2026-12-20");
  for (const words of ["0000:00:00 00:00:00", "    :  :     :  :  ", "2026:13:41 00:00:00"]) assert.equal(readDay(taken(words)), null, words);
  assert.equal(readDay(new ArrayBuffer(0)), null);
  assert.equal(readDay(taken("2026:12:20 18:30:00").slice(0, 60)), null);
});
