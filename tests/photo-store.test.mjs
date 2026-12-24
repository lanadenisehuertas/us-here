// Runs the second photo store's function with stand-ins for Supabase and the store. Nothing leaves this machine.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const stand = globalThis.stand = { calls: [], rows: {}, person: { id: "00000000-0000-4000-8000-00000000000a" }, sent: [] };
registerHooks({
  resolve(specifier, context, next) {
    if (!specifier.startsWith("npm:")) return next(specifier, context);
    return { url: "data:text/javascript," + encodeURIComponent("export const createClient = (url, key) => ({ auth: { getUser: async () => stand.person ? { data: { user: stand.person }, error: null } : { data: { user: null }, error: {} } }, rpc: async (name, args) => { stand.calls.push([name, args, key]); return { data: stand.rows[name] ?? null, error: null }; } });"), shortCircuit: true };
  }
});
const env = { SUPABASE_URL: "https://project.test", SUPABASE_SECRET_KEYS: '{"default":"server-key"}', STORE_ENDPOINT: "https://store.test/", STORE_REGION: "auto", STORE_BUCKET: "photos", STORE_KEY_ID: "id", STORE_KEY: "very-secret" };
globalThis.Deno = { env: { get: (name) => env[name] }, serve() {} };
let held = "1234", version = "";
globalThis.fetch = async (url, options) => { stand.sent.push([String(url), options.method]); return new Response(null, held ? { status: 200, headers: { "content-length": held, ...version && { "x-amz-version-id": version } } } : { status: 404 }); };
const { handle, link } = await import("../supabase/functions/photo-store/index.ts");
const me = stand.person.id, path = me + "/far/00000000-0000-4000-8000-000000000001/00000000-0000-4000-8000-000000000002-original";
const call = async (body, headers = { authorization: "Bearer me" }) => { stand.calls = []; stand.sent = []; const reply = await handle(new Request("https://project.test/functions/v1/photo-store", { method: "POST", headers, body: JSON.stringify(body) })), text = await reply.text(); assert.ok(!text.includes("very-secret")); return [reply.status, JSON.parse(text)]; };

test("links are signed the way Amazon's own example says", async () => {
  // The worked example in "Authenticating Requests: Using Query Parameters", with its published test key.
  const signed = await link("GET", "https://examplebucket.s3.amazonaws.com/test.txt", 86400, { region: "us-east-1", id: "AKIAIOSFODNN7EXAMPLE", key: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY" }, new Date("2013-05-24T00:00:00Z"));
  assert.equal(new URL(signed).searchParams.get("X-Amz-Signature"), "aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404");
});

test("strangers and odd paths get nothing", async () => {
  assert.equal((await call({ get: path }, {}))[0], 401);
  for (const odd of ["", "../x", path + "/..", me + "/daily/x.jpg", "https://elsewhere.test/x"]) assert.equal((await call({ get: odd }))[0], 400);
  assert.equal(stand.calls.length, 0);
  const person = stand.person;
  stand.person = null;
  assert.equal((await call({ get: path }))[0], 401);
  stand.person = person;
});

test("an upload needs room, then is measured at the store", async () => {
  for (const bytes of [0, -1, 1.5, 50_000_001, "9", undefined]) assert.deepEqual(await call({ put: path, bytes }), [400, { problem: "size" }]);
  stand.rows.claim_place = "1";
  const [code, body] = await call({ put: path, bytes: 1234 }), url = new URL(body.url);
  assert.deepEqual([code, url.origin + url.pathname, url.searchParams.get("X-Amz-Expires")], [200, "https://store.test/photos/" + path, "900"]);
  assert.deepEqual(stand.calls[0], ["claim_place", { p_from: me, p_path: path, p_bytes: 1234, p_limits: [10e9, 0, 0, 0, 0] }, "server-key"]);
  stand.rows.claim_place = "full";
  assert.deepEqual(await call({ put: path, bytes: 1234 }), [409, { problem: "full" }]);
  stand.rows.claim_place = "have";
  assert.deepEqual(await call({ put: path, bytes: 1234 }), [200, { have: true }]);
  stand.rows.confirm_room = true;
  stand.rows.place_of_upload = 1;
  assert.deepEqual(await call({ done: path }), [200, { ok: true }]);
  assert.deepEqual([stand.sent[0][1], stand.calls[1][1]], ["HEAD", { p_from: me, p_path: path, p_bytes: 1234 }]);
  held = "";
  assert.deepEqual(await call({ done: path }), [409, { problem: "missing" }]);
  assert.deepEqual(stand.calls.map(([name]) => name), ["place_of_upload"]);
  assert.equal((await call({ done: path.replace(/a\//, "b/") }))[0], 403);
});

test("only a stored photo can be opened", async () => {
  stand.rows.place_of_file = null;
  assert.equal((await call({ get: path }))[0], 404);
  stand.rows.place_of_file = 1;
  const [code, body] = await call({ get: path });
  assert.deepEqual([code, new URL(body.url).searchParams.get("X-Amz-Expires")], [200, "300"]);
});

test("only your own photo can be erased, right after your password, and for good", async () => {
  const token = (way, age) => ({ authorization: "Bearer x." + Buffer.from(JSON.stringify({ amr: [{ method: way, timestamp: Math.floor(Date.now() / 1000) - age }] })).toString("base64url") + ".x" });
  stand.rows.place_of_file = 1;
  held = "5";
  for (const headers of [token("password", 700), token("otp", 5)]) assert.deepEqual(await call({ drop: path }, headers), [403, { problem: "password" }]);
  assert.equal((await call({ drop: path.replace(/a\//, "b/") }, token("password", 5)))[0], 403);
  assert.equal(stand.sent.length, 0);
  assert.deepEqual(await call({ drop: path }, token("password", 5)), [200, { ok: true }]);
  assert.deepEqual(stand.sent.map(([, method]) => method), ["HEAD", "DELETE"]);
  version = "4_z27c88f1d_u=1";
  await call({ drop: path }, token("password", 5));
  const url = new URL(stand.sent[1][0]);
  assert.deepEqual([url.pathname, url.searchParams.get("versionId")], ["/photos/" + path, version]);
  assert.match(url.search, /versionId=4_z27c88f1d_u%3D1&X-Amz-Signature=/);
  // Already gone counts as done.
  held = version = "";
  assert.deepEqual(await call({ drop: path }, token("password", 5)), [200, { ok: true }]);
  assert.equal(stand.sent.length, 1);
});

test("several stores stand in a row", async () => {
  Object.assign(env, { STORE_GB: "9", STORE_3_ENDPOINT: "https://third.test", STORE_3_REGION: "eu-1", STORE_3_BUCKET: "more", STORE_3_KEY_ID: "id3", STORE_3_KEY: "secret3", STORE_3_GB: "20" });
  stand.rows.claim_place = "3";
  const [, body] = await call({ put: path, bytes: 5 }), url = new URL(body.url);
  assert.deepEqual(stand.calls[0][1].p_limits, [9e9, 0, 20e9, 0, 0]);
  assert.equal(url.origin + url.pathname, "https://third.test/more/" + path);
  assert.match(url.searchParams.get("X-Amz-Credential"), /^id3\/\d{8}\/eu-1\//);
  held = "5";
  stand.rows.place_of_upload = 3;
  assert.deepEqual(await call({ done: path }), [200, { ok: true }]);
  assert.ok(stand.sent[0][0].startsWith("https://third.test/more/"));
  stand.rows.place_of_file = 3;
  assert.ok((await call({ get: path }))[1].url.startsWith("https://third.test/more/"));
  // A photo in a store whose keys were taken out is missing, not looked for in another one.
  stand.rows.place_of_file = 2;
  assert.equal((await call({ get: path }))[0], 404);
  assert.ok(!JSON.stringify(await call({ put: path, bytes: 5 })).includes("secret3"));
});
