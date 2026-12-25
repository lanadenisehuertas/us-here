// Makes the folder that goes online: the site with your own settings, a version fingerprint and, if it was built, the Android app.
//   node tools/stage.mjs ../us-here-live/site
// Settings come from android/us-here.properties, which git ignores. Nothing in the checkout changes and nothing is uploaded.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const marker = ".us-here-staged", application = "us.here.app";

export function readProperties(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const at = line.indexOf("=");
    if (at > 0 && !/^\s*[#!]/.test(line)) values[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return values;
}

// The settings end up on every phone that opens the site, so only public values may pass.
export function checkSettings(values) {
  const wrong = [], number = (name, fallback) => {
    const value = values[name] ? Number(values[name]) : fallback;
    if (!Number.isFinite(value) || value < 0) wrong.push(name + " has to be a number of gigabytes.");
    return value;
  };
  const role = (key) => { try { return JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role; } catch { return ""; } };
  const key = values.supabaseKey ?? "", project = values.supabaseUrl ?? "", site = (values.siteUrl ?? "").replace(/\/*$/, "/");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(project) || project.includes("YOUR-PROJECT")) wrong.push("supabaseUrl has to be https:// and your project's name, then .supabase.co.");
  if (key.startsWith("sb_secret_") || role(key) === "service_role") wrong.push("supabaseKey is a secret key. Use the publishable one and replace this secret in Supabase, because it opens everything.");
  else if (!key || key.includes("REPLACE_ME") || !/^sb_publishable_[\w-]+$/.test(key) && role(key) !== "anon") wrong.push("supabaseKey has to be the publishable key.");
  if (!/^https:\/\/[^/\s]+\//.test(site) || site.includes("YOUR-SITE")) wrong.push("siteUrl has to be the https:// address of your site.");
  if (values.pushKey && !/^[\w-]{80,100}$/.test(values.pushKey)) wrong.push("pushKey has to be the public half of the notification key, about 87 letters.");
  const hosts = (values.storeHosts ?? "").split(",").map((host) => host.trim().replace(/^https:\/\//, "").replace(/\/.*$/, "")).filter(Boolean);
  for (const host of hosts) if (!/^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) wrong.push("storeHosts has an address that isn't one: " + host);
  const zone = values.pairTimeZone || "Asia/Manila";
  try { new Intl.DateTimeFormat("en", { timeZone: zone }); } catch { wrong.push("pairTimeZone isn't a time zone."); }
  const storageGb = number("storageGb", 1), moreStorageGb = number("moreStorageGb", 0);
  if (wrong.length) throw new Error("Not staged. Check android/us-here.properties:\n- " + wrong.join("\n- "));
  return { site, hosts, config: { supabaseUrl: project.replace(/\/$/, ""), supabaseKey: key, pushKey: values.pushKey ?? "", storageGb, moreStorageGb, pairTimeZone: zone } };
}

// The page as published may only talk to this one project, and to a photo store only if there is one.
export function closePolicy(page, config, hosts) {
  const project = new URL(config.supabaseUrl).host;
  const policy = page.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  if (!policy) throw new Error("index.html has lost its content policy.");
  const stores = policy.match(/https:\/\/\*\.(?:r2\.cloudflarestorage|backblazeb2|storage|tigris|oraclecloud)\.(?:com|dev)/g) ?? [];
  let closed = policy.replaceAll("https://*.supabase.co", "https://" + project).replaceAll("wss://*.supabase.co", "wss://" + project);
  if (!config.moreStorageGb || hosts.length) {
    const own = config.moreStorageGb ? hosts.map((host) => " https://" + host).join("") : "", [first, ...rest] = [...new Set(stores)];
    for (const store of rest) closed = closed.replaceAll(" " + store, "");
    closed = closed.replaceAll(" " + first, own);
  }
  return page.replace(policy, closed);
}

export function shellFiles(worker) {
  return [...worker.match(/const shellFiles = \[([\s\S]*?)\];/)[1].matchAll(/"\.\/([^"]*)"/g)].map(([, file]) => file || "index.html");
}
// Any change to any file of the shell gives another fingerprint, and with it a new complete copy on both phones.
export function fingerprint(folder, worker) {
  const hash = createHash("sha256").update(worker);
  for (const file of shellFiles(worker)) hash.update("\0" + file + "\0").update(readFileSync(join(folder, file)));
  return hash.digest("hex").slice(0, 12);
}

export function assetLinks(prints) {
  return JSON.stringify([{ relation: ["delegate_permission/common.handle_all_urls", "delegate_permission/common.get_login_creds"], target: { namespace: "android_app", package_name: application, sha256_cert_fingerprints: prints } }], null, 2) + "\n";
}
export const printsFrom = (text) => [...new Set([...text.matchAll(/certificate SHA-256 digest: ([0-9a-f]{64})/g)].map(([, print]) => print.toUpperCase().match(/../g).join(":")))];

// The address the app opens. An app built for another address, or before the settings were filled in, must not go online with this site.
export const siteFrom = (text) => text.match(/"namespace":"web","site":"([^"]+)"/)?.[1] ?? "";

function readApp(apk) {
  const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT ?? "D:/Android/Sdk", tools = join(sdk, "build-tools");
  if (!existsSync(tools)) throw new Error("Set ANDROID_HOME to the Android SDK, so the app's signature can be read.");
  const newest = readdirSync(tools).sort((a, b) => a.localeCompare(b, "en", { numeric: true })).at(-1), windows = process.platform === "win32";
  const java = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, "bin", windows ? "java.exe" : "java") : "java";
  const strings = spawnSync(join(tools, newest, windows ? "aapt2.exe" : "aapt2"), ["dump", "strings", apk], { encoding: "utf8", maxBuffer: 1e8 }), opens = siteFrom(strings.stdout ?? "");
  if (!opens) throw new Error("Couldn't read which address the Android app opens. Build it again.\n" + (strings.stderr ?? strings.error ?? ""));
  const read = spawnSync(java, ["-jar", join(tools, newest, "lib", "apksigner.jar"), "verify", "--print-certs", apk], { encoding: "utf8" });
  const prints = printsFrom(read.stdout ?? "");
  if (read.status !== 0 || !prints.length) throw new Error("Couldn't read the signature of the Android app. Set JAVA_HOME to a Java folder.\n" + (read.stderr ?? read.error ?? ""));
  const badging = spawnSync(join(tools, newest, windows ? "aapt2.exe" : "aapt2"), ["dump", "badging", apk], { encoding: "utf8", maxBuffer: 1e8 });
  const version = (badging.stdout ?? "").match(/versionName='([0-9.]+)'/)?.[1] ?? "";
  return { opens, prints, version };
}

export function stage(out, values, apk) {
  const { site, hosts, config } = checkSettings(values), from = join(root, "site"), folder = resolve(out), inside = relative(root, folder);
  if (!inside.startsWith("..") && !/^[a-z]:/i.test(inside)) throw new Error("Choose a folder outside the checkout, so your settings are never committed by accident.");
  const app = apk && readApp(apk);
  if (app && app.opens !== new URL(site).origin) throw new Error("The Android app was built for " + app.opens + ", not for " + new URL(site).origin + ". Build it again, then stage once more.");
  // Only a folder this script made before is ever emptied.
  if (existsSync(folder) && readdirSync(folder).length) {
    if (!existsSync(join(folder, marker))) throw new Error("That folder already holds something else. Choose an empty one.");
    rmSync(folder, { recursive: true });
  }
  mkdirSync(folder, { recursive: true });
  cpSync(from, folder, { recursive: true });
  writeFileSync(join(folder, marker), "Made by tools/stage.mjs. It is emptied on the next run.\n");
  if (apk) {
    cpSync(apk, join(folder, "us-here.apk"));
    mkdirSync(join(folder, ".well-known"));
    writeFileSync(join(folder, ".well-known", "assetlinks.json"), assetLinks(app.prints));
  }
  writeFileSync(join(folder, "config.js"), "window.US_HERE = " + JSON.stringify({ ...config, androidApp: Boolean(apk), ...(app?.version && { androidVersion: app.version }) }, null, 2) + ";\n");
  const page = join(folder, "index.html"), html = closePolicy(readFileSync(page, "utf8"), config, hosts);
  // This copy always signs in, so the sign-in library loads together with the rest.
  writeFileSync(page, html.replace('  <script defer src="./config.js"></script>', '  <link rel="preconnect" href="' + config.supabaseUrl + '" crossorigin>\n  <script defer src="./vendor/supabase.js"></script>\n$&'));
  const file = join(folder, "share-worker.js"), worker = readFileSync(file, "utf8"), listed = new Set(shellFiles(worker));
  const forgotten = [...html.matchAll(/(?:src|href)="\.\/([^"]+\.(?:js|css|woff2))"/g)].map(([, name]) => name).filter((name) => !listed.has(name));
  if (forgotten.length) throw new Error("Not in shellFiles of share-worker.js: " + forgotten.join(", "));
  const version = fingerprint(folder, worker);
  writeFileSync(file, worker.replace('const shellVersion = "dev";', 'const shellVersion = "' + version + '";'));
  return { folder, version, site, app: Boolean(apk) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = process.argv[2], own = join(root, "android", "us-here.properties"), built = join(root, "android", "app", "build", "outputs", "apk", "release", "app-release.apk");
  try {
    if (!out) throw new Error("Say where: node tools/stage.mjs ../us-here-live/site");
    if (!existsSync(own)) throw new Error("Copy android/us-here.example.properties to android/us-here.properties and fill it in first.");
    const made = stage(out, readProperties(readFileSync(own, "utf8")), existsSync(built) ? built : null);
    console.log("Ready: " + made.folder + "\nVersion " + made.version + (made.app ? ", with the Android app." : ". No Android app: build it first if you want the download button.") + "\nPut the whole folder online at " + made.site);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
