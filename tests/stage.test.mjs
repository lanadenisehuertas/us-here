// The folder that goes online: only public settings, a closed policy and a new version for every change.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { assetLinks, checkSettings, fingerprint, printsFrom, readProperties, shellFiles, siteFrom, stage } from "../tools/stage.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const good = { supabaseUrl: "https://abcdefgh.supabase.co", supabaseKey: "sb_publishable_test_1234", siteUrl: "https://pair.example/" };
const token = (role) => ["e30", Buffer.from(JSON.stringify({ role })).toString("base64url"), "x"].join(".");
const folder = () => mkdtempSync(join(tmpdir(), "us-here-stage-"));

test("placeholders and secret keys never pass", () => {
  assert.throws(() => checkSettings(readProperties(readFileSync(join(root, "android", "us-here.example.properties"), "utf8"))), /supabaseUrl[\s\S]*supabaseKey[\s\S]*siteUrl/);
  assert.throws(() => checkSettings({ ...good, supabaseKey: "sb_secret_abc" }), /secret key/);
  assert.throws(() => checkSettings({ ...good, supabaseKey: token("service_role") }), /secret key/);
  assert.equal(checkSettings({ ...good, supabaseKey: token("anon") }).config.storageGb, 1);
  assert.throws(() => checkSettings({ ...good, storeHosts: "not a host" }), /storeHosts/);
});

test("a staged copy talks to one project only", () => {
  const out = folder();
  try {
    const made = stage(out, good, null), page = readFileSync(join(out, "index.html"), "utf8"), policy = page.match(/Content-Security-Policy" content="([^"]+)"/)[1];
    assert.match(policy, /https:\/\/abcdefgh\.supabase\.co wss:\/\/abcdefgh\.supabase\.co/);
    assert.doesNotMatch(policy, /\*\.supabase|backblaze|cloudflarestorage|tigris|storage\.dev|oracle/);
    assert.match(readFileSync(join(out, "config.js"), "utf8"), /"androidApp": false/);
    assert.match(readFileSync(join(out, "share-worker.js"), "utf8"), new RegExp('shellVersion = "' + made.version + '"'));
    assert.ok(page.indexOf("vendor/supabase.js") < page.indexOf("config.js"));
    assert.ok(!existsSync(join(out, ".well-known")));
    // The checkout itself still has its placeholders.
    assert.match(readFileSync(join(root, "site", "config.js"), "utf8"), /REPLACE_ME/);
    assert.match(readFileSync(join(root, "site", "share-worker.js"), "utf8"), /shellVersion = "dev"/);
    assert.equal(stage(out, good, null).version, made.version);
    writeFileSync(join(out, "styles.css"), "body{}");
    assert.notEqual(fingerprint(out, readFileSync(join(root, "site", "share-worker.js"), "utf8")), made.version);
  } finally { rmSync(out, { recursive: true }); }
});

test("a photo store is let in by its exact address", () => {
  const out = folder();
  try {
    stage(out, { ...good, moreStorageGb: "10", storeHosts: "s3.eu-1.example.com" }, null);
    const policy = readFileSync(join(out, "index.html"), "utf8").match(/Content-Security-Policy" content="([^"]+)"/)[1];
    assert.equal(policy.split("https://s3.eu-1.example.com").length - 1, 2);
    assert.doesNotMatch(policy, /backblaze|tigris/);
  } finally { rmSync(out, { recursive: true }); }
});

test("Vercel gets the same headers as every other host, and never publishes the checkout by itself", () => {
  const vercel = JSON.parse(readFileSync(join(root, "site", "vercel.json"), "utf8")), rules = [];
  for (const line of readFileSync(join(root, "site", "_headers"), "utf8").split(/\r?\n/)) {
    if (line.startsWith("/")) rules.push({ source: line.replace("/*", "/(.*)"), headers: [] });
    else if (line.trim()) { const [, key, value] = line.trim().match(/^([^:]+): (.*)$/); rules.at(-1).headers.push({ key, value }); }
  }
  assert.deepEqual(vercel.headers, rules);
  // A push would put the placeholders online, over the real site.
  assert.equal(vercel.git.deploymentEnabled, false);
});

test("other folders are left alone", () => {
  const out = folder();
  try {
    writeFileSync(join(out, "mine.txt"), "keep");
    assert.throws(() => stage(out, good, null), /something else/);
    assert.equal(readFileSync(join(out, "mine.txt"), "utf8"), "keep");
    assert.throws(() => stage(join(root, "live"), good, null), /outside the checkout/);
  } finally { rmSync(out, { recursive: true }); }
});

test("every shell file exists, and the page asks for nothing else", () => {
  const worker = readFileSync(join(root, "site", "share-worker.js"), "utf8"), files = shellFiles(worker);
  for (const file of files) assert.ok(existsSync(join(root, "site", file)), file);
  assert.equal(new Set(files).size, files.length);
});

test("the Android app is named by its signature", () => {
  const prints = printsFrom("Signer #1 certificate SHA-256 digest: " + "ab".repeat(32) + "\nSigner #1 certificate SHA-1 digest: 00");
  assert.equal(prints[0], Array(32).fill("AB").join(":"));
  // And by the address it opens, so an app from before the settings were filled in is noticed.
  assert.equal(siteFrom('String #3 : [{"relation":["x"],"target":{"namespace":"web","site":"https://pair.example"}}]'), "https://pair.example");
  assert.equal(siteFrom("nothing here"), "");
  const [link] = JSON.parse(assetLinks(prints));
  assert.equal(link.target.package_name, "us.here.app");
  // Opening links, and offering the saved password in the widgets page. Nothing else.
  assert.deepEqual(link.relation.map((one) => one.split(".").at(-1)), ["handle_all_urls", "get_login_creds"]);
  assert.match(readFileSync(join(root, "android", "app", "build.gradle"), "utf8"), /applicationId 'us\.here\.app'/);
});
