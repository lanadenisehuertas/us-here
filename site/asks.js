"use strict";
// Asking for a hug, a call, dinner, or leaving a small reminder. One tap sends it. The other phone says "on it" or "later".
const askKinds = {
  hug: { word: "A hug", asks: "wants a hug.", yes: "Hug on its way.", art: '<path d="M3 42V26a12 12 0 0 1 24-3v19Z" fill="var(--them)"/><path d="M21 42V28a12 12 0 0 1 24 0v14Z" fill="var(--me)"/><path d="M8 34q14 6 25-1" fill="none" stroke="color-mix(in srgb,var(--them) 58%,#14081f)" stroke-width="6" stroke-linecap="round"/><path d="M11 23q2 3 5 0M19 23q2 3 5 0M28 25q2 3 5 0M36 25q2 3 5 0" fill="none" stroke="#fffaf4" stroke-width="2.4" stroke-linecap="round"/>' },
  kiss: { word: "A kiss", asks: "wants a kiss.", yes: "Kiss promised.", art: '<path d="M7 24q8-10 13-7 4 2 4 3 0-1 4-3 5-3 13 7-8 12-17 12T7 24Z" fill="#e0365f"/><path d="M9 24q8 3 15 1 7 2 15-1" fill="none" stroke="#7c1433" stroke-width="3" stroke-linecap="round"/>' },
  call: { word: "A call", asks: "wants to hear your voice.", yes: "They’ll call.", art: '<path d="M13 9l6 1 2 8-4 3q3 6 9 9l3-4 8 2 1 6q0 5-5 5C19 39 9 28 9 15q0-5 4-6Z" fill="#1d6b58"/><path d="M29 10q8 2 9 10M29 16q3 1 4 4" fill="none" stroke="#fffaf4" stroke-width="3" stroke-linecap="round"/>' },
  come: { word: "You, here", asks: "wants you here.", yes: "On the way.", art: '<path d="M8 24 24 10l16 14v15H8Z" fill="#f0713f"/><path d="M5 25 24 8l19 17" fill="none" stroke="#7a2c12" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 39V29q0-5 5-5t5 5v10Z" fill="#fffaf4"/>' },
  food: { word: "Something to eat", asks: "is hungry. Feed them?", yes: "Food is handled.", art: '<path d="M7 25h34q0 14-17 14T7 25Z" fill="#fffaf4"/><path d="M11 25q3-9 7-1 2-10 7-1 3-9 6 0 4-7 6 2Z" fill="#fbcb55"/><path d="M28 22 40 7M32 23 44 10" stroke="#7a2c12" stroke-width="3" stroke-linecap="round"/>' },
  date: { word: "A date night", asks: "wants a date night.", yes: "It’s a date.", art: '<path d="M13 8h9l-1 13q-1 4-3.5 4T14 21Z" fill="#e0365f"/><path d="M26 8h9l-1 13q-1 4-3.5 4T27 21Z" fill="#e0365f"/><path d="M17.5 25v13M30.5 25v13M12 39h11M25 39h11" stroke="#fffaf4" stroke-width="3" stroke-linecap="round"/>' },
  quiet: { word: "Some quiet", asks: "needs some quiet for a bit.", yes: "Got it. No hurry.", art: '<path d="M10 30a8 8 0 0 1 2-15 11 11 0 0 1 21 2 7 7 0 0 1 2 13Z" fill="#fffaf4"/><path d="M16 37h16" stroke="#3f7be8" stroke-width="4" stroke-linecap="round"/>' },
  thinking: { word: "Nothing, just hi", asks: "is thinking of you.", yes: "Thinking of you too.", art: '<path d="M24 39C12 31 8 26 8 19c0-8 11-11 16-3 5-8 16-5 16 3 0 7-4 12-16 20Z" fill="#e0365f"/>' },
  water: { word: "Drink water", asks: "says: drink some water.", yes: "Glass finished.", group: "tell", art: '<path d="M11 9h26l-3 30H14Z" fill="#fffaf4"/><path d="M12.5 20q6 4 11.5 0t11.5 0L34 39H14Z" fill="#3f9fe0"/>' },
  eat: { word: "Eat something", asks: "says: go eat something.", yes: "Eating now.", group: "tell", art: '<path d="M8 22q2-12 16-12t16 12Z" fill="#c9702c"/><path d="M8 25h32" stroke="#4f9a4a" stroke-width="5" stroke-linecap="round"/><path d="M9 31h30" stroke="#8a3b1c" stroke-width="6" stroke-linecap="round"/><path d="M9 36h30q-1 4-6 4H15q-5 0-6-4Z" fill="#c9702c"/>' },
  sleep: { word: "Go to sleep", asks: "says: go to sleep.", yes: "Good night.", group: "tell", art: '<path d="M33 31A15 15 0 0 1 19 10a15 15 0 1 0 14 21Z" fill="#3a2c7d"/><circle cx="34" cy="14" r="2" fill="#3a2c7d"/><circle cx="39" cy="22" r="1.5" fill="#3a2c7d"/>' },
  home: { word: "Text when home", asks: "says: text when you’re home.", yes: "Home, safe.", group: "tell", art: '<path d="M8 11h32a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H24l-9 8v-8H8a4 4 0 0 1-4-4V15a4 4 0 0 1 4-4Z" fill="#3f8f5f"/><path d="M15 25v-5l9-6 9 6v5Z" fill="#fffaf4"/>' },
  note: { word: "A note", asks: "left you a note.", yes: "Your note got a heart.", group: "note", art: '<path d="M10 6h28a4 4 0 0 1 4 4v20L30 42H10a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4Z" fill="#fffaf4"/><path d="M42 30H34a4 4 0 0 0-4 4v8Z" fill="#f0a93a"/><path d="M13 16h22M13 24h13" stroke="#2a1140" stroke-width="3.5" stroke-linecap="round"/>' },
  own: { word: "", asks: "asked for something.", yes: "They’re on it.", art: '<path d="M9 8h30a4 4 0 0 1 4 4v17a4 4 0 0 1-4 4H26l-10 8v-8H9a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4Z" fill="var(--them)"/><path d="M14 17h20M14 24h12" stroke="#fffaf4" stroke-width="3.5" stroke-linecap="round"/>' }
};
// A wish stands on the color of whoever has it.
const wishGround = (own) => own ? "var(--me-tile)" : "var(--them-tile)";
// An ask in their own words can lead with an emoji: picked on the keyboard, typed first, or guessed from the words. It is kept as the first thing in the text,
// so nothing new is stored and an older phone shows it as part of the words.
// Whatever an emoji keyboard types: flags, numbers in a box, skin tones, families, and the flags made of hidden letters.
const emojiShape = String.raw`(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|[\u{E0020}-\u{E007F}]|\u200D\p{Extended_Pictographic})*)`;
const leadEmoji = new RegExp("^(" + emojiShape + ")\\s*", "u"), everyEmoji = new RegExp(emojiShape, "gu");
const askEmoji = (body) => leadEmoji.exec(body ?? "")?.[1] ?? "";
const askText = (body) => (body ?? "").replace(leadEmoji, "");
const emojiWords = [
  ["🍕", /pizza/], ["🍣", /sushi/], ["🍔", /burger/], ["🍜", /ramen|noodle|\bpho\b|soup/], ["🍦", /ice ?cream|gelato/], ["🍰", /cake|dessert/], ["🍫", /chocolate|snack/],
  ["☕", /coffee|latte|\bcaf[eé]\b|espresso/], ["🧋", /boba|milk ?tea/], ["🍷", /wine|\bdrinks?\b|cocktail/], ["🍺", /\bbeers?\b/], ["🍳", /\bcook|breakfast|\beggs?\b/],
  ["🍽️", /dinner|lunch|\bfood|\beat\b|hungry|restaurant/], ["🎬", /movie|\bfilm|cinema|netflix|\bshows?\b|series/], ["🎵", /\bsongs?\b|music|\bsing\b|playlist|concert/],
  ["🎮", /\bgames?\b|\bplay\b/], ["📖", /\bbooks?\b|\bread\b/], ["😴", /sleep|\bnap\b|\bbed\b|tired/], ["💆", /massage|back ?rub|\brub\b|shoulders?/],
  ["🛁", /\bbath|shower/], ["🤗", /\bhugs?\b|cuddle|hold me/], ["💋", /\bkiss/], ["📞", /\bcall\b|\bphone|facetime/], ["💬", /\btext\b|message|\btalk/],
  ["🚗", /pick (me )?up|\bdrive|\bride\b|\bcar\b/], ["🛍️", /\bshop|\bbuy\b|groceries|\bmall\b/], ["🧹", /\bclean|laundry|dishes/], ["🚶", /\bwalk/],
  ["💪", /\bgym\b|workout|\brun\b|exercise/], ["💐", /flower/], ["🎁", /\bgift|present|surprise/], ["🎂", /birthday/], ["✈️", /\btrip\b|travel|flight|vacation/],
  ["🏖️", /beach|\bswim/], ["☔", /\brain\b|umbrella/], ["🐶", /\bdogs?\b|puppy/], ["🐱", /\bcats?\b|kitty/], ["📸", /\bphotos?\b|picture|selfie/], ["💸", /money|\bpay\b|\bbills?\b/],
  ["🙏", /please|\bhelp\b|favor/], ["🥺", /\bmiss\b|\bsad\b|sorry/], ["😂", /\bjokes?\b|laugh|funny/], ["❤️", /\blove\b/]
];
const guessEmoji = (text) => emojiWords.find(([, words]) => words.test(text.toLowerCase()))?.[0] ?? "";
// The emoji is drawn as a picture of the same size as the others. Only emoji characters get here.
const askArt = (kind, body) => {
  const emoji = kind === "own" ? askEmoji(body) : "";
  return '<svg viewBox="0 0 48 48" aria-hidden="true">' + (emoji ? '<text x="24" y="25" text-anchor="middle" dominant-baseline="central" font-size="32">' + emoji + "</text>" : (askKinds[kind] ?? askKinds.own).art) + "</svg>";
};

function createAsks(client, { people, notify, photo, seen, remember, view, changed }) {
  const byId = (id) => document.getElementById(id);
  const sheet = byId("ask-sheet"), answerSheet = byId("answer-sheet"), chip = byId("open-ask"), list = byId("ask-list"), message = byId("ask-message"), at = byId("ask-time");
  let owner = null, rows = [], busy = false, request = 0, showing = null, loaded = false, timer = 0, tried = null;
  const them = () => people().them.name;
  const letters = byId("letter-sheet"), letterText = byId("letter-text"), noteButton = byId("open-note");
  const letterDraft = trays.draft(letters, byId("letter-form"), () => Boolean(owner));
  const words = (ask) => ask.kind === "own" ? "“" + askText(ask.body) + "”" : ask.kind === "note" ? "“" + ask.body + "”" : askKinds[ask.kind]?.word ?? "Something";
  const clock = (time) => new Date(time).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const recent = (ask, hours) => Date.now() - Date.parse(ask.send_at) < hours * 36e5;
  const due = (ask) => Date.parse(ask.send_at) <= Date.now();
  const waiting = () => rows.find((ask) => ask.kind !== "note" && ask.from_user !== owner && due(ask) && ask.answer !== "yes" && recent(ask, ask.answer ? 12 : 48));
  const mine = () => rows.find((ask) => ask.kind !== "note" && ask.from_user === owner && due(ask) && recent(ask, 12));
  // A note stays new until it has been opened on this phone.
  const letter = () => rows.find((ask) => ask.kind === "note" && ask.from_user !== owner && !ask.answer && recent(ask, 24 * 7) && ask.send_at > seen("note-read"));

  function render() {
    if (!owner) return;
    const asked = waiting(), sent = mine(), kind = asked ? asked.kind : sent?.kind;
    chip.dataset.state = asked && !asked.answer ? "asked" : sent && !asked ? sent.answer ?? "sent" : "idle";
    byId("ask-face").innerHTML = askArt(kind ?? "hug", (asked ?? sent)?.body);
    byId("ask-chip").textContent = asked ? "For you" : sent ? sent.answer === "yes" ? "On it" : sent.answer ? "Later" : "Asked" : "Ask";
    chip.setAttribute("aria-label", asked ? (them() || "Your person") + " " + (asked.kind === "own" ? "asked: " + asked.body : askKinds[asked.kind]?.asks ?? "asked for something.") : sent ? words(sent) + ". " + (sent.answer === "yes" ? askKinds[sent.kind].yes : sent.answer ? "Later, they said." : "Sent.") : "Ask for a hug, a call or something else");
    const fresh = letter();
    noteButton.dataset.state = fresh ? "new" : "idle";
    byId("note-chip").textContent = "Note";
    noteButton.setAttribute("aria-label", fresh ? "Read the note " + (them() || "they") + " left you" : "Leave a note");
    // Only what still needs one of you. Everything else is in Look back.
    list.replaceChildren(...rows.filter((ask) => ask.kind !== "note" && ask.answer !== "yes" && (!due(ask) || recent(ask, ask.answer ? 12 : 48))).map((ask) => {
      const item = element("li"), text = element("div"), own = ask.from_user === owner, face = element("i");
      item.dataset.ask = ask.id;
      face.innerHTML = askArt(ask.kind, ask.body);
      face.style.background = wishGround(own);
      text.append(element("strong", words(ask)), element("span", !due(ask) ? "Goes out " + new Date(ask.send_at).toLocaleDateString("en-US", { weekday: "short" }) + ", " + clock(ask.send_at)
        : (own ? "You asked" : (them() || "They") + " asked") + (ask.answer === "yes" ? ". Done." : ask.answer ? ". Later." : ".")));
      item.append(face, text);
      if (own && ask.answer !== "yes") {
        const drop = action(due(ask) ? "Take back" : "Cancel", () => void take(ask, drop));
        drop.setAttribute("aria-label", (due(ask) ? "Take back " : "Cancel ") + words(ask));
        item.append(drop);
      } else if (!own && ask.answer !== "yes") item.append(action("Answer", () => { trays.swap(sheet); ring(ask); }));
      return item;
    }));
    byId("ask-lately").hidden = !list.children.length;
    byId("letters").replaceChildren(...rows.filter((ask) => ask.kind === "note").slice(0, 2).map((ask) => {
      const item = element("li"), text = element("div"), own = ask.from_user === owner;
      item.dataset.ask = ask.id;
      text.append(element("strong", ask.body), element("span", (own ? "From you, " : "From " + (them() || "them") + ", ") + new Date(ask.send_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }) + (ask.answer === "yes" ? ". Got a heart." : "")));
      item.append(text);
      if (own && !ask.answer) {
        const drop = action("Take back", () => void take(ask, drop));
        drop.setAttribute("aria-label", "Take back the note " + ask.body);
        item.append(drop);
      } else if (!own && !ask.answer) item.append(action("Send a heart", () => { trays.swap(letters); ring(ask); }));
      return item;
    }));
    byId("letters-title").hidden = !byId("letters").children.length;
  }

  async function refresh() {
    if (!owner) return;
    const person = owner, ticket = ++request;
    const { data, error } = await client.from("asks").select("*").is("removed_at", null).order("send_at", { ascending: false }).limit(40).then((result) => result, (failure) => ({ error: failure }));
    if (person !== owner || ticket !== request || error) return;
    const before = new Map(rows.map((ask) => [ask.id, ask.answer]));
    rows = data;
    render();
    changed();
    // Each phone celebrates an answer once, even when it came while the app was closed.
    const said = rows.find((ask) => ask.from_user === owner && ask.answer && recent({ send_at: ask.answered_at }, 24));
    if (said && seen("answer-seen") !== said.id + said.answer) {
      remember("answer-seen", said.id + said.answer);
      if (loaded || said.answer === "yes") cheer(said, before.has(said.id));
    }
    loaded = true;
    const note = letter();
    if (note && seen("note-seen") !== note.id) {
      remember("note-seen", note.id);
      if (view() === "today") {
        feel.play("note");
        play(noteButton.firstElementChild, [{ transform: "none" }, { transform: "translateY(-5px) rotate(-7deg)" }, { transform: "translateY(-5px) rotate(7deg)" }, { transform: "none" }], { duration: 480, delay: 500, easing: "ease-in-out", fill: "none" });
      } else toast.show((them() || "They") + " left you a note.", "Read", () => ring(note));
    }
    const next = waiting();
    // It never opens by itself over what someone is doing. The button on Today changes and waves, and a notification leads here too.
    if (next && !next.answer && seen("ask-seen") !== next.id) {
      remember("ask-seen", next.id);
      if (view() === "today") {
        feel.play("ask");
        play(byId("ask-face"), [{ transform: "none" }, { transform: "translateY(-5px) rotate(-7deg)" }, { transform: "translateY(-5px) rotate(7deg)" }, { transform: "none" }], { duration: 480, delay: 500, easing: "ease-in-out", fill: "none" });
      } else toast.show((them() || "They") + " asked you for something.", "Look", () => ring(next));
    }
    // One set for later turns up without a reload once its time comes.
    clearTimeout(timer);
    const soon = Math.min(...rows.filter((ask) => !due(ask)).map((ask) => Date.parse(ask.send_at) - Date.now()));
    if (soon < 36e5) timer = setTimeout(refresh, soon + 1500);
  }
  function cheer(ask) {
    toast.show(ask.answer === "yes" ? askKinds[ask.kind].yes : (them() || "They") + " can’t right now. Later.");
    if (ask.answer !== "yes") return;
    feel.play("heart");
    scene.cheer();
    play((ask.kind === "note" ? noteButton : chip).firstElementChild, [{ transform: "none" }, { transform: "scale(1.16) rotate(-6deg)", offset: .35 }, { transform: "scale(.97) rotate(3deg)", offset: .7 }, { transform: "none" }], { duration: 460, easing: "ease-in-out", fill: "none" });
  }

  /* What they asked, held up by the person who asked it */
  function ring(ask) {
    showing = ask;
    const note = ask.kind === "note";
    if (note && ask.send_at > seen("note-read")) { remember("note-read", ask.send_at); render(); }
    const kind = askKinds[ask.kind] ?? askKinds.own;
    byId("answer-title").textContent = ask.kind === "note" ? (them() ? them() + " left you a note" : "A note for you") : (them() || (["food", "thinking"].includes(ask.kind) ? "Someone" : "Your person")) + " " + (ask.kind === "own" ? "asks:" : kind.asks);
    byId("answer-own").textContent = ask.kind === "own" ? askText(ask.body) : "";
    byId("answer-message").textContent = "";
    const art = byId("answer-art");
    art.classList.toggle("letter-art", note);
    if (note) art.replaceChildren(element("span", ask.body)); else art.innerHTML = askArt(ask.kind, ask.body);
    art.style.background = note ? "var(--them)" : wishGround(false);
    byId("answer-later").hidden = ask.answer === "later" || ask.kind === "thinking";
    byId("answer-later").textContent = note ? "Write back" : "Later";
    byId("answer-yes").hidden = note && ask.answer === "yes";
    byId("answer-yes").textContent = note ? "Send a heart" : ask.kind === "thinking" ? "Send one back" : kind.group === "tell" ? "Done" : "On it";
    feel.play("ask");
    trays.open(answerSheet, people().them, ask.kind === "quiet" ? "calm" : "happy");
    play(art.firstElementChild, [{ transform: "scale(.4) rotate(-20deg)" }, { transform: "scale(1.12) rotate(6deg)", offset: .6 }, { transform: "none" }], { duration: 620, delay: 180, easing: easeSpring, fill: "backwards" });
  }
  async function answer(said, ask = showing) {
    if (busy || !ask) return;
    const person = owner;
    busy = byId("answer-yes").disabled = byId("answer-later").disabled = true;
    const { error } = await client.rpc("answer_ask", { p_id: ask.id, p_answer: said }).then((result) => result, (failure) => ({ error: failure }));
    busy = byId("answer-yes").disabled = byId("answer-later").disabled = false;
    if (person !== owner) return;
    if (/Not yours/.test(error?.message)) {
      trays.close(answerSheet);
      toast.show((them() || "They") + " took it back.");
      return void refresh();
    }
    if (error) {
      feel.play("error");
      if (!answerSheet.open) return void toast.show("Didn’t send. Check your connection and try again.");
      return void (byId("answer-message").textContent = "Didn’t send. Check your connection and try again.");
    }
    notify({ answer: ask.id });
    feel.play(said === "yes" ? "heart" : "send");
    if (said === "yes") scene.cheer();
    const done = ask.kind === "note" || ask.kind === "thinking" ? "Heart sent." : said === "yes" ? (them() || "They") + (them() ? " knows" : " know") + " you’re on it." : "Told them later. It stays on Today.";
    // The tray stays and says it. Leaving is up to them.
    if (answerSheet.open && showing === ask) {
      byId("answer-message").textContent = done;
      byId("answer-yes").hidden = true;
      byId("answer-later").hidden = ask.kind !== "note";
      if (said === "yes") play(byId("answer-art"), [{ transform: "none" }, { transform: "scale(1.08) rotate(-3deg)", offset: .35 }, { transform: "scale(.98) rotate(2deg)", offset: .7 }, { transform: "none" }], { duration: 460, easing: "ease-in-out", fill: "none" });
    } else toast.show(done);
    void refresh();
  }
  byId("answer-yes").onclick = () => void answer("yes");
  byId("answer-later").onclick = () => { if (showing?.kind === "note") { trays.swap(answerSheet); write(); } else void answer("later"); };
  // Tapping the drawing is only for fun.
  byId("answer-art").onclick = () => { feel.play("boing"); play(byId("answer-art").firstElementChild, [{ transform: "none" }, { transform: "scale(1.14,.86)" }, { transform: "scale(.92,1.1) translateY(-6%)" }, { transform: "none" }], { duration: 420, easing: "ease-out", fill: "none" }); };

  /* Sending */
  const later = () => sheet.querySelector('[name="ask-when"]:checked').value === "later";
  function when() {
    if (!later()) return null;
    if (!/^\d\d:\d\d$/.test(at.value)) throw new Error("Pick a time first.");
    const time = new Date(), [hour, minute] = at.value.split(":").map(Number);
    time.setHours(hour, minute, 0, 0);
    if (time <= new Date()) time.setDate(time.getDate() + 1);
    return time;
  }
  async function send(kind, body = "", tile) {
    if (busy) return;
    const person = owner, note = kind === "note", message = byId(note ? "letter-message" : "ask-message");
    let time = null;
    message.textContent = "";
    try { if (!note) time = when(); } catch (problem) { message.textContent = problem.message; return at.focus(); }
    // The same thing tried again keeps its id, so a lost answer can't send it twice.
    const same = kind + body + (time?.toISOString() ?? "");
    if (tried?.same !== same) tried = { same, id: crypto.randomUUID() };
    const { id } = tried;
    busy = byId("send-letter").disabled = true;
    if (tile) play(tile.firstElementChild, [{ transform: "none" }, { transform: "translateY(-14px)" }, { transform: "none" }], { duration: 320, easing: "ease-out", fill: "none" });
    const { error } = await client.rpc("send_ask", { p_id: id, p_kind: kind, p_body: body, p_send_at: time?.toISOString() ?? null }).then((result) => result, (failure) => ({ error: failure }));
    busy = byId("send-letter").disabled = false;
    if (person !== owner) return;
    if (error) {
      feel.play("error");
      message.textContent = /Enough/.test(error.message) ? "That’s 20 today. Maybe call them." : note && /check/.test(error.message) ? "Notes need widget-3.sql first. See the README." : "Didn’t send. Check your connection and try again.";
      return;
    }
    tried = null;
    if (!time) notify({ ask: id });
    if (note) { if (letters.open) foldAway(letterText); letterText.value = ""; letterDraft.start(); } else { byId("ask-own").value = ""; emojiPick.reset(); }
    feel.play("send");
    const done = time ? "It goes out at " + clock(time) + "." : note ? "Left for " + (them() || "them") + "." : "Sent to " + (them() || "them") + ".";
    if (!(note ? letters : sheet).open) toast.show(done, "Undo", () => void take({ id }));
    message.textContent = done;
    if (tile) { tile.dataset.sent = "yes"; setTimeout(() => { delete tile.dataset.sent; }, 2600); }
    await refresh();
    if (person !== owner) return;
    // It turns up in its list, where it can still be taken back.
    const row = (note ? byId("letters") : list).querySelector('[data-ask="' + id + '"]');
    if (row) play(row, [{ transform: "translateY(-18px) scale(.94)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 320, easing: easeOut, fill: "none" });
  }
  async function take(ask, button) {
    if (button) button.disabled = true;
    const { error } = await client.rpc("drop_ask", { p_id: ask.id }).then((result) => result, (failure) => ({ error: failure }));
    if (button) button.disabled = false;
    if (error) return toast.show("Couldn’t take it back. Try again.");
    void refresh();
  }
  function tiles(group) {
    return Object.entries(askKinds).filter(([kind, { group: own }]) => kind !== "own" && (own ?? "ask") === group).map(([kind, { word }]) => {
      const button = action("", () => void send(kind, "", button), "ask-tile");
      button.innerHTML = askArt(kind);
      button.append(element("span", word));
      return button;
    });
  }
  byId("ask-kinds").replaceChildren(...tiles("ask"));
  byId("ask-tells").replaceChildren(...tiles("tell"));
  byId("ask-photo").onclick = async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    message.textContent = await photo.nudge() ?? "";
    button.disabled = false;
    button.hidden = !photo.missing();
  };
  // The emoji beside their own words. It follows the words until one is typed there, and an empty field follows them again.
  // No page can open the emoji keys by itself, so the line below says where they are.
  const emojiPick = (() => {
    const field = byId("ask-emoji"), how = byId("ask-emoji-how"), input = byId("ask-own");
    let chosen = null, before = "";
    const shown = () => chosen ?? (askEmoji(input.value) || guessEmoji(input.value));
    function draw() {
      field.value = before = shown();
      field.setAttribute("aria-label", field.value && !chosen ? "Emoji, from your words" : "Emoji");
    }
    function keep(emoji) { chosen = emoji; field.value = before = emoji ?? ""; }
    field.addEventListener("focus", () => { how.textContent = "Any emoji from your keyboard. Leave it empty and it follows your words."; how.hidden = false; field.select(); });
    field.addEventListener("blur", () => { how.hidden = true; draw(); });
    field.addEventListener("input", () => {
      const typed = field.value.match(everyEmoji) ?? [], old = typed.indexOf(before);
      if (!field.value.trim()) return keep(null);
      // Typed beside the one that was there, on either side of it, the new one wins.
      if (typed.length > 1 && old >= 0) typed.splice(old, 1);
      const emoji = typed[typed.length - 1];
      if (!emoji || [...emoji].length > 10) { field.value = before; how.textContent = "Only an emoji fits here. Tap the smiley key on your keyboard."; return; }
      keep(emoji);
      feel.play("pick");
      if (!input.value) input.focus({ preventScroll: true });
    });
    input.addEventListener("input", draw);
    draw();
    return {
      // What is sent: the words, led by the emoji. One that was picked takes the place of one typed first.
      body(text) {
        const emoji = shown(), words = chosen ? askText(text) || text : text;
        return emoji && emoji !== askEmoji(words) ? emoji + " " + words : words;
      },
      reset() { chosen = null; draw(); }
    };
  })();
  byId("ask-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const body = byId("ask-own").value.trim();
    if (body) void send("own", emojiPick.body(body)); else byId("ask-own").focus();
  });
  for (const input of sheet.querySelectorAll('[name="ask-when"]')) input.onchange = () => {
    byId("ask-time-row").hidden = !later();
    message.textContent = "";
    if (later() && !at.value) at.value = new Date(Date.now() + 36e5).toTimeString().slice(0, 2) + ":00";
  };
  // The round button shows what they want first. "Ask for a look" and the Ask widget always go straight to asking.
  function open() {
    const asked = waiting();
    if (asked && !asked.answer) return ring(asked);
    wish();
  }
  function wish() {
    message.textContent = "";
    byId("ask-title").textContent = "Ask " + (them() || "them") + " for…";
    byId("ask-photo").hidden = !photo.missing();
    sheet.querySelector('[value="now"]').checked = true;
    byId("ask-time-row").hidden = true;
    render();
    trays.open(sheet, people().me, "happy");
  }
  chip.onclick = open;
  /* Notes. A new one is read first, otherwise the button opens an empty one to write. */
  function write() {
    byId("letter-message").textContent = "";
    byId("letter-title").textContent = "Leave " + (them() || "them") + " a note";
    render();
    if (!letterDraft.unsaved()) letterDraft.start();
    trays.open(letters, people().me, "happy");
  }
  const note = () => { const fresh = letter(); if (fresh) ring(fresh); else write(); };
  noteButton.onclick = note;
  byId("letter-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const body = letterText.value.trim();
    if (body) void send("note", body); else letterText.focus();
  });
  trays.prepare(letters, () => busy);
  trays.prepare(sheet, () => busy);
  trays.prepare(answerSheet, () => busy);

  return {
    render, refresh, open, wish, ring, write, words, drop: take,
    // What went out lately, for the moments the two of them say the same. A note they haven't opened yet keeps its secret.
    lately: () => rows.filter((ask) => due(ask) && (ask.kind !== "note" || ask.from_user === owner || ask.answer || ask.send_at <= seen("note-read"))),
    async heart(ask, button) {
      button.disabled = true;
      await answer("yes", ask);
      button.disabled = false;
    },
    look: (ask) => ({ art: askArt(ask.kind, ask.body), ground: ask.from_user ? wishGround(ask.from_user === owner) : "" }),
    note() { void refresh().then(() => { if (owner && !document.querySelector("dialog[open]")) note(); }); },
    // From a notification.
    show() { void refresh().then(() => { const next = waiting(); if (next && !answerSheet.open && !document.querySelector("dialog[open]")) ring(next); }); },
    start(id) { owner = id; loaded = false; render(); void refresh(); },
    clear() {
      owner = showing = tried = null;
      rows = [];
      request += 1;
      clearTimeout(timer);
      byId("ask-form").reset();
      emojiPick.reset();
      letterDraft.done();
      byId("letter-form").reset();
      for (const id of ["letters", "letter-message", "ask-list", "ask-chip", "ask-message", "ask-title", "answer-title", "answer-own", "answer-art", "answer-message"]) byId(id).replaceChildren();
    }
  };
}
