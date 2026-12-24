import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

// The part of worlds.js that gives every promise a place in the garden, without a page.
const code = fs.readFileSync(new URL("../site/worlds.js", import.meta.url), "utf8");
const beds = vm.runInNewContext("(() => {" + code.slice(code.indexOf("  const wide = {"), code.indexOf("  function bed(list")) + " return beds; })()");
const wide = { keep: 34, kept: 44, forever: 62 };

test("every promise has a plant, and no plant stands in front of another", () => {
  for (let count = 1; count < 300; count += 1) {
    const kinds = Array.from({ length: count }, (_, n) => ["keep", "forever", "kept"][(n * 7 + count * n % 5) % 3]), all = beds(kinds);
    assert.deepEqual([...all].flatMap((bed) => [...bed].map((plant) => plant.n)), kinds.map((_, n) => n));
    for (const bed of all) {
      assert.ok(bed[0].x - wide[bed[0].kind] / 2 >= 12 && bed.at(-1).x + wide[bed.at(-1).kind] / 2 <= 388, "outside with " + count);
      for (let n = 1; n < bed.length; n += 1) assert.ok(bed[n].x - bed[n - 1].x >= (wide[bed[n].kind] + wide[bed[n - 1].kind]) / 2, "crowded with " + count);
      assert.ok(all.length === 1 || bed.length > 1, "one plant alone with " + count);
    }
  }
});
