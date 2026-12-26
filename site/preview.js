"use strict";
// An isolated in-memory workspace for the unconfigured build. Never reads an auth session.
function createPreview(day, member = "a", state = null) {
  const stamp = () => new Date().toISOString();
  const back = (days) => new Date(Date.parse(day + "T00:00:00Z") - days * 864e5).toISOString().slice(0, 10);
  const say = (value) => new Date(value + "T00:00:00Z").toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });

  function seed() {
    const files = new Map(["beach", "coffee", "noodles", "night", "flowers"].map((kind) => [kind, samplePhoto(kind)]));
    const trips = [
      ["m", "Sunset picnic", 9, "Manila", 14.5822, 120.9765, "b", ["beach"]],
      ["t1", "Island weekend", 96, "Puerto Galera", 13.5046, 120.9542, "a", ["beach", "night", "noodles"]],
      ["t2", "Up in the cold", 171, "Baguio", 16.4116, 120.5934, "b", ["flowers", "coffee"]],
      ["t3", "Lake view lunch", 262, "Tagaytay", 14.1153, 120.9621, "a", ["noodles", "flowers"]],
      ["t4", "The very first one", 418, "Quezon City", 14.6516, 121.0493, "b", ["coffee", "night"]]
    ];
    const spots = [[14.5535, 121.0465], [14.5648, 120.9932], [14.6091, 121.0223], [14.5876, 121.0614], [14.5995, 120.9742]];
    const db = {
      memories: trips.map(([id, title, ago, place, latitude, longitude, by]) => ({ id, title, date: back(ago), place, note: "", latitude, longitude, created_by: by, created_at: stamp() })),
      photos: trips.flatMap(([id, , , , , , , kinds]) => kinds.map((kind, index) => ({ id: index ? id + "-" + index : id === "m" ? "p" : id + "-p", memory_id: id, uploaded_by: index % 2 ? "a" : "b", original_path: kind, preview_path: kind, filename: kind + ".svg", created_at: stamp() }))),
      promises: [
        { id: "pr", body: "Watch the first sunrise of the year together.", made_by: "both", created_by: "b", kind: "keep", target_date: null, kept_at: null, created_at: back(1) },
        { id: "ps", body: "Teach you how to make the noodles.", made_by: "self", created_by: "b", kind: "keep", target_date: null, kept_at: null, created_at: back(4) },
        { id: "pf", body: "Always text when you land.", made_by: "both", created_by: "a", kind: "forever", target_date: null, kept_at: null, created_at: back(212) },
        { id: "pg", body: "The last dumpling is yours.", made_by: "self", created_by: "b", kind: "forever", target_date: null, kept_at: null, created_at: back(40) },
        { id: "pt", body: "Stop leaving dishes for tomorrow.", made_by: "partner", created_by: "b", kind: "keep", target_date: null, kept_at: null, created_at: back(6) }
      ],
      daily_photos: [{ user_id: "b", day, photo_path: "beach", note: "Saved you a seat." }],
      day_shots: [{ id: "shot-1", user_id: "b", day, photo_path: "coffee", note: "", taken_at: new Date(Date.now() - 72e5).toISOString() },
        { id: "shot-2", user_id: "b", day: back(1), photo_path: "flowers", note: "", taken_at: new Date(Date.now() - 9e7).toISOString() }],
      music_shares: [{ id: "song-1", user_id: "b", link: "https://music.apple.com/us/album/gymnopedie-no-1/847714522?i=847718927", label: "Heard this in the cab and thought of you", title: "Gymnopédie No. 1", clip: "847718927", created_at: new Date(Date.now() - 864e5).toISOString() }],
      asks: [{ id: "note-1", from_user: "b", kind: "note", body: "Your jacket’s still at my place. I’m keeping it.", send_at: new Date(Date.now() - 9e5).toISOString(), answer: null }, { id: "ask-1", from_user: "b", kind: "hug", body: "", send_at: new Date(Date.now() - 24e4).toISOString(), answer: null }],
      day_answers: [
        { day, user_id: "b", question: "What’s your favorite sound I make?", body: "That hum when you think nobody hears." },
        ...[[1, "What’s our worst photo, and why do you like it?", "The rooftop one. All blur, all us.", "The one where you’re arguing with a pigeon."], [2, "What would you order for me without asking?", "Iced coffee, extra sugar.", "Dumplings. Then half of mine."]].flatMap(([ago, question, theirs, mine]) => [
          { day: back(ago), user_id: "b", question, body: theirs }, { day: back(ago), user_id: "a", question, body: mine }])
      ],
      plans: [
        { id: "l1", created_by: "b", title: "Night market, then the pier", link: "https://www.tiktok.com/@sample/video/1", place: "Riverside night market", latitude: null, longitude: null, day: back(-5), starts: "18:00:00", price_low: 300, price_high: 600, currency: "PHP", price_for: "person", price_seen: back(2), steps: "6:00 pm Dinner at the stalls\n8:00 pm Walk to the pier\nIce cream on the way home", note: "Bring a jacket.", version: 1, created_at: back(2) },
        { id: "l2", created_by: "a", title: "Pottery class for two", link: "", place: "", latitude: null, longitude: null, day: null, starts: null, price_low: 1800, price_high: null, currency: "PHP", price_for: "total", price_seen: back(3), steps: "", note: "", version: 1, created_at: back(3) }
      ],
      member_profiles: [{ user_id: "a", name: "", color: starterColors[1], hair: "tuft" }, { user_id: "b", name: "", color: starterColors[0], hair: "none" }]
    };
    // Earlier days: most have both photos, a few have one, some were kept.
    const mine = ["coffee", "flowers", "noodles", "night"], theirs = ["night", "beach", "coffee", "flowers", "noodles"];
    for (let ago = 1; ago < 27; ago += 1) {
      const date = back(ago), a = ago % 7 !== 3, b = ago % 9 !== 5;
      // Every fourth day has no place yet, so there is something to put on the map.
      const at = ago % 4 ? spots[ago % 5] : [null, null], placed = (shift) => ({ latitude: at[0] && at[0] + shift, longitude: at[1] && at[1] + shift });
      if (a) db.daily_photos.push({ user_id: "a", day: date, photo_path: mine[ago % 4], ...placed(0) });
      if (b) db.daily_photos.push({ user_id: "b", day: date, photo_path: theirs[ago % 5], ...placed(ago % 2 ? 0 : .03) });
      if (!a || !b || ago % 3 === 0) continue;
      const id = "kept-" + date;
      db.memories.push({ id, title: say(date), date, pair_day: date, created_by: ago % 2 ? "a" : "b", created_at: stamp() });
      for (const [who, path] of [["a", mine[ago % 4]], ["b", theirs[ago % 5]]]) {
        db.photos.push({ id: id + who, memory_id: id, uploaded_by: who, original_path: path, preview_path: path, filename: date + ".svg", rendition: "daily", created_at: stamp(), ...placed(who === "b" && !(ago % 2) ? .03 : 0) });
      }
    }
    return { db, files };
  }

  const { db, files } = state || seed();
  const urls = new Map();
  const bucket = {
    async upload(path, file) { files.set(path, file); return {}; },
    async download(path) { return { data: files.get(path) }; },
    async createSignedUrl(path) {
      if (!urls.has(path)) urls.set(path, URL.createObjectURL(files.get(path)));
      return { data: { signedUrl: urls.get(path) } };
    }
  };
  function insert(table, row) {
    const saved = { id: crypto.randomUUID(), created_at: stamp(), ...row };
    if (table === "promises") Object.assign(saved, { kept_at: null, kind: row.kind ?? "keep" });
    if (table === "plans") saved.version = 1;
    db[table].unshift(saved);
    return saved;
  }
  function from(table) {
    const filters = [], sort = [];
    let patch, added, one = false, start = 0, end;
    return {
      select() { return this; },
      insert(row) { added = row; return this; },
      update(row) { patch = row; return this; },
      eq(field, value) { filters.push((row) => row[field] === value); return this; },
      in(field, values) { filters.push((row) => values.includes(row[field])); return this; },
      gte(field, value) { filters.push((row) => row[field] >= value); return this; },
      lte(field, value) { filters.push((row) => row[field] <= value); return this; },
      is(field, value) { filters.push((row) => (row[field] ?? null) === value); return this; },
      not(field, op, value) { filters.push((row) => (row[field] ?? null) !== value); return this; },
      order(key, { ascending = true } = {}) { sort.push([key, ascending ? 1 : -1]); return this; },
      limit(count) { end = count; return this; },
      range(first, last) { start = first; end = last + 1; return this; },
      single() { one = true; return this; },
      maybeSingle() { return this.single(); },
      then(resolve, reject) {
        let rows = added ? [insert(table, added)] : db[table].filter((row) => filters.every((test) => test(row)));
        if (patch) rows.forEach((row) => Object.assign(row, patch, table === "plans" ? { version: row.version + 1 } : {}));
        for (const [key, way] of sort.reverse()) rows.sort((a, b) => way * String(a[key]).localeCompare(String(b[key])));
        rows = rows.slice(start, end);
        if (table === "memories") rows = rows.map((memory) => ({ ...memory, photos: db.photos.filter((photo) => photo.memory_id === memory.id) }));
        return Promise.resolve({ data: structuredClone(one ? rows[0] : rows) }).then(resolve, reject);
      }
    };
  }
  const refuse = { error: { message: "Not available in the preview" } };
  const stray = { error: { message: "Not yours to change" } };
  // The day's photo and an earlier one change places, each with everything that belongs to it.
  const mainOf = (date, who = member) => db.daily_photos.find((row) => row.day === date && row.user_id === who);
  function swapShot(shot) {
    const main = mainOf(shot.day, shot.user_id), own = ["photo_path", "note", "latitude", "longitude", "removed_at"], was = own.map((key) => main[key]);
    own.forEach((key, n) => { main[key] = shot[key]; shot[key] = was[n]; });
    const at = main.updated_at; main.updated_at = shot.taken_at; shot.taken_at = at ?? stamp();
  }
  const shotAt = (path) => mainOf(day)?.photo_path === path ? mainOf(day) : db.daily_photos.find((row) => row.photo_path === path && row.user_id === member) ?? db.day_shots.find((row) => row.photo_path === path && row.user_id === member);
  const calls = {
    is_gallery_member: () => ({ data: true }),
    pair_code_open: ({ p_code }) => ({ data: p_code === "K7QM2XPA" }),
    pair_profiles: () => ({ data: structuredClone(db.member_profiles) }),
    save_profile({ p_user, p_name, p_color, p_hair }) {
      Object.assign(db.member_profiles.find((row) => row.user_id === p_user), { name: p_name, color: p_color, hair: p_hair });
      return {};
    },
    // In the sample both are in already. A test that starts with one person gets a code to look at.
    invite_partner: () => db.member_profiles.length > 1 ? { data: null, error: { code: "P0001", message: "Both of you are already in" } } : { data: "K7QM 2XPA", error: null },
    pair_since: () => ({ data: db.since === undefined ? new Date(Date.parse(day) - 412 * 864e5).toISOString().slice(0, 10) : db.since }),
    save_pair_since({ p_since }) { db.since = p_since; return {}; },
    storage_used: () => ({ data: 82e6 }),
    notice_settings: () => ({ data: [structuredClone(db.notices ??= { photo: true, evening: true, remind_hour: 19, remind_at: "19:00:00", nudge: true, news: true })] }),
    save_notice_time({ p_photo, p_evening, p_at, p_nudge, p_news = db.notices?.news ?? true }) { db.notices = { photo: p_photo, evening: p_evening, remind_at: p_at, nudge: p_nudge, news: p_news }; return {}; },
    widget_look: () => ({ data: [structuredClone(db.widget ??= { layout: "pair", ground: "dark", foot: "date", title: "us, here", style: "soft", drawn_of: null })] }),
    save_widget_look({ p_layout, p_ground, p_foot, p_title, p_style }) { Object.assign(db.widget, { layout: p_layout, ground: p_ground, foot: p_foot, title: p_title, style: p_style }); return {}; },
    widget_extra_looks: () => ({ data: structuredClone(db.widgets ??= []) }),
    save_widget_extra({ p_slot, p_layout, p_ground, p_foot, p_title, p_style }) {
      db.widgets = [...(db.widgets ?? []).filter((one) => one.slot !== p_slot), { slot: p_slot, layout: p_layout, ground: p_ground, foot: p_foot, title: p_title, style: p_style }].sort((a, b) => a.slot - b.slot);
      return {};
    },
    drop_widget_extra({ p_slot }) { db.widgets = (db.widgets ?? []).filter((one) => one.slot !== p_slot); return {}; },
    save_widget_drawing({ p_drawn, p_of }) { Object.assign(db.widget, { drawn: p_drawn, drawn_of: p_of }); return {}; },
    send_ask({ p_id, p_kind, p_body, p_send_at }) { insert("asks", { id: p_id, from_user: member, kind: p_kind, body: p_body, send_at: p_send_at ?? stamp(), answer: null }); return {}; },
    answer_ask({ p_id, p_answer }) { Object.assign(db.asks.find((row) => row.id === p_id), { answer: p_answer, answered_at: stamp() }); return {}; },
    answer_question({ p_day, p_question, p_body }) {
      const both = db.day_answers.filter((row) => row.day === p_day), mine = both.find((row) => row.user_id === member);
      if (both.length === 2) return { error: { message: "Both are in" } };
      if (mine) mine.body = p_body; else db.day_answers.push({ day: p_day, user_id: member, question: both[0]?.question ?? p_question, body: p_body });
      return {};
    },
    read_answers({ p_from, p_to }) {
      const rows = db.day_answers.filter((row) => row.day >= p_from && row.day <= p_to), mine = new Set(rows.filter((row) => row.user_id === member).map((row) => row.day));
      return { data: rows.map((row) => ({ ...row, body: mine.has(row.day) ? row.body : null })) };
    },
    drop_ask({ p_id }) { db.asks.find((row) => row.id === p_id).removed_at = stamp(); return {}; },
    dress_partner({ p_look }) {
      Object.assign(db.member_profiles.find((row) => row.user_id !== member), { look: p_look, look_at: stamp() });
      return {};
    },
    set_removed({ p_kind, p_id, p_removed }) {
      const [table, owner] = { date: ["memories"], promise: ["promises"], plan: ["plans"], photo: ["photos", "uploaded_by"], song: ["music_shares", "user_id"] }[p_kind];
      const row = db[table].find((item) => item.id === p_id);
      if (!row || (owner && row[owner] !== member)) return refuse;
      row.removed_at = p_removed ? stamp() : null;
      return {};
    },
    finish_plan({ p_id, p_day }) {
      const plan = db.plans.find((row) => row.id === p_id);
      if (!plan || p_day > day) return refuse;
      if (!plan.memory_id) {
        const { title, place, latitude, longitude } = plan;
        plan.memory_id = insert("memories", { title, place, note: [plan.note, plan.steps].filter(Boolean).join("\n\n").slice(0, 5300), latitude, longitude, date: p_day, created_by: member }).id;
        Object.assign(plan, { went_at: stamp(), day: p_day });
      }
      return { data: plan.memory_id };
    },
    set_daily_removed({ p_day, p_removed }) {
      const row = mainOf(p_day);
      if (!row) return refuse;
      row.removed_at = p_removed ? stamp() : null;
      const next = p_removed && db.day_shots.filter((shot) => shot.day === p_day && shot.user_id === member && !shot.removed_at).sort((a, b) => b.taken_at.localeCompare(a.taken_at))[0];
      if (next) swapShot(next);
      return {};
    },
    set_shot_removed({ p_path, p_removed }) {
      const main = db.daily_photos.find((row) => row.photo_path === p_path && row.user_id === member), shot = db.day_shots.find((row) => row.photo_path === p_path && row.user_id === member);
      if (main) return calls.set_daily_removed({ p_day: main.day, p_removed });
      if (!shot) return stray;
      shot.removed_at = p_removed ? stamp() : null;
      if (!p_removed && mainOf(shot.day)?.removed_at) swapShot(shot);
      return {};
    },
    top_shot({ p_path }) {
      const shot = db.day_shots.find((row) => row.photo_path === p_path && row.user_id === member && !row.removed_at);
      if (shot) swapShot(shot);
      return shot || shotAt(p_path) ? {} : stray;
    },
    note_shot({ p_path, p_note }) {
      const shot = shotAt(p_path);
      if (!shot) return stray;
      shot.note = p_note.trim();
      for (const copy of db.photos) if (copy.original_path === p_path && copy.uploaded_by === member) copy.note = shot.note;
      return {};
    },
    place_shot({ p_path, p_latitude, p_longitude }) {
      const shot = shotAt(p_path);
      if (!shot) return stray;
      for (const row of [shot, ...db.photos.filter((copy) => copy.original_path === p_path && copy.uploaded_by === member)]) Object.assign(row, { latitude: p_latitude, longitude: p_longitude });
      return {};
    },
    place_photo({ p_id, p_latitude, p_longitude }) {
      Object.assign(db.photos.find((row) => row.id === p_id), { latitude: p_latitude, longitude: p_longitude });
      return {};
    },
    place_day({ p_day, p_latitude, p_longitude, p_mine }) {
      for (const row of db.daily_photos) if (row.day === p_day && !row.removed_at && (!p_mine || row.user_id === member)) Object.assign(row, { latitude: p_latitude, longitude: p_longitude });
      return {};
    },
    note_photo({ p_id, p_note }) {
      const photo = db.photos.find((row) => row.id === p_id && row.uploaded_by === member && !row.removed_at);
      if (!photo) return { error: { message: "Not yours to change" } };
      photo.note = p_note.trim();
      return {};
    },
    note_day({ p_day, p_note }) {
      const photo = db.daily_photos.find((row) => row.day === p_day && row.user_id === member && !row.removed_at);
      if (!photo) return { error: { message: "Not yours to change" } };
      photo.note = p_note.trim();
      const album = db.memories.find((row) => row.pair_day === p_day), copy = album && db.photos.find((row) => row.memory_id === album.id && row.uploaded_by === member && row.original_path === photo.photo_path);
      if (copy) copy.note = photo.note;
      return {};
    },
    set_daily_photo({ p_day, p_path }) {
      const main = mainOf(p_day);
      if (!main) insert("daily_photos", { day: p_day, user_id: member, photo_path: p_path, note: "", updated_at: stamp() });
      else if (main.photo_path !== p_path) {
        if (db.day_shots.filter((row) => row.day === p_day && row.user_id === member && !row.removed_at).length > 10) return { error: { message: "Enough photos for one day" } };
        insert("day_shots", { day: p_day, user_id: member, photo_path: main.photo_path, note: main.note ?? "", latitude: main.latitude, longitude: main.longitude, removed_at: main.removed_at, taken_at: main.updated_at ?? stamp() });
        Object.assign(main, { photo_path: p_path, note: "", latitude: null, longitude: null, removed_at: null, updated_at: stamp() });
      }
      const album = db.memories.find((row) => row.pair_day === p_day);
      if (album) insert("photos", { memory_id: album.id, uploaded_by: member, original_path: p_path, preview_path: p_path, note: "", filename: p_day + ".jpg", rendition: "daily" });
      return {};
    },
    save_pair({ p_day, p_song, p_note = "" }) {
      const saved = db.memories.find((row) => row.pair_day === p_day);
      if (saved) {
        saved.removed_at = null;
        if (p_note && !(saved.note ?? "").includes(p_note)) saved.note = [saved.note, p_note].filter(Boolean).join("\n\n");
        return { data: saved.id };
      }
      const pair = db.daily_photos.filter((row) => row.day === p_day && !row.removed_at);
      if (pair.length !== 2) return refuse;
      const song = db.music_shares.find((row) => row.id === p_song && !row.removed_at);
      const memory = insert("memories", { title: say(p_day), date: p_day, pair_day: p_day, note: p_note, created_by: member, song_label: song?.label, song_link: song?.link });
      for (const photo of [...pair, ...db.day_shots.filter((row) => row.day === p_day && !row.removed_at)]) insert("photos", { memory_id: memory.id, uploaded_by: photo.user_id, original_path: photo.photo_path, preview_path: photo.photo_path, latitude: photo.latitude, longitude: photo.longitude, note: photo.note ?? "",
        filename: p_day + (files.get(photo.photo_path)?.type === "image/jpeg" ? ".jpg" : ".svg"), rendition: "daily" });
      return { data: memory.id };
    }
  };
  return {
    state: { db, files }, from, storage: { from: () => bucket },
    // Stands in for the link reader: links behave like a private post, a pasted caption like a readable one.
    functions: {
      async invoke(name, { body }) {
        if (name === "notify") {
          const problem = db.nudged ? "done" : null;
          db.nudged ||= Boolean(body.nudge);
          return { data: problem ? { ok: false, reason: problem } : { ok: true }, error: null };
        }
        await new Promise((resolve) => setTimeout(resolve, 900));
        // The preview reads nothing real. A link with "private" in it shows what happens when a post stays shut.
        if (/private/.test(body.link ?? "")) return { data: { problem: "caption", video: true }, error: null };
        if (body instanceof Blob) return { error: null, data: { from: "sample video, not from yours", several: false, missing: [], video: true,
          draft: { title: "Ramen crawl", place: "Little Tokyo, Makati", day: "", starts: "", steps: "6:00 pm First bowl\n7:30 pm Gyoza next door", price_low: 450, price_high: null, currency: "PHP", price_for: "person", note: "" } } };
        if (readPlanLink(body.link)?.kind === "maps") return { data: { problem: "map" }, error: null };
        return { error: null, data: { from: "sample post, not from yours", several: false, missing: ["price"],
          draft: { title: "Slow cafe morning", place: "Salcedo Saturday Market", day: "", starts: "", steps: "9:00 am Breakfast at the market\nCoffee on the grass\n11:30 am Walk to the park", price_low: null, price_high: null, currency: "", price_for: "person", note: "Open from 7 am. Bring cash." } } };
      }
    },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
    auth: {
      resetPasswordForEmail: () => ({ error: null }),
      onAuthStateChange() {},
      async getSession() { return { data: { session: { user: { id: member } } } }; },
      async signOut() { urls.forEach((url) => URL.revokeObjectURL(url)); location.reload(); return {}; }
    },
    // The real client answers with something that has then() and nothing else, so this one does too.
    rpc: (name, params = {}) => ({ then: (resolve, reject) => Promise.resolve().then(() => calls[name]?.(params) ?? refuse).then(resolve, reject) })
  };
}
