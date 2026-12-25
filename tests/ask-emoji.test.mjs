// An ask in their own words leads with an emoji: one they typed, one they picked, or one guessed from the words.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../site/asks.js", import.meta.url), "utf8");
const part = source.slice(source.indexOf("const emojiShape"), source.indexOf("// The emoji is drawn"));
const { askEmoji, askText, guessEmoji } = vm.runInNewContext(part + ";({ askEmoji, askText, guessEmoji })");

test("the words suggest an emoji, and only whole words count", () => {
  assert.equal(guessEmoji("Back rub, please"), "💆");
  assert.equal(guessEmoji("pizza tonight?"), "🍕");
  assert.equal(guessEmoji("Call me when you're free"), "📞");
  assert.equal(guessEmoji("Can you pick me up"), "🚗");
  assert.equal(guessEmoji("shower first"), "🛁");
  assert.equal(guessEmoji("I miss you"), "🥺");
  assert.equal(guessEmoji("great day"), "");
  assert.equal(guessEmoji("bring my glove"), "");
  assert.equal(guessEmoji("a hug"), "🤗");
  assert.equal(guessEmoji("that's huge"), "");
});

test("an emoji typed first is the ask's own, and the words are what follows", () => {
  assert.equal(askEmoji("🌮 tacos"), "🌮");
  assert.equal(askText("🌮 tacos"), "tacos");
  assert.equal(askEmoji("❤️‍🔥 tonight"), "❤️‍🔥");
  assert.equal(askText("❤️‍🔥 tonight"), "tonight");
  assert.equal(askEmoji("👍🏽 ok"), "👍🏽");
  assert.equal(askEmoji("tacos 🌮"), "");
  assert.equal(askEmoji("1 more"), "");
  // Everything an emoji keyboard has: flags, flags made of hidden letters, boxed numbers, families.
  for (const emoji of ["🇵🇭", "🏴󠁧󠁢󠁷󠁬󠁳󠁿", "1️⃣", "👨‍👩‍👧‍👦", "👩🏽‍❤️‍💋‍👨🏽"]) assert.deepEqual([askEmoji(emoji + " us"), askText(emoji + " us")], [emoji, "us"]);
  assert.equal(askText("tacos"), "tacos");
});
