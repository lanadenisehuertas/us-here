"use strict";
// Takes the place of the sign-in library in tests, over the in-memory workspace from preview.js. Nothing here reaches a server.
// window.pairState picks who is already in: "none", "one" or "two". Accounts live only as long as the page.
window.supabase = { createClient: () => {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date()), seeded = createPreview(day).state, { db } = seeded;
  const state = window.pairState ?? "one", members = new Set({ none: [], one: ["b"], two: ["a", "b"] }[state]), accounts = { "in@pair.test": ["b", "their password"] };
  if (state !== "two") {
    db.member_profiles = db.member_profiles.filter(({ user_id }) => members.has(user_id));
    Object.assign(db, { daily_photos: [], asks: [], music_shares: [], memories: [], photos: [], promises: [], plans: [], day_answers: [] });
  }
  const listeners = [], left = new Set();
  let session = null, workspace = createPreview(day, "a", seeded);
  const enter = (id) => { session = { user: { id, email: Object.keys(accounts).find((email) => accounts[email][0] === id) }, access_token: "t" }; workspace = createPreview(day, id, seeded); return { data: { session, user: { ...session.user, identities: [{}] } }, error: null }; };
  const later = (value) => ({ then: (resolve, reject) => Promise.resolve(value()).then(resolve, reject) });
  window.standin = { db, members, accounts, calls: [], code: "K7QM2XPA", get session() { return session; }, tell(event, now) { listeners.forEach((listen) => listen(event, now)); } };
  return {
    get state() { return workspace.state; }, storage: { from: (name) => workspace.storage.from(name) }, functions: { invoke: (...all) => workspace.functions.invoke(...all) },
    from: (table) => workspace.from(table), removeChannel() {},
    channel: () => ({ on(kind, about, run) { (window.standin.live ??= []).push([about?.table, run]); return this; }, subscribe() { return this; } }),
    rpc(name, params) {
      window.standin.calls.push([name, params]);
      if (name === "is_gallery_member") return later(() => ({ data: members.has(session?.user.id), error: null }));
      if (name === "join_pair") return later(() => {
        if (members.has(session.user.id)) return { data: "in" };
        if (members.size > 1) return { data: "full" };
        if (params.p_code !== window.standin.code) return { data: "wrong" };
        if (left.size) {
          // They take the place that was left. The new account is gone, and its email and password open the old one.
          const [old] = left, email = session.user.email;
          accounts[email] = [old, accounts[email][1]];
          left.clear(); members.add(old); session = null;
          for (const row of db.member_profiles) if (row.user_id === old) row.gone = false;
          return { data: "again", error: null };
        }
        members.add(session.user.id);
        db.member_profiles.push({ user_id: session.user.id, name: "", color: "#f78b64", hair: "tuft" });
        return { data: "in", error: null };
      });
      if (name === "save_notice_device" || name === "drop_notice_device") return later(() => ({ data: null, error: null }));
      if (name === "pair_code_open") return later(() => ({ data: params.p_code === window.standin.code && members.size < 2, error: null }));
      if (name === "erase_mine") return later(() => {
        const me = session.user.id;
        for (const table of ["photos", "daily_photos", "day_shots", "music_shares", "asks", "day_answers"]) db[table] = db[table].filter((row) => ![row.uploaded_by, row.user_id, row.from_user].includes(me));
        const files = window.standin.files ?? [me + "/daily/x.jpg"];
        window.standin.files = [];
        return { data: files, error: null };
      });
      if (name === "leave_pair") return later(() => {
        const me = session.user.id;
        members.delete(me); left.add(me);
        for (const email of Object.keys(accounts)) if (accounts[email][0] === me) delete accounts[email];
        for (const row of db.member_profiles) if (row.user_id === me) row.gone = true;
        return { data: null, error: null };
      });
      return workspace.rpc(name, params);
    },
    auth: {
      onAuthStateChange(listen) { listeners.push(listen); }, getSession: async () => ({ data: { session }, error: null }), updateUser: async (change) => {
        const [email, entry] = Object.entries(accounts).find(([, [id]]) => id === session.user.id);
        if (change.email && accounts[change.email]) return { data: {}, error: { code: "email_exists", status: 422, message: "taken" } };
        if (change.password) entry[1] = change.password;
        if (change.email) { delete accounts[email]; accounts[change.email] = entry; session.user.email = change.email; }
        return { data: { user: { ...session.user } }, error: null };
      }, resetPasswordForEmail: async () => ({ error: null }),
      async signUp({ email, password }) {
        if (accounts[email]) return { data: {}, error: { code: "user_already_exists", status: 422, message: "User already registered" } };
        if (window.standin.confirm) return { data: { user: { identities: [{}] }, session: null }, error: null };
        accounts[email] = [db.member_profiles.some(({ user_id }) => user_id === "a") ? "c" : "a", password];
        return enter(accounts[email][0]);
      },
      async signInWithPassword({ email, password }) { return accounts[email]?.[1] === password ? enter(accounts[email][0]) : { data: {}, error: { status: 400, message: "Invalid login credentials" } }; },
      async signOut() { session = null; listeners.forEach((listen) => listen("SIGNED_OUT", null)); return { error: null }; }
    }
  };
} };
