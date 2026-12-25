// Makes the folder for the page about the app: landing/ and the few files of the app that it draws with.
//   node tools/stage-landing.mjs ../us-here-landing/site
// The address behind "Try the sample" is siteUrl in android/us-here.properties. Nothing is uploaded.
// landingUrl there is this page's own address: a link preview needs the whole address of its picture.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readProperties } from "./stage.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), ".."), marker = ".us-here-landing";
const pages = ["index.html", "landing.css", "landing.js"];
// The tab icon for anything that looks for it at the root, and the picture a chat shows with the link.
const assets = ["favicon.ico", "share.jpg"];

export function stageLanding(folder, siteUrl, landingUrl = "") {
  const out = resolve(folder), inside = relative(root, out);
  if (!inside.startsWith("..") && inside !== out) throw new Error("Pick a folder outside the checkout.");
  if (!/^https:\/\/[^/\s]+\/$/.test(siteUrl) || siteUrl.includes("YOUR-SITE")) throw new Error("siteUrl has to be the https:// address of your site.");
  const own = /^https:\/\/[^/\s"]+\/$/.test(landingUrl) && !landingUrl.includes("YOUR-") ? landingUrl : "";
  // Only a folder this script made itself is emptied.
  if (existsSync(out) && readdirSync(out).length && !existsSync(join(out, marker))) throw new Error("That folder holds something else: " + out);
  // The folder itself stays, because a local server may be showing it.
  mkdirSync(out, { recursive: true });
  // .vercel links the folder to its project online, so the next publish goes to the same address.
  for (const name of readdirSync(out)) if (name !== ".vercel") rmSync(join(out, name), { recursive: true, force: true });
  writeFileSync(join(out, marker), "");
  // feel.js finds its sounds beside itself.
  const used = new Set(["vendor/OFL-gabarito.txt", "vendor/OFL-doto.txt", "sounds/boop.mp3", "sounds/ping.mp3", "sounds/README.md"]);
  for (const page of pages) {
    const text = readFileSync(join(root, "landing", page), "utf8").replaceAll("../site/#peek", siteUrl + "#peek").replaceAll("../site/us-here.apk", siteUrl + "us-here.apk")
      .replace(/\.\.\/site\/([\w./-]+)/g, (whole, file) => { used.add(file); return "./app/" + file; })
      .replace(/(property="og:image" content=")\.\//, (whole, start) => own ? start + own : whole);
    writeFileSync(join(out, page), text);
  }
  for (const file of used) cpSync(join(root, "site", file), join(out, "app", file));
  for (const file of assets) cpSync(join(root, "landing", file), join(out, file));
  const headers = {
    "Content-Security-Policy": "frame-ancestors 'self'", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), geolocation=(), microphone=(), payment=(), usb=(), browsing-topics=()", "Strict-Transport-Security": "max-age=31536000", "Cross-Origin-Opener-Policy": "same-origin"
  };
  writeFileSync(join(out, "vercel.json"), JSON.stringify({
    $schema: "https://openapi.vercel.sh/vercel.json", git: { deploymentEnabled: false },
    headers: [{ source: "/(.*)", headers: Object.entries(headers).map(([key, value]) => ({ key, value })) }]
  }, null, 2) + "\n");
  return [...pages, ...assets, ...[...used].map((file) => "app/" + file)];
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const folder = process.argv[2], settings = join(root, "android", "us-here.properties");
  if (!folder || !existsSync(settings)) {
    console.error(folder ? "android/us-here.properties is missing. The README says what goes in." : "Say where: node tools/stage-landing.mjs ../us-here-landing/site");
    process.exit(1);
  }
  const read = readProperties(readFileSync(settings, "utf8"));
  const files = stageLanding(folder, (read.siteUrl ?? "").replace(/\/*$/, "/"), (read.landingUrl ?? "").replace(/\/*$/, "/"));
  console.log(files.length + " files are ready in " + resolve(folder));
}
