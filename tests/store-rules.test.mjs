import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { rulesFor, setRules } from "../tools/store-rules.mjs";

const site = "https://us-here.example", wanted = { bucket: "photos", site, id: "id", key: "test-key" };
function backblaze({ capabilities = ["writeBuckets"], bucket = { bucketId: "b1", bucketType: "allPrivate", revision: 4 }, apiUrl = "https://api005.backblazeb2.com", refuse } = {}) {
  const calls = [];
  const send = async (address, options) => {
    const name = address.split("/").pop(), body = options.body ? JSON.parse(options.body) : null;
    calls.push({ name, address, body, options });
    if (name === refuse) return Response.json({ code: "bad_request", message: "not today" }, { status: 400 });
    if (name === "b2_authorize_account") return Response.json({ accountId: "a1", authorizationToken: "token", apiInfo: { storageApi: { apiUrl, capabilities } } });
    if (name === "b2_list_buckets") return Response.json({ buckets: bucket ? [bucket] : [] });
    return Response.json({ corsRules: body.corsRules });
  };
  return { calls, send };
}

test("only the app's own address may use the bucket", () => {
  const [rule, ...more] = rulesFor(site + "/");
  assert.equal(more.length, 0);
  assert.deepEqual(rule.allowedOrigins, [site]);
  assert.deepEqual(rule.allowedOperations, ["s3_put", "s3_get", "s3_head"]);
  assert.deepEqual(rule.allowedHeaders, ["content-type"]);
  for (const wrong of ["http://us-here.example", "https://us-here.example/page", "https://me@us-here.example", "us-here.example"]) assert.throws(() => rulesFor(wrong));
});

test("it changes the rule and nothing else about the bucket", async () => {
  const { calls, send } = backblaze();
  assert.deepEqual(await setRules(wanted, send), rulesFor(site));
  assert.deepEqual(calls.map((call) => call.name), ["b2_authorize_account", "b2_list_buckets", "b2_update_bucket"]);
  assert.deepEqual(calls[2].body, { accountId: "a1", bucketId: "b1", ifRevisionIs: 4, corsRules: rulesFor(site) });
  assert.ok(calls.every((call) => call.options.redirect === "error"));
  assert.ok(!JSON.stringify(calls.slice(1)).includes("test-key"));
});

test("it stops before changing anything that looks wrong", async () => {
  for (const [setup, message] of [
    [{ capabilities: ["readFiles", "writeFiles"] }, /can't change buckets/], [{ bucket: null }, /no bucket called photos/],
    [{ bucket: { bucketId: "b1", bucketType: "allPublic", revision: 1 } }, /public/], [{ apiUrl: "https://example.com" }, /isn't its own/], [{ refuse: "b2_authorize_account" }, /not today/]
  ]) {
    const { calls, send } = backblaze(setup);
    await assert.rejects(setRules(wanted, send), message);
    assert.ok(!calls.some((call) => call.name === "b2_update_bucket"));
  }
});

test("it won't take a key through anything but a real terminal", () => {
  const run = spawnSync(process.execPath, ["tools/store-rules.mjs", "photos", site], { input: "id\nkey\n", encoding: "utf8" });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /your own terminal/);
});
