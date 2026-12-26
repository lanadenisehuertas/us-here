"use strict";

const $ = (id) => document.getElementById(id);
const settings = window.US_HERE;
const gallery = $("gallery");
const memoryDialog = $("memory-dialog");
const editor = $("editor");
const editorForm = $("editor-form");
const details = $("details-fields");
const pins = { picker: null, marker: null };
const center = [14.5995, 120.9842];
const formatDate = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });
const imageTypes = {
  jpeg: "image/jpeg", jpg: "image/jpeg", png: "image/png", webp: "image/webp",
  gif: "image/gif", avif: "image/avif", heic: "image/heic", heif: "image/heif",
};

let client;
let bucket, originals;
let user;
let memories = [];
let activeAlbum;
let editorMode;
let editorId;
let selectedPin;
let saving = false;
let heicLoader;
let imageObserver;
let promiseBook, planBook, notices, backup, welcome, asks, questions, widget, link, account, past, matches;
let authCheck = 0;
let view = "gate";
let previewing = false;
let galleryRequest = 0, archiveBusy = false, retryPhoto, retrySong;
const shell = $("shell");
$("paper").innerHTML = worlds.paper();
$("room").innerHTML = worlds.room;
const scene = createScene(shell);

// The sample, opened with the word PEEK or a link ending in #peek. It has made-up people and photos, and what someone picks there is forgotten again.
const sample = pairCode.peek(window.location.hash.slice(1)) ? new Map() : null;
function preference(key, fallback) {
  if (sample?.has(key)) return sample.get(key);
  try { return localStorage.getItem("us-here-" + key) ?? fallback; } catch { return fallback; }
}
function remember(key, value) {
  if (sample) return void sample.set(key, value);
  try { localStorage.setItem("us-here-" + key, value); }
  catch { toast.show("This browser can’t remember that choice."); }
}
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function action(text, run, className) {
  const button = element("button", text, className);
  button.type = "button";
  button.onclick = run;
  return button;
}

/* Look and time of day */
// Four looks: light or dark, each plain or in dots. "Match my phone" leaves light or dark to the phone and keeps the rest.
const darkPhone = matchMedia("(prefers-color-scheme: dark)");
const themeChoices = [...document.querySelectorAll('#theme [name="theme"]')], themeMatch = $("theme-match");
const themeParts = (name) => ({ dots: name.includes("dots"), dark: name.includes("dark"), match: name.startsWith("auto") });
// Phones that chose before there were four still say "paper" and "nothing".
const theme = themeParts({ paper: "light", nothing: "dots-dark" }[preference("theme", "light")] ?? preference("theme", "light"));
function applyTheme() {
  const dark = theme.match ? darkPhone.matches : theme.dark, name = (theme.dots ? "dots-" : "") + (dark ? "dark" : "light");
  document.documentElement.toggleAttribute("data-dark", dark);
  document.documentElement.toggleAttribute("data-dots", theme.dots);
  for (const input of themeChoices) input.checked = input.value === name;
  themeMatch.checked = theme.match;
}
function changeTheme() {
  remember("theme", theme.match ? theme.dots ? "auto-dots" : "auto" : (theme.dots ? "dots-" : "") + (theme.dark ? "dark" : "light"));
  redrawTheme();
}
function redrawTheme() { applyTheme(); applyPeople(); trays.repaint(); repaintMaps(); }
for (const input of themeChoices) input.onchange = () => {
  const { dots, dark } = themeParts(input.value);
  // The other light than the phone's is a choice against it.
  Object.assign(theme, { dots, dark, match: theme.match && dark === darkPhone.matches });
  changeTheme();
};
themeMatch.onchange = () => { theme.match = themeMatch.checked; theme.dark = darkPhone.matches; changeTheme(); };
darkPhone.addEventListener("change", () => { if (theme.match) redrawTheme(); });
applyTheme();
// Which of its three sets of colors a map wears.
const mapLook = () => isDark() ? "dark" : theme.dots ? "dots" : "paper";

const pairZone = settings?.pairTimeZone || "Asia/Manila";
const pairClock = new Intl.DateTimeFormat("en", { timeZone: pairZone, hour: "numeric", hourCycle: "h23" });
function applyHour() {
  const hour = Number(pairClock.format(new Date()));
  document.documentElement.dataset.hour = hour < 5 || hour >= 20 ? "night" : hour < 9 ? "dawn" : hour >= 17 ? "dusk" : "day";
  scene.know({ late: hour >= 20 });
}

/* The two people. A color belongs to a person, so it is the same on both phones. */
let people = {
  me: { id: null, name: "", color: starterColors[1], hair: "tuft", look: null, lookAt: "" },
  them: { id: null, name: "", color: starterColors[0], hair: "none", look: null, lookAt: "" }
};
const nameOf = (who) => people[who].name || (who === "me" ? "You" : "Them");
function applyPeople() {
  for (const person of [people.them, people.me]) person.chosen ??= person.color;
  const drawn = pairColors(people.them, people.me);
  people.them.color = drawn.them;
  people.me.color = drawn.me;
  const root = document.documentElement.style;
  for (const who of ["me", "them"]) {
    root.setProperty("--" + who, people[who].color);
    root.setProperty("--on-" + who, onColor(people[who].color));
    const shade = shades(people[who].color);
    for (const name in shade) root.setProperty("--" + who + "-" + name, shade[name]);
    if (who === "me") root.setProperty("--on-low", onColor(shade.deep));
    root.setProperty("--limb-" + who, limbColor(people[who].color));
    $("person-" + who).querySelector("strong").textContent = nameOf(who);
    $("person-" + who).setAttribute("aria-label", nameOf(who) + ". Change color or name");
  }
  figuresDrawn = false;
  if (view === "style") drawFigures();
  $("scenery").textContent = sceneryRules(people.them.color, people.me.color);
  const partner = people.them.name;
  $("figure-them").setAttribute("aria-label", "Poke " + (partner || "them"));
  $("figure-me").setAttribute("aria-label", "Poke yourself");
  const alone = isAlone();
  document.querySelector('[data-who="them"]').toggleAttribute("data-away", alone);
  $("person-them").disabled = alone;
  $("person-them").querySelector("span").textContent = alone ? "Not here yet" : "Change color";
  $("dressed-by").hidden = alone;
  $("invite").hidden = !alone;
  $("dress-now").textContent = alone ? "Invite them" : "Dress " + (partner || "them");
  $("dressed-by").setAttribute("aria-label", "Ask " + (partner || "them") + " to dress you in something new");
  $("name-mine").textContent = nameOf("me");
  $("name-theirs").textContent = nameOf("them");
  scene.dress(people);
  calendar?.render();
  promiseBook?.render();
  planBook?.render();
  widget?.dressed();
  asks?.render();
  questions?.render();
  renderToday();
  if (welcome?.open) welcome.render();
}
// The two on the rug are only drawn once someone opens Us, so opening the app stays quick.
let figuresDrawn = false;
function drawFigures() {
  if (figuresDrawn) return;
  figuresDrawn = true;
  for (const who of ["me", "them"]) $("figure-" + who).innerHTML = '<span class="breath">' + wholePerson(people[who]) + "</span>";
}
// One of the two hasn't come in yet.
const isAlone = () => Boolean(user && people.me.id && (!people.them.id || people.them.gone));
async function loadPeople() {
  const owner = user, waited = isAlone(), together = user && people.me.id && !waited;
  const { data, error } = await client.rpc("pair_profiles");
  if (user !== owner) return;
  if (error || !data) return applyPeople();
  const next = {};
  data.forEach((row, index) => {
    next[row.user_id === owner.id ? "me" : "them"] = {
      id: row.user_id, gone: row.gone === true, name: row.name ?? "", look: readLook(row.look), lookAt: row.look_at ?? "", hair: row.hair ?? (index ? "tuft" : "none"),
      chosen: safeColor(row.color, starterColors[index % 2]), color: safeColor(row.color, starterColors[index % 2])
    };
  });
  people = { me: next.me ?? people.me, them: next.them ?? people.them };
  // Until they come in, they are drawn in the color join_pair in link.sql is going to give them.
  if (people.me.id && !people.them.id) people.them.chosen = people.them.color = starterColors[people.me.chosen === starterColors[1] ? 0 : 1];
  applyPeople();
  if (together && isAlone()) toast.show((people.them.name || "They") + " left. What you made together is still here.");
  if (waited && !isAlone()) {
    link.arrived();
    toast.show((people.them.name || "They") + (people.them.name ? "’s in." : "’re in.") + " It’s the two of you now.");
    feel.play("reveal");
    scene.cheer();
    void refreshToday();
  }
  if (people.me.id && !isAlone() && preference("code", "")) remember("code", "");
  const { look, lookAt } = people.me;
  if (look && lookAt !== preference("look-seen", "")) {
    remember("look-seen", lookAt);
    toast.show("New look, from " + (people.them.name || "them") + ".");
    scene.boop("me");
  }
}

/* The day it started. Us counts from it, Today looks ahead to the next month or year, and a widget can show it. */
let since = null;
const sinceSheet = $("since-sheet");
function showSince() {
  const days = daysTogether(since, coupleDay());
  $("since-count").hidden = $("since-label").hidden = days === null;
  $("us-line").hidden = days !== null;
  $("since-count").textContent = days ?? "";
  $("since-count").classList.toggle("long", days > 999);
  $("since-label").textContent = days === 1 ? "day together" : "days together";
  const from = since && formatDate.format(new Date(since + "T00:00:00Z"));
  $("since-open").replaceChildren(...(from ? [element("span", "Since ", "since"), from] : ["Add our start date"]));
  if (from) $("since-open").setAttribute("aria-label", "Together since " + from + ". Change it"); else $("since-open").removeAttribute("aria-label");
}
async function loadSince() {
  const owner = user, { data, error } = await client.rpc("pair_since").then((result) => result, (failure) => ({ error: failure }));
  if (user !== owner) return;
  // Before since.sql has run there is nothing to set. Without a connection, what is known stays.
  $("since-open").hidden = Boolean(error) && !since;
  if (!error) since = data ?? null;
  showSince();
  renderToday();
}
$("since-open").onclick = () => {
  $("since-day").max = coupleDay();
  $("since-day").value = since ?? "";
  $("since-message").textContent = "";
  $("since-clear").hidden = !since;
  trays.open(sinceSheet, people.them, "happy");
};
async function saveSince(day) {
  const owner = user;
  $("since-save").disabled = $("since-clear").disabled = true;
  $("since-message").textContent = "Saving…";
  const { error } = await client.rpc("save_pair_since", { p_since: day }).then((result) => result, (failure) => ({ error: failure }));
  $("since-save").disabled = $("since-clear").disabled = false;
  if (user !== owner) return;
  if (error) { $("since-message").textContent = "Couldn’t save it. Check your connection and try again."; return; }
  since = day;
  showSince();
  renderToday();
  trays.close(sinceSheet);
  feel.play("success");
  if (day) toast.show(daysTogether(day, coupleDay()) + " days and counting.");
}
$("since-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const day = $("since-day").value;
  if (!user || !day) return;
  if (day > coupleDay()) { $("since-message").textContent = "That day hasn’t happened yet."; return; }
  void saveSince(day);
});
$("since-clear").onclick = () => void saveSince(null);

const personSheet = $("person-sheet");
let draftPerson = null, savingPerson = false;
function showDraft() {
  trays.dress(personSheet, draftPerson.person, "happy");
  for (const input of $("person-swatches").querySelectorAll("[type=radio]")) input.checked = input.value === draftPerson.person.color;
}
function openPerson(who) {
  draftPerson = { who, person: { ...people[who], color: people[who].chosen } };
  const { person } = draftPerson;
  $("person-title").textContent = who === "me" ? "You" : people.them.name || "Them";
  $("person-name").value = person.name;
  $("person-message").textContent = "";
  const mine = who === "me", partner = people.them.name || "them";
  $("open-dress").hidden = mine;
  $("open-dress").textContent = "Dress " + partner;
  $("person-look").textContent = mine ? "Only " + (people.them.name || "your partner") + " can change how you look." : "Only you can change how " + (people.them.name ? people.them.name + " looks." : "they look.");
  $("person-swatches").replaceChildren(...colorChoices(person.color, (color) => { person.color = color; showDraft(); }, "color"));
  showDraft();
  trays.open(personSheet);
}
function colorChoices(current, pick, name = "color") {
  const choices = swatches.map((color) => {
    const label = element("label"), input = element("input"), dot = element("i");
    input.type = "radio";
    input.name = name;
    input.value = color;
    input.checked = color === current;
    input.setAttribute("aria-label", "Color " + color);
    input.onchange = () => pick(color);
    dot.style.background = color;
    dot.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="' + onColor(color) + '" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 13 5 5L19 7"/></svg>';
    label.append(input, dot);
    return label;
  });
  const other = element("label"), picker = element("input");
  picker.type = "color";
  picker.value = current;
  picker.setAttribute("aria-label", "Another color");
  picker.oninput = () => pick(picker.value);
  other.append(picker);
  return [...choices, other];
}
async function saveProfile(who, person) {
  const owner = user;
  const { error } = await client.rpc("save_profile", { p_user: person.id, p_name: person.name, p_color: person.color, p_hair: person.hair });
  if (user !== owner) return false;
  if (error) throw new Error("Couldn’t save. Check your connection and try again.");
  people[who] = { ...people[who], ...person, chosen: person.color };
  applyPeople();
  return true;
}
// Only they can change my clothes, so this asks them to.
$("dressed-by").onclick = () => {
  asks.wish();
  if ($("ask-sheet").open && !$("ask-own").value) $("ask-own").value = "Dress me in something new?";
};
$("person-me").onclick = () => openPerson("me");
$("person-them").onclick = () => openPerson("them");
$("person-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!user || !draftPerson || savingPerson) return;
  const { who, person } = draftPerson, owner = user;
  person.name = $("person-name").value.trim().slice(0, 16);
  if (!person.id) {
    $("person-message").textContent = "Your partner isn’t on the invite list yet.";
    return;
  }
  savingPerson = true;
  $("save-person").disabled = true;
  $("person-message").textContent = "Saving…";
  try {
    if (!await saveProfile(who, person)) return;
    trays.close(personSheet);
    feel.play("success");
    scene.boop(who);
  } catch (error) {
    if (user === owner) $("person-message").textContent = error.message;
  } finally {
    savingPerson = false;
    $("save-person").disabled = false;
  }
});

/* Dressing. Each person dresses only the other, and the database has no way to dress yourself. dresser.js draws the tray. */
const dresser = createDresser({ partner: () => people.them, save: (look, said) => saveLook(look, said, true) });
function openDress(where) {
  trays.swap(personSheet);
  dresser.open(where);
}
$("open-dress").onclick = () => openDress();
$("dress-now").onclick = () => isAlone() ? link.invite() : openDress();
$("invite").onclick = () => link.invite();
for (const who of ["them", "me"]) $("figure-" + who).onclick = (event) => poke.react($("figure-" + who).querySelector("svg"), event, people[who].color);
async function saveLook(look, said, undo) {
  if (!user) return;
  const owner = user, before = people.them.look && packLook(people.them.look);
  if (isAlone()) throw new Error("Your partner isn’t on the invite list yet.");
  const { error } = await client.rpc("dress_partner", { p_look: look });
  if (user !== owner) return;
  if (error) throw new Error("Couldn’t save. Check your connection and try again.");
  notices.tell({ news: "look", ref: "look" });
  people.them = { ...people.them, look: readLook(look) };
  applyPeople();
  if (dresser.sheet.open) trays.close(dresser.sheet);
  scene.boop("them");
  feel.play("success");
  toast.show(said, undo ? "Undo" : "", () => void saveLook(before, "Back to the old look.").catch((problem) => toast.show(problem.message)));
}

/* Deleting. Everything goes through one confirm tray, then offers an undo. Nothing is erased from storage. */
const confirmSheet = $("confirm-sheet");
function remove({ from, kind, id, call, title, text, said, done }) {
  const owner = user;
  const run = call ?? ((removed) => client.rpc("set_removed", { p_kind: kind, p_id: id, p_removed: removed }));
  const tray = from?.classList.contains("tray") ? from : null;
  $("confirm-title").textContent = title;
  $("confirm-text").textContent = text;
  $("confirm-yes").disabled = false;
  $("confirm-no").onclick = () => {
    if (!tray) return trays.close(confirmSheet);
    trays.swap(confirmSheet);
    trays.open(tray);
  };
  $("confirm-yes").onclick = async () => {
    $("confirm-yes").disabled = true;
    const { error } = await run(true).then((result) => result, (failure) => ({ error: failure }));
    if (user !== owner) return;
    if (error) {
      $("confirm-yes").disabled = false;
      $("confirm-text").textContent = "Couldn’t delete it. Check your connection and try again.";
      return;
    }
    trays.close(confirmSheet);
    feel.play("drop");
    await done?.();
    toast.show(said, "Undo", async () => {
      const back = await run(false).then((result) => result, (failure) => ({ error: failure }));
      if (user !== owner) return;
      if (back.error) return toast.show("Couldn’t undo. It’s in Us, under Recently deleted.");
      await done?.();
    });
  };
  if (tray) trays.swap(tray);
  else if (from?.open) from.close();
  trays.open(confirmSheet, people.me, "worried");
}

const removedSheet = $("removed-sheet");
async function loadRemoved() {
  const owner = user;
  const gone = (table, fields) => client.from(table).select(fields).not("removed_at", "is", null).order("removed_at", { ascending: false }).limit(30);
  $("removed-message").textContent = "";
  let found;
  try {
    found = await Promise.all([
      gone("memories", "id, title, date, removed_at"), gone("promises", "id, body, removed_at"),
      gone("photos", "id, filename, uploaded_by, removed_at").eq("uploaded_by", owner.id),
      gone("music_shares", "id, label, link, user_id, removed_at").eq("user_id", owner.id),
      gone("daily_photos", "day, user_id, photo_path, removed_at").eq("user_id", owner.id), gone("plans", "id, title, removed_at"),
      gone("day_shots", "day, user_id, photo_path, removed_at").eq("user_id", owner.id).then((result) => result.error ? { data: [] } : result)
    ]);
    if (found.some((part) => part.error)) throw new Error("Load failed");
  } catch {
    if (user === owner) $("removed-message").textContent = "Couldn’t load this list. Close it and try again.";
    return;
  }
  if (user !== owner) return;
  const [dates, promises, photos, songs, daily, plans, shots] = found.map((part) => part.data);
  const byKind = (kind) => (id) => () => client.rpc("set_removed", { p_kind: kind, p_id: id, p_removed: false });
  const rows = [
    ...dates.map((row) => [row, row.title, "Date", byKind("date")(row.id)]),
    ...promises.map((row) => [row, row.body, "Promise", byKind("promise")(row.id)]),
    ...plans.map((row) => [row, row.title, "Plan", byKind("plan")(row.id)]),
    ...photos.map((row) => [row, row.filename, "Photo", byKind("photo")(row.id)]),
    ...songs.map((row) => [row, row.label || readMusicLink(row.link)?.service || "Song", "Song", byKind("song")(row.id)]),
    ...[...daily, ...shots].map((row) => [row, formatDate.format(new Date(row.day + "T00:00:00Z")), "Daily photo", () => client.rpc("set_shot_removed", { p_path: row.photo_path, p_removed: false })])
  ].sort((a, b) => b[0].removed_at.localeCompare(a[0].removed_at));
  $("removed-list").replaceChildren(...rows.map(([, title, kind, restore]) => {
    const item = element("li"), text = element("div");
    text.append(element("strong", title), element("span", kind));
    const button = action("Restore", async () => {
      button.disabled = true;
      const { error } = await restore().then((result) => result, (failure) => ({ error: failure }));
      if (user !== owner) return;
      if (error) {
        button.disabled = false;
        $("removed-message").textContent = "Couldn’t restore it. Try again.";
        return;
      }
      item.remove();
      if (!$("removed-list").children.length) $("removed-message").textContent = "Nothing left here.";
      await refreshAll();
    });
    button.setAttribute("aria-label", "Restore " + title);
    item.append(text, button);
    return item;
  }));
  if (!rows.length) $("removed-message").textContent = "Nothing deleted.";
}
$("open-removed").onclick = () => { trays.open(removedSheet, people.them, "calm"); void loadRemoved(); };
/* Older originals can move to the other stores, one at a time. It can stop anywhere: a photo is always whole in one place or the other. */
let movingOut = false;
function offerRoom(said) {
  const waiting = originals && user ? originals.movable(memories.flatMap((memory) => memory.photos ?? []), user.id) : [];
  $("make-room").hidden = !waiting.length && !said;
  $("make-room").disabled = !waiting.length;
  $("room-words").textContent = said ?? (waiting.length === 1 ? "1 older photo can move" : waiting.length + " older photos can move") + " to the bigger store.";
  return waiting;
}
$("make-room").onclick = async () => {
  if (movingOut) { movingOut = false; return; }
  const owner = user, waiting = offerRoom();
  let moved = 0;
  movingOut = true;
  try {
    for (const photo of waiting) {
      $("room-words").textContent = "Moving " + (moved + 1) + " of " + waiting.length + ". Tap to stop.";
      await originals.move(photo);
      if (user !== owner) return;
      moved += 1;
      if (!movingOut) break;
    }
    offerRoom(moved === waiting.length ? "Done. " + moved + " moved." : undefined);
  } catch {
    if (user === owner) offerRoom(navigator.onLine ? moved + " moved, then it stopped. Tap to go on." : "No connection. Tap to go on when you’re online.");
    $("make-room").disabled = false;
  } finally {
    movingOut = false;
    if (user === owner) void backup.measure();
  }
};
$("install").hidden = installedApp();
function aboutPhone(name) {
  for (const button of $("about-phone").children) button.setAttribute("aria-pressed", String(button.dataset.phone === name));
  $("about-iphone").hidden = name !== "iphone";
  $("about-android").hidden = name !== "android";
  $("about-message").textContent = "";
}
for (const button of $("about-phone").children) button.onclick = () => { feel.play("tap"); aboutPhone(button.dataset.phone); };
$("get-android").hidden = $("get-steps").hidden = settings?.androidApp !== true;
$("install-plain").textContent = settings?.androidApp === true ? "Add it without the download" : "Add to home screen";
$("install-plain").onclick = async () => {
  if (await askInstall() === null) $("about-message").textContent = "In Chrome, open the menu and tap Add to home screen.";
};
$("install").onclick = () => {
  const phone = /Android/.test(navigator.userAgent) ? "android" : "iphone";
  aboutPhone(phone);
  // On a computer it says where to go first.
  $("about-where").textContent = matchMedia("(pointer: coarse)").matches ? "Full screen, one tap away." : "On your phone, open " + location.host;
  trays.open($("about"), people.me, "happy");
};

/* Dates and albums */
// One address per photo while it works, so coming back to the app doesn't load every picture again. In memory only, and gone at sign-out.
const signed = new Map();
async function signedUrl(path) {
  const held = signed.get(path);
  if (held?.until > Date.now()) return held.url;
  const { data, error } = await bucket.createSignedUrl(path, 900);
  if (error || !data) throw new Error("No address");
  signed.set(path, { url: data.signedUrl, until: Date.now() + 8e5 });
  return data.signedUrl;
}
function dateLine(memory) {
  const date = formatDate.format(new Date(memory.date + "T00:00:00Z"));
  return [date, memory.place].filter(Boolean).join(", ");
}

function pinFor(memory) {
  return memory?.latitude == null ? null : [memory.latitude, memory.longitude];
}

function makeCover(photo) {
  const cover = element("div", photo ? "Photo" : "No photos yet", "photo-cover");
  if (!photo?.preview_path) return cover;
  const image = element("img");
  image.alt = "";
  image.onerror = () => { signed.delete(photo.preview_path); image.remove(); };
  image.dataset.path = photo.preview_path;
  cover.append(image);
  imageObserver.observe(image);
  return cover;
}


function orderedPhotos(memory) {
  return (memory.photos ?? []).filter((photo) => !photo.removed_at).sort((first, second) => first.created_at.localeCompare(second.created_at));
}
const savedDay = (day) => memories.find((memory) => memory.pair_day === day);
const whoSent = (id) => id === user?.id ? "me" : "them";

// Supabase answers with 1,000 rows at most, so a long history arrives in pages.
async function fetchMemories(ids) {
  const found = [];
  for (;;) {
    let query = client.from("memories").select("*, photos(*)").is("removed_at", null);
    if (ids) query = query.in("id", ids);
    const { data, error } = await query.order("date", { ascending: false }).order("created_at", { ascending: false }).range(found.length, found.length + 499);
    if (error) throw new Error("Couldn’t load your days. Reopen the app to try again.");
    found.push(...data);
    if (data.length < 500) return found;
  }
}
let loadingAll = 0;
async function loadMemories() {
  const request = ++galleryRequest;
  loadingAll = request;
  const found = await fetchMemories().finally(() => { if (loadingAll === request) loadingAll = 0; });
  if (!user || request !== galleryRequest) return;
  memories = found;
  showMemories();
}
function showMemories() {
  renderToday();
  renderGallery();
  atlas.changed();
  followAlbum();
  past?.changed();
}
// The other phone may change or delete the date that is open here.
const albumState = (memory) => memory && JSON.stringify([memory.title, memory.date, memory.place, memory.note, orderedPhotos(memory).map((photo) => [photo.id, photo.note])]);
let shownAlbum = "";
function followAlbum() {
  if (!memoryDialog.open || memoryDialog.leaving) return;
  const memory = memories.find((item) => item.id === activeAlbum);
  if (!memory) {
    trays.close(memoryDialog);
    toast.show("This date was deleted. It’s in Us, under Recently deleted.");
  } else if (albumState(memory) !== shownAlbum) openAlbum(memory.id);
}

let countedDays = null;
// One more day kept: the new number lands, and both of them see it. It waits until Days is on screen.
function countUp(kept) {
  const more = countedDays !== null && kept > countedDays, number = $("kept-count");
  countedDays = kept;
  if (!more) return;
  play(number, [{ transform: "translateY(70%) scale(.5)", opacity: 0 }, { transform: "translateY(-10%) scale(1.18)", opacity: 1, offset: .6 }, { transform: "none", opacity: 1 }], { duration: 460, easing: easeOut, fill: "none" });
  const at = number.getBoundingClientRect();
  scene.watch(at.left + at.width / 2, at.top + at.height / 2);
  feel.play("coin");
}
function showCount() {
  if (!user || $("gallery-view").hidden) return;
  countUp(memories.filter((memory) => memory.pair_day).length);
}

// One memory comes back at the top of Days: the same day in another year or month if there is one, otherwise any older one.
let lookAt = 0;
function lookBack() {
  const now = coupleDay(), away = (memory) => Math.round((Date.parse(now) - Date.parse(memory.date)) / 864e5);
  const rank = (memory) => memory.date.slice(5) === now.slice(5) ? 0 : memory.date.slice(8) === now.slice(8) ? 1 : away(memory) % 7 ? 3 : 2;
  const mix = (memory) => [...now + memory.id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7);
  const old = memories.filter((memory) => away(memory) > 5 && orderedPhotos(memory).some((photo) => photo.preview_path)).sort((a, b) => rank(a) - rank(b) || mix(a) - mix(b));
  $("look-back").hidden = !old.length;
  if (!old.length) return $("look-photo").replaceChildren();
  const memory = old[lookAt % old.length], days = away(memory), months = (Number(now.slice(0, 4)) - Number(memory.date.slice(0, 4))) * 12 + Number(now.slice(5, 7)) - Number(memory.date.slice(5, 7));
  const some = (count, word) => (count === 1 ? "A " + word : count + " " + word + "s") + " ago";
  $("look-when").textContent = rank(memory) === 0 ? some(months / 12, "year") + " today" : rank(memory) === 1 ? some(months, "month") + " today" : days < 60 ? days < 14 ? days + " days ago" : some(Math.floor(days / 7), "week") : some(Math.floor(days / 30.4), "month");
  $("look-title").textContent = memory.pair_day ? memory.note?.split("\n")[0] || "Both of you" : memory.title;
  $("look-date").textContent = formatDate.format(new Date(memory.date + "T00:00:00Z"));
  const photos = orderedPhotos(memory).filter((photo) => photo.preview_path);
  $("look-photo").replaceChildren(makeCover(photos[lookAt % photos.length]));
  $("look-open").onclick = () => openAlbum(memory.id);
  $("look-next").hidden = old.length < 2;
}
$("look-next").onclick = () => {
  lookAt += 1;
  lookBack();
  feel.play("flip");
  play($("look-open"), [{ transform: "translateX(18px)", opacity: .2 }, { transform: "none", opacity: 1 }], { duration: 240, easing: easeOut, fill: "none" });
};

function renderGallery() {
  const kept = memories.filter((memory) => memory.pair_day).length, dates = memories.filter((memory) => !memory.pair_day);
  $("kept-count").textContent = kept;
  showCount();
  lookBack();
  calendar?.render();
  // Only these covers. An open album is still waiting for its own.
  for (const image of gallery.querySelectorAll("img")) imageObserver.unobserve(image);
  // One year after the other, a few rows at a time. Coming back from an album finds as many as before.
  const years = [...new Set(dates.map((memory) => memory.date.slice(0, 4)))];
  const lines = years.length < 2 ? dates : years.flatMap((year) => [{ year }, ...dates.filter((memory) => memory.date.startsWith(year))]);
  inPages(gallery, lines, albumCard, { size: 12, first: Math.max(12, gallery.drawn ?? 0) });
  if (!dates.length) gallery.append(element("p", "Trips, dinners, first times. Add one.", "quiet"));
  scene.aim();
}
function albumCard(memory) {
  if (memory.year) return element("h3", memory.year, "year");
  const photos = orderedPhotos(memory);
  const album = element("button", "", "album");
  album.type = "button";
  album.addEventListener("click", () => openAlbum(memory.id));
  const info = element("div", "", "album-info");
  info.append(element("strong", memory.title), element("span", dateLine(memory)));
  album.append(makeCover(photos.find((photo) => photo.preview_path) ?? photos[0]), info);
  return album;
}

function openAlbum(id) {
  const memory = memories.find((item) => item.id === id);
  if (!memory) return void (trays.swapping = false);
  shownAlbum = albumState(memory);
  if (activeAlbum !== id) $("failed-files").replaceChildren();
  activeAlbum = id;
  const track = readMusicLink(memory.song_link || "");
  $("memory-song").hidden = !track;
  if (track) {
    $("memory-song").href = track.url;
    $("memory-song").textContent = memory.song_label || "Open in " + track.service;
  }
  $("memory-title").textContent = memory.title;
  $("memory-meta").textContent = memory.pair_day ? (memory.place || "") : dateLine(memory);
  $("memory-note").textContent = memory.note;
  $("memory-message").textContent = "";
  const grid = $("memory-photos");
  for (const image of grid.querySelectorAll("img")) imageObserver.unobserve(image);
  grid.replaceChildren();
  const photos = orderedPhotos(memory), many = photos.length > 2;
  grid.classList.toggle("many", many);
  // Without a small copy there is nothing to look at, so those are skipped here.
  const seen = photos.filter((photo) => photo.preview_path), covers = new Map();
  const shown = (at) => {
    const photo = seen[at];
    if (!photo) return null;
    const keep = action("Save", () => void picker.save([photo], keep, (text) => { $("viewer-said").textContent = text; }));
    return {
      image: covers.get(photo.id)?.querySelector("img"), url: () => signedUrl(photo.preview_path), name: nameOf(whoSent(photo.uploaded_by)), note: photo.note, place: seen.length > 1 ? at + 1 + " of " + seen.length : "",
      actions: photo.uploaded_by === user?.id ? [keep, noteAction(photo.note, () => notePhoto(photo)), action("Delete", () => { $("viewer").close(); dropPhotos([photo]); })] : [keep]
    };
  };
  for (const photo of photos) {
    const item = element("div", "", "photo");
    const cover = makeCover(photo);
    covers.set(photo.id, cover);
    const own = photo.uploaded_by === user.id;
    {
      cover.tabIndex = 0;
      cover.setAttribute("role", "button");
      cover.setAttribute("aria-label", photo.filename + ", from " + (own ? "you" : nameOf("them")) + (photo.note ? ". " + photo.note : ""));
      cover.onclick = () => {
        // A photo without a small copy can only be chosen.
        if (!picker.tap(photo, !photo.preview_path)) lightbox.open(seen.indexOf(photo), shown);
      };
      cover.onkeydown = (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); cover.click(); } };
    }
    item.append(cover);
    // Two photos have room for words. In a bigger album a small mark says there is a note, and the photo itself shows it.
    if (many) { if (photo.note) cover.append(element("i", "", "noted")); }
    else if (own) {
      const words = action(photo.note || "Add a note", () => notePhoto(photo), photo.note ? "photo-note" : "photo-note empty");
      if (photo.note) words.setAttribute("aria-label", "Edit your note: " + photo.note);
      item.append(words);
    } else if (photo.note) item.append(element("p", photo.note, "photo-note"));
    grid.append(item);
  }
  picker.render(photos);
  if (!memoryDialog.open || memoryDialog.leaving) trays.open(memoryDialog, people[whoSent(memory.created_by)], "happy");
}
const dropPhotos = (list) => remove({
  from: memoryDialog, title: list.length === 1 ? "Delete your photo?" : "Delete " + list.length + " of your photos?", said: list.length === 1 ? "Photo deleted." : list.length + " photos deleted.",
  text: (list.length === 1 ? "It leaves" : "They leave") + " this album on both phones. You can bring " + (list.length === 1 ? "it" : "them") + " back from Us.", done: loadMemories,
  async call(removed) {
    for (const photo of list) {
      const { error } = await client.rpc("set_removed", { p_kind: "photo", p_id: photo.id, p_removed: removed });
      if (error) return { error };
    }
    return {};
  }
});
const picker = createPicker({ store: () => originals, mine: (photo) => photo.uploaded_by === user?.id, remove: dropPhotos, changed: () => feel.play("tap") });
$("delete-memory").onclick = () => {
  const memory = memories.find((item) => item.id === activeAlbum);
  if (memory) remove({
    from: memoryDialog, kind: "date", id: memory.id, title: "Delete “" + memory.title + "”?", said: "Date deleted.",
    text: "The album goes away on both phones. You can bring it back from Us.", done: loadMemories
  });
};

/* A few words with a picture. Only the person who sent it writes on it. */
const noteSheet = $("note-sheet"), noteField = $("note-text"), noteDraft = trays.draft(noteSheet, $("note-form"), () => Boolean(user));
let noting = null, savingNote = false;
const noteAction = (note, run) => action(note ? "Edit note" : "Add a note", () => { $("viewer").close(); run(); });
function openNote(text, save) {
  noting = save;
  noteField.value = text ?? "";
  $("note-message").textContent = "";
  $("note-title").textContent = text ? "Your note" : "Add a note";
  noteDraft.start();
  trays.open(noteSheet, people.me, "happy");
  if (matchMedia("(hover: hover)").matches) noteField.focus();
}
const notePhoto = (photo) => openNote(photo.note, async (text) => {
  const { error } = await client.rpc("note_photo", { p_id: photo.id, p_note: text });
  if (error) throw error;
  if (text) notices.tell({ news: "note", ref: photo.preview_path ?? photo.original_path });
  await Promise.all([loadMemories(), refreshToday()]);
});
const noteShot = (photo, after) => openNote(photo.note, async (words) => {
  const { error } = await client.rpc("note_shot", { p_path: photo.photo_path, p_note: words });
  if (error) throw error;
  if (words) notices.tell({ news: "note", ref: photo.photo_path });
  photo.note = words;
  after?.(words);
  await Promise.all([refreshToday(), savedDay(shotDay(photo)) ? loadMemories() : null, view === "gallery" ? calendar.refresh() : null]);
});
$("note-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!user || !noting || savingNote) return;
  const owner = user, text = noteField.value.trim();
  savingNote = $("save-note").disabled = true;
  $("note-message").textContent = "Saving…";
  try {
    await noting(text);
    if (user !== owner) return;
    noteDraft.done();
    trays.close(noteSheet);
    feel.play("note");
    toast.show(text ? "Note saved." : "Note removed.");
  } catch (error) {
    if (user !== owner) return;
    feel.play("error");
    $("note-message").textContent = /Not yours/.test(error?.message) ? "That photo is gone, so the note has nowhere to go." : "Couldn’t save the note. Check your connection and try again.";
  } finally {
    savingNote = $("save-note").disabled = false;
  }
});

/* Past days */
const calendar = createCalendar({
  today: () => coupleDay(),
  people: () => people,
  saved: savedDay,
  // A flag on the road: a date they went on.
  marked(day) {
    const dates = memories.filter((memory) => !memory.pair_day && memory.date === day);
    return dates.length ? { title: dates.map((date) => date.title).join(", "), open: () => dates.length === 1 ? openAlbum(dates[0].id) : past.show("date", dayWords(day, { month: "long", day: "numeric", year: "numeric" })) } : null;
  },
  // For picking a month: where it all began, and how much each month holds.
  history() {
    const counts = new Map(), all = memories.map((memory) => memory.date);
    for (const date of all) counts.set(date.slice(0, 7), (counts.get(date.slice(0, 7)) ?? 0) + 1);
    return { counts, first: [...all, since].filter(Boolean).sort()[0] };
  },
  async load(from, to) {
    try {
      const { data, error } = await client.from("daily_photos").select("day, user_id, photo_path, note").gte("day", from).lte("day", to).is("removed_at", null);
      return error ? null : data;
    } catch { return null; }
  },
  open(day, mine, theirs, kept) {
    if (kept) return openAlbum(kept.id);
    if (day === renderedDay && waiting()) return switchView("today");
    void openDay(day, mine, theirs);
  }
});
/* More than one photo a day. Each person's newest one is the photo of the day and carries the others in "more", newest first. */
const shotDay = (photo) => photo.photo_path.split("/")[2] ?? renderedDay;
const pile = (photo) => photo ? [photo, ...photo.more ?? []] : [];
const plural = (count, one, many = one + "s") => count + " " + (count === 1 ? one : many);
function withShots(rows, shots) {
  for (const row of rows) row.more = (shots ?? []).filter((shot) => shot.user_id === row.user_id && (shot.day ?? row.day) === (row.day ?? shot.day)).sort((a, b) => b.taken_at.localeCompare(a.taken_at));
  return rows;
}
// Before shots.sql has run there is one photo a day, and everything else works as it did.
const readShots = (date) => client.from("day_shots").select("id, day, user_id, photo_path, note, taken_at").eq("day", date).is("removed_at", null).then(({ data }) => data ?? [], () => []);
// Both photos of one day with all that came before them, or null when they can't be read.
async function readDay(date) {
  const owner = user, [{ data, error }, shots] = await Promise.all([client.from("daily_photos").select("day, user_id, photo_path, note").eq("day", date).is("removed_at", null).then((result) => result, (failure) => ({ error: failure })), readShots(date)]);
  if (error || !data || user !== owner) return null;
  withShots(data, shots);
  return { mine: data.find((row) => row.user_id === owner?.id), theirs: data.find((row) => row.user_id !== owner?.id) };
}
// What the full screen shows for one photo of someone's day.
function shotItem(who, photo, all, more) {
  const own = who === "me", at = all.indexOf(photo);
  return {
    url: () => signedUrl(photo.photo_path), name: nameOf(who), note: photo.note, place: all.length > 1 ? at + 1 + " of " + all.length : "",
    actions: own ? [
      noteAction(photo.note, () => noteShot(photo, more.noted)),
      ...at ? [action("Put on top", () => void topShot(photo))] : [],
      action("Delete", () => removeShot(photo, more.from))
    ] : [], ...more.image ? { image: more.image } : {}
  };
}
async function topShot(photo) {
  $("viewer").close();
  const { error } = await client.rpc("top_shot", { p_path: photo.photo_path }).then((result) => result, (failure) => ({ error: failure }));
  if (error) return toast.show("Couldn’t move it. Try again.");
  if (daySheet.open) trays.close(daySheet);
  toast.show("On top now.");
  await Promise.all([refreshToday(), view === "gallery" ? calendar.refresh() : null]);
}
// Every photo they have, newest first, like the phone's own gallery: each day's photos with the ones taken before them, and every date's album.
// Kept days are copies of daily photos, so they are left out. Supabase answers 1,000 rows at a time.
async function readEvery(table, fields) {
  const rows = [];
  for (;;) {
    const { data, error } = await client.from(table).select(fields).is("removed_at", null).order("day", { ascending: false }).range(rows.length, rows.length + 999).then((result) => result, (failure) => ({ error: failure }));
    if (error || !data) return null;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}
async function showAllPhotos() {
  const owner = user, button = $("all-photos");
  button.disabled = true;
  const [daily, shots] = await Promise.all([readEvery("daily_photos", "day, user_id, photo_path, note"), readEvery("day_shots", "day, user_id, photo_path, note, taken_at")]);
  button.disabled = false;
  if (user !== owner || !user) return;
  if (!daily) return toast.show("Couldn’t load the photos. Try again.");
  const shot = (row, at) => ({ path: row.photo_path, shot: row.photo_path, day: row.day, name: nameOf(whoSent(row.user_id)), own: row.user_id === user.id, note: row.note, at });
  const items = [
    ...daily.map((row) => shot(row, "~")), ...(shots ?? []).map((row) => shot(row, row.taken_at ?? "")),
    ...memories.filter((memory) => !memory.pair_day && memory.date).flatMap((memory) => orderedPhotos(memory).filter((photo) => photo.preview_path)
      .map((photo) => ({ path: photo.preview_path, photo: photo.id, day: memory.date, name: nameOf(whoSent(photo.uploaded_by)), own: photo.uploaded_by === user.id, title: memory.title, note: photo.note, at: photo.created_at })))
  ].sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at));
  photoGrid.show({ title: "All photos", items, address: signedUrl, empty: "No photos yet. Today’s photo starts it.", again: showAllPhotos });
}
$("all-photos").onclick = () => void showAllPhotos();
photoGrid.setup({
  // The whole photo, for saving: an album keeps its original, a day's photo is the file itself.
  async file(item) {
    const kept = item.photo ? memories.flatMap((memory) => memory.photos ?? []).find((photo) => photo.id === item.photo) : null;
    const path = kept?.original_path ?? item.shot ?? item.path;
    const { data, error } = await originals.download(path).then((result) => result, (failure) => ({ error: failure }));
    if (error || !data) return null;
    const name = kept?.filename ?? "us-here-" + item.day + "-" + path.split("/").pop();
    return new File([data], name, { type: photoTypes[name.split(".").pop().toLowerCase()] ?? data.type });
  },
  // Only their own photos come here. Undo brings them back.
  remove(items, after) {
    remove({
      from: null, title: items.length === 1 ? "Delete your photo?" : "Delete " + items.length + " of your photos?", said: items.length === 1 ? "Photo deleted." : items.length + " photos deleted.",
      text: (items.length === 1 ? "It goes" : "They go") + " away on both phones.",
      async call(removed) {
        for (const item of items) {
          const { error } = await (item.photo ? client.rpc("set_removed", { p_kind: "photo", p_id: item.photo, p_removed: removed }) : client.rpc("set_shot_removed", { p_path: item.shot, p_removed: removed }));
          if (error) return { error };
        }
        return {};
      },
      done: async () => { await Promise.all([loadMemories(), refreshToday(), view === "gallery" ? calendar.refresh() : null]); after(); }
    });
  }
});
const daySheet = $("day-sheet");
async function openDay(day, mine, theirs) {
  if ([mine, theirs].some((photo) => photo && !photo.more)) {
    const shots = await readShots(day);
    withShots([mine, theirs].filter(Boolean).map((photo) => Object.assign(photo, { day })), shots);
  }
  if (!user) return;
  $("day-title").textContent = new Date(day + "T00:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
  $("day-message").textContent = "";
  $("day-answers").replaceChildren();
  $("day-answers").dataset.day = day;
  void questions.on(day).then((answers) => { if (answers && $("day-answers").dataset.day === day) $("day-answers").replaceChildren(answers); });
  const seen = [];
  $("day-photos").replaceChildren(...[["me", mine], ["them", theirs]].map(([who, photo]) => {
    const item = element("div", "", photo ? "photo" : "photo empty");
    if (!photo) {
      item.append(element("div", who === "me" ? "You skipped this one" : nameOf("them") === "Them" ? "They skipped this one" : nameOf("them") + " skipped this one", "photo-cover"));
      return item;
    }
    const cover = makeCover({ preview_path: photo.photo_path });
    cover.tabIndex = 0;
    cover.setAttribute("role", "button");
    cover.setAttribute("aria-label", "View " + (who === "me" ? "your" : "their") + " photo");
    const all = pile(photo), words = who === "me" ? action("", () => write()) : element("p");
    if (all.length > 1) { item.dataset.count = all.length; cover.setAttribute("aria-label", "View " + (who === "me" ? "your " : "their ") + all.length + " photos"); }
    const say = () => {
      words.textContent = photo.note || (who === "me" ? "Add a note" : "");
      words.className = photo.note ? "photo-note" : "photo-note empty";
    };
    const write = () => noteShot(photo, say);
    say();
    const place = seen.length;
    seen.push(...all.map((one) => () => shotItem(who, one, all, { from: daySheet, noted: say, image: one === photo ? cover.querySelector("img") : null })));
    cover.onclick = () => lightbox.open(place, (at) => seen[at]?.());
    cover.onkeydown = (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); cover.click(); } };
    item.append(cover);
    if (words.textContent) item.append(words);
    return item;
  }));
  $("day-keep").hidden = !(mine && theirs);
  $("day-keep").disabled = false;
  $("day-keep").onclick = () => openKeep(day, daySheet);
  trays.open(daySheet, people[mine ? "me" : "them"], mine && theirs ? "happy" : "calm");
}
function removeShot(photo, from) {
  $("viewer").close();
  remove({
    from, title: "Delete this photo?", said: "Photo deleted.",
    text: "It goes away on both phones." + (savedDay(shotDay(photo)) ? " The copy in the kept day stays." : ""),
    call: (removed) => client.rpc("set_shot_removed", { p_path: photo.photo_path, p_removed: removed }),
    done: async () => { await Promise.all([refreshToday(), view === "gallery" ? calendar.refresh() : null]); }
  });
}
// Photos and song are copied into Days once. Saving again only opens what is already there.
async function saveDay(day, song, note, sheet, message, button) {
  if (!user || archiveBusy) return;
  const owner = user;
  archiveBusy = true;
  button.disabled = true;
  message.textContent = "Keeping both photos…";
  try {
    const { data, error } = await client.rpc("save_pair", { p_day: day, p_song: song, p_note: note });
    if (owner !== user) return;
    if (error) throw error;
    await loadMemories();
    if (owner !== user) return;
    message.textContent = "";
    feel.play("success");
    renderToday();
    if (!sheet.open) return void toast.show("Day kept.", "Open it", () => openAlbum(data));
    showKept(data);
  } catch (error) {
    if (owner !== user) return;
    feel.play("error");
    if (/Both photos/.test(error?.message)) {
      message.textContent = "One of the two photos was deleted, so this day can’t be kept.";
      void refreshToday();
    } else message.textContent = "Couldn’t confirm it was kept. Tap again to retry.";
  } finally {
    archiveBusy = false;
    button.disabled = false;
  }
}

// The tray says it's done and stays until they leave it.
function showKept(id) {
  keepSheet.dataset.state = "kept";
  $("keep-title").textContent = "Kept";
  $("keep-form").hidden = true;
  $("keep-open").hidden = false;
  $("keep-open").onclick = () => { trays.swap(keepSheet); openAlbum(id); };
  play($("keep-photos"), [{ transform: "none" }, { transform: "scale(1.05) rotate(-1.5deg)", offset: .4 }, { transform: "none" }], { duration: 420, easing: "ease-in-out", fill: "none" });
}

/* Map */
const tileAddress = settings?.tileUrl || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const tileCredit = settings?.tileAttribution || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
let tileKind;
const painted = new Set();
function repaintMaps() { painted.forEach((tiles) => tiles.redraw()); }
function baseMap(id) {
  const main = id === "map", map = L.map(id, { maxZoom: 19, zoomControl: false }).setView(center, 10);
  // The main map has its own buttons, and its credit line stays clear of the shelf.
  if (main) map.attributionControl.setPosition("topleft").setPrefix("");
  else L.control.zoom({ position: "topright" }).addTo(map);
  const tiles = new (tileKind ??= L.TileLayer.extend({ createTile: journey.tile }))(tileAddress, { maxZoom: 19, attribution: tileCredit, look: mapLook }).addTo(map);
  painted.add(tiles);
  map.on("unload", () => painted.delete(tiles));
  return map;
}

function mapPin(coords, title) {
  return L.marker(coords, {
    title, alt: title,
    icon: L.divIcon({ className: "pin-icon", html: element("span", "●"), iconSize: [33, 33], iconAnchor: [16, 16] }),
  });
}

const atlas = createAtlas({
  client: () => client, bucket: () => bucket, memories: () => memories, people: () => people, whoSent, today: () => coupleDay(),
  base: baseMap, shrink: (blob, edge) => jpegPreview(blob, false, edge), cover: makeCover, link: (path) => signedUrl(path), openDate: (id) => openAlbum(id),
  tiles: tileAddress, credit: tileCredit.replace(/<[^>]*>/g, "").replace("&copy;", "©"),
  async openDaily(day) {
    const owner = user, both = await readDay(day);
    if (user !== owner || !both?.mine && !both?.theirs) return void (trays.swapping = false);
    void openDay(day, both.mine, both.theirs);
  }
});

// Days has two sides: plans ahead, and what was kept.
function showDays(side) {
  const ahead = side === "ahead";
  $("ahead").hidden = !ahead;
  $("kept").hidden = ahead;
  $("show-ahead").setAttribute("aria-pressed", String(ahead));
  $("show-kept").setAttribute("aria-pressed", String(!ahead));
  $("new-memory").hidden = ahead;
  $("new-plan").hidden = !ahead;
  scene.aim();
  if (ahead) void planBook?.refresh();
  else showCount();
}
$("show-ahead").onclick = () => showDays("ahead");
$("show-kept").onclick = () => showDays("kept");

const viewOrder = ["today", "gallery", "map", "promises", "style"];
function switchView(next) {
  const changed = view !== next, was = view;
  view = next;
  if (was === "map" && changed) atlas.leave();
  if (changed) records.stop();
  if (next === "style") drawFigures();
  shell.dataset.view = next;
  if (changed) settleLand(800);
  window.scrollTo(0, 0);
  toast.hide();
  for (const name of viewOrder) $(name + "-view").hidden = name !== next;
  for (const button of document.querySelectorAll("nav [data-view]")) button.setAttribute("aria-pressed", String(button.dataset.view === next));
  document.querySelector(".nav-spot").style.transform = "translateX(" + viewOrder.indexOf(next) * 100 + "%)";
  scene.go(next);
  // The content comes from the side its tab is on.
  const from = viewOrder.indexOf(was), side = Math.sign(viewOrder.indexOf(next) - from);
  if (changed) play($(next + "-view"), [{ opacity: 0, transform: from < 0 ? "none" : "translateX(" + side * 10 + "px)" }, { opacity: 1, transform: "none" }], { duration: 180, easing: easeOut, fill: "none" });
  if (next === "map") atlas.show();
  if (next === "style") { void backup?.measure(); offerRoom(); }
  if (next === "gallery") { showCount(); void calendar.refresh(); }
  if (next === "gallery" || next === "map") syncGallery();
  if (next === "today" || next === "style") void refreshToday();
  if (next === "promises") void promiseBook?.refresh();
  stepBack.follow();
}
// On Android a swipe from the edge goes one step back. From every other screen that step is Today, like in other apps, and from Today it leaves.
// iPhones have no such gesture between tabs, so nothing is added there.
const stepBack = {
  on: /Android/.test(navigator.userAgent), homing: false,
  follow() {
    if (!this.on || this.homing) return;
    const away = Boolean(history.state?.away);
    if (view !== "today" && !away) history.pushState({ away: true }, "");
    else if (view === "today" && away) { this.homing = true; history.back(); }
  },
  arrived() {
    // The step was ours. Someone who already went on to another screen needs a new one.
    if (this.homing) { this.homing = false; return this.follow(); }
    if (!this.on || view === "today" || history.state?.away) return;
    const tray = [...document.querySelectorAll("dialog[open]")].at(-1);
    if (!tray) return switchView("today");
    // Most browsers close a tray on this gesture by themselves. For the others it goes first, and the screen stays.
    tray.dispatchEvent(new Event("cancel", { cancelable: true }));
    this.follow();
  }
};
window.addEventListener("popstate", () => stepBack.arrived());

// One map picker serves both forms, so it moves to whichever is open.
const pinTool = {
  lend(spot, coords) {
    spot.append($("pin-tools"));
    showPicker(false);
    choosePin(coords);
  },
  value: () => selectedPin,
  // Found by name: the map opens on it, so a wrong one is seen right away.
  place(coords) {
    choosePin(coords);
    showPicker(true);
  },
  drop: () => choosePin(null),
  // Where a search looks first: the pin, or the last place you two kept.
  near: () => selectedPin ?? pinFor(memories.find((memory) => pinFor(memory))) ?? center,
  // A short map link hides its place. The link reader opens it, because this page may not.
  async openLink(link) {
    const { data } = await client.functions.invoke("read-link", { body: { link } });
    return data?.map ? readMapSpot(data.map) : null;
  }
};
function choosePin(coords) {
  selectedPin = coords;
  if (pins.marker) pins.marker.remove();
  pins.marker = null;
  if (coords && pins.picker) pins.marker = mapPin(coords, "Selected pin").addTo(pins.picker);
  $("pin-status").textContent = coords ? $("picker-panel").hidden ? "Pinned on our map." : "Pinned. Tap the map to move it." : $("picker-panel").hidden ? "" : "Zoom in and tap the spot.";
  $("clear-pin").hidden = !coords;
}

/* Today */
const pairCalendar = new Intl.DateTimeFormat("en", {
  timeZone: pairZone,
  year: "numeric", month: "2-digit", day: "2-digit",
});
let todayChannel;
let todayRequest = 0;
let renderedDay;
let day = { mine: null, theirs: null, songs: [], promises: 0, loaded: false };
let postingPhoto = false;
let postingMusic = false;
let pendingShare = new URLSearchParams(window.location.hash.slice(1));
// A reset email comes back here with a session in the address. Take it out before anything else can keep it.
let recovery = pendingShare.get("type") === "recovery" && pendingShare.has("access_token") ? pendingShare : null;
const expiredLink = pendingShare.has("error_code");
// A code from a link they were sent. It only fills the field in.
const sentCode = pairCode.fromHash(decodeURIComponent(window.location.hash));
if (sentCode) {
  pendingShare = new URLSearchParams();
  history.replaceState(history.state, "", window.location.pathname + window.location.search);
}
if (recovery || expiredLink || sample) {
  pendingShare = new URLSearchParams();
  history.replaceState(history.state, "", window.location.pathname + window.location.search);
}
const sharing = (hash) => ["song", "plan", "share", "open"].some((key) => hash.has(key));
if (sharing(pendingShare)) {
  history.replaceState(history.state, "", window.location.pathname + window.location.search);
}
const recentMusic = $("music-list");
const songSheet = $("song-sheet");
const keepSheet = $("keep-sheet");

function coupleDay(when = new Date()) {
  const parts = Object.fromEntries(pairCalendar.formatToParts(when).map(({ type, value }) => [type, value]));
  return parts.year + "-" + parts.month + "-" + parts.day;
}

// The day belongs to one city. Say whose midnight it is when this phone is somewhere else.
function dayEnds(now = new Date()) {
  const clock = (timeZone) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(now).split(":").map(Number);
  const [hour, minute] = clock(pairZone), [localHour, localMinute] = clock();
  if (hour === localHour && minute === localMinute) return "";
  const end = new Date(Math.floor(now / 6e4) * 6e4 + (1440 - hour * 60 - minute) * 6e4);
  return "This day ends at midnight in " + pairZone.split("/").pop().replaceAll("_", " ") + ". That’s " + end.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) + " here.";
}

function renderDailyTile(tile, photo) {
  const mine = tile.id === "daily-mine";
  // With your photo in and theirs missing, the empty tile is where you nudge them.
  const nudging = !photo && !mine && Boolean(day.mine) && notices?.ready, nudged = preference("nudged", "") === renderedDay;
  const inviting = !photo && !mine && isAlone();
  tile.disabled = !photo && !mine && !inviting && (!nudging || nudged);
  const count = pile(photo).length;
  if (count > 1) tile.parentElement.dataset.count = count; else delete tile.parentElement.dataset.count;
  tile.setAttribute("aria-label", inviting ? "Invite them" : photo ? "View " + (mine ? "your " : "their ") + (count > 1 ? count + " photos" : "photo") : mine ? "Take your photo" : nudging && !nudged ? "Nudge them for a photo" : "Their photo isn’t in yet");
  tile.onclick = () => tile.hasAttribute("data-sending") ? undefined : inviting ? link.invite() : photo ? openDailyPhoto(tile, mine) : nudging ? void nudge() : !postingPhoto && $("daily-camera").click();
  if (!photo) {
    delete tile.dataset.path;
    tile.replaceChildren();
    if (mine || inviting || nudging && !nudged) {
      const badge = element("b");
      badge.innerHTML = icon(mine ? "camera" : inviting ? "plus" : "bell");
      tile.append(badge);
    }
    // The big button below already says it.
    if (!mine) tile.append(element("span", inviting ? "Invite them" : !nudging ? "Nothing yet" : nudged ? "Nudged. Give them a minute." : "Nudge them"));
    return;
  }
  if (tile.dataset.path === photo.photo_path) return;
  tile.dataset.path = photo.photo_path;
  const image = element("img");
  image.alt = mine ? "Your photo today" : "Their photo today";
  const fallback = element("span", "Loading photo…");
  tile.replaceChildren(fallback, image);
  if (!mine) {
    const veil = element("span", "", "veil");
    veil.innerHTML = icon("lock") + "<span>Send yours to see it</span>";
    tile.append(veil);
  }
  function unavailable() {
    if (tile.dataset.path !== photo.photo_path) return;
    signed.delete(photo.photo_path);
    tile.replaceChildren(element("span", "Couldn’t load. Tap to retry."));
    tile.disabled = false;
    tile.onclick = () => { delete tile.dataset.path; renderDailyTile(tile, photo); };
  }
  image.onerror = unavailable;
  image.onload = () => { fallback.remove(); updateWidget(); };
  // The photo just taken is still on this phone, so its tile never waits for the network.
  if (printer.has(photo.photo_path)) image.src = printer.has(photo.photo_path);
  else signedUrl(photo.photo_path).then((url) => {
    if (tile.dataset.path === photo.photo_path && user) image.src = url;
  }).catch(unavailable);
}
// Until yours is in, theirs stays blurred on this phone. It's a reason to send one, not a lock.
const waiting = () => Boolean(day.theirs && !day.mine) && preference("wait", "yes") !== "no";
function veil() {
  const tile = $("daily-theirs"), was = tile.hasAttribute("data-waiting"), now = waiting();
  tile.toggleAttribute("data-waiting", now);
  if (day.theirs) tile.setAttribute("aria-label", now ? "Send yours to see their photo" : "View their photo");
  if (was && !now && view === "today") printer.peel(tile.querySelector(".veil"));
  // Both in: theirs comes into focus.
  if (was && !now && day.mine && day.theirs && view === "today") {
    const later = calmMotion.matches ? 0 : 1500;
    setTimeout(() => {
      if (view !== "today" || !user) return;
      feel.play("reveal");
      scene.cheer();
      // The two photos knock together, like glasses.
      for (const [id, side] of [["daily-mine", 1], ["daily-theirs", -1]]) {
        play($(id), [{ transform: "none" }, { transform: "translateX(" + -side * 4 + "px) rotate(" + -side * .8 + "deg)", offset: .3 }, { transform: "translateX(" + side * 6 + "px) rotate(" + side * 1.4 + "deg)", offset: .55 }, { transform: "none" }], { duration: 520, easing: "ease-in-out", fill: "none" });
      }
    }, later);
  }
}
// Gives back what happened, for a tray that says it itself.
async function nudge(quiet = false) {
  const owner = user, date = renderedDay, tile = $("daily-theirs");
  tile.disabled = true;
  const said = await notices.nudge();
  if (user !== owner) return;
  if (said === "sent" || said === "done") remember("nudged", date);
  feel.play(said === "sent" ? "send" : "error");
  if (said === "sent") scene.boop("them");
  const partner = people.them.name;
  const words = {
    sent: "Nudged. Now we wait.", done: "One nudge a day. They got it.", in: "Theirs just came in.", nobody: "Your partner isn’t on the invite list yet.",
    off: (partner ? partner + " has" : "They have") + " nudges off."
  }[said] ?? "Couldn’t nudge them. Try again.";
  if (!quiet) toast.show(words);
  if (!day.theirs) renderDailyTile(tile, null);
  if (said === "in") void refreshToday();
  return words;
}
// Opened from a reminder: your own character hops above the button, and one tap opens the camera.
// A widget's photo button. A page can't open the camera by itself, so it is one tap away. The Android app opens the camera itself.
function takeToday() {
  callForPhoto();
  toast.show("Today’s photo", "Open the camera", () => $("daily-camera").click());
}
function callForPhoto() {
  setTimeout(() => {
    if (!user || view !== "today" || day.mine) return;
    scene.boop("me");
  }, 700);
}

function openDailyPhoto(tile, mine) {
  if (!mine && waiting()) return postingPhoto ? undefined : void $("daily-camera").click();
  const image = tile.querySelector("img");
  if (!image?.naturalWidth) return;
  const both = [["me", pile(day.mine)], ["them", waiting() ? [] : pile(day.theirs)]].flatMap(([who, all]) => all.map((photo) => [who, photo, all]));
  lightbox.open(both.findIndex(([who]) => who === (mine ? "me" : "them")), (at) => {
    const [who, photo, all] = both[at] ?? [];
    return photo ? shotItem(who, photo, all, { image: photo === all[0] ? $(who === "me" ? "daily-mine" : "daily-theirs").querySelector("img") : null }) : null;
  });
}

function renderMusic() {
  recentMusic.replaceChildren();
  recentMusic.append(...day.songs.filter((share) => readMusicLink(share.link)).slice(0, 3).map((share) => songLine(share, songSheet)));
  if (!recentMusic.children.length) recentMusic.append(element("li", "No songs yet. The first one sets the bar.", "quiet"));
  drawPlayer();
  past?.changed();
}
// One song in a list. In Look back it says the day too, and the record plays right there.
function songLine(share, sheet, when) {
  const link = readMusicLink(share.link), mine = share.user_id === user.id;
  const disc = makeRecord(action("", () => { if (sheet === songSheet) onDeck = share; drawPlayer(); records.toggle(share); }, "record"));
  disc.dataset.song = share.id;
  disc.setAttribute("aria-label", "Play a bit of " + songTitle(share));
  const anchor = element("a", "", "music-link");
  anchor.href = songAddress(link, songWords(share));
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  anchor.append(element("strong", songTitle(share)), element("span", (when ? (mine ? "You" : people.them.name || "Them") + ", " + when : "From " + (mine ? "you" : people.them.name || "them")) + ", opens " + opensIn(link, songWords(share))));
  const item = element("li", "", "song");
  item.append(disc, anchor);
  if (mine) {
    const drop = action("Delete", () => { records.stop(); remove({
      from: sheet, kind: "song", id: share.id, title: "Delete this song?", said: "Song deleted.",
      text: "“" + songTitle(share) + "” goes away on both phones.", done: refreshToday
    }); });
    drop.setAttribute("aria-label", "Delete song " + songTitle(share));
    item.append(drop);
  }
  return item;
}

// Every tray shows a few, and leads to all of them.
for (const button of document.querySelectorAll("[data-past]")) button.onclick = () => past.show(button.dataset.past, "", button.closest("dialog"));
$("open-past").onclick = () => past.show();

const planDate = () => { switchView("gallery"); showDays("ahead"); $("new-plan").click(); };
// Everything on Today that follows from the two photos, the saved day and the calendar.
function renderToday() {
  if (!user || !renderedDay) return;
  const { mine, theirs, songs } = day, both = Boolean(mine && theirs), saved = savedDay(renderedDay), partner = people.them.name;
  $("today-line").textContent = isAlone() ? "Just you so far.\nInvite them." :
    saved && both ? "Both in.\nDay kept." : both ? "Both in.\nThat’s today."
      : mine ? "You’re in.\nWaiting on " + (partner || "them") + "."
        : theirs ? (partner ? partner + "’s in." : "They’re in.") + "\nYour turn." : "No photos yet.\nGo first.";
  $("pair-count").textContent = Number(Boolean(mine)) + Number(Boolean(theirs)) + " of 2";
  $("today-view").dataset.pair = both ? "both" : mine ? "mine" : theirs ? "theirs" : "none";
  $("take-label").textContent = mine ? "Another" : "Take yours";
  $("keep-day").hidden = !both;
  $("keep-day").textContent = saved ? "Open today" : "Keep today";
  const latest = songs.find((song) => readMusicLink(song.link)), fresh = latest && latest.user_id !== user.id && preference("song-heard", "") !== latest.id;
  $("open-song").dataset.state = fresh ? "new" : latest ? "some" : "none";
  // Short words that always fit. The whole title is on the record inside, and read out here.
  $("song-chip").textContent = "Song";
  $("open-song").setAttribute("aria-label", latest ? (fresh ? "New song. " : "") + "Play " + (latest.title.split(" by ")[0] || latest.label || "their song") : "Send a song");
  const [year, month, date] = renderedDay.split("-").map(Number), left = 32 - date;
  const next = planBook?.next(), plan = next && next.days < 100 ? next : null, mark = nextMark(since, renderedDay);
  const chip = plan ? [plan.days || "", (plan.days ? (plan.days === 1 ? "day to " : "days to ") : "Today" + (plan.time ? ", " + plan.time : "") + ": ") + plan.title]
    : mark && mark.left <= (mark.yearly ? 30 : 7) ? [mark.left || "", mark.left ? (mark.left === 1 ? "day to " : "days to ") + mark.words : mark.words + " today"]
    : month === 12 && date > 28 ? [left, left === 1 ? "day to New Year" : "days to New Year"]
    : month === 1 && date === 1 ? [year, "is ours"] : ["+", "Plan a date"];
  // "5d" over "Date": five days to the next one. One word each, because five of these stand in a row.
  $("chip-number").textContent = chip[0] === "" ? "now" : chip[0] === "+" || chip[0] === year ? chip[0] : chip[0] + "d";
  $("chip-number").toggleAttribute("data-long", $("chip-number").textContent.length > 2);
  $("chip-label").textContent = plan ? "Date" : chip[0] === "+" ? "Plan" : chip[0] === year ? "Ours" : chip[1].endsWith("New Year") ? "New year" : "Our day";
  $("today-chip").setAttribute("aria-label", (chip[0] === "+" ? "" : chip[0] + " ") + chip[1]);
  $("today-chip").onclick = plan ? () => planBook.open(plan.id) : chip[0] === "+" ? planDate : () => {
    scene.boop("them");
    scene.boop("me");
  };
  $("mood-daily").hidden = Boolean(mine);
  if (!theirs) renderDailyTile($("daily-theirs"), null);
  veil();
  for (const [name, photo] of [["mine", mine], ["theirs", theirs && !waiting() ? theirs : null]]) $("name-" + name).toggleAttribute("data-note", Boolean(photo?.note));
  scene.know({ mine: Boolean(mine), theirs: Boolean(theirs) });
}

async function refreshToday() {
  if (!user || ($("today-view").hidden && $("style-view").hidden)) return;
  const viewer = user.id;
  const date = coupleDay();
  const request = ++todayRequest;
  if (renderedDay !== date) {
    renderedDay = date;
    day = { mine: null, theirs: null, songs: [], promises: day.promises, loaded: false };
    $("daily-date").textContent = new Date(date + "T00:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
    renderDailyTile($("daily-mine"), null);
    renderDailyTile($("daily-theirs"), null);
    renderToday();
  }
  $("day-ends").textContent = dayEnds();
  const [daily, music, open, shots] = await Promise.allSettled([
    client.from("daily_photos").select("user_id, photo_path, note").eq("day", date).is("removed_at", null),
    client.from("music_shares").select("*").is("removed_at", null).order("created_at", { ascending: false }).limit(8),
    client.from("promises").select("id").eq("kind", "keep").is("kept_at", null).is("removed_at", null).limit(99),
    readShots(date),
  ]);
  if (request !== todayRequest || user?.id !== viewer) return;
  const good = (part) => part.status === "fulfilled" && !part.value.error;
  let arrived = 0;
  if (good(daily)) {
    withShots(daily.value.data, shots.value);
    const mine = daily.value.data.find((photo) => photo.user_id === viewer) ?? null;
    const theirs = daily.value.data.find((photo) => photo.user_id !== viewer) ?? null;
    arrived = day.loaded ? pile(theirs).length - pile(day.theirs).length : 0;
    Object.assign(day, { mine, theirs, loaded: true });
    showMine();
    renderDailyTile($("daily-theirs"), theirs);
    $("app-message").textContent = "";
  } else if (navigator.onLine) $("app-message").textContent = "Couldn’t load today’s photos. Reopen Today to retry.";
  if (good(open)) day.promises = open.value.data.length;
  if (good(music)) {
    day.songs = music.value.data.map((song) => ({ ...song, title: song.title ?? "" }));
    renderMusic();
  } else if (!$("music-message").textContent) $("music-message").textContent = "Couldn’t load songs. Reopen Today to retry.";
  renderToday();
  updateWidget();
  if (arrived > 0) {
    scene.boop("them");
    if (view === "today") void printer.feed($("daily-theirs"));
    if (day.mine) feel.play("arrive");
    toast.show(pile(day.theirs).length > arrived ? (people.them.name || "They") + " sent another photo." : (people.them.name || "Their") + (people.them.name ? "’s" : "") + " photo just came in.");
  }
}

$("keep-day").onclick = () => {
  const saved = savedDay(renderedDay);
  if (saved) return openAlbum(saved.id);
  openKeep(renderedDay);
};
// The day is fixed when the tray opens, so midnight can't change which one is kept.
function openKeep(date, from) {
  const choice = $("archive-song");
  choice.replaceChildren(new Option("No song", ""));
  for (const song of day.songs) {
    const link = readMusicLink(song.link);
    if (link && coupleDay(new Date(song.created_at)) === date) choice.add(new Option((song.label || link.service) + ", from " + (song.user_id === user.id ? "you" : people.them.name || "them"), song.id));
  }
  $("song-choice").hidden = choice.length < 2;
  choice.selectedIndex = Math.min(1, choice.length - 1);
  if (keepSheet.dataset.day !== date) $("archive-note").value = "";
  keepSheet.dataset.day = date;
  delete keepSheet.dataset.state;
  $("keep-title").textContent = date === renderedDay ? "Keep today" : "Keep this day";
  $("keep-form").hidden = false;
  $("keep-open").hidden = true;
  void (date === renderedDay ? Promise.resolve(day) : readDay(date)).then((both) => {
    if (keepSheet.dataset.day !== date || !both) return;
    $("keep-photos").replaceChildren(...[both.mine, both.theirs].filter(Boolean).map((photo) => makeCover({ preview_path: photo.photo_path })));
    const extra = pile(both.mine).length + pile(both.theirs).length - 2;
    if (extra > 0) $("keep-photos").append(element("b", "+" + extra));
  });
  $("archive-message").textContent = "";
  if (from) trays.swap(from);
  trays.open(keepSheet, people.them, "happy");
}
$("save-day").onclick = () => void saveDay(keepSheet.dataset.day, $("archive-song").value || null, $("archive-note").value.trim(), keepSheet, $("archive-message"), $("save-day"));

for (const kind of ["touch", "sound"]) {
  $("feel-" + kind).checked = feel.on[kind];
  $("feel-" + kind).onchange = (event) => feel.set(kind, event.currentTarget.checked, !sample);
}
for (const input of document.querySelectorAll('#song-app [name="song-app"]')) {
  input.checked = input.value === (preference("song-app", "") === "apple" ? "apple" : "");
  input.onchange = () => { remember("song-app", input.value); feel.play("tap"); if (onDeck) drawPlayer(); };
}
for (const input of document.querySelectorAll('#app-size [name="size"]')) {
  input.checked = input.value === (comfort.size() || "");
  input.onchange = () => { remember("size", input.value); comfort.resize(input.value); feel.play("tap"); repaintMaps(); };
}
$("calm-scenery").checked = comfort.calm();
$("calm-scenery").onchange = (event) => { remember("still", event.currentTarget.checked ? "yes" : "no"); comfort.keepStill(event.currentTarget.checked); };
$("wait-mine").checked = preference("wait", "yes") !== "no";
$("wait-mine").onchange = (event) => { remember("wait", event.currentTarget.checked ? "yes" : "no"); veil(); updateWidget(); };
$("hide-photos").checked = preference("hidden", "yes") !== "no";
$("hide-photos").onchange = () => {
  remember("hidden", $("hide-photos").checked ? "yes" : "no");
  updateWidget();
};
// What the widget would know right now. Their photo stays covered here too while it waits for yours.
function widgetFacts() {
  const photo = (key) => {
    const image = $("daily-" + key).querySelector("img");
    return !$("hide-photos").checked && image?.naturalWidth && !(key === "theirs" && waiting()) ? image : null;
  };
  const next = planBook?.next();
  return {
    mine: Boolean(day.mine), theirs: Boolean(day.theirs), photos: { mine: photo("mine"), theirs: photo("theirs") },
    my_color: people.me.chosen ?? people.me.color, their_color: people.them.chosen ?? people.them.color, their_name: people.them.name, today: coupleDay(), date: $("daily-date").textContent,
    next: next ? { title: next.title, day: next.day } : null, kept: memories.filter((memory) => memory.pair_day).length, since,
    keptDays: memories.map((memory) => memory.pair_day).filter(Boolean), song: topSong() ? { title: songTitle(topSong()), mine: topSong().user_id === user.id } : null
  };
}
function updateWidget() { if (user) widget?.paint(); }

// Everything fresh that could turn out to be the same thing twice. match.js compares it.
function sameNow() {
  const mine = (row) => (row.user_id ?? row.from_user) === user.id, photo = (one) => ({ id: one.photo_path, type: "note", mine: one === day.mine || pile(day.mine).includes(one), at: Date.parse(one.updated_at ?? one.taken_at ?? "") || Date.now(), text: one.note });
  return [
    ...asks.lately().map((ask) => ({ id: ask.id, type: ask.kind === "note" || ask.kind === "own" ? "note" : "ask", mine: mine(ask), at: Date.parse(ask.send_at), kind: ask.kind, text: ask.body })),
    ...questions.lately().map((row) => ({ id: row.day + row.user_id, type: "answer", mine: mine(row), day: row.day, at: Date.now(), text: row.body })),
    ...day.songs.map((song) => ({ id: song.id, type: "song", mine: mine(song), at: Date.parse(song.created_at), title: song.title, link: song.link })),
    ...[...pile(day.mine), ...waiting() ? [] : pile(day.theirs)].filter((one) => one.note).map(photo)
  ];
}

/* Posting photos. Several can go in a row, one after another. Each one flies into its tile at once, and the network catches up behind it. */
const mostShots = 12;
let queue = [], sending = null, flying = null;
// While a photo is in the air its tile still shows what was there before.
const mineNow = () => sending?.date === renderedDay ? sending : flying && day.mine?.photo_path === flying.path ? flying.before : day.mine;
function showMine() {
  const tile = $("daily-mine");
  renderDailyTile(tile, mineNow());
  tile.toggleAttribute("data-sending", Boolean(sending) && tile.dataset.path === sending.photo_path);
}
function postPhotos(files, fresh = false) {
  const room = mostShots - pile(day.mine).length - queue.length - Number(postingPhoto), list = [...files].slice(0, Math.max(0, room));
  if (list.length < files.length) toast.show(room > 0 ? "Only " + room + " more fit today." : "That’s twelve today. Delete one to make room.");
  // Where the phone is right now is where a photo just taken belongs.
  const spot = fresh && list.length && preference("map-mine", "") === "yes" ? hereNow() : null;
  queue.push(...list.map((file) => ({ file, fresh, spot })));
  void nextPhoto();
}
async function nextPhoto() {
  if (postingPhoto || retryPhoto || !queue.length) return;
  const { file, fresh, spot } = queue.shift();
  await postDailyPhoto(file, null, fresh, spot);
  void nextPhoto();
}
$("retry-daily").onclick = async () => {
  if (!retryPhoto) return;
  await postDailyPhoto(retryPhoto.file, retryPhoto);
  void nextPhoto();
};
$("drop-daily").onclick = () => { retryPhoto = null; printer.clear(); void nextPhoto(); };

/* Where a photo was taken. The photo's own notes win, and the phone's position is only used for one just taken. */
async function placeShot(file, path, spot) {
  const owner = user, own = await placeOf(file), found = own ? null : await spot, at = own ? precisely(own) : found?.at;
  if (!at || user !== owner) return;
  // A query has then() but no catch(), so a failure is caught here.
  await client.rpc("place_shot", { p_path: path, p_latitude: at[0], p_longitude: at[1] }).then(() => {}, () => {});
  if (found?.rough && user === owner && preference("rough-told", "") !== "yes") {
    remember("rough-told", "yes");
    toast.show("Your phone only gives a rough spot.", "Fix it", () => openWhere(null, found.problem ?? "rough"));
  }
}
const whereSheet = $("where-sheet");
let placing = null;
// Asked once, right after the first photo from the camera, while they still stand where they took it.
function openWhere(path, problem = "") {
  placing = path;
  $("where-text").textContent = problem ? locationHelp(problem) : "Each photo lands on your map where you took it. Only you two see it.";
  $("where-yes").textContent = problem ? "Try again" : "Use my location";
  $("where-yes").disabled = false;
  trays.open(whereSheet, people.me, "happy");
}
async function allowPlaces(path) {
  const found = await hereNow();
  // Without the phone's position, photos still land where they were taken: "photos" keeps that and asks no more.
  remember("map-mine", !found.problem || found.problem === "rough" ? "yes" : "photos");
  $("map-mine").checked = true;
  if (found.at && path) await client.rpc("place_shot", { p_path: path, p_latitude: found.at[0], p_longitude: found.at[1] }).then(() => {}, () => {});
  return found;
}
$("where-yes").onclick = async () => {
  const owner = user;
  $("where-yes").disabled = true;
  $("where-text").textContent = "Finding you…";
  const found = await allowPlaces(placing);
  if (user !== owner || !whereSheet.open) return;
  if (!found.at || found.rough) return openWhere(placing, found.problem ?? "rough");
  feel.play("success");
  trays.close(whereSheet);
  toast.show(placing ? "Pinned on your map." : "Your photos will land on the map.");
};
$("where-no").onclick = () => { if (!preference("map-mine", "")) remember("map-mine", "photos"); trays.close(whereSheet); };
// Before photos kept their own place by themselves, "Not now" saved "no" too. Once, that becomes "photos".
if (preference("map-places", "") !== "own") {
  if (preference("map-mine", "") === "no") remember("map-mine", "photos");
  remember("map-places", "own");
}
$("map-mine").checked = preference("map-mine", "") !== "no";
$("map-mine").onchange = async (event) => {
  $("map-mine-message").textContent = "";
  if (!event.currentTarget.checked) return remember("map-mine", "no");
  $("map-mine-message").textContent = "Finding you…";
  const found = await allowPlaces(null);
  $("map-mine-message").textContent = found.at && !found.rough ? "" : locationHelp(found.problem ?? "rough");
};

// "still" is for a tray that stays open over Today: nothing flies, and the tile is simply right once the tray is gone.
async function postDailyPhoto(file, draft, fresh = false, spot = null, still = false) {
  if (!file || !user || postingPhoto) return;
  const viewer = user.id;
  // A photo that waited past the end of the next day has no day left to go to. It is offered for today instead.
  if (draft && draft.date < coupleDay(new Date(Date.now() - 864e5))) {
    retryPhoto = null;
    printer.clear();
    return toast.show("That photo missed its day.", "Send it for today", () => postPhotos([file]));
  }
  const date = draft?.date || coupleDay();
  const type = readType(file);
  if (!type || file.size < 1 || file.size > 50000000) {
    toast.show("Choose a photo under 50 MB.");
    return;
  }
  retryPhoto = null;
  const path = draft?.path || viewer + "/daily/" + date + "/" + crypto.randomUUID() + ".jpg";
  postingPhoto = true;
  $("take-daily").disabled = true;
  $("pick-daily").disabled = true;
  try {
    const photo = draft?.photo || await redraw(file, type).catch(() => null);
    if (user?.id !== viewer) return;
    if (!photo) {
      toast.show("Couldn’t read that photo. Try the camera or a JPEG.");
      return;
    }
    draft = { file, date, path, photo, again: Boolean(draft), fresh: draft ? draft.fresh : fresh, spot: draft ? draft.spot : spot };
    if (view !== "today") switchView("today");
    const today = date === renderedDay, held = flying = { path, before: day.mine };
    $("daily-message").textContent = today ? "" : "Sending…";
    if (!still) feel.play("shutter");
    const land = () => {
      if (flying === held) flying = null;
      if (user?.id !== viewer || !postingPhoto) return;
      sending = { photo_path: path, date, note: "", more: pile(held.before) };
      showMine();
      if (!still) scene.boop("me");
    };
    const landed = still ? void (printer.keep(URL.createObjectURL(photo), path), land()) : printer.show(URL.createObjectURL(photo), path, today ? $("daily-mine") : null, land, dayWords(date, { month: "short", day: "numeric" }));
    const upload = await bucket.upload(path, photo, { contentType: "image/jpeg" });
    if (upload.error && !(draft.again && (String(upload.error.statusCode) === "409" || upload.error.error === "Duplicate")))
      throw new Error("Didn’t send.");
    if (user?.id !== viewer) return;
    const saved = await client.rpc("set_daily_photo", { p_day: date, p_path: path });
    if (saved.error) {
      if (/Enough photos/.test(saved.error.message)) throw new Error("That’s twelve today. Delete one to make room.");
      const current = await client.from("daily_photos").select("photo_path")
        .eq("day", date).eq("user_id", viewer).is("removed_at", null).maybeSingle();
      if (current.data?.photo_path !== path) throw new Error("Couldn’t confirm it was sent.");
    }
    if (user?.id !== viewer) return;
    notices.posted(path);
    // A photo that carries its own place lands there unless the map was switched off. Where the phone is waits for a yes.
    if (preference("map-mine", "") !== "no") void placeShot(file, path, draft.spot);
    await landed;
    if (user?.id !== viewer) return;
    feel.play("send");
    sending = flying = null;
    await Promise.all([refreshToday(), savedDay(date) ? loadMemories().catch(() => {}) : null]);
    if (user?.id !== viewer) return;
    showMine();
    if (still) return true;
    if (!today) {
      $("daily-message").textContent = "Sent for " + dayWords(date, { weekday: "long" });
      setTimeout(() => void printer.leave(), 1400);
    }
    if (queue.length || document.querySelector("dialog[open]")) return;
    // The first photo from the camera is the moment to ask about the map.
    if (draft.fresh && navigator.geolocation && !preference("map-mine", "")) return openWhere(path);
    toast.show("Sent.", "Add a note", () => { const shot = pile(day.mine).find((one) => one.photo_path === path); if (shot) noteShot(shot); });
  } catch (error) {
    if (user?.id === viewer) {
      retryPhoto = draft;
      sending = flying = null;
      showMine();
      $("daily-message").textContent = navigator.onLine ? error.message : "No connection. Keep the app open and it sends when you’re back.";
      printer.fail();
      feel.play("error");
    }
  } finally {
    postingPhoto = false;
    $("take-daily").disabled = false;
    $("pick-daily").disabled = false;
  }
}

for (const [button, input] of [["take-daily", "daily-camera"], ["pick-daily", "daily-file"]]) {
  $(button).onclick = () => $(input).click();
  $(input).onchange = () => {
    const files = [...$(input).files];
    $(input).value = "";
    postPhotos(files, input === "daily-camera");
  };
}

/* No photo in you today: one tap sends a drawing of you instead */
const moodSheet = $("mood-sheet");
$("mood-daily").onclick = () => {
  $("mood-list").replaceChildren(...moods.map((mood) => {
    const button = action("", async () => {
      if (postingPhoto || retryPhoto) return;
      const owner = user, list = $("mood-list");
      $("mood-message").textContent = "Sending…";
      for (const other of list.children) other.toggleAttribute("data-picked", other === button);
      list.dataset.state = "sending";
      const sent = await moodFile(people.me, mood).then((file) => postDailyPhoto(file, null, false, null, true)).catch(() => false);
      if (user !== owner) return;
      list.dataset.state = sent ? "sent" : "";
      $("mood-message").textContent = sent ? "Sent. " + (people.them.name || "They") + " can see how you are." : "";
      // The card with "Try again" stands on Today, so the tray makes room for it.
      if (!sent) trays.close(moodSheet);
    });
    button.innerHTML = moodPicture(people.me, mood);
    button.append(element("span", mood.words));
    return button;
  }));
  delete $("mood-list").dataset.state;
  $("mood-message").textContent = "";
  trays.open(moodSheet, people.me, "calm");
};

/* A photo shared from another app waits in the worker until someone says yes */
const sharedSheet = $("shared-sheet");
async function takeShared() {
  if (native.here) {
    const held = native.takeShare();
    if (held?.photo) return offerPhoto(held.photo);
  }
  const owner = user, worker = await Promise.race([navigator.serviceWorker?.ready, new Promise((resolve) => setTimeout(resolve, 3000))]);
  const file = worker?.active && await new Promise((resolve) => {
    const line = new MessageChannel();
    line.port1.onmessage = ({ data }) => resolve(data);
    worker.active.postMessage({ give: "photo" }, [line.port2]);
    setTimeout(resolve, 3000);
  });
  if (user !== owner) return;
  if (!(file instanceof Blob)) return toast.show("That photo didn’t come through. Share it again.");
  offerPhoto(file);
}
function offerPhoto(file) {
  const url = URL.createObjectURL(file);
  $("shared-photo").src = url;
  $("shared-note").textContent = day.mine ? "It joins the ones you sent today." : "It becomes your photo for today.";
  $("shared-send").onclick = () => { trays.close(sharedSheet); postPhotos([file]); };
  sharedSheet.addEventListener("close", () => { $("shared-photo").removeAttribute("src"); $("shared-send").onclick = null; URL.revokeObjectURL(url); }, { once: true });
  trays.open(sharedSheet, people.me, "happy");
}

/* Songs. The record on Today opens this tray and plays what's on top of the pile. */
const discs = { today: makeRecord(document.querySelector("#open-song .record")), tray: makeRecord(document.querySelector("#player-disc .record")) };
const musicField = $("music-link"), musicFinds = $("music-finds");
let onDeck = null, justSent = "", found = [], picked = null, findTimer = 0, findRun = 0, foundExact = false;
const songTitle = (share) => share.title || share.label || (readMusicLink(share.link)?.service ?? "") + " song";
// Songs open in the app this phone picked in Us: Spotify, unless Apple Music. A song sent from another service opens there as a search for its name,
// which both apps take straight into the app. Without a name it opens where it came from.
function songApp() { return preference("song-app", "") === "apple" ? "Apple Music" : "Spotify"; }
function songAddress(link, words = "") {
  const want = songApp(), name = words.replace(/ by /, " ").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!link || link.service === want || !name) return link?.url ?? "";
  return want === "Spotify" ? "https://open.spotify.com/search/" + encodeURIComponent(name) : "https://music.apple.com/search?term=" + encodeURIComponent(name);
}
function songWords(share) { const known = records.song(share.id); return known ? known.title + " " + known.artist : share.title || ""; }
function opensIn(link, words) { return songAddress(link, words) === link.url ? link.service : songApp(); }
const records = createRecords({ changed: drawPlayer });
const topSong = () => day.songs.find((song) => readMusicLink(song.link));
function cover(node, song) {
  const label = node.querySelector(".record-label");
  if (!label || (label.dataset.cover ?? "") === (song?.cover ?? "")) return;
  label.dataset.cover = song?.cover ?? "";
  label.querySelector("img")?.remove();
  if (!song?.cover) return;
  const image = element("img");
  image.alt = "";
  image.referrerPolicy = "no-referrer";
  image.onerror = () => image.remove();
  image.src = song.cover;
  label.append(image);
}
function drawPlayer() {
  const { id, playing, loading, problem } = records.state, latest = topSong();
  const on = Boolean(onDeck) && id === onDeck.id;
  $("player").hidden = !onDeck;
  $("song-again").hidden = !onDeck;
  $("song-again").textContent = onDeck?.user_id === user?.id ? "Send another" : "Send one back";
  $("song-title").textContent = onDeck ? "On the record" : "Send a song";
  $("player").classList.toggle("playing", on && playing);
  $("player").classList.toggle("loading", on && loading);
  if (onDeck) {
    const link = readMusicLink(onDeck.link), known = records.song(onDeck.id), from = onDeck.user_id === user?.id ? "you" : people.them.name || "them";
    $("player-title").textContent = known ? known.title : songTitle(onDeck);
    $("player-by").textContent = (known ? known.artist + ", from " : "From ") + from;
    $("player-note").textContent = known || onDeck.title ? onDeck.label : "";
    $("player-message").textContent = on && problem || (onDeck.id === justSent ? "Sent to " + (people.them.name || "them") + "." : "");
    $("player-link").href = songAddress(link, songWords(onDeck));
    $("player-link").textContent = "Open in " + opensIn(link, songWords(onDeck)).replace(" Music", "");
    $("player-play").innerHTML = icon(on && playing ? "pause" : "play");
    $("player-play").append(on && loading ? "Loading" : on && playing ? "Pause" : "Play");
    $("player-disc").setAttribute("aria-label", (on && (playing || loading) ? "Pause " : "Play a bit of ") + songTitle(onDeck));
    cover(discs.tray, known);
  }
  if (latest) cover(discs.today, records.song(latest.id));
  const going = playing && Boolean(day.songs.some((song) => song.id === id));
  records.turn(discs.today.firstElementChild, going);
  records.turn(discs.tray.firstElementChild, on && playing);
  $("open-song").classList.toggle("playing", going);
  for (const disc of document.querySelectorAll("#music-list .record, #music-finds .record, #past-list .record")) records.turn(disc.firstElementChild, playing && disc.dataset.song === id);
  for (const find of musicFinds.children) find.querySelector("em").textContent = playing && find.dataset.song === id ? "Pause" : "Play";
}
function openSong(play = true) {
  records.warm();
  justSent = "";
  onDeck = topSong() ?? null;
  if (onDeck && onDeck.user_id !== user.id) remember("song-heard", onDeck.id);
  drawPlayer();
  renderToday();
  trays.open(songSheet, people.me, "happy");
  const { id, playing, loading } = records.state;
  if (play && onDeck && !(id === onDeck.id && (playing || loading))) void records.play(onDeck);
}
$("open-song").onclick = () => openSong();
$("player-play").onclick = $("player-disc").onclick = () => { if (onDeck) records.toggle(onDeck); };

// Someone types a name or pastes a link. The songs it could be come back with a clip each, and the sender picks.
function clearFinds() {
  clearTimeout(findTimer);
  waitingFind = false;
  findRun += 1;
  found = [];
  foundExact = false;
  picked = null;
  if (String(records.state.id).startsWith("find-")) records.stop();
  musicFinds.removeAttribute("data-stale");
  musicFinds.replaceChildren();
}
function drawFinds() {
  musicFinds.removeAttribute("data-stale");
  musicFinds.replaceChildren(...found.map((song) => {
    const row = action("", () => {
      const again = picked === song;
      picked = song;
      for (const other of musicFinds.children) other.setAttribute("aria-pressed", String(other === row));
      $("music-message").textContent = "";
      if (again) records.toggle({ id: row.dataset.song }, song); else void records.play({ id: row.dataset.song }, song);
    }, "find"), disc = makeRecord(element("i", "", "record")), words = element("span");
    row.dataset.song = disc.dataset.song = "find-" + song.clip;
    row.setAttribute("aria-pressed", String(picked === song));
    words.append(element("strong", song.title), element("small", song.artist));
    row.append(disc, words, element("em", "Play"));
    // A small record needs only the small cover.
    cover(disc, { ...song, cover: song.cover.replace("300x300", "100x100") });
    return row;
  }));
}
let waitingFind = false, lastKey = 0, keyGap = 300, burst = 0;
async function findSongs() {
  waitingFind = false;
  const text = musicField.value.trim(), run = ++findRun, link = readMusicLink(text);
  if (!link && (/^https?:/i.test(text) || text.length < 3)) return;
  $("music-message").textContent = "Looking…";
  let songs = [], failed = "";
  try { songs = link ? await records.match(link) : await records.search(text); } catch (error) { failed = error.message; }
  // Newer words came while Apple answered. Its songs may already fit them, and then Apple waits until typing pauses.
  if (run !== findRun || !user) {
    if (user && !link && failed !== "skipped" && showNear() >= 2 && waitingFind) { clearTimeout(findTimer); findTimer = setTimeout(findSongs, 650); }
    return;
  }
  if (failed === "skipped") return;
  found = songs;
  foundExact = true;
  // An Apple Music link says exactly which song it is.
  picked = link?.service === "Apple Music" ? songs[0] ?? null : null;
  drawFinds();
  $("music-message").textContent = songs.length ? (link && !picked ? "Pick the right one, or just send the link." : "")
    : link ? "Link ready. It opens in " + link.service + "." : failed === "busy" ? "Apple’s search needs a minute. Paste a link, or try again soon."
    : failed ? "Couldn’t search. Check your connection, or paste a link." : "Nothing by that name. Try the artist too, or paste a link.";
}
// Songs found earlier that fit the words typed so far stand in, undimmed, until Apple's answer for these words is in.
function showNear() {
  const text = musicField.value.trim(), near = text.length >= 3 && !readMusicLink(text) ? records.near(text) : [];
  if (!near.length || foundExact && !musicFinds.hasAttribute("data-stale")) return near.length;
  found = near;
  foundExact = false;
  drawFinds();
  $("music-message").textContent = "";
  return near.length;
}
// The field rises to the top of the tray, so the songs it finds land above the keyboard.
musicField.addEventListener("focus", () => setTimeout(() => musicField.scrollIntoView({ block: "start", behavior: calmMotion.matches ? "auto" : "smooth" }), 300));
// The songs found so far stay, dimmed, until the next ones are in, so the list doesn't blink with every letter.
musicField.oninput = () => {
  const text = musicField.value.trim(), link = readMusicLink(text);
  records.warm();
  if (!link && (/^https?:/i.test(text) || text.length < 3)) { clearFinds(); $("music-message").textContent = ""; return; }
  clearTimeout(findTimer);
  findRun += 1;
  picked = null;
  if (String(records.state.id).startsWith("find-")) records.stop();
  for (const row of musicFinds.children) row.setAttribute("aria-pressed", "false");
  musicFinds.toggleAttribute("data-stale", musicFinds.childElementCount > 0);
  $("music-message").textContent = "Looking…";
  // Apple is asked when typing pauses, measured by this person's own speed, and later still when songs that fit already show.
  // Someone who keeps typing still gets an answer about once a second, so songs show up before the name is finished.
  const near = link ? 0 : showNear(), now = performance.now(), gap = now - lastKey;
  if (gap < 1500) keyGap = keyGap * .6 + gap * .4;
  lastKey = now;
  if (!waitingFind) burst = now;
  const pause = near >= 2 ? 700 : Math.min(480, Math.max(180, keyGap * 1.3));
  findTimer = setTimeout(findSongs, link ? 0 : Math.max(0, Math.min(pause, burst + (near >= 2 ? 1600 : 900) - now)));
  waitingFind = true;
};
$("paste-music").onclick = async () => {
  try {
    const music = readMusicLink(await navigator.clipboard.readText());
    if (!music) throw new Error("No supported link");
    musicField.value = music.url;
    clearFinds();
    void findSongs();
  } catch {
    $("music-message").textContent = "No music link copied. Type the song’s name.";
    musicField.focus();
  }
};

$("music-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!user || postingMusic) return;
  // The keyboard's Search key looks the song up at once, and one clear answer is picked for you.
  if (!picked && !readMusicLink(musicField.value) && musicField.value.trim().length >= 3) {
    if (!found.length || !foundExact || musicFinds.hasAttribute("data-stale")) { clearTimeout(findTimer); await findSongs(); }
    if (found.length === 1) { picked = found[0]; drawFinds(); }
    if (!picked) return;
    if (!user || postingMusic) return;
  }
  const viewer = user.id, song = picked;
  const music = readMusicLink(musicField.value) ?? readMusicLink(song?.link ?? "");
  if (!music || music.url.length > 1024) {
    $("music-message").textContent = found.length ? "Tap the song you mean first." : "Type a song, or paste its link.";
    return;
  }
  const label = $("music-label").value.trim();
  const signature = JSON.stringify([viewer, music.url, label]);
  const id = retrySong?.signature === signature ? retrySong.id : crypto.randomUUID();
  retrySong = { signature, id };
  postingMusic = true;
  $("send-music").disabled = true;
  $("music-message").textContent = "Sending…";
  try {
    const row = { id, user_id: viewer, link: music.url, label };
    let saved = await client.from("music_shares").insert(song ? { ...row, title: (song.title + " by " + song.artist).slice(0, 160), clip: song.clip } : row);
    // Before widget-3.sql has run there is no room for the title, so the link goes alone.
    if (song && saved.error?.code === "PGRST204") saved = await client.from("music_shares").insert(row);
    if (saved.error) {
      const check = await client.from("music_shares").select("id").eq("id", id).maybeSingle();
      if (!check.data) throw new Error("Couldn’t confirm the song was sent. Check the list below before retrying.");
    }
    if (user?.id !== viewer) return;
    retrySong = null;
    notices.tell({ news: "song", ref: id });
    $("music-form").reset();
    clearFinds();
    $("music-message").textContent = "";
    feel.play("send");
    justSent = id;
    await refreshToday();
    if (user?.id !== viewer) return;
    // The tray stays, and the song that was just sent is the one on the record.
    onDeck = day.songs.find((share) => share.id === id) ?? { ...row, title: song ? song.title + " by " + song.artist : "", clip: song?.clip, created_at: new Date().toISOString() };
    drawPlayer();
    if (!songSheet.open) return void toast.show("Song sent.");
    songSheet.querySelector(".tray-body").scrollTo({ top: 0, behavior: calmMotion.matches ? "auto" : "smooth" });
    play($("player-disc"), [{ transform: "translateY(60px) rotate(-30deg) scale(.86)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 520, easing: easeOut, fill: "none" });
    void records.play(onDeck);
  } catch (error) {
    if (user?.id === viewer) $("music-message").textContent = error.message;
  } finally {
    postingMusic = false;
    $("send-music").disabled = false;
  }
});

function setupToday() {
  todayChannel = client.channel("couple-today")
    .on("postgres_changes", { event: "*", schema: "public", table: "daily_photos" }, () => {
      void refreshToday();
      if (view === "gallery") void calendar.refresh();
      if (view === "map") void atlas.refresh();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "day_shots" }, () => {
      void refreshToday();
      if (view === "map") void atlas.refresh();
    })
    .on("postgres_changes", { event: "*", schema: "public", table: "music_shares" }, refreshToday)
    .on("postgres_changes", { event: "*", schema: "public", table: "memories" }, syncGallery)
    .on("postgres_changes", { event: "*", schema: "public", table: "photos" }, syncGallery)
    .on("postgres_changes", { event: "*", schema: "public", table: "asks" }, () => void asks.refresh())
    .on("postgres_changes", { event: "*", schema: "public", table: "member_profiles" }, () => { if (!user) return; void loadPeople(); void loadSince(); })
    .subscribe();
  receiveShare();
}
// A change on either phone names the date it belongs to, so only that one is loaded again.
const changedDates = new Set();
let syncTimer;
function syncGallery(change) {
  if (!user) return;
  const failed = (error) => { if (user && navigator.onLine) $("app-message").textContent = error.message; };
  const id = change?.new?.memory_id ?? change?.new?.id;
  if (!id) return void loadMemories().catch(failed);
  changedDates.add(id);
  clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    const ids = [...changedDates], owner = user, request = galleryRequest;
    changedDates.clear();
    if (!owner) return;
    try {
      // A full load already on its way may have been read before this change.
      if (loadingAll) return await loadMemories();
      const fresh = await fetchMemories(ids);
      if (user !== owner) return;
      if (request !== galleryRequest) return await loadMemories();
      memories = [...memories.filter((memory) => !ids.includes(memory.id)), ...fresh]
        .sort((first, second) => second.date.localeCompare(first.date) || second.created_at.localeCompare(first.created_at));
      showMemories();
    } catch (error) { failed(error); }
  }, 250);
}
async function refreshAll() {
  syncGallery();
  // A phone that slept heard nothing: a new look, name or start date may be waiting too.
  void loadPeople().catch(() => {});
  void loadSince();
  await Promise.all([refreshToday(), promiseBook?.refresh(), planBook?.refresh(), asks?.refresh(), questions?.refresh(), view === "gallery" ? calendar.refresh() : null]);
}
window.addEventListener("hashchange", () => {
  if (pairCode.peek(location.hash.slice(1))) return location.reload();
  const hash = new URLSearchParams(location.hash.slice(1));
  if (!sharing(hash)) return;
  history.replaceState(history.state, "", location.pathname + location.search);
  pendingShare = hash;
  if (user) { switchView("today"); receiveShare(); }
});
// Opened from a notification or a widget's button. It asked for one thing, so an open tray gives way: what was typed in it waits as a draft.
// The first-run screens stay, and so does a tray that is still saving.
function openNotice(place) {
  if (document.querySelector("#welcome[open], #intro[open]")) return;
  if (saving || postingMusic) return void toast.show("Still saving. Try again in a moment.");
  for (const open of document.querySelectorAll("dialog[open]")) open.close();
  switchView(["ahead", "plan", "days"].includes(place) ? "gallery" : place === "promises" ? "promises" : place === "us" ? "style" : "today");
  if (place === "shoot") takeToday();
  if (place === "ahead" || place === "plan") showDays("ahead");
  if (place === "ask") asks.show();
  // The one-tap widgets and the icon's own menu land right on the thing they name.
  if (place === "asks") asks.wish();
  if (place === "note") asks.note();
  if (place === "song") openSong(false);
  if (place === "plan") $("new-plan").click();
  if (place === "question" && !$("open-question").hidden) $("open-question").click();
}
function receiveShare() {
  // The Android app hands over shared words itself. They go the same way as a shared link.
  if (pendingShare.get("share") === "text" && native.here) {
    const text = native.takeShare()?.text ?? "", music = readMusicLink(text), plan = readPlanLink(text);
    // A caption with no link, such as "Night market, Dec 28, 7pm", still makes a plan when it holds a day, place or price.
    if (!music && !plan && text && guessPlan(text, coupleDay())) {
      pendingShare = new URLSearchParams();
      switchView("gallery");
      showDays("ahead");
      return void planBook.words(text);
    }
    pendingShare = new URLSearchParams(music && music.url.length <= 1024 ? { song: music.url } : plan ? { plan: plan.url } : { share: "unsupported" });
  }
  if (pendingShare.has("open")) {
    openNotice(pendingShare.get("open"));
    pendingShare = new URLSearchParams();
    return;
  }
  if (!sharing(pendingShare)) return;
  if (pendingShare.get("share") === "photo") {
    pendingShare = new URLSearchParams();
    return void takeShared();
  }
  const link = readPlanLink(pendingShare.get("plan"));
  if (link) {
    const owner = user;
    pendingShare = new URLSearchParams();
    switchView("gallery");
    showDays("ahead");
    void planBook.refresh().then(() => { if (user === owner) planBook.draft(link.url); });
    return;
  }
  const music = readMusicLink(pendingShare.get("song") ?? "");
  if (music && music.url.length <= 1024) {
    clearFinds();
    musicField.value = music.url;
    void findSongs();
  } else $("music-message").textContent = "That wasn’t a music link. Paste one here.";
  pendingShare = new URLSearchParams();
  onDeck = null;
  drawPlayer();
  trays.open(songSheet, people.me, "happy");
}

function clearToday() {
  queue = [];
  sending = flying = null;
  printer.clear(true);
  todayRequest += 1;
  renderedDay = null;
  day = { mine: null, theirs: null, songs: [], promises: 0, loaded: false };
  if (todayChannel) {
    void client.removeChannel(todayChannel);
    todayChannel = null;
  }
  renderDailyTile($("daily-mine"), null);
  renderDailyTile($("daily-theirs"), null);
  for (const id of ["daily-message", "music-message", "today-line", "song-chip", "chip-number", "chip-label", "daily-date", "day-ends"]) $(id).textContent = "";
  recentMusic.replaceChildren();
  $("music-form").reset();
}

if ("serviceWorker" in navigator) {
  const worker = navigator.serviceWorker, updating = Boolean(worker.controller);
  let shell = null, looked = Date.now(), newer = false;
  worker.register("./share-worker.js").then((registration) => { shell = registration; }).catch(() => {});
  // A new version is saved in the background. The page changes over while nobody is looking and nothing would be lost.
  worker.addEventListener("controllerchange", () => { newer = updating; });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (newer && !previewing && !retryPhoto && !postingPhoto && !postingMusic && !saving && !document.querySelector("dialog[open]") && !trays.unsaved()) location.reload();
    } else if (Date.now() - looked > 36e5) {
      looked = Date.now();
      void shell?.update().catch(() => {});
    }
  });
}

/* Adding and editing a date */
const editorDraft = trays.draft(editor, editorForm, () => Boolean(user));
let draftPin = null;
editor.addEventListener("close", () => { draftPin = selectedPin; });
// One line for each chosen photo, if there is something to say about it.
function listFiles() {
  for (const image of $("file-notes").querySelectorAll("img")) URL.revokeObjectURL(image.src);
  $("files-label").textContent = $("files").files.length ? "Choose other photos" : "Choose photos";
  $("file-notes").replaceChildren(...[...$("files").files].map((file) => {
    const row = element("li"), image = element("img"), note = element("input");
    image.alt = "";
    // Not every phone can show every kind of photo before it is converted.
    image.onerror = () => image.removeAttribute("src");
    image.src = URL.createObjectURL(file);
    note.maxLength = 300;
    note.placeholder = "Add a note";
    note.setAttribute("aria-label", "Note for " + file.name);
    row.append(image, note);
    return row;
  }));
}
// Photos can go on the map from the map itself. The day and the spot come from the photos, and the date's name can wait.
$("map-add").onclick = () => {
  if (!user) return;
  beginEditor("new");
  if (editorMode !== "new") return;
  $("photo-places").checked = true;
  $("files").click();
};
$("files").onchange = async () => {
  listFiles();
  // A new date can take its day and its spot from the photos, unless they were filled in by hand.
  const id = editorId, files = [...$("files").files], date = editorForm.elements.date;
  if (editorMode !== "new" || !files.length) return;
  const [days, spots] = [await Promise.all(files.map(dayOf)), $("photo-places").checked ? await Promise.all(files.map(placeOf)) : []];
  if (id !== editorId || !editor.open) return;
  const taken = days.filter((found) => found && found <= coupleDay()).sort()[0], spot = precisely(spots.find(Boolean)), filled = [];
  if (taken && !date.dataset.typed) { date.value = taken; filled.push("day"); }
  if (spot && !selectedPin) { pinTool.place(spot); filled.push("place on the map"); }
  if (filled.length) $("files-hint").textContent = "The " + filled.join(" and the ") + " came from your photos.";
  // Without a place of their own the photos would never show on the map, so say how to give them one.
  else if ($("photo-places").checked && !spot && !selectedPin) $("files-hint").textContent = /iPhone|iPad/.test(navigator.userAgent)
    ? "No place in these photos. Pin one below, or next time tap Options, then Location, while picking."
    : "No place in these photos. Pin one below.";
};
const editorSearch = createPlaceSearch(editorForm.elements.place, { near: pinTool.near, pick: pinTool.place, openLink: pinTool.openLink, empty: pinTool.drop });
// A day that is still ahead belongs with the plans. What was typed comes along.
const ahead = () => editorMode === "new" && editorForm.elements.date.value > coupleDay();
editorForm.elements.date.addEventListener("input", (event) => {
  event.target.dataset.typed = "yes";
  $("date-ahead").hidden = !ahead();
});
$("make-plan").onclick = () => {
  const { title, date, place, note } = editorForm.elements, spot = selectedPin;
  const start = { title: title.value, day: date.value, place: place.value, note: note.value.slice(0, 1200), latitude: spot?.[0], longitude: spot?.[1] };
  editorDraft.done();
  trays.swap(editor);
  switchView("gallery");
  showDays("ahead");
  planBook.plan(start);
};
function beginEditor(mode) {
  if (mode === "new" && editorMode === "new" && editorDraft.unsaved()) {
    pinTool.lend($("editor-pin"), draftPin);
    return trays.open(editor, people.me, "happy");
  }
  editorMode = mode;
  // The phone picks the id, so saving twice on a bad connection makes one date.
  editorId = mode === "new" ? crypto.randomUUID() : activeAlbum;
  editorForm.reset();
  $("quality").value = preference("quality", "") || "fit";
  listFiles();
  details.disabled = mode === "photos";
  details.hidden = mode === "photos";
  $("files").closest("label").hidden = mode === "edit";
  $("files-hint").hidden = mode !== "new";
  $("files-hint").textContent = "The day and the place fill in from them.";
  $("quality-label").hidden = $("photo-places").parentNode.hidden = mode==="edit";
  $("files").required = mode === "photos";
  $("editor-title").textContent = { new: "Add a date", edit: "Edit date", photos: "Add photos" }[mode];
  $("save-memory").textContent = mode === "photos" ? "Upload photos" : "Save date";
  $("editor-message").textContent = "";
  const memory = mode === "edit" ? memories.find((item) => item.id === activeAlbum) : null;
  for (const key of ["title", "place", "note", "date"]) {
    editorForm.elements[key].value = memory?.[key] ?? (key === "date" ? coupleDay() : "");
  }
  delete editorForm.elements.date.dataset.typed;
  $("date-ahead").hidden = true;
  editorSearch.settle();
  pinTool.lend($("editor-pin"), pinFor(memory));
  editorDraft.start();
  trays.swap(memoryDialog);
  if (!editor.open) trays.open(editor, people.me, "happy");
}

function readType(file) {
  const type = imageTypes[file.name.split(".").pop().toLowerCase()];
  const declaredType = file.type.toLowerCase();
  return Object.values(imageTypes).includes(declaredType) ? declaredType : type;
}

// Some phones can't read an iPhone photo. The converter is someone else's code, so it works in a closed frame that gets the one photo and nothing else.
function heicToJpeg(file) {
  heicLoader ??= new Promise((resolve, reject) => {
    const frame = element("iframe"), give = (work) => { removeEventListener("message", hear); clearTimeout(late); work(); };
    const fail = () => give(() => { heicLoader = null; frame.remove(); reject(new Error("HEIC preview decoder unavailable")); });
    const hear = (event) => { if (event.source === frame.contentWindow && "ready" in (event.data ?? {})) event.data.ready ? give(() => resolve(frame)) : fail(); };
    const late = setTimeout(fail, 20000);
    addEventListener("message", hear);
    frame.setAttribute("sandbox", "allow-scripts");
    frame.hidden = true;
    frame.src = "./heic.html";
    document.body.append(frame);
  });
  return heicLoader.then(async (frame) => {
    const id = crypto.randomUUID(), photo = await file.arrayBuffer();
    return new Promise((resolve, reject) => {
      const give = (work) => { removeEventListener("message", hear); clearTimeout(late); work(); };
      const hear = (event) => {
        if (event.source !== frame.contentWindow || event.data?.id !== id) return;
        give(() => event.data.jpeg ? resolve(new Blob([event.data.jpeg], { type: "image/jpeg" })) : reject(new Error("Unreadable photo")));
      };
      const late = setTimeout(() => give(() => reject(new Error("Unreadable photo"))), 60000);
      addEventListener("message", hear);
      frame.contentWindow.postMessage({ id, photo, type: file.type || "image/heic" }, "*", [photo]);
    });
  });
}

async function jpegPreview(blob, full = false, edge = 900, quality = full ? .96 : .83) {
  return (await jpegSizes(blob, [[full, edge, quality]]))[0];
}
// One decode of a photo, drawn at each size asked for: [whole, longest edge, quality]. Decoding is the slow part on a phone, so it happens once.
async function jpegSizes(blob, sizes) {
  const source = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = source;
    try {
      await image.decode();
    } catch {
      // Some WebKit file providers cannot decode a local blob URL directly.
      const data = await new Promise((resolve,reject)=>{
        const reader = new FileReader();
        reader.onerror=()=>reject(reader.error);
        reader.onload=()=>resolve(reader.result);
        reader.readAsDataURL(blob);
      });
      await new Promise((resolve,reject)=>{
        image.onload=resolve;
        image.onerror=reject;
        image.src=data;
      });
    }
    const drawn = [];
    for (const [full = false, edge = 900, quality = full ? .96 : .83] of sizes) {
      const scale = full ? 1 : Math.min(1, edge / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = element("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      context.fillStyle = "#fffdf9";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      drawn.push(await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality)));
      canvas.width = canvas.height = 0;
    }
    return drawn;
  } finally {
    URL.revokeObjectURL(source);
  }
}

// A JPEG of any photo this phone can open. iPhone files that the browser itself can't read go through the decoder first.
async function redraw(file, type, ...size) {
  return (await redrawSizes(file, type, [size]))[0];
}
// Only one photo is decoded at a time, so three uploads at once never hold three whole photos in memory. The uploads themselves overlap.
let drawing = Promise.resolve();
function redrawSizes(file, type, sizes) {
  const run = drawing.then(() => decodeSizes(file, type, sizes));
  drawing = run.catch(() => {});
  return run;
}
async function decodeSizes(file, type, sizes) {
  try {
    return await jpegSizes(file, sizes);
  } catch (unread) {
    if (type !== "image/heic" && type !== "image/heif") throw unread;
    return jpegSizes(await heicToJpeg(file), sizes);
  }
}

async function addPhoto(file, memoryId, quality, owner, id, mapped, note = "", before = null) {
  if(user!==owner)throw new Error("Session changed");
  // Read before anything is re-drawn, because a re-drawn photo has forgotten.
  const place = mapped ? await placeOf(file) : null;
  let type = readType(file);
  if (!type) throw new Error("Unsupported format");
  if (file.size < 1 || file.size > 50000000) throw new Error("Choose a file under 50 MB");
  // Phone size is sharp on any phone, even zoomed in, at a fraction of the space. Both redrawn kinds leave the location behind.
  // The small copy is drawn from the same decode.
  let preview = null;
  if (quality !== "original") {
    let cleaned;
    try { [cleaned, preview] = await redrawSizes(file, type, [quality === "fit" ? [false, 2560, .85] : [true], [false]]); } catch {}
    if (!cleaned || cleaned.size > 50000000) throw new Error("Couldn’t redraw this one. Choose “Exact file” instead.");
    file=new File([cleaned],file.name.replace(/\.[^.]+$/,"").slice(0,240)+".jpg",{type:"image/jpeg"});
    type=file.type;
  } else preview = await redraw(file, type).catch(() => null);
  if(user!==owner)throw new Error("Session changed");
  const prefix = owner.id + "/" + memoryId + "/" + id, small = prefix + "-preview.jpg";
  // The original and its small copy travel together. If the original doesn't arrive, its small copy goes again, so nothing is left behind.
  const [kept, copied] = await Promise.allSettled([
    originals.keep(owner.id, memoryId, id, file, type),
    preview ? bucket.upload(small, preview, { contentType: "image/jpeg" }).then((result) => !result.error || String(result.error.statusCode) === "409" ? small : null, () => null) : null,
  ]);
  if (kept.status === "rejected") {
    if (copied.value) await bucket.remove([small]).catch(() => {});
    throw kept.reason;
  }
  const original = kept.value, thumbnail = copied.value ?? null;
  // Photos travel together but are written down in the order they were picked, which is the order the album shows.
  if (before) await before;
  const { error } = await client.from("photos").insert({
    id, memory_id: memoryId, uploaded_by: owner.id, rendition: quality === "original" ? "original" : "clean",
    original_path: original, preview_path: thumbnail, filename: file.name.slice(0, 255), note,
    ...(place && { latitude: place[0], longitude: place[1] }),
  });
  if (error) {
    const check = await client.from("photos").select("id").eq("id", id).maybeSingle();
    if (check.data) return Boolean(thumbnail);

    throw new Error("Couldn’t confirm that this photo was saved");
  }
  return Boolean(thumbnail);
}

editorForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (saving || !user) return;
  const owner=user;
  const quality=$("quality").value, mapped=$("photo-places").checked;
  const mode = editorMode;
  const files = Array.from($("files").files), notes = [...$("file-notes").querySelectorAll("input")].map((input) => input.value.trim());
  let id = editorId;
  let noPreview = 0;
  const failures = [];
  saving = true;
  $("save-memory").disabled = true;
  $("editor-message").textContent = "Saving…";
  try {
    if (mode !== "photos") {
      const data = {
        title: editorForm.elements.title.value.trim(),
        date: editorForm.elements.date.value,
        place: editorForm.elements.place.value.trim(),
        note: editorForm.elements.note.value.trim(),
        latitude: selectedPin?.[0] ?? null,
        longitude: selectedPin?.[1] ?? null,
      };
      // Photos alone are enough: lazy days get a name from their day, which can be changed later.
      if (!data.title && files.length && data.date) data.title = "Photos, " + new Date(data.date + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
      if (!data.title) throw new Error("Enter a title for this date.");
      if (ahead()) throw new Error("That day hasn’t come yet. Tap “Plan it instead”, or change the day.");
      if (mode === "new") {
        const { error } = await client.from("memories").insert({ id, ...data, created_by: user.id });
        // The first try may have been saved with only its answer lost.
        if (error && !(await client.from("memories").select("id").eq("id", id).maybeSingle()).data) throw new Error("Couldn’t save the date. Try again.");
        editorMode = "photos";
      } else {
        const { error } = await client.from("memories").update(data).eq("id", id);
        if (error) throw new Error("Couldn’t update the date. Try again.");
      }
    }
    if(owner!==user)return;
    // Three at a time: a phone decodes one while the others are on their way.
    let next = 0, done = 0;
    const turns = files.map(() => { let finish; const over = new Promise((resolve) => { finish = resolve; }); return { over, finish }; });
    const count = () => { $("editor-message").textContent = files.length > 1 ? "Uploading " + (done + 1 > files.length ? files.length : done + 1) + " of " + files.length + "…" : "Uploading…"; };
    count();
    const lane = async () => { for (let index = next++; index < files.length; index = next++) {
      const file = files[index];
      if(owner!==user){ for (const turn of turns) turn.finish(); return; }
      const uploadId=crypto.randomUUID();
      try {
        if (!await addPhoto(file,id,quality,owner,uploadId,mapped,notes[index],index ? turns[index - 1].over : null)) noPreview += 1;
      } catch (error) {
        const retry=element("button","Retry "+file.name+". "+error.message);
        retry.onclick=async()=>{
          retry.disabled=true;
          try{
            await addPhoto(file,id,quality,owner,uploadId,mapped,notes[index]);
            if(user!==owner)return;
            await loadMemories();
            if(user===owner&&activeAlbum===id&&memoryDialog.open)openAlbum(id);
            retry.remove();
            if(!$("failed-files").children.length)$("memory-message").textContent="";
          }catch{retry.disabled=false;}
        };
        failures.push(retry);
      } finally {
        turns[index].finish();
      }
      done += 1;
      count();
    } };
    await Promise.all([lane(), lane(), lane()]);
    if(user!==owner)return;
    if (failures.length < files.length) notices.tell({ news: "album", ref: id });
    editorDraft.done();
    trays.swap(editor);
    try {
      await loadMemories();
      if(user!==owner)return;
      openAlbum(id);
    } catch {
      trays.swapping = false;
      $("app-message").textContent = "Saved. Reopen the app to see it.";
    }
    const message = [];
    if (noPreview) message.push(noPreview + " saved without a preview. You can still download the originals.");
    $("failed-files").replaceChildren(...failures);
    if (failures.length) message.push("Some files failed. Retry them above the photos.");
    if (memoryDialog.open) $("memory-message").textContent = message.join(" ");
    else if (message.length) $("app-message").textContent = message.join(" ");
  } catch (error) {
    $("editor-message").textContent = error.message;
  } finally {
    saving = false;
    $("save-memory").disabled = false;
  }
});

// Taking the location out of the file means not using it either, unless someone turns it back on.
$("quality").value = ["fit", "original", "clean"].includes(preference("quality", "")) ? preference("quality", "") : "fit";
$("quality").onchange = () => {
  $("photo-places").checked = $("quality").value !== "clean";
  remember("quality", $("quality").value);
};
$("new-memory").onclick = () => beginEditor("new");
$("add-photos").onclick = () => beginEditor("photos");
$("edit-memory").onclick = () => beginEditor("edit");
function showPicker(open) {
  $("picker-panel").hidden = !open;
  $("show-picker").setAttribute("aria-expanded", String(open));
  $("show-picker").textContent = open ? "Hide the map" : "Pick on the map";
  if (!open) return void choosePin(selectedPin);
  if (!window.L) {
    $("pin-status").textContent = "Opening the map…";
    return void mapLibrary().then(() => { if (!$("picker-panel").hidden) showPicker(true); }, () => { $("pin-status").textContent = "Map unavailable. Reconnect to place a pin."; });
  }
  if (!pins.picker) {
    pins.picker = baseMap("picker");
    pins.picker.on("click", ({ latlng }) => {
      const wrapped = latlng.wrap();
      choosePin([wrapped.lat, wrapped.lng]);
    });
  }
  pins.picker.invalidateSize();
  pins.picker.setView(selectedPin ?? pinFor(memories.find((memory) => pinFor(memory))) ?? center,
    selectedPin ? 16 : 11);
  choosePin(selectedPin);
  // A name that was typed but not picked still says where to look.
  const typed = $("pin-tools").closest("form").elements.place.value.trim();
  if (!selectedPin && typed.length > 2 && navigator.onLine) placeFinder.find(typed, pinTool.near()).then(([first]) => {
    if (first && !selectedPin && !$("picker-panel").hidden) pins.picker.setView(first.coords, 15);
  }, () => {});
}
$("show-picker").onclick = () => showPicker($("picker-panel").hidden);
$("clear-pin").onclick = () => choosePin(null);
$("locate").onclick = async () => {
  const locationButton = $("locate");
  locationButton.disabled = true;
  $("pin-status").textContent = "Finding you…";
  const found = await hereNow();
  locationButton.disabled = false;
  if (!(editor.open || $("plan-editor").open) || saving) return;
  if (found.at) pinTool.place(found.at);
  if (!found.at || found.rough) $("pin-status").textContent = locationHelp(found.at ? "rough" : found.problem);
};

trays.prepare(memoryDialog, () => saving);
trays.prepare(editor, () => saving);
trays.prepare(personSheet, () => savingPerson);
trays.prepare(dresser.sheet, dresser.busy);
trays.prepare(keepSheet, () => archiveBusy);
trays.prepare(noteSheet, () => savingNote);
trays.prepare(songSheet, () => postingMusic);
for (const dialog of [confirmSheet, removedSheet, sinceSheet, whereSheet, daySheet, moodSheet, sharedSheet, atlas.sheet, $("about")]) trays.prepare(dialog);

for (const button of document.querySelectorAll("button[data-view]")) button.addEventListener("click", () => switchView(button.dataset.view));
// A finger can slide along the tab bar: the spot follows it, a tick marks each tab, and letting go opens the one under it.
{
  const bar = document.querySelector("nav[aria-label='Main views']"), spot = bar.querySelector(".nav-spot"), tabs = [...bar.querySelectorAll("[data-view]")];
  let slide = null;
  const under = (x) => {
    const box = bar.getBoundingClientRect(), width = (box.width - 12) / tabs.length;
    return Math.max(0, Math.min(tabs.length - 1, Math.floor((x - box.left - 6) / width)));
  };
  const settle = () => { spot.style.transition = ""; slide = null; };
  bar.addEventListener("pointerdown", (event) => {
    if (event.button > 0) return;
    slide = { id: event.pointerId, x: event.clientX, at: under(event.clientX), moved: false };
  });
  bar.addEventListener("pointermove", (event) => {
    if (!slide || event.pointerId !== slide.id) return;
    if (!slide.moved && Math.abs(event.clientX - slide.x) < 12) return;
    if (!slide.moved) {
      slide.moved = true;
      bar.setPointerCapture(event.pointerId);
      spot.style.transition = calmMotion.matches ? "none" : "transform .14s var(--out)";
    }
    const at = under(event.clientX);
    if (at === slide.at && spot.dataset.sliding) return;
    slide.at = at;
    spot.dataset.sliding = "yes";
    spot.style.transform = "translateX(" + at * 100 + "%)";
    for (const [n, tab] of tabs.entries()) tab.classList.toggle("near", n === at);
    feel.tick();
  });
  const end = (event) => {
    if (!slide || event.pointerId !== slide.id) return;
    const was = slide;
    settle();
    delete spot.dataset.sliding;
    for (const tab of tabs) tab.classList.remove("near");
    if (!was.moved) return;
    // The click that follows a slide lands on the bar itself, so the tab under the finger doesn't open twice.
    if (event.type === "pointercancel") return switchView(view);
    switchView(tabs[was.at].dataset.view);
  };
  bar.addEventListener("pointerup", end);
  bar.addEventListener("pointercancel", end);
}
$("home-link").onclick = (event) => {
  event.preventDefault();
  if (user) switchView("today");
};

// The opening screen stays just long enough to be seen, then gets out of the way. It never takes a tap.
function liftSplash() {
  const splash = $("splash");
  if (!splash || splash.dataset.done) return;
  splash.dataset.done = "yes";
  setTimeout(() => { splash.classList.add("open"); setTimeout(() => splash.remove(), 620); }, Math.max(0, 1250 - performance.now()));
}

/* Signing in, and what shows when that isn't possible */
function showGate(message, { title = "us, here", login = true, offline = false } = {}) {
  user = null;
  galleryRequest++;
  retryPhoto = retrySong = activeAlbum = draftPerson = null;
  dresser.clear();
  for (const dialog of document.querySelectorAll("dialog[open]")) {
    dialog.leaving?.cancel();
    dialog.close();
  }
  trays.swapping = false;
  toast.hide();
  $("toast").replaceChildren();
  for (const id of ["full", "beside"]) $(id).removeAttribute("src");
  $("login").reset();
  for (const id of ["map-mine-message", "archive-song", "memory-song", "failed-files", "archive-message", "editor-message", "memory-message",
    "memory-photos", "memory-title", "memory-note", "memory-meta", "app-message", "day-title", "day-photos", "day-answers", "day-message", "viewer-name", "viewer-count", "viewer-said", "viewer-note", "viewer-actions", "note-message", "file-notes",
    "look-photo", "look-title", "look-when", "look-date", "player-title", "player-by", "player-note", "player-message", "removed-list", "removed-message", "mood-list", "shared-note", "figure-them", "figure-me", "welcome-tools", "confirm-title", "confirm-text", "person-swatches", "person-message", "dress-title", "dress-parts", "dress-message", "person-look"]) $(id).replaceChildren();
  $("person-form").reset();
  account?.clear();
  $("confirm-yes").onclick = $("confirm-no").onclick = $("day-keep").onclick = null;
  $("memory-song").removeAttribute("href");
  picker.clear();
  since = null;
  signed.clear();
  noting = null;
  for (const draft of [editorDraft, noteDraft]) draft.done();
  $("note-form").reset();
  $("archive-note").value = "";
  delete keepSheet.dataset.day;
  clearToday();
  promiseBook?.clear();
  planBook?.clear();
  matches?.clear();
  asks?.clear();
  questions?.clear();
  past?.clear();
  widget?.clear();
  notices?.clear();
  backup?.clear();
  calendar.clear();
  records.clear();
  onDeck = null;
  clearFinds();
  drawPlayer();
  lookAt = 0;
  $("look-back").hidden = true;
  memories = [];
  imageObserver?.disconnect();
  gallery.pages?.disconnect();
  gallery.drawn = 0;
  gallery.replaceChildren();
  $("kept-count").textContent = "0";
  countedDays = null;
  atlas.clear();
  editorForm.reset();
  if (pins.picker) {
    choosePin(null);
    pins.picker.setView(center, 10);
  }
  people = {
    me: { id: null, name: "", color: starterColors[1], hair: "tuft", look: null, lookAt: "" },
    them: { id: null, name: "", color: starterColors[0], hair: "none", look: null, lookAt: "" }
  };
  applyPeople();
  $("workspace").hidden = true;
  $("gate").hidden = false;
  liftSplash();
  $("gate-title").textContent = title;
  $("gate-message").textContent = message;
  link?.clear();
  $("login").hidden = !login;
  if (login) link?.show("login", null);
  $("reconnect").hidden = !offline;
  $("gate-intro").hidden = offline;
  view = shell.dataset.view = "gate";
  scene.know({ mine: false, theirs: false, asleep: offline, shy: false });
  scene.go("gate");
}
function showOffline() {
  showGate("Your days are safe. They open again when you’re back online.", { title: "No signal,\nso they’re napping.", login: false, offline: true });
}

async function useSession(session) {
  const check = ++authCheck;
  if (user && user.id !== session?.user?.id) showGate("Checking access…", { login: false });
  if (!session) {
    showGate("Just for the two of you.");
    if (sentCode) link.offer(sentCode);
    introduce();
    return;
  }
  const { data: isMember, error } = await client.rpc("is_gallery_member").then((result) => result, (failure) => ({ error: failure }));
  if (check !== authCheck) return;
  if (error) {
    if (user?.id === session.user.id) return;
    showOffline();
    return;
  }
  // An account without a place here yet can do one thing: type the code. The database shows it nothing else.
  if (!isMember) {
    showGate("You’re signed in. Now the code from your person.");
    link.show("join", session);
    if (sentCode) $("join-code").value = pairCode.show(sentCode);
    return;
  }
  if (user?.id === session.user.id) return;
  user = session.user;
  $("gate").hidden = true;
  $("workspace").hidden = false;
  scene.know({ asleep: !navigator.onLine, shy: false });
  switchView("today");
  liftSplash();
  const named = loadPeople().catch(applyPeople);
  void loadSince();
  promiseBook.start(user.id);
  void planBook.start(user.id);
  void notices.start(user.id);
  matches.start(user.id);
  asks.start(user.id);
  questions.start(user.id);
  void widget.start(user.id);
  setupToday();
  try {
    await loadMemories();
  } catch (error) {
    $("app-message").textContent = error.message;
  }
  await named;
  setTimeout(comfort.watch, 4000);
  if (user?.id === session.user.id && !choosingPassword) void greet();
}
// Once per phone. Anything already open, like a shared link, goes first and the welcome waits for the next visit.
// What the app does, once per phone, before anyone signs in.
// The Android app is only ever downloaded after the intro, from the welcome or the widgets page, so inside it the intro waits for "What is this?".
function introduce(again = false) {
  if (!again && (preference("intro", "") || native.here)) return;
  const demo = !$("demo").hidden, sent = Boolean(sentCode);
  intro.show(demo ? ["Explore the preview"] : sent ? ["Use my code", "Sign in"] : ["I have a code", "Sign in"], (choice) => {
    remember("intro", "yes");
    if (demo) { if (!again) $("demo").click(); return; }
    const joining = choice === "first";
    if ($("join").hidden === joining) $("gate-swap").click();
  });
}
$("gate-intro").onclick = () => introduce(true);
const welcomeKey = () => previewing ? "welcomed-preview" : "welcomed";
let choosingPassword = false;
// Someone who set things up before, in the browser, on another phone or before reinstalling, has a name or kept days in the project.
// A new phone or a new app starts with empty storage, so the account decides, and the welcome never comes back for them.
const settledIn = () => !previewing && Boolean(people.me.name || people.me.lookAt || memories.length);
// Notifications belong to the phone, not to the account, so a phone that skips the welcome is still asked about them, once.
async function greet() {
  if (user && people.me.id && settledIn()) remember(welcomeKey(), "yes");
  if (!user || !people.me.id || document.querySelector("dialog[open]")) return;
  const id = user.id, known = preference(welcomeKey(), "");
  if (known && (!await notices.unasked() || user?.id !== id || document.querySelector("dialog[open]"))) return;
  switchView("today");
  welcome.start(known ? "remind" : "");
}
$("see-welcome").onclick = () => welcome.start();

$("login").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button"), words = button.textContent;
  // The words change in place, where the thumb is, and a problem shows where the eyes are.
  const tell = (said) => { $("gate-message").textContent = said; $("gate-message").scrollIntoView({ block: "nearest", behavior: calmMotion.matches ? "auto" : "smooth" }); };
  button.disabled = true;
  button.textContent = "Signing in…";
  $("gate-message").textContent = "Signing in…";
  let session = null;
  try {
    const { data, error } = await client.auth.signInWithPassword({
      email: form.elements.email.value.trim(), password: form.elements.password.value,
    });
    if (error) throw error;
    form.elements.password.value = "";
    session = data.session;
  } catch (error) {
    tell(!navigator.onLine || error?.name === "AuthRetryableFetchError" ? "No connection. Try again when you’re online."
      : error?.status === 429 ? "Too many tries. Wait a minute, then try again."
      : error?.status >= 500 ? "The server didn’t answer. Try again in a minute."
      : "That didn’t match. Check your email and password.");
  }
  // The password was right. If the days don't load now, that is the connection, not the password.
  if (session) try { await useSession(session); } catch { tell("You’re in, but your days didn’t load. Try again."); }
  button.disabled = false;
  button.textContent = words;
});
// The two of them look away while a password is typed.
$("login").elements.password.addEventListener("focus", () => scene.know({ shy: true }));
$("login").elements.password.addEventListener("blur", () => scene.know({ shy: false }));

$("forgot").onclick = async () => {
  const field = $("login").elements.email, email = field.value.trim();
  if (!email || !field.checkValidity()) {
    $("gate-message").textContent = "Type your email first, then tap Forgot your password again.";
    field.focus();
    return;
  }
  $("forgot").disabled = true;
  $("gate-message").textContent = "Sending…";
  const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname })
    .then((result) => result, (failure) => ({ error: failure }));
  $("forgot").disabled = false;
  if (user) return;
  // The same answer whether or not the address is known.
  $("gate-message").textContent = !navigator.onLine ? "No connection. Try again when you’re online."
    : error?.status === 429 ? "Too many tries. Wait a while, then ask again."
    : error?.status >= 500 || error?.name === "AuthRetryableFetchError" ? "Couldn’t send the email. Try again."
    : "If that’s your email here, a link is on its way. Check spam too.";
};

let leaving = false;
$("logout").onclick = async () => {
  // The sample's own door would take any password. A reload leads back to the real one.
  if (sample) return void location.reload();
  leaving = true;
  try {
    await notices.leave();
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) throw error;
    await useSession(null);
  } catch {
    toast.show("Couldn’t sign out. Try again.");
  } finally { leaving = false; }
};

// The account was deleted. This phone forgets everything it kept for them.
async function forgetMe() {
  leaving = true;
  await client.auth.signOut({ scope: "local" }).then(() => {}, () => {});
  try { for (const key of Object.keys(localStorage)) if (key.startsWith("us-here-")) localStorage.removeItem(key); } catch {}
  remember("intro", "yes");
  await useSession(null);
  $("gate-message").textContent = "Your account is deleted.";
  leaving = false;
}

// The map comes after everything else, or at once when somebody opens it.
let mapLoading = null;
function mapLibrary() {
  if (window.L) return Promise.resolve();
  return mapLoading ??= library("./vendor/leaflet.js").catch((error) => { mapLoading = null; throw error; });
}

function library(src) {
  return new Promise((resolve, reject) => {
    const script = element("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
}
async function restore() {
  if (expiredLink) {
    await useSession(null);
    $("gate-message").textContent = "That link has expired or was already used. Ask for a new one.";
    return;
  }
  if (recovery) {
    const link = recovery;
    recovery = null;
    const { data, error } = await client.auth.setSession({ access_token: link.get("access_token"), refresh_token: link.get("refresh_token") ?? "" });
    if (error || !data.session) {
      await useSession(null);
      $("gate-message").textContent = "That link didn’t work. Ask for a new one.";
      return;
    }
    // On a first sign-in the new password comes before the welcome.
    choosingPassword = true;
    await useSession(data.session);
    if (user) {
      account.renew();
      account.sheet.addEventListener("close", greet, { once: true });
    }
    choosingPassword = false;
    return;
  }
  const { data, error } = await client.auth.getSession();
  if (error || (!data.session && !navigator.onLine)) {
    if (!navigator.onLine || error?.name === "AuthRetryableFetchError") return showOffline();
    showGate("Couldn’t restore your session. Sign in again.");
    return;
  }
  await useSession(data.session);
}
async function start(demo = false) {
  setTimeout(() => mapLibrary().catch(() => {}), 2500);
  if (!demo) {
    if (!settings?.supabaseUrl || settings.supabaseUrl.includes("YOUR-PROJECT") ||
        !settings.supabaseKey || settings.supabaseKey.includes("REPLACE_ME")) {
      showGate("Daily photos, songs and promises, with sample data. Nothing is shared.", { login: false });
      $("demo").hidden = false;
      $("demo").onclick = () => {
        $("demo").disabled = true;
        start(true).catch(() => showGate("Reload to open the preview again.", { login: false }));
      };
      introduce();
      return;
    }
    if (!window.supabase) await library("./vendor/supabase.js");
    client = supabase.createClient(settings.supabaseUrl, settings.supabaseKey, {
      auth: { persistSession: true, detectSessionInUrl: false },
    });
  } else {
    previewing = true;
    $("demo-note").hidden = false;
    $("logout").querySelector("strong").textContent = "Exit preview";
    if (!window.createPreview) await library("./preview.js");
    client = createPreview(coupleDay());
  }
  bucket = client.storage.from("date-photos");
  originals = createFarStore(client, bucket, { on: !previewing && settings?.moreStorageGb > 0 });
  promiseBook = createPromiseBook(client, { people: () => people, remove, changed: () => void refreshToday(), notify: (body) => notices.tell(body) });
  planBook = createPlanBook(client, { people: () => people, remove, changed: () => void refreshToday(), notify: (body) => notices.tell(body), today: coupleDay, pin: pinTool, openAlbum, refreshDates: loadMemories, shrink: (file) => jpegPreview(file, false, 1500) });
  backup = createBackup(client, originals, { limit: (settings?.storageGb || 1) * 1e9, more: previewing ? 0 : (settings?.moreStorageGb || 0) * 1e9, today: coupleDay, memories: fetchMemories, answers: () => questions.all(), person: (id) => (id === user?.id ? people.me.name || "You" : people.them.name || "Them") });
  notices = createNotices(client, { key: settings?.pushKey, preview: previewing, open: openNotice,
    asked: (now) => now === undefined ? preference("notices-asked", "") === "yes" : remember("notices-asked", now ? "yes" : "") });
  widget = createWidget(client, { people: () => people, data: widgetFacts, settings: previewing ? null : settings, go: openNotice });
  // The pages update by themselves on both phones. The Android app around them only changes when it is installed again, so once a day
  // an app older than the one on the site says that a new one is ready.
  if (!previewing && behindApp() && preference("app-update", "") !== coupleDay()) setTimeout(() => {
    if (!user) return;
    remember("app-update", coupleDay());
    toast.show("A new version of the app is ready.", "Get it", () => { location.href = native.download(); });
  }, 6000);
  questions = createQuestions(client, { people: () => people, today: coupleDay, notify: (body) => notices.tell(body), seen: (key) => preference(key, ""), remember, changed: () => { past?.changed(); matches?.check(); } });
  asks = createAsks(client, {
    people: () => people, notify: (body) => notices.tell(body), view: () => view, seen: (key) => preference(key, ""), remember, changed: () => { past?.changed(); matches?.check(); },
    photo: { missing: () => notices.ready && !day.theirs && preference("nudged", "") !== renderedDay, nudge: () => nudge(true) }
  });
  matches = createMatches({ people: () => people, seen: (key) => preference(key, ""), remember, items: sameNow, ready: () => Boolean(user) && $("print").hidden && !postingPhoto });
  past = createPast(client, {
    match: matches.show,
    people: () => people, me: () => user?.id, today: coupleDay, dayOf: coupleDay, memories: () => memories, saved: savedDay, plans: () => planBook.all(), answers: () => questions.all(), block: questions.block, cover: makeCover, song: songLine, asks,
    promise: promiseBook, open: {
      date: openAlbum, plan: (id) => planBook.open(id),
      promise(row) { switchView("promises"); void promiseBook.show(row); },
      async day(day) {
        const kept = savedDay(day);
        if (kept) return openAlbum(kept.id);
        const both = await readDay(day);
        if (both) void openDay(day, both.mine, both.theirs);
      }
    }
  });
  link = createLink(client, {
    peek: () => { location.hash = "peek"; },
    partner: () => people.them, home: location.origin + location.pathname, shy: (shy) => scene.know({ shy }),
    say: (text) => { $("gate-message").textContent = text; }, enter: (session) => useSession(session), kept: () => preference("code", ""), keep: (code) => remember("code", code)
  });
  account = createAccount(client, {
    me: () => user, people: () => people, alone: isAlone, originals, bucket, quiet: () => notices.leave(), gone: forgetMe, sample: previewing,
    copy: () => { switchView("style"); $("backup").click(); }
  });
  welcome = createWelcome({
    alone: isAlone, invite: () => link.invite(), introduced: () => preference("intro", "") === "yes",
    people: () => people, notices, preview: previewing, save: (person) => saveProfile("me", person), colors: (color, pick) => colorChoices(color, pick, "welcome-color"),
    dress: () => openDress(), shoot: () => $("daily-camera").click(), done: (asked) => { remember(welcomeKey(), "yes"); if (asked) remember("notices-asked", "yes"); }
  });
  imageObserver = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const image = entry.target;
      observer.unobserve(image);
      signedUrl(image.dataset.path).then((url) => {
        if (image.isConnected && user) image.src = url;
      }).catch(() => {});
    }
  }, { rootMargin: "120px" });
  client.auth.onAuthStateChange((event, session) => {
    if (event === "SIGNED_IN" && user && user.id !== session?.user?.id) {
      showGate("Switching accounts…", { login: false });
      setTimeout(() => useSession(session), 0);
    }
    if (event === "SIGNED_OUT") {
      authCheck += 1;
      showGate(user && !leaving ? "You were signed out. Sign in again and it’s all still here." : "Just for the two of you.");
    }
  });
  await restore();
}

$("reconnect").onclick = async () => {
  $("reconnect").disabled = true;
  $("gate-message").textContent = "Looking for a signal…";
  try {
    if (client) await restore();
    else await start();
  } catch {
    showOffline();
  } finally {
    $("reconnect").disabled = false;
  }
};
function showConnection() {
  const online = navigator.onLine;
  $("offline-note").hidden = online;
  if (user) scene.know({ asleep: !online });
}
window.addEventListener("offline", showConnection);
window.addEventListener("online", () => {
  showConnection();
  if (!user) {
    if (!$("reconnect").hidden && !$("reconnect").disabled) $("reconnect").click();
    return;
  }
  if (retryPhoto) void postDailyPhoto(retryPhoto.file, retryPhoto);
  void refreshAll();
});

applyHour();
showConnection();
start(Boolean(sample)).catch(() => navigator.onLine ? showGate("Couldn’t connect. Check config.js and reload.", { login: false }) : showOffline());

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  applyHour();
  if (user) void refreshAll();
});

setInterval(() => {
  if (document.visibilityState !== "visible") return;
  applyHour();
  if (user && renderedDay !== coupleDay()) void refreshToday();
}, 60000);

// True when this Android app is older than the one the site offers. The first app, inside Chrome, always is.
function behindApp() {
  if (oldAndroidApp) return true;
  const newest = window.US_HERE?.androidVersion;
  if (!newest || !native.here) return false;
  const parts = (text) => String(text).split(".").map((part) => parseInt(part, 10) || 0), mine = parts(native.version() || "0"), theirs = parts(newest);
  for (let at = 0; at < Math.max(mine.length, theirs.length); at += 1) if ((mine[at] ?? 0) !== (theirs[at] ?? 0)) return (mine[at] ?? 0) < (theirs[at] ?? 0);
  return false;
}
