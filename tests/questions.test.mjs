// The day picks the question by its number, so the list only grows at the end and never holds one twice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../site/questions.js", import.meta.url), "utf8");
const part = source.slice(source.indexOf("const dayQuestions"), source.indexOf("\n", source.indexOf("const questionFor")));
const { dayQuestions, questionFor } = vm.runInNewContext(part + ";({ dayQuestions, questionFor })");

test("every question is new, asks something and fits the database", () => {
  assert.equal(new Set(dayQuestions.map((one) => one.toLowerCase())).size, dayQuestions.length);
  for (const one of dayQuestions) {
    assert.ok(one.length >= 1 && one.length <= 160, one);
    assert.ok(one.endsWith("?") || one.endsWith("."), one);
  }
});

test("the old days keep their questions in their places", () => {
  assert.equal(dayQuestions[0], "What did I do this week that you never thanked me for?");
  assert.equal(dayQuestions[89], "What’s one thing you want to thank me for right now?");
});

test("two days in a row never ask the same", () => {
  for (let day = Date.parse("2026-12-01T00:00:00Z"), n = 0; n < 800; n += 1, day += 864e5) {
    const a = new Date(day).toISOString().slice(0, 10), b = new Date(day + 864e5).toISOString().slice(0, 10);
    assert.notEqual(questionFor(a), questionFor(b));
  }
});
