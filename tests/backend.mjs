// A small copy of a Supabase project on this computer, for tests/pair.py. The database is a real Postgres with every SQL file of this repo in it,
// and each request runs as the person who sent it, so the rules in the SQL decide. Accounts, files and answers live only as long as the process.
// npm install --no-save @electric-sql/pglite && node tests/backend.mjs [port]
import { PGlite } from "@electric-sql/pglite";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const root = path.resolve(import.meta.dirname, ".."), site = path.join(root, "site"), port = Number(process.argv[2] ?? 8123), home = "http://localhost:" + port;
const checks = fs.readFileSync(path.join(root, "tests", "database.mjs"), "utf8");
const db = new PGlite();
// The same starting point and the same order as tests/database.mjs, so there is one list to keep.
await db.exec(checks.match(/await db\.exec\(`(create role anon[\s\S]*?)`\);/)[1]);
for (const name of checks.match(/for\(const f of \[(.*?)\]\)/)[1].match(/[\w-]+/g)) await db.exec(fs.readFileSync(path.join(root, name + ".sql"), "utf8"));
await db.exec(`create unique index on storage.objects (bucket_id, name);
  create function public.test_changed() returns trigger language plpgsql as $$ begin perform pg_notify('changed', json_build_object('table', tg_table_name, 'type', tg_op)::text); return null; end $$;
  do $$ declare t text; begin for t in select tablename from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' loop
    execute format('create trigger test_changed after insert or update or delete on public.%I for each statement execute function public.test_changed()', t); end loop; end $$;`);

const tokens = new Map(), files = new Map(), signed = new Map(), sockets = new Set(), log = [];
let down = false, quiet = false;
const quote = (value) => value === null || value === undefined ? "null" : "'" + String(value).replaceAll("'", "''") + "'";
const name = (word) => { if (!/^[a-z_][a-z0-9_]*$/.test(word)) throw problem(400, "PGRST100", "Bad name " + word); return '"' + word + '"'; };
const problem = (status, code, message, extra = {}) => Object.assign(new Error(message), { status, code, ...extra });
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** Runs one request as one person, all or nothing, like PostgREST does. The claims say when that person last typed the password. */
function as(person, work, since = 0) {
  return db.transaction(async (run) => {
    await run.exec(`set local role ${person ? "authenticated" : "anon"}; select set_config('request.jwt.claim.sub', ${quote(person ?? "")}, true), set_config('request.jwt.claims', ${quote(JSON.stringify(person ? { sub: person, amr: [{ method: "password", timestamp: since }] } : {}))}, true)`);
    return work(async (sql) => (await run.query(sql)).rows);
  });
}
const admin = async (sql) => (await db.query(sql)).rows;

// Accounts live in auth.users, so the SQL that moves or empties one is tested with it. The passwords are made up and stay as they are.
const account = async (test) => (await admin(`select id, email, encrypted_password password from auth.users where ${test}`))[0];
const byEmail = (email) => account(`email = ${quote(email)} and (banned_until is null or banned_until < now())`), byId = (id) => account(`id = ${quote(id)}`);
async function open(account) {
  const [{ id }] = await admin(`insert into auth.sessions (user_id) values (${quote(account.id)}) returning id`);
  return session(account, id, Math.floor(Date.now() / 1000));
}
function session(account, id, since) {
  const now = Math.floor(Date.now() / 1000), user = { id: account.id, aud: "authenticated", role: "authenticated", email: account.email, identities: [{ id: account.id }], app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  const access_token = [encode({ alg: "HS256", typ: "JWT" }), encode({ sub: account.id, role: "authenticated", iat: now, exp: now + 3600, session_id: id, amr: [{ method: "password", timestamp: since }] }), "test"].join("."), refresh_token = randomUUID();
  for (const token of [access_token, refresh_token]) tokens.set(token, { person: account.id, session: id, since });
  return { access_token, refresh_token, token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user };
}
const auth = {
  async signup({ body }) {
    if (await byEmail(body.email)) throw problem(422, "user_already_exists", "User already registered");
    const [{ answer }] = await admin("select public.guard_signups('{}') answer");
    if (answer.error) throw problem(answer.error.http_code, "hook", answer.error.message);
    const id = randomUUID();
    await admin(`insert into auth.users (id, email, encrypted_password) values (${quote(id)}, ${quote(body.email)}, ${quote(body.password)})`);
    return open(await byId(id));
  },
  async token({ body, query }) {
    if (query.get("grant_type") === "refresh_token") {
      const kept = tokens.get(body.refresh_token), alive = kept && (await admin(`select 1 from auth.sessions where id = ${quote(kept.session)}`)).length;
      if (!alive) throw problem(400, "refresh_token_not_found", "Invalid Refresh Token");
      return session(await byId(kept.person), kept.session, kept.since);
    }
    const account = await byEmail(body.email);
    if (!account || account.password !== body.password) throw problem(400, "invalid_credentials", "Invalid login credentials");
    return open(account);
  },
  async user({ body, person, method, token }) {
    if (!person || !(await byId(person))) throw problem(401, "no_authorization", "No session");
    if (method === "PUT" && body.email && await byEmail(body.email)) throw problem(422, "email_exists", "A user with this email address has already been registered");
    for (const [key, column] of method === "PUT" ? [["password", "encrypted_password"], ["email", "email"]] : []) if (body[key]) await admin(`update auth.users set ${column} = ${quote(body[key])} where id = ${quote(person)}`);
    return session(await byId(person), tokens.get(token).session, tokens.get(token).since).user;
  },
  async logout({ query, person, token }) {
    const mine = tokens.get(token)?.session, scope = query.get("scope");
    await admin(`delete from auth.sessions where user_id = ${quote(person)} and ${scope === "others" ? "id <>" : scope === "local" ? "id =" : "id is distinct from null or id ="} ${quote(mine)}`);
    return null;
  },
  async recover() { return {}; }
};

const comparisons = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "like" };
function where(query) {
  const found = [];
  for (const [key, text] of query) {
    if (["select", "order", "limit", "offset", "columns"].includes(key)) continue;
    const [, not, how, value] = /^(not\.)?(\w+)\.(.*)$/s.exec(text) ?? [];
    let test;
    if (comparisons[how]) test = `${name(key)} ${comparisons[how]} ${quote(value)}`;
    else if (how === "is" && value === "null") test = `${name(key)} is null`;
    else if (how === "in") test = `${name(key)} in (${value.slice(1, -1).split(",").map((one) => quote(one.replace(/^"|"$/g, ""))).join(",") || "null"})`;
    else throw problem(400, "PGRST100", "This copy doesn’t know the filter " + key + "=" + text);
    found.push(not ? `not (${test})` : test);
  }
  return found.length ? " where " + found.join(" and ") : "";
}
function columns(text, table) {
  return (text || "*").split(/,(?![^(]*\))/).map((one) => {
    const inside = /^(\w+)\((.*)\)$/.exec(one);
    if (inside) return `(select coalesce(json_agg(x), '[]') from (select ${columns(inside[2], inside[1])} from public.${name(inside[1])} where memory_id = public.${name(table)}.id) x) ${name(inside[1])}`;
    return one === "*" ? `public.${name(table)}.*` : name(one);
  }).join(", ");
}
async function rest({ method, route, query, body, person, since, headers }) {
  const wantsOne = /vnd\.pgrst\.object/.test(headers.accept ?? ""), back = /return=representation/.test(headers.prefer ?? "");
  const finish = (rows) => {
    if (!wantsOne) return rows;
    if (rows.length !== 1) throw problem(406, "PGRST116", "Cannot coerce the result to a single JSON object", { details: `The result contains ${rows.length} rows` });
    return rows[0];
  };
  if (route.startsWith("rpc/")) {
    const call = route.slice(4), given = body ?? {}, names = Object.keys(given), all = await admin(`select proretset, prorettype::regtype::text back, prokind, (select typtype from pg_type where oid = prorettype) made,
      (select json_object_agg(n, t::regtype::text) from unnest(proargnames[1:pronargs], proargtypes::oid[]) as x(n, t)) args, pronargs, pronargdefaults
      from pg_proc where pronamespace = 'public'::regnamespace and proname = ${quote(call)}`);
    // One name can have an older and a newer version with different arguments.
    const found = all.find((one) => names.every((key) => one.args?.[key]) && names.length >= one.pronargs - one.pronargdefaults), args = found?.args ?? {};
    if (!found) throw problem(404, "PGRST202", `Could not find the function public.${call}(${names.join(", ")}) in the schema cache`);
    const list = names.map((one) => `${name(one)} => ${given[one] === null ? "null" : quote(typeof given[one] === "object" ? JSON.stringify(given[one]) : given[one])}::${args[one]}`).join(", ");
    return as(person, async (run) => {
      if (found.proretset || found.made === "c") return finish((await run(`select coalesce(json_agg(x), '[]') answer from public.${name(call)}(${list}) x`))[0].answer);
      const [{ answer }] = await run(`select to_json(public.${name(call)}(${list})) answer`);
      return found.back === "void" ? null : { scalar: answer };
    }, since);
  }
  const table = route;
  return as(person, async (run) => {
    const select = columns(query.get("select"), table), rows = async (sql) => (await run(`with done as (${sql}) select coalesce(json_agg(done), '[]') answer from done`))[0].answer;
    if (method === "GET") {
      const order = query.get("order")?.split(",").map((one) => { const [column, way, blanks] = one.split("."); return name(column) + (way === "desc" ? " desc" : " asc") + (blanks === "nullslast" ? " nulls last" : blanks === "nullsfirst" ? " nulls first" : ""); });
      const limit = query.get("limit"), offset = query.get("offset");
      return finish((await run(`select coalesce(json_agg(x), '[]') answer from (select ${select} from public.${name(table)}${where(query)}${order ? " order by " + order.join(", ") : ""}${limit ? " limit " + Number(limit) : ""}${offset ? " offset " + Number(offset) : ""}) x`))[0].answer);
    }
    const sent = Array.isArray(body) ? body : [body], keys = [...new Set(sent.flatMap((row) => Object.keys(row ?? {})))];
    const known = new Set((await run(`select attname from pg_attribute where attrelid = 'public.${table}'::regclass and attnum > 0 and not attisdropped`)).map(({ attname }) => attname));
    const odd = keys.find((key) => !known.has(key));
    if (odd) throw problem(400, "PGRST204", `Could not find the '${odd}' column of '${table}' in the schema cache`);
    const list = keys.map(name).join(", ");
    const sql = method === "POST" ? `insert into public.${name(table)} (${list}) select ${list} from json_populate_recordset(null::public.${name(table)}, ${quote(JSON.stringify(sent))})`
      : method === "PATCH" ? `update public.${name(table)} set ${keys.map((key) => `${name(key)} = (select ${name(key)} from json_populate_record(null::public.${name(table)}, ${quote(JSON.stringify(body))}))`).join(", ")}${where(query)}`
      : `delete from public.${name(table)}${where(query)}`;
    if (!back) { await run(sql); return null; }
    return finish(await rows(sql + ` returning ${select}`));
  });
}

async function storage({ method, route, body, raw, person, headers, query, response }) {
  const file = (text) => decodeURIComponent(text), seen = async (one) => (await as(person, (run) => run(`select name from storage.objects where bucket_id = 'date-photos' and name = ${quote(one)}`))).length > 0;
  const give = (one) => { const kept = files.get(one); response.writeHead(200, { "content-type": kept.type, "content-length": kept.bytes.length }); response.end(kept.bytes); };
  let found;
  if (method === "GET" && (found = /^object\/sign\/date-photos\/(.+)$/.exec(route))) {
    if (signed.get(query.get("token")) !== file(found[1])) throw problem(400, "InvalidJWT", "jwt expired");
    return give(file(found[1]));
  }
  if (method === "POST" && (found = /^object\/sign\/date-photos\/(.+)$/.exec(route))) {
    const one = file(found[1]);
    if (!(await seen(one))) throw problem(400, "not_found", "Object not found");
    const token = randomUUID();
    signed.set(token, one);
    return { signedURL: "/object/sign/date-photos/" + found[1] + "?token=" + token };
  }
  if (method === "GET" && (found = /^object\/(?:authenticated\/)?date-photos\/(.+)$/.exec(route))) {
    if (!(await seen(file(found[1])))) throw problem(400, "not_found", "Object not found");
    return give(file(found[1]));
  }
  if (method === "POST" && (found = /^object\/date-photos\/(.+)$/.exec(route))) {
    const one = file(found[1]);
    let bytes = raw, type = headers["content-type"];
    if (/^multipart/.test(type)) {
      const form = await new Response(raw, { headers: { "content-type": type } }).formData(), blob = [...form.values()].find((value) => typeof value !== "string");
      bytes = Buffer.from(await blob.arrayBuffer()); type = blob.type;
    }
    const [bucket] = await admin("select * from storage.buckets where id = 'date-photos'");
    if (bytes.length > Number(bucket.file_size_limit)) throw problem(400, "Payload too large", "The object exceeded the maximum allowed size", { statusCode: "413" });
    if (!bucket.allowed_mime_types.includes(type)) throw problem(400, "invalid_mime_type", `mime type ${type} is not supported`, { statusCode: "415" });
    try { await as(person, (run) => run(`insert into storage.objects (bucket_id, name, metadata) values ('date-photos', ${quote(one)}, ${quote(JSON.stringify({ size: bytes.length, mimetype: type }))})`)); }
    catch (error) { throw error.code === "23505" ? problem(400, "Duplicate", "The resource already exists", { statusCode: "409" }) : problem(400, "Unauthorized", error.message, { statusCode: "403" }); }
    files.set(one, { bytes, type });
    return { Key: "date-photos/" + one, Id: randomUUID() };
  }
  if (method === "DELETE" && route === "object/date-photos") {
    const gone = await as(person, (run) => run(`delete from storage.objects where bucket_id = 'date-photos' and name in (${body.prefixes.map(quote).join(",")}) returning name`));
    gone.forEach(({ name: one }) => files.delete(one));
    return gone;
  }
  throw problem(404, "no_route", "This copy doesn’t know " + method + " " + route);
}

/* Live changes, over the smallest web socket that works. */
function frame(text) {
  const data = Buffer.from(text), head = data.length < 126 ? Buffer.from([0x81, data.length]) : data.length < 65536 ? Buffer.from([0x81, 126, data.length >> 8, data.length & 255]) : null;
  return Buffer.concat([head, data]);
}
function listen(socket) {
  const me = { socket, joined: new Map() };
  let kept = Buffer.alloc(0);
  const send = (join, ref, topic, event, payload) => socket.writable && socket.write(frame(JSON.stringify(me.list ? [join, ref, topic, event, payload] : { topic, event, payload, ref, join_ref: join })));
  me.send = send;
  sockets.add(me);
  socket.on("close", () => sockets.delete(me));
  socket.on("error", () => sockets.delete(me));
  socket.on("data", (chunk) => {
    kept = Buffer.concat([kept, chunk]);
    while (kept.length > 6) {
      let size = kept[1] & 127, at = 2;
      if (size === 126) { size = kept.readUInt16BE(2); at = 4; }
      if (kept.length < at + 4 + size) return;
      const mask = kept.subarray(at, at + 4), data = Buffer.from(kept.subarray(at + 4, at + 4 + size).map((byte, n) => byte ^ mask[n % 4])), kind = kept[0] & 15;
      kept = kept.subarray(at + 4 + size);
      if (kind === 8) return socket.end();
      if (kind !== 1) continue;
      const said = JSON.parse(data), [join, ref, topic, event, payload] = Array.isArray(said) ? said : [said.join_ref, said.ref, said.topic, said.event, said.payload];
      me.list = Array.isArray(said);
      if (event === "phx_join") {
        const wants = (payload.config?.postgres_changes ?? []).map((one, n) => ({ ...one, id: n + 1 }));
        me.joined.set(topic, { wants, person: tokens.get(payload.access_token)?.person });
        send(join, ref, topic, "phx_reply", { status: "ok", response: { postgres_changes: wants } });
        send(null, null, topic, "system", { status: "ok", extension: "postgres_changes", channel: topic.replace("realtime:", ""), message: "Subscribed to PostgreSQL" });
      } else {
        if (event === "phx_leave") me.joined.delete(topic);
        if (ref) send(join, ref, topic, "phx_reply", { status: "ok", response: {} });
      }
    }
  });
}
await db.listen("changed", async (text) => {
  const { table, type } = JSON.parse(text);
  if (quiet) return;
  const members = new Set((await admin("select user_id from public.gallery_members where left_at is null")).map(({ user_id }) => user_id));
  for (const me of sockets) for (const [topic, { wants, person }] of me.joined) {
    const ids = wants.filter((one) => one.table === table).map(({ id }) => id);
    if (ids.length && members.has(person)) me.send(null, null, topic, "postgres_changes", { ids, data: { schema: "public", table, type, commit_timestamp: new Date().toISOString(), errors: null, columns: [], record: {}, old_record: {} } });
  }
});

const kinds = { html: "text/html", js: "text/javascript", css: "text/css", png: "image/png", woff2: "font/woff2", webmanifest: "application/manifest+json", mp3: "audio/mpeg", txt: "text/plain", json: "application/json" };
const config = `window.US_HERE = ${JSON.stringify({ supabaseUrl: home, supabaseKey: "sb_publishable_test", pushKey: "", storageGb: 1, moreStorageGb: 0, pairTimeZone: "Asia/Manila" })};`;
const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, home), [, area] = url.pathname.split("/");
  const parts = [];
  for await (const part of request) parts.push(part);
  const raw = Buffer.concat(parts), text = /json/.test(request.headers["content-type"] ?? "") && raw.length ? JSON.parse(raw) : null;
  const token = request.headers.authorization?.replace("Bearer ", ""), { person = null, since = 0 } = tokens.get(token) ?? {};
  const about = { method: request.method, query: url.searchParams, body: text, raw, person, since, token, headers: request.headers, response };
  try {
    // For the test itself: a question to the database as its owner, two people who are in already, what went wrong so far, pulling the plug, and saying nothing about changes.
    if (area === "test") {
      if (url.pathname === "/test/down") { down = text.down; return response.end("{}"); }
      if (url.pathname === "/test/quiet") { quiet = text.quiet; return response.end("{}"); }
      if (url.pathname === "/test/pair") {
        for (const [email, password, called, color] of text.people) {
          const id = randomUUID();
          await db.exec(`insert into auth.users (id, email, encrypted_password) values (${quote(id)}, ${quote(email)}, ${quote(password)}); insert into public.gallery_members values (${quote(id)});
            insert into public.member_profiles (user_id, name, color) values (${quote(id)}, ${quote(called)}, ${quote(color)})`);
        }
        return response.end("{}");
      }
      if (url.pathname === "/test/log") return response.end(JSON.stringify(log.splice(0)));
      return response.end(JSON.stringify(await admin(text.sql)));
    }
    if (["rest", "auth", "storage", "functions"].includes(area)) {
      if (down) return request.socket.destroy();
      if (token?.split(".").length === 3 && !person) throw problem(401, "PGRST301", "JWT expired");
      const route = url.pathname.split("/").slice(3).join("/");
      const answer = area === "rest" ? await rest({ ...about, route }) : area === "auth" ? await (auth[route] ?? (() => { throw problem(404, "no_route", route); }))(about) : area === "storage" ? await storage({ ...about, route }) : (() => { throw problem(404, "NOT_FOUND", "Requested function was not found"); })();
      if (response.headersSent) return;
      if (answer === null) { response.writeHead(area === "rest" && request.method === "POST" && !route.startsWith("rpc/") ? 201 : 204); return response.end(); }
      response.writeHead(200, { "content-type": "application/json", "content-range": "0-0/*" });
      return response.end(JSON.stringify(answer && typeof answer === "object" && "scalar" in answer ? answer.scalar : answer));
    }
    if (url.pathname === "/config.js") { response.writeHead(200, { "content-type": kinds.js }); return response.end(config); }
    const file = path.resolve(site, "." + (url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname)));
    if (!file.startsWith(site) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { response.writeHead(404); return response.end(); }
    response.writeHead(200, { "content-type": kinds[file.split(".").pop()] ?? "application/octet-stream" });
    response.end(fs.readFileSync(file));
  } catch (error) {
    const status = error.status ?? ({ 42501: person ? 403 : 401, 23505: 409, 23503: 409 }[error.code] ?? 400);
    log.push({ what: request.method + " " + url.pathname + url.search, status, code: error.code, message: error.message, body: text && !/auth/.test(area) ? JSON.stringify(text).slice(0, 300) : undefined });
    if (response.headersSent) return response.end();
    response.writeHead(area === "storage" ? 400 : status, { "content-type": "application/json" });
    response.end(JSON.stringify(area === "storage" ? { statusCode: error.statusCode ?? String(status), error: error.code, message: error.message }
      : area === "auth" ? { code: status, error_code: error.code, msg: error.message } : { code: error.code, message: error.message, details: error.details ?? null, hint: error.hint ?? null }));
  }
});
server.on("upgrade", (request, socket) => {
  // A page that goes away without a word isn't a reason to stop.
  socket.on("error", () => {});
  if (down) return socket.destroy();
  const key = createHash("sha1").update(request.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  const [asked] = request.headers["sec-websocket-protocol"]?.split(",") ?? [];
  socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + key + (asked ? "\r\nSec-WebSocket-Protocol: " + asked : "") + "\r\n\r\n");
  listen(socket);
});
server.listen(port, "127.0.0.1", () => console.log("ready " + home));
