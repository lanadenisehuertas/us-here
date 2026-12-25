// The phone's own reading of a post: plain facts only, never a guess.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const context = {};
vm.runInNewContext(readFileSync(new URL("../site/plan-guess.js", import.meta.url), "utf8") + ";this.guessPlan = guessPlan;", context);
const guess = (text, today = "2026-12-25") => context.guessPlan(text, today);

test("a caption with a day, a time, a price and a pinned place", () => {
  const found = guess("Sunset dinner by the bay 🌅\n📍 Seaside Grill, Pasay\nDec 28, 6:30 pm\n₱1,200 per person\n#datenight #manila");
  assert.equal(found.draft.title, "Sunset dinner by the bay");
  assert.equal(found.draft.place, "Seaside Grill, Pasay");
  assert.equal(found.draft.day, "2026-12-28");
  assert.equal(found.draft.starts, "18:30");
  assert.equal(found.draft.price_low, 1200);
  assert.equal(found.draft.currency, "PHP");
  assert.equal(found.draft.price_for, "person");
});

test("a day that has passed this year is next year's", () => {
  assert.equal(guess("Night market opens Jan 5! Free entrance").draft.day, "2027-01-05");
  assert.equal(guess("Night market opens Jan 5! Free entrance").draft.price_low, 0);
  assert.equal(guess("Gig on 12/30 at 8pm").draft.starts, "20:00");
  assert.equal(guess("Gig on 30/12").draft.day, "2026-12-30");
});

test("timed lines become the parts of the date", () => {
  const found = guess("Our perfect Saturday\n4pm - coffee at Kapihan\n6:00 PM dinner\n• 20:30 walk on the pier");
  assert.equal(found.draft.steps, "4:00 pm coffee at Kapihan\n6:00 pm dinner\n8:30 pm walk on the pier");
});

test("a range of prices and a total", () => {
  const found = guess("Room for two, P2,500 - P3,000 total\n📍 Tagaytay");
  assert.deepEqual([found.draft.price_low, found.draft.price_high, found.draft.price_for], [2500, 3000, "total"]);
});

test("words without a plain fact are no plan, and a year is no price", () => {
  assert.equal(guess("POV: when your boyfriend forgets the anniversary 😂 #couple"), null);
  assert.equal(guess("Best of 2026 compilation, part 3"), null);
  assert.equal(guess("STOP 5 times a day"), null);
});

test("two days leave the day empty and say both", () => {
  const found = guess("Pop-up on Dec 27 and Dec 29\n📍 BGC");
  assert.equal(found.draft.day, "");
  assert.match(found.draft.note, /2026-12-27, 2026-12-29/);
});
