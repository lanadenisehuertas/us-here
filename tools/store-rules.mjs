// Lets the app's address send photos to and fetch them from a Backblaze B2 bucket. Its web page can only allow fetching.
//   node tools/store-rules.mjs BUCKET-NAME https://your-site
// It asks for an application key and saves it nowhere. Backblaze only lets a key for all buckets change this rule,
// so make one for this, run this once, and delete that key again. Run it in your own terminal, never through a chat.
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export function rulesFor(address) {
  const site = new URL(address);
  if (site.protocol !== "https:" || site.pathname !== "/" || site.search || site.username) throw new Error("The address has to be https:// and your site's name, with nothing after it.");
  return [{ corsRuleName: "us-here", allowedOrigins: [site.origin], allowedOperations: ["s3_put", "s3_get", "s3_head"], allowedHeaders: ["content-type"], exposeHeaders: [], maxAgeSeconds: 3600 }];
}

async function ask(send, address, options) {
  const reply = await send(address, { ...options, redirect: "error" }), body = await reply.json().catch(() => ({}));
  if (!reply.ok) throw new Error("Backblaze said no: " + (body.message || body.code || reply.status));
  return body;
}

export async function setRules({ bucket, site, id, key }, send = fetch) {
  const corsRules = rulesFor(site);
  const account = await ask(send, "https://api.backblazeb2.com/b2api/v3/b2_authorize_account", { headers: { authorization: "Basic " + Buffer.from(id + ":" + key).toString("base64") } });
  const { apiUrl, capabilities = [] } = account.apiInfo.storageApi;
  if (!/^https:\/\/[a-z0-9.-]+\.backblazeb2\.com$/.test(apiUrl)) throw new Error("Backblaze gave an address that isn't its own.");
  if (!capabilities.includes("writeBuckets")) throw new Error("This key can't change buckets. Make one with access to all buckets, Read and Write.");
  const call = (name, body) => ask(send, apiUrl + "/b2api/v3/" + name, { method: "POST", headers: { authorization: account.authorizationToken, "content-type": "application/json" }, body: JSON.stringify({ accountId: account.accountId, ...body }) });
  const found = (await call("b2_list_buckets", { bucketName: bucket })).buckets?.[0];
  if (!found) throw new Error("There is no bucket called " + bucket + " in this account.");
  if (found.bucketType !== "allPrivate") throw new Error("This bucket is public. Make it private first.");
  // Only the rule changes. If someone else changed the bucket in between, Backblaze refuses.
  return (await call("b2_update_bucket", { bucketId: found.bucketId, ifRevisionIs: found.revision, corsRules })).corsRules;
}

// Reads a line without showing it.
function hidden(question) {
  return new Promise((done, stop) => {
    const { stdin, stdout } = process;
    let text = "";
    stdout.write(question);
    stdin.setRawMode(true).setEncoding("utf8").resume();
    const finish = (after) => { stdin.off("data", read).setRawMode(false).pause(); stdout.write("\n"); after(); };
    const read = (typed) => {
      for (const letter of typed) {
        if (letter === "\u0003") return finish(() => stop(new Error("Stopped. Nothing changed.")));
        if (letter === "\r" || letter === "\n") return finish(() => done(text.trim()));
        text = letter === "\b" || letter === "\u007f" ? text.slice(0, -1) : text + letter;
      }
    };
    stdin.on("data", read);
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [bucket, site] = process.argv.slice(2);
    if (!bucket || !site) throw new Error("Use it like this: node tools/store-rules.mjs BUCKET-NAME https://your-site");
    rulesFor(site);
    if (!process.stdin.isTTY) throw new Error("Run this in your own terminal window, so that the key stays with you.");
    const id = await hidden("keyID (stays hidden): "), key = await hidden("applicationKey (stays hidden): ");
    await setRules({ bucket, site, id, key });
    console.log("Done. " + new URL(site).origin + " may use " + bucket + ". Now delete that key in Backblaze.");
  } catch (problem) {
    console.error(problem.message);
    process.exitCode = 1;
  }
}
