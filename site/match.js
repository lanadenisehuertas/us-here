"use strict";
// Same brain. When the two of them say, ask for or play the same thing around the same time, the app notices and says so, once.
// Everything here compares on the phone. Nothing about it is stored or sent anywhere.

const matchWords = (() => {
  // Words that carry no meaning by themselves, in the languages the two of them mix.
  const small = new Set(("a an the i im ive id ill me my mine we us our you your youre u ur he she it its they them his her their this that these those is are am was were be been being do does did have has had will would can could should " +
    "to of in on at for with from by as and or so but if then than when while just very really too also some any all more most much lot lots bit there here what which who how because cause gonna wanna got get " +
    "ako ko ikaw ka kita mo siya niya natin tayo namin kami nila sila ang ng mga sa na pa nga naman lang din rin po ba yung ung si ni kasi at pero para may").split(" "));
  // True, and said every day. Sharing one of these alone doesn't make two long sentences alike.
  const soft = new Set(["love", "miss", "want", "like", "good", "now", "today", "tonight", "tomorrow", "always", "day", "night", "time", "thing"]);
  const same = {
    love: "mahal labyu lab iloveyou ily ilysm luv loves loved lovely", miss: "namiss namimiss imy missed missing", want: "gusto wants wanted need needs", like: "likes liked", good: "great nice best happy masaya",
    sleep: "tulog matulog sleeping sleepy antok nap bed", eat: "kain eating food pagkain ate hungry gutom", tired: "pagod exhausted", sea: "beach dagat ocean", home: "bahay house uwi", hug: "hugs yakap cuddle cuddles", kiss: "kisses halik",
    morning: "umaga mornings", night: "gabi evening goodnight", coffee: "kape cafe", film: "movie movies films cinema", trip: "travel traveling travelling vacation roadtrip", rain: "ulan rainy raining", funny: "laugh laughing tawa haha", friend: "friends",
    today: "ngayon", tomorrow: "bukas", yes: "yeah yep yup oo opo", no: "nope hindi not never dont didnt wont cant isnt wala"
  };
  const concept = new Map(Object.entries(same).flatMap(([word, others]) => [word, ...others.split(" ")].map((one) => [one, word])));
  // "Loooove" is love, "cafés" is cafe.
  const plain = (text) => String(text ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/['’`]/g, "").replace(/(\p{L})\1{2,}/gu, "$1").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const root = (word) => concept.get(word) ?? (word.length > 4 && /[^s]s$/.test(word) ? concept.get(word.slice(0, -1)) ?? word.slice(0, -1) : word);
  function read(text) {
    const flat = plain(text), all = flat.split(" ").filter(Boolean).map(root), kept = new Set(all.filter((word) => !small.has(word)));
    return { flat, words: kept.size ? kept : new Set(all), not: all.includes("no") && all.length > 1 };
  }
  return { plain, read, soft };
})();

/* "same", "close" or nothing. It would rather miss one than call two different things alike. */
function sameWords(first, second) {
  const [a, b] = [first, second].map(matchWords.read);
  if (!a.flat || !b.flat) return emojiMatch(first, second);
  if (a.flat.replaceAll(" ", "") === b.flat.replaceAll(" ", "")) return "same";
  if (a.not !== b.not) return "";
  const shared = [...a.words].filter((word) => b.words.has(word)), least = Math.min(a.words.size, b.words.size), most = Math.max(a.words.size, b.words.size);
  if (!shared.length) return "";
  if (shared.length === most) return "same";
  if (shared.every((word) => matchWords.soft.has(word))) return "";
  return shared.length / least >= .6 && shared.length / (most + least - shared.length) >= .34 ? "close" : "";
}
function emojiMatch(first, second) {
  const [a, b] = [first, second].map((text) => new Set(String(text ?? "").match(/\p{Extended_Pictographic}/gu) ?? []));
  return a.size && b.size && [...a].some((sign) => b.has(sign)) ? "same" : "";
}
/* Songs are kept as "Title by Artist". The same song in another version is still the same song. */
function sameSong(first, second) {
  const split = ({ title, link }) => {
    const at = (title ?? "").lastIndexOf(" by "), clean = (text) => matchWords.plain(text.replace(/[([].*?[)\]]/g, " ").replace(/\s-\s.*$/, "").replace(/\b(feat|ft)\b.*$/i, " "));
    return { link, song: clean(at > 0 ? title.slice(0, at) : title ?? ""), by: at > 0 ? clean(title.slice(at + 4)) : "" };
  };
  const [a, b] = [split(first), split(second)];
  if (a.link && a.link === b.link || a.song && a.song === b.song && (!a.by || !b.by || a.by === b.by || a.by.includes(b.by) || b.by.includes(a.by))) return "same";
  return a.by && a.by === b.by ? "close" : "";
}

/* Items are { id, type, mine, at, text, kind, title, link, day }. Each one belongs to one match at most, and the nearest in time wins. */
const matchReach = { answer: 0, song: 7 * 864e5, note: 2 * 864e5, ask: 12 * 36e5 };
function findMatches(items) {
  const found = [];
  for (const type of Object.keys(matchReach)) {
    const list = items.filter((item) => item.type === type).sort((a, b) => a.at - b.at), used = new Set();
    let from = 0;
    for (const [n, item] of list.entries()) {
      while (item.at - list[from].at > matchReach[type] && type !== "answer") from++;
      let best = null;
      for (let k = n - 1; k >= (type === "answer" ? 0 : from); k--) {
        const other = list[k];
        if (other.mine === item.mine || used.has(other)) continue;
        if (type === "answer") { if (other.day !== item.day) { if (other.day < item.day) break; continue; } }
        const how = type === "song" ? sameSong(item, other) : type === "ask" ? item.kind === other.kind ? "same" : "" : sameWords(item.text, other.text);
        if (how === "same" || how && !best) best = { other, how };
        if (how === "same") break;
      }
      if (!best) continue;
      used.add(item).add(best.other);
      const [mine, theirs] = item.mine ? [item, best.other] : [best.other, item];
      found.push({ id: type + ":" + [mine.id, theirs.id].sort().join("+"), type, how: best.how, mine, theirs, at: item.at });
    }
  }
  return found.sort((a, b) => b.at - a.at);
}
const matchLine = ({ type, how, mine }) => {
  const by = (mine.title ?? "").split(" by ").pop();
  return { answer: how === "same" ? "You both gave the same answer." : "You both said nearly the same.", song: how === "same" ? "You both picked this song." : "You both picked " + by + ".",
    note: how === "same" ? "You both wrote the same thing." : "You both wrote nearly the same.", ask: "You both asked for this." }[type];
};

/* The tray. Each of them holds up what they said, and the two cards bump together. */
if (typeof document !== "undefined") window.createMatches = ({ people, items, seen, remember, ready }) => {
  const byId = (id) => document.getElementById(id), sheet = byId("match-sheet"), pair = byId("match-pair"), titles = ["Same brain.", "Jinx.", "Two heads, one thought."];
  let owner = null, queue = [], timer = 0;
  const known = () => { try { return JSON.parse(seen("matches")) ?? []; } catch { return []; } };
  function card(item, side) {
    const person = people()[side], node = element("div", "", "match-card"), said = element("div", "", "match-said");
    node.style.setProperty("--c", person.color);
    if (item.type === "ask") { said.innerHTML = askArt(item.kind, item.body); said.append(element("b", askKinds[item.kind]?.word ?? "")); }
    else said.append(element("b", item.type === "song" ? item.title || "This song" : item.text));
    said.classList.toggle("long", said.textContent.length > 46);
    const holder = element("div", "", "match-holder");
    holder.innerHTML = holderMarkup(person, "happy");
    node.append(holder, said, element("span", side === "me" ? "You" : person.name || "Them"));
    return node;
  }
  function bump() {
    [...pair.children].forEach((node, n) => play(node, [{ transform: "none" }, { transform: "translateX(" + (n ? 14 : -14) + "px) rotate(" + (n ? 3 : -3) + "deg)", offset: .3 }, { transform: "translateX(" + (n ? -7 : 7) + "px) scale(1.03)", offset: .58 }, { transform: "none" }],
      { duration: 460, easing: "ease-in-out", fill: "none" }));
    setTimeout(() => { feel.play("clap"); }, 230);
  }
  function show(match) {
    byId("match-title").textContent = match.how === "same" ? titles[[...match.id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % titles.length] : "Great minds.";
    byId("match-line").textContent = matchLine(match);
    pair.replaceChildren(card(match.theirs, "them"), card(match.mine, "me"));
    trays.open(sheet, null);
    feel.play("reveal");
    [...pair.children].forEach((node, n) => play(node, [{ transform: "translateX(" + (n ? 70 : -70) + "%) rotate(" + (n ? 9 : -9) + "deg)", opacity: 0 }, { transform: "translateX(" + (n ? -8 : 8) + "px)", opacity: 1, offset: .72 }, { transform: "none", opacity: 1 }],
      { duration: 560, delay: 160, easing: easeOut, fill: "backwards" }));
  }
  // It waits its turn: never over something that is open, and never over a photo in the air.
  function next() {
    clearTimeout(timer);
    if (!owner || !queue.length || document.querySelector("dialog[open]") || !ready()) return;
    const match = queue.shift();
    remember("matches", JSON.stringify([...queue.map(({ id }) => id), match.id, ...known()].filter((id, n, all) => all.indexOf(id) === n).slice(0, 60)));
    queue = [];
    show(match);
  }
  const soon = (time) => { clearTimeout(timer); timer = setTimeout(next, time); };
  document.addEventListener("close", () => { if (queue.length) soon(500); }, true);
  byId("match-five").onclick = bump;
  trays.prepare(sheet);
  return {
    // Only fresh ones. Older ones are all in Look back.
    check() {
      if (!owner) return;
      const old = known(), fresh = findMatches(items()).filter(({ id, at }) => Date.now() - at < 2 * 864e5 && !old.includes(id));
      queue = fresh;
      if (fresh.length) soon(900);
    },
    // From Look back.
    show,
    start(id) { owner = id; },
    clear() { owner = null; queue = []; clearTimeout(timer); pair.replaceChildren(); for (const id of ["match-title", "match-line"]) byId(id).textContent = ""; }
  };
};

if (typeof module !== "undefined") module.exports = { sameWords, sameSong, findMatches, matchLine };
