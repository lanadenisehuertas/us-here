import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { appKey, newestKey } from "../tools/app-key.mjs";

const made = () => ({
  type: "service_account", project_id: "us-here-test", private_key_id: "abc", client_email: "push@us-here-test.iam.gserviceaccount.com",
  private_key: generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" })
});

test("a Firebase key is cut down to the three parts notify needs, on one line", () => {
  const key = made(), short = appKey(JSON.stringify(key, null, 2));
  assert.deepEqual(JSON.parse(short), { project_id: key.project_id, client_email: key.client_email, private_key: key.private_key });
  // It goes into a single-quoted line, so neither a line break nor a quote may be in it.
  assert.doesNotMatch(short, /[\n\r']/);
});

test("anything else is refused", () => {
  const key = made();
  for (const wrong of ["", "nothing", "null", "{}", JSON.stringify({ project_info: { project_id: "us-here-test" } }), JSON.stringify({ ...key, type: "authorized_user" }),
    JSON.stringify({ ...key, private_key: "secret" }), JSON.stringify({ ...key, client_email: "it's@example.com" })]) assert.equal(appKey(wrong), null);
});

test("the newest key in the folder is taken, and other files are left alone", () => {
  const folder = mkdtempSync(join(tmpdir(), "us-here-keys-test-"));
  try {
    assert.equal(newestKey(folder), null);
    assert.equal(newestKey(join(folder, "nowhere")), null);
    const old = join(folder, "us-here-test-firebase-adminsdk-aaaaa-1.json"), fresh = join(folder, "us-here-test-firebase-adminsdk-aaaaa-2.json");
    writeFileSync(old, JSON.stringify(made()));
    writeFileSync(fresh, JSON.stringify(made()));
    writeFileSync(join(folder, "us-here-test-firebase-adminsdk-aaaaa-3.json"), "half a downl");
    writeFileSync(join(folder, "google-services.json"), "{}");
    utimesSync(old, 1000, 1000);
    utimesSync(fresh, 2000, 2000);
    assert.equal(newestKey(folder), fresh);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("both key tools use flags the Supabase CLI knows and confirm the change", () => {
  for (const tool of ["push-keys.mjs", "app-key.mjs"]) {
    const text = readFileSync(new URL("../tools/" + tool, import.meta.url), "utf8");
    assert.doesNotMatch(text, /--project-ref/, tool);
    assert.match(text, /\["secrets", "set", "--remote=" \+ ref, "--env-file", env, "--yes"\]/, tool);
  }
  const push = readFileSync(new URL("../tools/push-keys.mjs", import.meta.url), "utf8");
  assert.match(push, /"--file", sql, "--yes"\]/);
  // The database hangs up after five seconds otherwise, and notify can take longer when it wakes up.
  assert.match(push, /timeout_milliseconds := 60000/);
});
