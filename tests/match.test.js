"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { sameWords, sameSong, findMatches } = require("../site/match.js");

test("the same words count, however they are typed", () => {
  for (const [a, b] of [["Pizza", "pizza!!"], ["I love you", "love youuuu"], ["ily", "Mahal kita"], ["I miss you", "miss na kita"], ["The sea", "beach"], ["Good night", "goodnight"], ["Café", "cafe"], ["😂", "😂😂"], ["yes", "oo"], ["Coffee with you", "kape"]])
    assert.equal(sameWords(a, b), "same", a + " / " + b);
});
test("nearly the same is close", () => {
  for (const [a, b] of [["Your laugh at breakfast", "your laugh"], ["Pizza with pineapple", "pizza"], ["The trip to Baguio", "Baguio trip last May"], ["ramen at midnight", "midnight ramen again"]]) assert.ok(sameWords(a, b), a + " / " + b);
});
test("different things stay different", () => {
  for (const [a, b] of [["I love pizza", "I love you"], ["Pizza", "Not pizza"], ["Coffee", "Tea"], ["", "hello"], ["", ""], ["you", "me"], ["Yes", "No"], ["Today was a good day at work", "I want to go home today"], ["Go to sleep", "Eat something"],
    ["I had such a long day and the traffic was terrible but the soup helped", "soup"], ["😂", "😭"]]) assert.equal(sameWords(a, b), "", a + " / " + b);
});
test("songs", () => {
  const song = (title, link = title) => ({ title, link });
  assert.equal(sameSong(song("Dancing Queen by ABBA"), song("Dancing Queen (Remastered) by ABBA")), "same");
  assert.equal(sameSong(song("Pasilyo by SunKissed Lola"), song("Pasilyo - Live by SunKissed Lola")), "same");
  assert.equal(sameSong(song("Pasilyo by SunKissed Lola"), song("Makalimutan Ka by SunKissed Lola")), "close");
  assert.equal(sameSong(song("Hello by Adele"), song("Hello by Lionel Richie")), "");
  assert.equal(sameSong(song("", "https://a"), song("", "https://a")), "same");
  assert.equal(sameSong(song("", "https://a"), song("", "https://b")), "");
});
test("two people, close in time, and each thing once", () => {
  const hour = 36e5, note = (id, mine, at, text) => ({ id, type: "note", mine, at, text });
  assert.equal(findMatches([note("1", true, 0, "miss you"), note("2", true, hour, "miss you")]).length, 0);
  assert.equal(findMatches([note("1", true, 0, "miss you"), note("2", false, 60 * hour, "miss you")]).length, 0);
  const found = findMatches([note("1", true, 0, "miss you"), note("2", false, hour, "i miss you"), note("3", true, 2 * hour, "miss you")]);
  assert.deepEqual(found.map(({ id }) => id), ["note:1+2"]);
  const answer = (id, mine, day, text) => ({ id, type: "answer", mine, day, at: Date.parse(day), text });
  assert.equal(findMatches([answer("a", true, "2026-12-24", "Pizza"), answer("b", false, "2026-12-24", "pizza"), answer("c", false, "2026-12-23", "pizza")]).length, 1);
  assert.equal(findMatches([answer("a", true, "2026-12-24", "Pizza"), answer("b", false, "2026-12-23", "pizza")]).length, 0);
  const ask = (id, mine, at, kind) => ({ id, type: "ask", mine, at, kind });
  assert.equal(findMatches([ask("a", true, 0, "hug"), ask("b", false, 3 * hour, "hug"), ask("c", false, 3 * hour, "food")]).length, 1);
});
test("three years of notes are compared in a moment", () => {
  const items = Array.from({ length: 6000 }, (_, n) => ({ id: String(n), type: "note", mine: n % 2 === 0, at: n * 4 * 36e5, text: "note number " + n + " about lunch" })), start = Date.now();
  findMatches(items);
  assert.ok(Date.now() - start < 1500);
});
