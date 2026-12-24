// Hands out short-lived links to more photo stores, for originals that don't fit in the first one. It fills them one after another.
// Works with any S3-compatible store, such as Cloudflare R2 or Backblaze B2. The photos themselves never pass through here.
// Turn "Verify JWT" off for this one: it checks its callers itself.
// Secrets: STORE_ENDPOINT (https://...), STORE_REGION, STORE_BUCKET, STORE_KEY_ID, STORE_KEY and, if not 10, STORE_GB: uploads stop there, so a free plan stays free.
// A second one is STORE_2_ENDPOINT, STORE_2_REGION and so on, up to STORE_5_. Never renumber a store that holds photos.
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const file = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\/far\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}-original$/;

const bytes = (text: string) => new TextEncoder().encode(text);
const hex = (data: ArrayBuffer) => [...new Uint8Array(data)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
const encode = (text: string) => encodeURIComponent(text).replace(/[!'()*]/g, (letter) => "%" + letter.charCodeAt(0).toString(16).toUpperCase());
async function hmac(key: BufferSource, text: string) {
  return crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), bytes(text));
}
/** A link that allows one method on one file for a while: AWS Signature Version 4 in the address. A version in the address is signed too. */
export async function link(method: string, address: string, seconds: number, store: { region: string; id: string; key: string }, now = new Date()) {
  const url = new URL(address), stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, ""), day = stamp.slice(0, 8), scope = day + "/" + store.region + "/s3/aws4_request";
  const query = [["X-Amz-Algorithm", "AWS4-HMAC-SHA256"], ["X-Amz-Credential", store.id + "/" + scope], ["X-Amz-Date", stamp], ["X-Amz-Expires", String(seconds)], ["X-Amz-SignedHeaders", "host"], ...url.searchParams]
    .map(([name, value]) => encode(name) + "=" + encode(value)).join("&");
  const request = [method, url.pathname, query, "host:" + url.host + "\n", "host", "UNSIGNED-PAYLOAD"].join("\n");
  const wanted = ["AWS4-HMAC-SHA256", stamp, scope, hex(await crypto.subtle.digest("SHA-256", bytes(request)))].join("\n");
  let key: BufferSource = bytes("AWS4" + store.key);
  for (const part of [day, store.region, "s3", "aws4_request"]) key = await hmac(key, part);
  return url.origin + url.pathname + "?" + query + "&X-Amz-Signature=" + hex(await hmac(key, wanted));
}

const serverKey = () => {
  try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "").default as string; } catch { return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""; }
};

export async function handle(request: Request): Promise<Response> {
  const headers = {
    "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", vary: "access-control-request-headers", "cache-control": "no-store",
    "access-control-allow-headers": request.headers.get("access-control-request-headers") ?? "authorization, x-client-info, apikey, content-type"
  };
  const answer = (body: unknown, status = 200) => Response.json(body, { status, headers });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return answer({ problem: "bad" }, 405);
  const env = (name: string) => Deno.env.get(name) ?? "";
  const stores = ["STORE_", "STORE_2_", "STORE_3_", "STORE_4_", "STORE_5_"].map((name) => ({
    region: env(name + "REGION") || "auto", id: env(name + "KEY_ID"), key: env(name + "KEY"), home: env(name + "ENDPOINT").replace(/\/+$/, "") + "/" + env(name + "BUCKET"),
    ready: Boolean(env(name + "KEY_ID") && env(name + "KEY") && env(name + "BUCKET") && env(name + "ENDPOINT").startsWith("https://")), limit: (Number(env(name + "GB")) || 10) * 1e9
  }));
  if (!stores.some((store) => store.ready)) return answer({ problem: "setup" }, 500);
  const server = createClient(env("SUPABASE_URL"), serverKey(), { auth: { persistSession: false, autoRefreshToken: false } });

  const token = request.headers.get("authorization")?.replace(/^Bearer /i, "");
  if (!token) return answer({ problem: "member" }, 401);
  const { data: person, error: unknown } = await server.auth.getUser(token);
  if (unknown || !person.user) return answer({ problem: "member" }, 401);

  const { put, done, get, drop, bytes: size } = await request.json().catch(() => ({}));
  const path = String(put ?? done ?? get ?? drop ?? "");
  if (!file.test(path)) return answer({ problem: "path" }, 400);

  if (put !== undefined) {
    if (!Number.isInteger(size) || size < 1 || size > 50_000_000) return answer({ problem: "size" }, 400);
    // A store that isn't set up has no room at all.
    const { data, error } = await server.rpc("claim_place", { p_from: person.user.id, p_path: path, p_bytes: size, p_limits: stores.map((store) => store.ready ? store.limit : 0) });
    if (error) return answer({ problem: "busy" }, 500);
    if (data === "have") return answer({ have: true });
    const store = stores[Number(data) - 1];
    if (!store) return answer({ problem: data }, data === "full" ? 409 : 403);
    return answer({ url: await link("PUT", store.home + "/" + path, 900, store) });
  }
  if (done !== undefined) {
    // The store says what arrived, not the phone.
    if (!path.startsWith(person.user.id + "/")) return answer({ problem: "path" }, 403);
    const { data: place, error: unknown } = await server.rpc("place_of_upload", { p_from: person.user.id, p_path: path }), store = stores[Number(place) - 1];
    if (unknown || !store?.ready) return answer({ problem: "missing" }, unknown ? 500 : 409);
    const found = await fetch(await link("HEAD", store.home + "/" + path, 60, store), { method: "HEAD", redirect: "error", signal: AbortSignal.timeout(10_000) }).catch(() => null);
    const held = Number(found?.headers.get("content-length"));
    if (!found?.ok || !(held > 0)) return answer({ problem: "missing" }, 409);
    const { data, error } = await server.rpc("confirm_room", { p_from: person.user.id, p_path: path, p_bytes: held });
    return error || !data ? answer({ problem: "busy" }, 500) : answer({ ok: true });
  }
  // Someone who erases everything clears their own files, and only in the minutes after typing the password. account.sql asks for the same.
  const typed = drop === undefined || JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).amr?.some((way: { method?: string; timestamp?: number }) => way.method === "password" && Number(way.timestamp) > Date.now() / 1000 - 600);
  if (!typed || drop !== undefined && !path.startsWith(person.user.id + "/")) return answer({ problem: "password" }, 403);
  const { data, error } = await server.rpc("place_of_file", { p_from: person.user.id, p_path: path }), store = stores[Number(data) - 1];
  if (error) return answer({ problem: "busy" }, 500);
  if (drop !== undefined && store?.ready) {
    // Backblaze only hides a file that is deleted by its name. Deleted by its version, it is gone.
    const reach = async (method: string, version = "") => fetch(await link(method, store.home + "/" + path + version, 60, store), { method, redirect: "error", signal: AbortSignal.timeout(10_000) }).catch(() => null);
    const found = await reach("HEAD"), version = found?.headers.get("x-amz-version-id");
    const gone = found?.ok ? await reach("DELETE", version ? "?versionId=" + encode(version) : "") : found;
    return gone?.ok || gone?.status === 404 ? answer({ ok: true }) : answer({ problem: "busy" }, 502);
  }
  return store?.ready ? answer({ url: await link("GET", store.home + "/" + path, 300, store) }) : answer({ problem: "missing" }, 404);
}

Deno.serve(handle);
