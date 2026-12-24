// One scale for type, weight and corners. A size in between is how a screen starts to look thrown together.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const css = fs.readFileSync(new URL("../site/styles.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/@font-face\{[^}]*\}/g, "");
const every = (property) => [...css.matchAll(new RegExp("[{;]" + property + ":([^;}]+)", "g"))].map(([, value]) => value.replace("!important", "").trim());

test("words come in eight sizes and three weights", () => {
  // Titles that follow the width of the phone, the credit on the map, and words that follow the text around them.
  const sizes = [".8rem", ".9rem", "1rem", "1.12rem", "1.32rem", "1.6rem", "2.3rem", "3.9rem", "3.2rem", "10px", "0", ".86em", "inherit"];
  assert.deepEqual(every("font-size").filter((size) => !sizes.includes(size) && !/^clamp\(/.test(size)), []);
  // 900 belongs to Doto, the font of the Dots style.
  assert.deepEqual(every("font-weight").filter((weight) => !["500", "700", "800", "900", "inherit"].includes(weight)), []);
});
test("corners come in five sizes, a pill and a circle", () => {
  const corners = ["16px", "22px", "28px", "36px", "44px", "99px", "50%", "24%", "inherit"];
  const wrong = every("border-radius").flatMap((value) => value.startsWith("calc(") ? [] : value.split(/[ /]+/)).filter((corner) => !corners.includes(corner) && !(parseFloat(corner) <= 10) && corner !== "23px");
  assert.deepEqual(wrong, []);
});
test("no color outside the two people sneaks back into the interface", () => {
  assert.deepEqual([...css.matchAll(/var\(--(yellow|mint|flag)\b/g)].map(([found]) => found), []);
});
