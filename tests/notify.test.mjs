// Runs the notification sender with stand-ins for Supabase, the push library and the internet. Nothing leaves this machine.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const stand = globalThis.stand = { calls: [], rows: {}, person: { id: "me" }, sent: [], app: [], google: [] };
const modules = {
  "supabase-js": "export const createClient = (url, key) => ({ auth: { getUser: async () => stand.person ? { data: { user: stand.person }, error: null } : { data: { user: null }, error: {} } }, rpc: async (name, args) => { stand.calls.push([name, args, key]); return { data: stand.rows[name] ?? [], error: null }; } });",
  "web-push": "export const generateRequestDetails = (phone, body, options) => ({ endpoint: phone.endpoint, body, headers: { TTL: options.TTL, 'Content-Length': 1 } });"
};
registerHooks({
  resolve(specifier, context, next) {
    if (!specifier.startsWith("npm:")) return next(specifier, context);
    return { url: "data:text/javascript," + encodeURIComponent(modules[Object.keys(modules).find((name) => specifier.includes(name))]), shortCircuit: true };
  }
});
const secret = "a-long-enough-test-secret-value";
const env = { SUPABASE_URL: "https://project.test", SUPABASE_SECRET_KEYS: '{"default":"server-key"}', NOTIFY_SECRET: secret, PUSH_PUBLIC_KEY: "p", PUSH_PRIVATE_KEY: "q", PUSH_SITE: "https://app.test" };
globalThis.Deno = { env: { get: (name) => env[name] }, serve() {} };
let status = 201, appStatus = 200;
globalThis.fetch = async (url, options) => {
  if (url === "https://oauth2.googleapis.com/token") { stand.google.push(String(options.body)); return Response.json({ access_token: "google-key", expires_in: 3600 }); }
  if (String(url).startsWith("https://fcm.googleapis.com/v1/")) {
    stand.app.push([url, options.headers.authorization, JSON.parse(options.body)]);
    return new Response(appStatus === 200 ? "{}" : '{"error":{"status":"NOT_FOUND","details":[{"errorCode":"UNREGISTERED"}]}}', { status: appStatus });
  }
  stand.sent.push([url, JSON.parse(options.body)]);
  return new Response(null, { status });
};
const { handle, trusted, photoNotice, eveningNotice, nudgeNotice, askNotice, answerNotice } = await import("../supabase/functions/notify/index.ts");
const call = async (headers, body = "{}") => { stand.calls = []; stand.sent = []; const reply = await handle(new Request("https://project.test/functions/v1/notify", { method: "POST", headers, body })); return [reply.status, await reply.json()]; };
const phone = (host) => ({ endpoint: "https://" + host + "/x", p256dh: "k", auth: "a" });

test("callers are checked before the database is asked for anything", async () => {
  assert.equal((await call({}))[0], 401);
  stand.person = null;
  assert.equal((await call({ authorization: "Bearer nobody" }))[0], 401);
  stand.person = { id: "me" };
  for (const guess of ["", "wrong", secret + "x"]) assert.equal((await call({ "x-notify-secret": guess, authorization: "Bearer me" }))[0], 403);
  assert.equal(stand.calls.length, 0);
  env.NOTIFY_SECRET = "";
  assert.equal((await call({ "x-notify-secret": "" }))[0], 403);
  env.NOTIFY_SECRET = secret;
});

test("a photo tells the partner, and only real push services are contacted", async () => {
  stand.rows.claim_photo_notice = [phone("web.push.apple.com"), phone("fcm.googleapis.com"), phone("169.254.169.254"), phone("push.apple.com.example.com")].map((row) => ({ ...row, from_name: "Sam", both_in: false }));
  const [code, body] = await call({ authorization: "Bearer me" });
  assert.deepEqual([code, body], [200, { ok: true }]);
  assert.deepEqual(stand.calls[0], ["claim_photo_notice", { p_from: "me" }, "server-key"]);
  assert.deepEqual(stand.sent.map(([url]) => new URL(url).hostname), ["web.push.apple.com", "fcm.googleapis.com"]);
  assert.deepEqual(stand.sent[0][1], { title: "Sam is in.", body: "Send yours to see it.", tag: "photo", open: "shoot" });
  assert.equal(trusted("http://web.push.apple.com/x"), false);
  assert.equal(trusted("https://web.push.apple.com:8443/x"), false);
});

test("the scheduler sends evenings, and a phone that is gone is forgotten", async () => {
  stand.rows.claim_evening_notices = [{ ...phone("fcm.googleapis.com"), plan_title: "Night market", plan_starts: "18:30:00", photo_open: true }];
  assert.deepEqual(await call({ "x-notify-secret": secret }), [200, { sent: 1 }]);
  assert.equal(stand.sent[0][1].title, "Tomorrow: Night market, 6:30 PM");
  status = 410;
  assert.deepEqual(await call({ "x-notify-secret": secret }), [200, { sent: 0 }]);
  assert.deepEqual(stand.calls.at(-1).slice(0, 2), ["forget_notice_device", { p_endpoint: "https://fcm.googleapis.com/x", p_key: "k" }]);
  status = 503;
  assert.deepEqual(await call({ "x-notify-secret": secret }), [200, { sent: 0 }]);
  assert.equal(stand.sent.length, 2);
  status = 201;
});

test("the Android app's phones go through Firebase, signed with the service account", async () => {
  const pair = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", pair.privateKey)).toString("base64");
  const app = { endpoint: "fcm:" + "t".repeat(30) + ":" + "u".repeat(120), p256dh: "fcm", auth: "fcm" };
  stand.rows.claim_photo_notice = [{ ...app, from_name: "Sam", both_in: true }, { ...phone("web.push.apple.com"), from_name: "Sam", both_in: true }];
  // Without the service account the app's phone is skipped, and the rest still go out.
  stand.app = [];
  assert.deepEqual(await call({ authorization: "Bearer me" }), [200, { ok: true }]);
  assert.deepEqual([stand.app.length, stand.sent.length], [0, 1]);
  env.FCM_SERVICE_ACCOUNT = JSON.stringify({ project_id: "us-here-test", client_email: "push@us-here-test.iam.gserviceaccount.com", private_key: "-----BEGIN PRIVATE KEY-----\n" + der.match(/.{1,64}/g).join("\n") + "\n-----END PRIVATE KEY-----\n" });
  assert.deepEqual(await call({ authorization: "Bearer me" }), [200, { ok: true }]);
  const [url, key, body] = stand.app[0];
  assert.equal(url, "https://fcm.googleapis.com/v1/projects/us-here-test/messages:send");
  assert.equal(key, "Bearer google-key");
  assert.deepEqual(body.message.data, { title: "Sam is in.", body: "Both photos are here.", tag: "photo", open: "today" });
  assert.equal(body.message.token, app.endpoint.slice(4));
  assert.equal(body.message.android.priority, "HIGH");
  // The request for Google's key is signed with the account's own key.
  const assertion = new URLSearchParams(stand.google[0]).get("assertion").split("."), read = (part) => Buffer.from(part, "base64url");
  assert.equal(JSON.parse(read(assertion[1])).iss, "push@us-here-test.iam.gserviceaccount.com");
  assert.ok(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", pair.publicKey, read(assertion[2]), new TextEncoder().encode(assertion[0] + "." + assertion[1])));
  // Google's key is kept, so the next notice doesn't ask again.
  await call({ authorization: "Bearer me" });
  assert.equal(stand.google.length, 1);
  // A phone whose app is gone is forgotten. A broken account file sends nothing and breaks nothing.
  appStatus = 404;
  await call({ authorization: "Bearer me" });
  assert.deepEqual(stand.calls.at(-1).slice(0, 2), ["forget_notice_device", { p_endpoint: app.endpoint, p_key: "fcm" }]);
  appStatus = 200;
  env.FCM_SERVICE_ACCOUNT = "{not json";
  stand.app = [];
  assert.deepEqual(await call({ authorization: "Bearer me" }), [200, { ok: true }]);
  assert.deepEqual([stand.app.length, stand.sent.length], [0, 1]);
  delete env.FCM_SERVICE_ACCOUNT;
});

test("the words fit each case", () => {
  assert.equal(photoNotice("", true).title, "They’re in.");
  assert.equal(eveningNotice(null, null, true).open, "shoot");
  assert.equal(eveningNotice(null, null, true, "Sam", true).title, "Sam is waiting on you.");
  assert.notEqual(eveningNotice(null, null, true, "", false, 1).body, eveningNotice(null, null, true, "", false, 2).body);
  assert.equal(nudgeNotice("").title, "Someone misses your face.");
  assert.equal(eveningNotice("Brunch", "00:00:00", false).title, "Tomorrow: Brunch, 12 AM");
  assert.equal(eveningNotice("Brunch", null, false).title, "Tomorrow: Brunch");
});

test("a nudge goes out once, and says why when it can't", async () => {
  stand.rows.claim_nudge = [{ ...phone("fcm.googleapis.com"), from_name: "Sam", problem: null }];
  assert.deepEqual(await call({ authorization: "Bearer me" }, '{"nudge":true}'), [200, { ok: true }]);
  assert.deepEqual(stand.calls[0].slice(0, 2), ["claim_nudge", { p_from: "me" }]);
  assert.equal(stand.sent[0][1].open, "shoot");
  stand.rows.claim_nudge = [{ endpoint: null, problem: "done" }];
  assert.deepEqual(await call({ authorization: "Bearer me" }, '{"nudge":true}'), [200, { ok: false, reason: "done" }]);
  assert.equal(stand.sent.length, 0);
});

test("an ask and its answer each go to the other person", async () => {
  const id = "0a0a0a0a-0000-4000-8000-000000000001";
  stand.rows.claim_asks = [{ ...phone("fcm.googleapis.com"), from_name: "Sam", ask_id: id, kind: "hug" }];
  assert.deepEqual(await call({ authorization: "Bearer me" }, JSON.stringify({ ask: id })), [200, { ok: true }]);
  assert.deepEqual(stand.calls[0].slice(0, 2), ["claim_asks", { p_from: "me", p_id: id }]);
  assert.deepEqual(stand.sent[0][1], { title: "Sam wants a hug.", body: "Tap to answer.", tag: "ask-0a0a0a0a", open: "ask" });
  stand.rows.claim_answer = [{ ...phone("fcm.googleapis.com"), from_name: "", ask_id: id, kind: "hug", answer: "yes" }];
  await call({ authorization: "Bearer me" }, JSON.stringify({ answer: id }));
  assert.equal(stand.sent[0][1].title, "They’re on it.");
  assert.equal((await call({ authorization: "Bearer me" }, '{"ask":"1 or 1=1"}'))[0], 400);
  assert.equal(stand.calls.length, 0);
  // Their own words never reach a lock screen.
  assert.equal(askNotice("Sam", "own", id).title, "Sam asked you for something.");
  assert.equal(answerNotice("Sam", "own", "later", id).title, "Sam said later.");
  stand.rows.claim_asks = [];
});

test("everything else they send is told by kind, never in their words", async () => {
  const id = "0b0b0b0b-0000-4000-8000-000000000002", row = (more) => ({ ...phone("fcm.googleapis.com"), from_name: "Sam", title: null, day: null, starts: null, many: null, flag: null, ...more });
  stand.rows.claim_news = [row({ title: "Ramen night", day: "2027-01-04", starts: "19:30:00" })];
  assert.deepEqual(await call({ authorization: "Bearer me" }, JSON.stringify({ news: "plan", ref: id })), [200, { ok: true }]);
  assert.deepEqual(stand.calls[0].slice(0, 2), ["claim_news", { p_from: "me", p_kind: "plan", p_ref: id }]);
  assert.deepEqual(stand.sent[0][1], { title: "Sam planned a date: Ramen night", body: "Mon, Jan 4, 7:30 PM. It’s in Days, under Ahead.", tag: "plan-0b0b0b0b", open: "ahead" });
  for (const [kind, more, title, open] of [
    ["song", {}, "Sam sent you a song.", "today"], ["promise", { title: "partner" }, "Sam wrote down your promise.", "promises"],
    ["answer", { flag: true }, "Sam answered today’s question.", "question"], ["note", {}, "Sam wrote on a photo.", "today"],
    ["look", {}, "Sam dressed you up.", "us"], ["album", { title: "Beach day", many: 3 }, "Sam added 3 photos to Beach day.", "days"]
  ]) {
    stand.rows.claim_news = [row(more)];
    await call({ authorization: "Bearer me" }, JSON.stringify({ news: kind, ref: kind === "answer" ? "2027-01-04" : id }));
    assert.deepEqual([stand.sent[0][1].title, stand.sent[0][1].open], [title, open]);
  }
  for (const bad of [{ news: "party", ref: id }, { news: "song" }, { news: "song", ref: "x".repeat(401) }]) assert.equal((await call({ authorization: "Bearer me" }, JSON.stringify(bad)))[0], 400);
  assert.equal(stand.calls.length, 0);
});

test("a later photo of the day says so, once the first was told", async () => {
  stand.rows.claim_photo_notice = [];
  stand.rows.claim_news = [{ ...phone("fcm.googleapis.com"), from_name: "", title: null, day: null, starts: null, many: null, flag: null }];
  await call({ authorization: "Bearer me" }, JSON.stringify({ shot: "me/daily/2027-01-04/x.jpg" }));
  assert.deepEqual(stand.calls.map(([name]) => name), ["claim_photo_notice", "claim_news"]);
  assert.deepEqual(stand.sent[0][1], { title: "They sent another photo.", body: "Open it to see today’s photos.", tag: "photo", open: "today" });
  await call({ authorization: "Bearer me" }, "{}");
  assert.deepEqual(stand.calls.map(([name]) => name), ["claim_photo_notice"]);
});
