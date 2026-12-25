// Sends notifications to the pair's phones. Turn "Verify JWT" off for this one: it checks its callers itself.
// A signed-in member calls it after posting a photo, to nudge the other, after asking for something and answering,
// and after anything else they send: a song, a plan, a promise, an answer, a note, a new outfit or album photos.
// A scheduled job calls it every five minutes for the reminders and for asks set for later.
// Secrets: PUSH_PUBLIC_KEY, PUSH_PRIVATE_KEY, PUSH_SITE (the app's https address) and NOTIFY_SECRET.
// The Android app's phones go through Firebase instead, with FCM_SERVICE_ACCOUNT: the service account file from the Firebase project, whole.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import * as webpush from "npm:web-push@4.0.0";

type Phone = { endpoint: string; p256dh: string; auth: string };
type Notice = { title: string; body: string; tag: string; open: "today" | "ahead" | "shoot" | "ask" | "note" | "promises" | "question" | "us" | "days" };

// Only real push services are ever contacted, whatever address a phone registers.
const services = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
export function trusted(endpoint: string) {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && !url.port && !url.username && services.test(url.hostname);
  } catch {
    return false;
  }
}

export function photoNotice(name: string, bothIn: boolean): Notice {
  const who = name || "They";
  return { title: who + (name ? " is in." : "’re in."), body: bothIn ? "Both photos are here." : "Send yours to see it.", tag: "photo", open: bothIn ? "today" : "shoot" };
}
// The reminder asks for as little as possible. A different line each day, so it never turns into wallpaper.
const easy = ["Your ceiling counts.", "No need to look good.", "Ten seconds, any angle.", "Whatever is in front of you.", "Blurry is fine.", "Your lunch, your shoes, your desk.", "Just show where you are."];
export function eveningNotice(title: string | null, starts: string | null, photoOpen: boolean, partner = "", partnerIn = false, day = Math.floor(Date.now() / 864e5)): Notice {
  const [hour, minute] = (starts ?? "").split(":").map(Number);
  const time = starts ? ", " + (hour % 12 || 12) + (minute ? ":" + String(minute).padStart(2, "0") : "") + (hour < 12 ? " AM" : " PM") : "";
  if (title) return { title: "Tomorrow: " + title.slice(0, 80) + time, body: photoOpen ? "Today’s photo is still open, too." : "It’s in Days, under Ahead.", tag: "evening", open: "ahead" };
  if (partnerIn) return { title: partner ? partner + " is waiting on you." : "They’re waiting on you.", body: "Send yours to see theirs.", tag: "evening", open: "shoot" };
  return { title: "Photo time.", body: easy[day % easy.length], tag: "evening", open: "shoot" };
}
export function nudgeNotice(name: string): Notice {
  return { title: name ? name + " misses your face." : "Someone misses your face.", body: "One tap, one photo.", tag: "nudge", open: "shoot" };
}

// Only the ready-made kinds are named. Someone's own words could be private, and a lock screen isn't.
const asked: Record<string, string> = {
  hug: "wants a hug.", kiss: "wants a kiss.", call: "wants to hear your voice.", come: "wants you here.", food: "is hungry.", date: "wants a date night.", quiet: "needs some quiet.", thinking: "is thinking of you.",
  water: "says: drink some water.", eat: "says: go eat something.", sleep: "says: go to sleep.", home: "says: text when you’re home.", note: "left you a note."
};
const tag = (id: string) => "ask-" + id.slice(0, 8);
export function askNotice(name: string, kind: string, id: string): Notice {
  return { title: (name || "Someone") + " " + (asked[kind] ?? "asked you for something."), body: asked[kind] && kind !== "note" ? "Tap to answer." : "Open it to read it.", tag: tag(id), open: kind === "note" ? "note" : "ask" };
}
export function answerNotice(name: string, kind: string, said: string, id: string): Notice {
  return { title: (name || "They") + (said === "yes" ? (name ? " is on it." : "’re on it.") : " said later."), body: said === "yes" ? "You asked, they answered." : "They saw it.", tag: tag(id), open: "today" };
}

// Everything else the other one sends. Only the sender's name and a plan's or a day's title, never their words.
export const newsKinds = ["song", "plan", "promise", "answer", "note", "look", "album", "shot"];
const dayName = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const clock = (starts: string | null) => {
  if (!starts) return "";
  const [hour, minute] = starts.split(":").map(Number);
  return (hour % 12 || 12) + (minute ? ":" + String(minute).padStart(2, "0") : "") + (hour < 12 ? " AM" : " PM");
};
type News = { title: string | null; day: string | null; starts: string | null; many: number | null; flag: boolean | null };
export function newsNotice(name: string, kind: string, ref: string, row: News): Notice {
  const who = name || "They", short = (text: string | null) => (text ?? "").slice(0, 60), own = kind + "-" + ref.slice(0, 8);
  switch (kind) {
    case "song": return { title: who + " sent you a song.", body: "Open it to listen.", tag: "song", open: "today" };
    case "plan": {
      const when = row.day ? dayName.format(new Date(row.day + "T00:00:00Z")) + (row.starts ? ", " + clock(row.starts) : "") : "";
      return { title: who + " planned a date: " + short(row.title), body: when ? when + ". It’s in Days, under Ahead." : "No day yet. It’s in Days, under Ahead.", tag: own, open: "ahead" };
    }
    case "promise": return {
      title: who + (row.title === "partner" ? " wrote down your promise." : row.title === "both" ? " wrote down a promise for you both." : " made you a promise."),
      body: "It’s in Promises.", tag: own, open: "promises"
    };
    case "answer": return { title: who + " answered today’s question.", body: row.flag ? "Both answers are in." : "Answer yours to see theirs.", tag: "answer", open: "question" };
    case "note": return { title: who + " wrote on a photo.", body: "Open it to read it.", tag: "note", open: "today" };
    case "look": return { title: who + " dressed you up.", body: "Come see your new look.", tag: "look", open: "us" };
    case "album": {
      const many = row.many ?? 1;
      return { title: who + " added " + (many === 1 ? "a photo" : many + " photos") + " to " + (short(row.title) || "a day") + ".", body: "It’s in Days.", tag: own, open: "days" };
    }
    // Takes the first photo's place, so the lock screen shows one line about today's photos.
    default: return { title: who + " sent another photo.", body: "Open it to see today’s photos.", tag: "photo", open: "today" };
  }
}

// The Android app draws the site in a web view, which can't take web pushes, so its phones get the same notice through Firebase.
// A phone of the app is saved as "fcm:" and its token. Google wants a signed request for a short-lived key first, kept until it runs out.
type Account = { project_id: string; client_email: string; private_key: string };
export function firebaseAccount(text: string | undefined): Account | null {
  try {
    const found = JSON.parse(text ?? "null");
    return found && /^[a-z0-9-]{4,40}$/.test(found.project_id) && /^[^@\s]+@[\w.-]+$/.test(found.client_email) && /-----BEGIN PRIVATE KEY-----/.test(found.private_key) ? found : null;
  } catch {
    return null;
  }
}
const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
let googleKey: { token: string; until: number; who: string } | null = null;
async function googleToken(account: Account) {
  if (googleKey && googleKey.who === account.client_email && googleKey.until > Date.now() + 60_000) return googleKey.token;
  const now = Math.floor(Date.now() / 1000), words = new TextEncoder();
  const part = (value: unknown) => base64url(words.encode(JSON.stringify(value)));
  const unsigned = part({ alg: "RS256", typ: "JWT" }) + "." + part({ iss: account.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 });
  const der = Uint8Array.from(atob(account.private_key.replace(/-----[A-Z ]+-----|\s/g, "")), (letter) => letter.charCodeAt(0));
  const signer = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", signer, words.encode(unsigned)));
  const reply = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, redirect: "error", signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: unsigned + "." + base64url(signature) })
  });
  if (!reply.ok) { await reply.body?.cancel(); throw new Error("google " + reply.status); }
  const { access_token: token, expires_in: lasts } = await reply.json();
  if (typeof token !== "string") throw new Error("google");
  googleKey = { token, until: Date.now() + Math.min(Number(lasts) || 3600, 3600) * 1000, who: account.client_email };
  return token;
}
// Sent as data, so the app draws it itself: its own icon, color and tag, and a tap opens the right place.
export async function sendToApp(phone: Phone, notice: Notice): Promise<"sent" | "gone" | "failed"> {
  const account = firebaseAccount(Deno.env.get("FCM_SERVICE_ACCOUNT"));
  const token = phone.endpoint.slice(4);
  if (!account || !/^[A-Za-z0-9_:-]{20,500}$/.test(token)) return "failed";
  const message = { message: { token, data: { title: notice.title, body: notice.body, tag: notice.tag, open: notice.open }, android: { priority: "HIGH", ttl: "14400s", collapse_key: notice.tag.slice(0, 60) } } };
  const push = async () => {
    const reply = await fetch("https://fcm.googleapis.com/v1/projects/" + account.project_id + "/messages:send", {
      method: "POST", headers: { authorization: "Bearer " + await googleToken(account), "content-type": "application/json" }, body: JSON.stringify(message), redirect: "error", signal: AbortSignal.timeout(10_000)
    });
    const said = reply.ok ? "" : await reply.text().catch(() => "");
    if (reply.ok) await reply.body?.cancel();
    return { status: reply.status, said };
  };
  // One more try if the service stumbles, or if the short-lived key ran out early.
  let reply = await push().catch(() => null);
  if (!reply || reply.status >= 500 || reply.status === 401) {
    if (reply?.status === 401) googleKey = null;
    reply = await push();
  }
  if (reply.status === 200) return "sent";
  // The app was removed, or the phone made a new token: this one will never work again.
  if (reply.status === 404 || /UNREGISTERED|registration token is not a valid/i.test(reply.said)) return "gone";
  console.error("notify", "app", reply.status);
  return "failed";
}

// Compares without giving away how much of a guess was right.
async function same(first: string, second: string) {
  const [a, b] = await Promise.all([first, second].map(async (text) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))));
  return a.reduce((sum, byte, index) => sum | (byte ^ b[index]), 0) === 0;
}
const serverKey = () => {
  try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "").default as string; } catch { return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"); }
};

export async function handle(request: Request): Promise<Response> {
  const headers = {
    "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", vary: "access-control-request-headers", "cache-control": "no-store",
    "access-control-allow-headers": request.headers.get("access-control-request-headers") ?? "authorization, x-client-info, apikey, content-type"
  };
  const answer = (body: unknown, status = 200) => Response.json(body, { status, headers });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return answer({ problem: "bad" }, 405);

  const url = Deno.env.get("SUPABASE_URL"), key = serverKey(), secret = Deno.env.get("NOTIFY_SECRET");
  const publicKey = Deno.env.get("PUSH_PUBLIC_KEY"), privateKey = Deno.env.get("PUSH_PRIVATE_KEY"), subject = Deno.env.get("PUSH_SITE");
  if (!url || !key || !publicKey || !privateKey || !subject) return answer({ problem: "setup" }, 500);
  const server = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const given = request.headers.get("x-notify-secret");
  let phones: { phone: Phone; notice: Notice }[];
  if (given !== null) {
    if (!secret || secret.length < 24 || !(await same(given, secret))) return answer({ problem: "member" }, 403);
    const { data, error } = await server.rpc("claim_evening_notices");
    if (error) return answer({ problem: "busy" }, 500);
    phones = data.map((row: any) => ({ phone: row, notice: eveningNotice(row.plan_title, row.plan_starts, row.photo_open, row.partner_name, row.partner_in) }));
    // Without asks.sql this part stays quiet and the reminders still go out.
    const asks = await server.rpc("claim_asks");
    for (const row of asks.data ?? []) phones.push({ phone: row, notice: askNotice(row.from_name, row.kind, row.ask_id) });
  } else {
    const token = request.headers.get("authorization")?.replace(/^Bearer /i, "");
    if (!token) return answer({ problem: "member" }, 401);
    const { data: person, error: unknown } = await server.auth.getUser(token);
    if (unknown || !person.user) return answer({ problem: "member" }, 401);
    const { nudge, ask, answer: reply, news, ref, shot } = await request.json().catch(() => ({}));
    const id = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
    const said = (kind: string, value: unknown) => typeof value === "string" && value.length > 0 && value.length <= 400 && newsKinds.includes(kind);
    const claimNews = async (kind: string, value: string) => {
      const { data, error } = await server.rpc("claim_news", { p_from: person.user.id, p_kind: kind, p_ref: value });
      if (error) throw error;
      return (data ?? []).map((row: any) => ({ phone: row, notice: newsNotice(row.from_name, kind, value, row) }));
    };
    if (news !== undefined) {
      if (!said(String(news), ref)) return answer({ problem: "bad" }, 400);
      try { phones = await claimNews(news, ref); } catch { return answer({ problem: "busy" }, 500); }
    } else if (ask !== undefined || reply !== undefined) {
      if (!id.test(String(ask ?? reply))) return answer({ problem: "bad" }, 400);
      const { data, error } = ask !== undefined ? await server.rpc("claim_asks", { p_from: person.user.id, p_id: ask }) : await server.rpc("claim_answer", { p_from: person.user.id, p_id: reply });
      if (error) return answer({ problem: "busy" }, 500);
      phones = data.map((row: any) => ({ phone: row, notice: ask !== undefined ? askNotice(row.from_name, row.kind, row.ask_id) : answerNotice(row.from_name, row.kind, row.answer, row.ask_id) }));
    } else if (nudge === true) {
      const { data, error } = await server.rpc("claim_nudge", { p_from: person.user.id });
      if (error) return answer({ problem: "busy" }, 500);
      if (!data.length || data[0].problem) return answer({ ok: false, reason: data[0]?.problem ?? "nobody" });
      phones = data.map((row: any) => ({ phone: row, notice: nudgeNotice(row.from_name) }));
    } else {
      // The database decides: only a member with a photo today, and only once a day.
      const { data, error } = await server.rpc("claim_photo_notice", { p_from: person.user.id });
      if (error) return answer({ problem: "busy" }, 500);
      phones = data.map((row: any) => ({ phone: row, notice: photoNotice(row.from_name, row.both_in) }));
      // The first photo of the day was told before, so this one is another.
      if (!phones.length && said("shot", shot)) {
        try { phones = await claimNews("shot", shot); } catch { return answer({ problem: "busy" }, 500); }
      }
    }
  }

  const results = await Promise.all(phones.map(async ({ phone, notice }) => {
    if (phone.endpoint.startsWith("fcm:")) {
      const said = await sendToApp(phone, notice).catch(() => "failed");
      if (said === "gone") await server.rpc("forget_notice_device", { p_endpoint: phone.endpoint, p_key: phone.p256dh });
      else if (said === "failed") console.error("notify", "app failed");
      return said === "sent";
    }
    if (!trusted(phone.endpoint)) return false;
    try {
      const details = webpush.generateRequestDetails({ endpoint: phone.endpoint, keys: { p256dh: phone.p256dh, auth: phone.auth } }, JSON.stringify(notice),
        { TTL: 4 * 3600, topic: notice.tag, vapidDetails: { subject, publicKey, privateKey } });
      const { "Content-Length": _length, ...sent } = details.headers as Record<string, string>;
      const push = async () => {
        const reply = await fetch(details.endpoint, { method: "POST", headers: sent, body: details.body, redirect: "error", signal: AbortSignal.timeout(10_000) });
        await reply.body?.cancel();
        return reply;
      };
      // One more try if the service stumbles. The tag makes a second copy replace the first.
      let reply = await push().catch(() => null);
      if (!reply || reply.status >= 500) reply = await push();
      if (reply.status === 404 || reply.status === 410) await server.rpc("forget_notice_device", { p_endpoint: phone.endpoint, p_key: phone.p256dh });
      else if (!reply.ok) console.error("notify", reply.status);
      return reply.ok;
    } catch {
      // Never log the address or the message.
      console.error("notify", "failed");
      return false;
    }
  }));
  // How many went out is between the function and the scheduler. A member only learns that it ran.
  return answer(given !== null ? { sent: results.filter(Boolean).length } : { ok: true });
}

Deno.serve(handle);
