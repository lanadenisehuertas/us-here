// Every plain function call in the page's scripts has to lead somewhere. A renamed helper once left Today unable to send a photo.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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
