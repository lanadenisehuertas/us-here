// Every plain function call in the page's scripts has to lead somewhere. A renamed helper once left Today unable to send a photo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Script } from "node:vm";

const site = join(resolve(dirname(fileURLToPath(import.meta.url)), ".."), "site");
const page = readFileSync(join(site, "index.html"), "utf8");
const files = [...page.matchAll(/src="\.\/([\w-]+\.js)"/g)].map(([, file]) => file).concat("preview.js");
const builtIn = new Set(("if for while switch catch return typeof function await async void super constructor of in new else do case throw delete yield " +
  "addEventListener removeEventListener matchMedia requestAnimationFrame cancelAnimationFrame requestIdleCallback getComputedStyle setTimeout clearTimeout setInterval clearInterval fetch open " +
  "String Number Boolean Array Object Math Date Map Set Promise Error TypeError Blob File Image Audio URL Event Intl JSON parseInt parseFloat isNaN encodeURIComponent decodeURIComponent structuredClone createImageBitmap BigInt Symbol RegExp queueMicrotask dispatchEvent " +
  "Uint8Array Uint32Array Float32Array ArrayBuffer DataView TextEncoder WeakMap DOMPoint FormData FileReader URLSearchParams AbortController atob MessageChannel MediaRecorder ResizeObserver MutationObserver IntersectionObserver Option scrollTo btoa").split(" "));

// Leaves the code and takes out words in quotes, comments and patterns, keeping what stands inside ${}.
function bare(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""').replace(/(^|[=(,:!&|?;\s])\/(?![/*\s])(?:[^/\\\n[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[a-z]*/g, "$1 0 ").replace(/\/\/[^\n]*/g, " ");
}

test("no script calls a function that isn't there", () => {
  const texts = files.map((file) => [file, bare(readFileSync(join(site, file), "utf8"))]), known = new Set(builtIn);
  for (const [, text] of texts) {
    for (const [, name] of text.matchAll(/\b(?:function\*?|class)\s+([\w$]+)/g)) known.add(name);
    // Anything that is given a value or named as an argument somewhere counts as known.
    for (const [, name] of text.matchAll(/([\w$]+)\s*(?:=(?!=)|:|,|\)|\}|\])/g)) known.add(name);
  }
  const lost = [];
  for (const [file, text] of texts) {
    for (const { 1: name, index } of text.matchAll(/(?<![.\w$#])([A-Za-z_$][\w$]*)\s*\(/g)) {
      if (known.has(name)) continue;
      // A short method such as "open(dialog) {" is a definition.
      const rest = text.slice(index + name.length), close = rest.search(/\)\s*\{/);
      if (close >= 0 && !/[;\n]/.test(rest.slice(0, close))) continue;
      lost.push(file + ": " + name);
    }
  }
  assert.deepEqual([...new Set(lost)], []);
});
// The scripts share one page. A const of the same name in two of them stops the second one, and the app never starts.
test("no two scripts give a thing the same name", () => {
  assert.doesNotThrow(() => new Script(files.map((file) => readFileSync(join(site, file), "utf8")).join("\n;\n")));
});
test("every icon the page asks for is drawn", () => {
  const art = readFileSync(join(site, "art.js"), "utf8"), drawn = art.slice(art.indexOf("const paths = {"), art.indexOf("const navGlyphs"));
  const lost = [...page.matchAll(/data-icon="([\w-]+)"/g)].map(([, name]) => name).filter((name) => !new RegExp("(^|[\\s{,])[\"']?" + name + "[\"']?:").test(drawn));
  assert.ok(drawn.length > 1000);
  assert.deepEqual([...new Set(lost)], []);
});

// The page's scripts share one scope. A function named twice silently becomes the later one: a photo's own day was once read by a database lookup.
test("no two scripts give the page the same name", () => {
  const owner = new Map(), twice = [];
  for (const file of files.filter((one) => one !== "preview.js")) {
    for (const [, name] of bare(readFileSync(join(site, file), "utf8")).matchAll(/^(?:async\s+)?(?:function\*?|class|const|let|var)\s+([\w$]+)/gm)) {
      if (owner.has(name) && owner.get(name) !== file) twice.push(name + ": " + owner.get(name) + " and " + file);
      owner.set(name, file);
    }
  }
  assert.deepEqual(twice, []);
});
