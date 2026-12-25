// Turns notifications on for the live project in one go. Run it yourself, from the repository root:
//   node tools/push-keys.mjs
// It makes a new notification key pair and a scheduler password on this computer, puts the public key in
// android/us-here.properties, hands the private parts straight to Supabase and starts the five-minute reminder job.
// Nothing secret is printed, saved in the repository or left on disk. Needs the Supabase CLI to be signed in.
// Run it again with --again to replace the keys. Every phone then has to turn notifications on once more.
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = path.join(root, "android", "us-here.properties");
const fail = (text) => { console.error(text); process.exit(1); };
if (!fs.existsSync(file)) fail("android/us-here.properties is missing. Copy us-here.example.properties and fill it in first.");

const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
const value = (name) => lines.find((line) => line.startsWith(name + "="))?.slice(name.length + 1).trim() ?? "";
const site = value("siteUrl").replace(/\/+$/, ""), project = value("supabaseUrl").replace(/\/+$/, "");
const ref = /^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(project)?.[1];
if (!/^https:\/\/[^/]+/.test(site)) fail("siteUrl in android/us-here.properties has to be the app's https address.");
if (!ref) fail("supabaseUrl in android/us-here.properties has to look like https://abcdefghijklmnopqrst.supabase.co");
if (value("pushKey") && !process.argv.includes("--again")) {
  fail("Notifications already have a key. To make new ones, run it with --again. Every phone then has to turn notifications on again.");
}

// The same keys web-push makes: the public point and the private number of a P-256 key, in URL-safe base64.
const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const pub = publicKey.export({ format: "jwk" }), own = privateKey.export({ format: "jwk" });
const bytes = (text) => Buffer.from(text, "base64url");
const pushPublic = Buffer.concat([Buffer.from([4]), bytes(pub.x), bytes(pub.y)]).toString("base64url");
const pushPrivate = own.d;
const notifySecret = randomBytes(32).toString("base64url");
const secrets = [pushPrivate, notifySecret];
const scrub = (text) => secrets.reduce((all, one) => all.split(one).join("***"), String(text ?? ""));

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "us-here-keys-"));
const run = (args) => {
  const done = spawnSync("npx", ["--yes", "supabase", ...args], { cwd: root, encoding: "utf8", shell: process.platform === "win32", stdio: ["ignore", "pipe", "pipe"] });
  if (done.status !== 0) {
    const reason = scrub(done.stderr || done.stdout).split(/\r?\n/).find((line) => line.trim()) ?? "no answer";
    throw new Error(reason.slice(0, 300));
  }
};
try {
  console.log("Handing the keys to Supabase…");
  const env = path.join(folder, "secrets.env");
  fs.writeFileSync(env, ["PUSH_PUBLIC_KEY=" + pushPublic, "PUSH_PRIVATE_KEY=" + pushPrivate, "PUSH_SITE=" + site, "NOTIFY_SECRET=" + notifySecret].join("\n") + "\n", { mode: 0o600 });
  run(["secrets", "set", "--remote=" + ref, "--env-file", env, "--yes"]);

  console.log("Starting the reminder job…");
  const sql = path.join(folder, "schedule.sql");
  fs.writeFileSync(sql, `
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;
do $setup$
declare found uuid;
begin
  select id into found from vault.secrets where name = 'project_url';
  if found is null then perform vault.create_secret('${project}', 'project_url'); else perform vault.update_secret(found, '${project}'); end if;
  select id into found from vault.secrets where name = 'notify_secret';
  if found is null then perform vault.create_secret('${notifySecret}', 'notify_secret'); else perform vault.update_secret(found, '${notifySecret}'); end if;
  perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'us-here-evening';
  perform cron.schedule('us-here-evening', '*/5 * * * *', $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/notify',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 60000
    );
  $job$);
end;
$setup$;
`, { mode: 0o600 });
  run(["db", "query", "--remote=" + ref, "--file", sql, "--yes"]);
} catch (error) {
  fail("That didn’t work: " + error.message + "\nNothing was changed in android/us-here.properties. Fix that and run it again.");
} finally {
  fs.rmSync(folder, { recursive: true, force: true });
}

// Only now, with Supabase holding the private half, does the app get the public one.
const next = lines.some((line) => line.startsWith("pushKey=")) ? lines.map((line) => line.startsWith("pushKey=") ? "pushKey=" + pushPublic : line) : [...lines, "pushKey=" + pushPublic];
fs.writeFileSync(file, next.join("\n"));
console.log("Done. Notifications are set up. Now deploy the notify function and stage the site again, so the app gets the new key.");
