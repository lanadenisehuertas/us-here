// Hands the Firebase key for the Android app's notifications to Supabase. Run it yourself, from the repository root:
//   node tools/app-key.mjs
// It takes the service account key that Firebase just downloaded, the newest one in the Downloads folder, or the file you name.
// Only the three parts notify needs are sent. The key is never printed, and the download is deleted once Supabase has it.
// Needs the Supabase CLI to be signed in.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readProperties } from "./stage.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** The parts of a service account key that notify needs, on one line. Null when the text is something else. */
export function appKey(text) {
  try {
    const { type, project_id, client_email, private_key } = JSON.parse(text);
    if (type !== "service_account" || !/^[a-z0-9-]{4,40}$/.test(project_id) || !/^[^@\s']+@[\w.-]+$/.test(client_email)) return null;
    if (!/^-----BEGIN PRIVATE KEY-----\n[A-Za-z0-9+/=\n]+-----END PRIVATE KEY-----\n?$/.test(private_key)) return null;
    return JSON.stringify({ project_id, client_email, private_key });
  } catch {
    return null;
  }
}
/** The newest key Firebase left in a folder. Its downloads are named after the project, "-firebase-adminsdk-" and a few letters. */
export function newestKey(folder) {
  if (!fs.existsSync(folder)) return null;
  return fs.readdirSync(folder).filter((name) => /-firebase-adminsdk-.*\.json$/i.test(name)).map((name) => path.join(folder, name))
    .filter((file) => appKey(fs.readFileSync(file, "utf8"))).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] ?? null;
}

/** Every place downloads may land. Windows lets people move the folder, for example to another drive, and keeps the address in the registry. */
export function downloadFolders() {
  const folders = [path.join(os.homedir(), "Downloads")];
  if (process.platform === "win32") {
    const asked = spawnSync("reg", ["query", "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders", "/v", "{374DE290-123F-4565-9164-39C4925E467B}"], { encoding: "utf8" });
    const moved = /REG_(?:EXPAND_)?SZ\s+(.+)/.exec(asked.stdout ?? "")?.[1].trim().replace(/%([^%]+)%/g, (whole, name) => process.env[name] ?? whole);
    if (moved) folders.unshift(moved);
  }
  return folders;
}

function main() {
  const fail = (text) => { console.error(text); process.exit(1); };
  const settings = path.join(root, "android", "us-here.properties"), app = path.join(root, "android", "google-services.json");
  if (!fs.existsSync(settings)) fail("android/us-here.properties is missing. Copy us-here.example.properties and fill it in first.");
  const ref = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/.exec(readProperties(fs.readFileSync(settings, "utf8")).supabaseUrl ?? "")?.[1];
  if (!ref) fail("supabaseUrl in android/us-here.properties has to look like https://abcdefghijklmnopqrst.supabase.co");

  const file = process.argv[2] ? path.resolve(process.argv[2]) : downloadFolders().map(newestKey).find(Boolean);
  if (!file || !fs.existsSync(file)) fail("No Firebase key in Downloads. In Firebase: Project settings, Service accounts, Generate new private key.");
  const key = appKey(fs.readFileSync(file, "utf8"));
  if (!key) fail("That file isn’t a Firebase service account key.");
  // A key from another Firebase project would be refused for every phone, without a word in the app.
  if (fs.existsSync(app) && JSON.parse(fs.readFileSync(app, "utf8")).project_info?.project_id !== JSON.parse(key).project_id) {
    fail("This key and android/google-services.json come from two different Firebase projects.");
  }

  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "us-here-app-key-"));
  const run = (args) => {
    const done = spawnSync("npx", ["--yes", "supabase", ...args], { cwd: root, encoding: "utf8", shell: process.platform === "win32", stdio: ["ignore", "pipe", "pipe"] });
    if (done.status !== 0) throw new Error("the Supabase CLI said no. Is it signed in?");
    return done.stdout;
  };
  let sure = false;
  try {
    console.log("Handing the key to Supabase…");
    const env = path.join(folder, "secrets.env");
    // Single quotes keep the line breaks inside the key as they are.
    fs.writeFileSync(env, "FCM_SERVICE_ACCOUNT='" + key + "'\n", { mode: 0o600 });
    run(["secrets", "set", "--remote=" + ref, "--env-file", env, "--yes"]);
    // Supabase lists a fingerprint of each secret, which shows that the whole key arrived.
    sure = run(["secrets", "list", "--remote=" + ref]).includes(createHash("sha256").update(key).digest("hex"));
  } catch (error) {
    fail("That didn’t work: " + error.message + " The downloaded key is still where it was.");
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
  if (!sure) fail("Supabase took the key but shows another fingerprint for it. The downloaded key is still where it was.");
  fs.rmSync(file);
  console.log("Done. Supabase has the key, and the download is deleted.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
