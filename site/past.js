"use strict";
// Looking back: every note, answer, song and ask in one list by month, with a search. The trays themselves only keep what still needs someone.
// Everything is read once and searched on the phone, so what someone types here never leaves it.
function createPast(client, { people, me, today, dayOf, memories, saved, plans, answers, block, cover, song, asks, promise, open, match }) {
  const byId = (id) => document.getElementById(id);
  const sheet = byId("past-sheet"), list = byId("past-list"), field = byId("past-search"), tabs = byId("past-kinds"), message = byId("past-message");
  const kinds = { all: "All", note: "Notes", answer: "Answers", song: "Songs", ask: "Asks", date: "Dates", promise: "Promises", match: "Matches" };
  let kind = "all", pool = [], ready = false, fresh = 0, run = 0, left = null, drawn = "", timer = 0, again = 0, words = [];

  const plain = (text) => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const nameOf = (id) => id === me() ? "You" : people().them.name || "Them";
  const long = (day) => dayWords(day, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const when = (day) => {
    const ago = dayGap(day, today());
    return ago === 0 ? "Today" : ago === 1 ? "Yesterday" : dayWords(day, { weekday: "short" }) + " " + Number(day.slice(8));
  };
  const one = (type, day, who, text, more = {}) => ({ type, day, who, text, at: day, ...more, hay: plain([text, more.extra, who && nameOf(who), long(day)].filter(Boolean).join(" ")) });

  /* Reading. Supabase answers with 1,000 rows at most, so a long history arrives in pages. */
  async function rows(table, columns, ...order) {
    const found = [];
    for (;;) {
      let query = client.from(table).select(columns).is("removed_at", null);
      for (const key of order) query = query.order(key, { ascending: false });
      const { data, error } = await query.range(found.length, found.length + 999);
      if (error) throw error;
      found.push(...data);
      if (data.length < 1000) return found;
    }
  }
  async function load() {
    if (!me()) return;
    const mine = ++run, person = me();
    const parts = await Promise.allSettled([rows("asks", "*", "send_at", "id"), rows("music_shares", "*", "created_at", "id"), rows("daily_photos", "day, user_id, photo_path, note", "day", "user_id"),
      rows("promises", "id, created_by, body, made_by, target_date, kept_at, created_at, kind", "created_at", "id"), answers(), rows("day_shots", "id, day, user_id, photo_path, note", "taken_at", "id").catch(() => [])]);
    if (mine !== run || person !== me()) return;
    const [asked, songs, daily, promises, said, shots] = parts.map((part) => part.status === "fulfilled" ? part.value : []), next = [], now = new Date().toISOString();
    for (const row of asked) {
      // One that is set for later isn't in the past yet. It waits in its own tray.
      if (Date.parse(row.send_at) > Date.parse(now)) continue;
      const day = dayOf(new Date(row.send_at));
      next.push(one(row.kind === "note" ? "note" : "ask", day, row.from_user, row.kind === "note" ? row.body : asks.words(row), { id: row.id, at: row.send_at, row }));
    }
    for (const row of songs) if (readMusicLink(row.link)) next.push(one("song", dayOf(new Date(row.created_at)), row.user_id, row.title || row.label || "", { id: row.id, at: row.created_at, row, extra: row.label }));
    for (const row of [...daily, ...shots]) if (row.note) next.push(one("note", row.day, row.user_id, row.note, { id: row.id ?? row.day + row.user_id, photo: row.photo_path, run: () => open.day(row.day) }));
    for (const memory of memories()) {
      // The words on a daily photo are already here, and its kept copy always says the same.
      if (!memory.pair_day) for (const photo of memory.photos ?? []) if (photo.note && !photo.removed_at) next.push(one("note", memory.date, photo.uploaded_by, photo.note, { id: photo.id, photo: photo.preview_path, extra: memory.title, run: () => open.date(memory.id) }));
      if (memory.pair_day) { if (memory.note) next.push(one("note", memory.date, memory.created_by, memory.note, { id: memory.id, kept: true, run: () => open.date(memory.id) })); continue; }
      next.push(one("date", memory.date, "", memory.title, { id: memory.id, place: memory.place, photo: (memory.photos ?? []).find((photo) => photo.preview_path && !photo.removed_at)?.preview_path,
        extra: [memory.place, memory.note].filter(Boolean).join(" "), run: () => open.date(memory.id) }));
    }
    for (const plan of plans()) next.push(one("date", plan.day ?? dayOf(new Date(plan.created_at)), "", plan.title, { id: plan.id, place: plan.day ? "Planned" : "Someday", extra: [plan.place, plan.note, plan.steps].filter(Boolean).join(" "), run: () => open.plan(plan.id) }));
    const days = new Map();
    for (const row of said) { if (!days.has(row.day)) days.set(row.day, { question: row.question }); days.get(row.day)[row.user_id === me() ? "mine" : "theirs"] = row; }
    // Theirs stays closed until yours is in, here as well.
    for (const [day, pair] of days) if (pair.mine?.body) next.push(one("answer", day, "", pair.question, { id: day, pair, extra: [pair.mine.body, pair.theirs?.body].filter(Boolean).join(" ") }));
    for (const row of promises) next.push(one("promise", dayOf(new Date(row.kept_at ?? row.created_at)), "", row.body, { id: row.id, at: row.kept_at ?? row.created_at, row, about: promise.about(row), extra: promise.about(row), run: () => open.promise(row) }));
    const things = next.flatMap((item) => {
      const base = { id: item.id, mine: item.who === person, at: Date.parse(item.at) || Date.parse(item.day + "T12:00:00Z") };
      return item.type === "note" && item.who ? [{ ...base, type: "note", text: item.text }] : item.type === "song" ? [{ ...base, type: "song", title: item.row.title, link: item.row.link }]
        : item.type === "ask" ? [{ ...base, type: item.row.kind === "own" ? "note" : "ask", kind: item.row.kind, text: item.row.body }]
        : item.type === "answer" && item.pair.theirs?.body ? [true, false].map((mine) => ({ id: item.day + mine, mine, day: item.day, at: base.at, type: "answer", text: item.pair[mine ? "mine" : "theirs"].body })) : [];
    });
    for (const both of findMatches(things)) next.push(one("match", dayOf(new Date(both.at)), "", both.type === "ask" ? asks.words(both.mine) : both.mine.title || both.mine.text || "The same song", { id: both.id, at: new Date(both.at).toISOString(), both, extra: both.theirs.title || both.theirs.text }));
    pool = next.sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at));
    ready = true;
    fresh = Date.now();
    message.textContent = parts.some((part) => part.status === "rejected") ? navigator.onLine ? "Some of it didn’t load. Close this and try again." : "No connection, so some of it is missing." : "";
    render(true);
  }

  /* Choosing */
  function chosen() {
    words = plain(field.value).split(/[\s,.:;“”"()]+/).filter(Boolean);
    // A number is a whole number: 24 finds the 24th, not everything from 2024.
    const tests = words.map((word) => /^\d+$/.test(word) ? new RegExp("(^|\\D)" + word + "(\\D|$)") : { test: (hay) => hay.includes(word) });
    const found = pool.filter((item) => (kind === "all" ? words.length || !["date", "promise", "match"].includes(item.type) : item.type === kind) && tests.every((test) => test.test(item.hay)));
    const lines = [];
    let month = "";
    for (const item of found) {
      if (item.day.slice(0, 7) !== month) lines.push({ type: "month", id: month = item.day.slice(0, 7) });
      const last = lines.at(-1);
      // Small asks come many a day. Among everything else a day of them is one line.
      if (kind === "all" && !words.length && item.type === "ask" && ["ask", "asks"].includes(last.type) && last.day === item.day) lines[lines.length - 1] = { type: "asks", id: item.day, day: item.day, list: [...(last.list ?? [last]), item] };
      else lines.push(item);
    }
    return { found, lines };
  }
  function render(keep) {
    for (const tab of tabs.children) tab.setAttribute("aria-pressed", String(tab.dataset.kind === kind));
    if (!me()) return;
    const { found, lines } = chosen(), state = JSON.stringify([kind, words, lines.map((line) => [line.id, line.text, line.row?.answer, line.list?.length]), people().them.name, today(), ready]);
    if (keep && state === drawn) return;
    drawn = state;
    const top = list.scrollTop;
    inPages(list, lines, (line) => draws[line.type](line), { root: list, first: keep ? Math.max(40, list.drawn ?? 0) : 40 });
    list.scrollTop = keep ? top : 0;
    byId("past-count").textContent = words.length ? found.length + " found" : "";
    if (!lines.length) list.append(nothing());
  }
  function nothing() {
    const item = element("li", "", "past-none");
    item.append(element("p", !ready ? "Gathering it all…" : words.length ? "Nothing with “" + field.value.trim() + "”" + (kind === "all" ? "." : " in " + kinds[kind] + ".")
      : { note: "No notes yet. The first one you leave stays here.", answer: "No answers yet. Today’s question is on Today.", song: "No songs yet. Send the first one from Today.", ask: "Nobody asked for anything yet.", date: "No dates yet.", match: "Say or play the same thing and it lands here.", promise: "No promises yet.", all: "Nothing here yet. Notes, answers, songs and asks stay here." }[kind], "quiet"));
    if (ready && words.length && kind !== "all") item.append(action("Look in everything", () => { kind = "all"; feel.play("tap"); render(); }));
    return item;
  }

  /* One line for each thing */
  // The words that were searched for stand out. A match that only exists without its accents stays as it is.
  function marked(tag, text) {
    const node = element(tag), low = text.toLowerCase(), hits = words.filter((word) => word.length > 1 && low.length === text.length && low.includes(word)).map((word) => [low.indexOf(word), word.length]).sort((a, b) => a[0] - b[0]);
    let at = 0;
    for (const [from, size] of hits) {
      if (from < at) continue;
      node.append(text.slice(at, from), element("mark", text.slice(from, from + size)));
      at = from + size;
    }
    node.append(text.slice(at));
    return node;
  }
  function face(markup, ground) {
    const node = element("i", "", "past-face");
    node.setAttribute("aria-hidden", "true");
    if (typeof markup === "string") node.innerHTML = markup; else node.append(markup);
    if (ground) node.style.background = ground;
    return node;
  }
  function line(front, text, small, tap) {
    const item = element("li", "", "past-item"), main = element(tap ? "button" : "div", "", "past-main"), said = element("span", "", "past-words");
    if (tap) { main.type = "button"; main.onclick = () => tap(item, main); }
    said.append(marked("strong", text), element("small", small));
    main.append(front, said);
    item.append(main);
    return item;
  }
  // Opens in its place, so nobody loses where they were.
  const unfold = (make) => (item, main) => {
    const opened = main.getAttribute("aria-expanded") === "true";
    main.setAttribute("aria-expanded", String(!opened));
    feel.play("tap");
    if (opened) return void item.lastElementChild.remove();
    const more = element("div", "", "past-more");
    more.append(...make());
    item.append(more);
    play(more, [{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 180, easing: easeOut, fill: "none" });
    more.scrollIntoView({ block: "nearest", behavior: calmMotion.matches ? "auto" : "smooth" });
  };
  function folding(item, make, opened) {
    const main = item.firstElementChild;
    main.setAttribute("aria-expanded", "false");
    if (opened) {
      const more = element("div", "", "past-more");
      more.append(...make());
      item.append(more);
      main.setAttribute("aria-expanded", "true");
    }
    return item;
  }
  // A word that is only in the note of a date: the line says it, or nobody would know why it is here.
  function because(date, item) {
    const shown = plain(date.text + " " + long(date.day) + " " + (date.place ?? "")), word = words.find((one) => !shown.includes(one)), at = word ? plain(date.extra).indexOf(word) : -1;
    if (at >= 0) {
      const from = at < 24 ? 0 : date.extra.lastIndexOf(" ", at - 12) + 1, more = marked("small", (from ? "…" : "") + date.extra.slice(from, from + 90).trim());
      item.querySelector(".past-words").append(more);
    }
    return item;
  }
  const leave = (go) => () => {
    left = { kind, text: field.value, top: list.scrollTop, drawn: list.drawn };
    trays.swap(sheet);
    go();
  };
  const draws = {
    month(line) {
      const item = element("li", "", "past-month");
      item.append(element("h3", dayWords(line.id + "-01", { month: "long", year: "numeric" })));
      return item;
    },
    note(note) {
      const own = note.who === me(), by = nameOf(note.who) + ", " + when(note.day);
      if (!note.row) return line(note.photo ? face(cover({ preview_path: note.photo })) : face(headIcon(people()[own ? "me" : "them"])), note.text, by + (note.photo ? ", on a photo" : ", on a kept day"), leave(note.run));
      const { row } = note, buttons = () => {
        const box = element("div", "", "actions"), done = () => { trays.close(sheet); asks.write(); };
        if (!own && !row.answer) { const heart = action("Send a heart", () => void asks.heart(row, heart)); box.append(heart); }
        if (!own) box.append(action("Write back", done));
        if (own && !row.answer) { const drop = action("Take back", () => void asks.drop(row, drop)); box.append(drop); }
        return box.children.length ? [box] : [];
      };
      // Only a note that has more to show can be opened.
      const more = note.text.length > 72 || note.text.includes("\n") || !own || !row.answer;
      const item = line(face(headIcon(people()[own ? "me" : "them"])), note.text, by + (row.answer === "yes" ? ", got a heart" : ""), more ? unfold(buttons) : null);
      return more ? folding(item, buttons) : item;
    },
    answer(day) {
      const make = () => [block(day.pair)], inside = words.some((word) => !plain(day.text).includes(word) && plain(day.pair.mine.body + " " + (day.pair.theirs?.body ?? "")).includes(word));
      return folding(line(face(icon("answer")), day.text, (day.pair.theirs?.body ? "Both of you" : "Only you") + ", " + when(day.day), unfold(make)), make, inside);
    },
    match: ({ text, day, both }) => line(face(dayMark(people().them.color, people().me.color)), text, matchLine(both) + " " + when(day) + ".", leave(() => match(both))),
    song: ({ row, day }) => song(row, sheet, when(day)),
    ask(ask) {
      const { row } = ask, own = row.from_user === me(), look = asks.look(row), open = row.answer !== "yes", make = () => {
        const box = element("div", "", "actions"), button = own ? action("Take back", () => void asks.drop(row, button)) : action("Answer", () => leave(() => asks.ring(row))());
        box.append(button);
        return [box];
      };
      const item = line(face(look.art, look.ground), ask.text, (own ? "You" : people().them.name || "They") + " asked" + ", " + when(ask.day) + (row.answer === "yes" ? ", done" : row.answer ? ", later" : ""), open ? unfold(make) : null);
      return open ? folding(item, make) : item;
    },
    asks({ day, list: some }) {
      const heap = element("i", "", "past-heap"), arts = [...new Map(some.map(({ row }) => [row.kind, asks.look(row)])).values()];
      heap.setAttribute("aria-hidden", "true");
      heap.append(...arts.slice(0, 4).map(({ art, ground }) => face(art, ground)));
      return line(heap, some.length + " asks", when(day), () => { kind = "ask"; field.value = long(day); feel.play("tap"); render(); });
    },
    date: (date) => because(date, line(date.photo ? face(cover({ preview_path: date.photo })) : face(asks.look({ kind: "date" }).art, asks.look({ kind: "date" }).ground), date.text, [when(date.day), date.place].filter(Boolean).join(", "), leave(date.run))),
    promise: (one) => line(face('<svg viewBox="' + ({ keep: "-27 -58 54 62", forever: "-44 -98 88 104" }[one.row.kept_at ? "" : one.row.kind] ?? "-34 -84 68 90") + '">' + worlds.plant(one.row.kept_at ? "kept" : one.row.kind, [people().me.color, people().them.color], one.id.charCodeAt(0)) + "</svg>"), one.text, one.about + ", " + when(one.day), leave(one.run))
  };

  tabs.replaceChildren(...Object.entries(kinds).map(([key, name]) => {
    const tab = action(name, () => {
      if (kind === key) return;
      kind = key;
      feel.play("tap");
      render();
      tab.scrollIntoView({ block: "nearest", inline: "center", behavior: calmMotion.matches ? "auto" : "smooth" });
    });
    tab.dataset.kind = key;
    return tab;
  }));
  field.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(render, 140); });
  // The keyboard's own search button only puts the keyboard away: the list is already there.
  field.addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); field.blur(); } });
  trays.prepare(sheet);

  return {
    // Without a kind it goes on where someone left to look at one of the things in it.
    show(next, text = "", from) {
      const back = next ? null : left;
      kind = next ?? back?.kind ?? "all";
      field.value = back?.text ?? text;
      left = null;
      if (from) trays.swap(from);
      list.drawn = back?.drawn ?? 0;
      drawn = "";
      render(true);
      trays.open(sheet, people().them, "happy");
      list.scrollTop = back?.top ?? 0;
      tabs.querySelector('[aria-pressed="true"]').scrollIntoView({ block: "nearest", inline: "center" });
      if (!back || Date.now() - fresh > 2e4) void load();
    },
    changed() {
      fresh = 0;
      if (!sheet.open) return;
      clearTimeout(again);
      again = setTimeout(load, 300);
    },
    clear() {
      run += 1;
      clearTimeout(timer);
      clearTimeout(again);
      pool = []; words = []; ready = false; left = null; drawn = ""; fresh = 0; kind = "all";
      field.value = message.textContent = byId("past-count").textContent = "";
      list.pages?.disconnect();
      list.replaceChildren();
    }
  };
}
