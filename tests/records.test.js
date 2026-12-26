const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");

// Apple's catalog, played by a stand-in: every search is written down, and each one answers only when the test says so.
function catalog() {
  const asked = [], waiting = [];
  const song = (id, title, artist) => ({ trackId: id, trackName: title, artistName: artist, previewUrl: "https://audio-ssl.itunes.apple.com/" + id + ".m4a", trackViewUrl: "https://music.apple.com/x/" + id, artworkUrl100: "" });
  const songs = {
    "gol": [song(1, "Golden Hour", "JVKE"), song(2, "golden hour", "Someone Else"), song(3, "Goal", "Team")],
    "ben and ben": [song(4, "Kathang Isip", "Ben&Ben"), song(5, "Araw-Araw", "Ben&Ben")],
  };
  const fetch = (url) => {
    const term = decodeURIComponent(new URL(url).searchParams.get("term"));
    asked.push(term);
    return new Promise((answer) => waiting.push(() => answer({ ok: true, status: 200, json: async () => ({ results: songs[term] ?? [] }) })));
  };
  const ctx = vm.createContext({ URL, Map, Set, Promise, AbortSignal, setTimeout, clearTimeout, fetch, addEventListener() {}, Audio: class { }, document: { head: { querySelector: () => null, append() {} }, createElement: () => ({}), addEventListener() {} } });
  vm.runInContext(fs.readFileSync("site/record.js", "utf8") + "\nthis.records = createRecords({ changed() {} });", ctx);
  const answer = async () => { await new Promise((done) => setImmediate(done)); waiting.shift()?.(); await new Promise((done) => setImmediate(done)); };
  return { records: ctx.records, asked, answer };
}
const settle = () => new Promise((done) => setImmediate(done));

test("song searches go one at a time and skip words that newer typing overtook", async () => {
  const { records, asked, answer } = catalog();
  const first = records.search("gol");
  await settle();
  const middle = records.search("gold");
  const last = records.search("golden");
  await settle();
  assert.deepEqual(asked, ["gol"], "only one search is out at a time");
  await answer();
  assert.equal((await first).length, 3);
  await assert.rejects(middle, /skipped/);
  await settle();
  assert.deepEqual(asked, ["gol", "golden"], "the overtaken search is never sent");
  await answer();
  await last;
  // The same words again ask nothing.
  await records.search("  GOL ");
  assert.equal(asked.length, 2);
});

test("song searches stay under Apple's limit of a minute", async () => {
  const { records, asked, answer } = catalog();
  let clock = 0;
  const now = () => clock;
  for (let n = 0; n < 18; n += 1) { const run = records.search("song " + n, now); await settle(); await answer(); await run; clock += 100; }
  assert.equal(asked.length, 18);
  void records.search("song 18", now).catch(() => {});
  await new Promise((done) => setTimeout(done, 60));
  assert.equal(asked.length, 18, "the nineteenth waits for the minute to pass");
});

test("songs already found answer each letter at once", async () => {
  const { records, answer } = catalog();
  const run = records.search("gol");
  await answer();
  await run;
  assert.deepEqual([...records.near("golden h")].map((song) => song.artist), ["Someone Else", "JVKE"]);
  assert.deepEqual([...records.near("goa")].map((song) => song.title), ["Goal"]);
  assert.equal(records.near("silver").length, 0);
  const band = records.search("ben and ben");
  await answer();
  await band;
  assert.equal(records.near("ben and b").length, 2, "& counts as and");
});
