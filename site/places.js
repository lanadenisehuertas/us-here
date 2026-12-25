"use strict";
// Finding a place by its name, for "Where" in both date forms. Only what is typed there goes out, with a rough area of about 10 km so near places come first.
// Typing asks Photon, a free search over OpenStreetMap. Nominatim doesn't allow a search on every letter, so it is only the backup for the search key or a tap.
const placeFinder = (() => {
  const kept = new Map();
  // When Photon doesn't answer, it rests for five minutes, so nobody waits for it on every letter.
  let resting = 0;
  const reach = ([a, b], [c, d]) => Math.hypot(a - c, (b - d) * Math.cos(a * Math.PI / 180)) * 111;
  const join = (...parts) => [...new Set(parts.map((part) => String(part ?? "").trim()).filter(Boolean))].join(", ");
  async function ask(url) {
    const reply = await fetch(url, { credentials: "omit", signal: AbortSignal.timeout?.(8000) });
    if (!reply.ok) throw new Error("Place search " + reply.status);
    return reply.json();
  }
  async function photon(text, near) {
    const { features = [] } = await ask("https://photon.komoot.io/api/?limit=8&lang=en&lat=" + near[0] + "&lon=" + near[1] + "&q=" + encodeURIComponent(text));
    return features.map(({ properties: at, geometry }) => {
      const door = join([at.housenumber, at.street].filter(Boolean).join(" ")), coords = [geometry.coordinates[1], geometry.coordinates[0]], away = reach(near, coords) > 300;
      const name = at.name || door;
      return { name, area: join(at.name ? door : "", at.locality ?? at.district, at.city === name ? at.state : at.city, away ? at.country : ""), city: at.city === name ? "" : at.city ?? "", coords };
    });
  }
  async function nominatim(text) {
    const found = await ask("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=en&q=" + encodeURIComponent(text));
    return found.map((at) => ({ name: at.name || at.display_name.split(",")[0], area: at.display_name.split(", ").slice(1, 4).join(", "), city: "", coords: [Number(at.lat), Number(at.lon)] }));
  }
  return {
    async find(text, spot, pressed = false) {
      const near = spot.map((value) => Math.round(value * 10) / 10), key = text.toLowerCase() + near;
      if (kept.has(key)) return kept.get(key);
      let found;
      try {
        if (Date.now() < resting) throw new Error("Place search resting");
        found = await photon(text, near);
      } catch (problem) {
        if (Date.now() >= resting) resting = Date.now() + 300000;
        if (!pressed) throw problem;
        found = await nominatim(text);
      }
      found = found.filter(({ name, coords }) => name && coords.every(Number.isFinite));
      // Near ones first, and the same shop on both sides of a street once.
      const seen = new Set(), rows = [...found.filter(({ coords }) => reach(near, coords) < 120), ...found.filter(({ coords }) => reach(near, coords) >= 120)]
        .filter(({ name, area }) => !seen.has(name + area) && seen.add(name + area)).slice(0, 5);
      if (kept.size > 60) kept.clear();
      kept.set(key, rows);
      return rows;
    }
  };
})();

// near() is where to look first. pick gets the chosen spot. openLink turns a short map link into a spot, or answers null.
function createPlaceSearch(input, { near, pick, openLink, empty }) {
  const list = element("div", "", "found"), label = input.closest("label");
  let timer = 0, ticket = 0, settled = "";
  list.hidden = true;
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", "Places found");
  label.after(list);
  input.setAttribute("enterkeyhint", "search");
  const hide = () => { ticket += 1; clearTimeout(timer); list.hidden = true; list.replaceChildren(); };
  const tell = (text) => { list.replaceChildren(element("p", text, "found-note")); list.hidden = false; };
  function choose({ name, city, coords }) {
    hide();
    input.value = settled = [name, city].filter(Boolean).join(", ").slice(0, 120);
    feel.play("pick");
    pick(coords);
  }
  async function look(text, { pressed = false, lead = "" } = {}) {
    const mine = ++ticket;
    clearTimeout(timer);
    if (!navigator.onLine) return tell("No connection, so there’s no search. The name alone is fine.");
    const slow = setTimeout(() => { if (mine === ticket && list.hidden) tell("Looking…"); }, 500);
    let rows;
    try {
      rows = await placeFinder.find(text, near(), pressed);
      // A post writes the whole address. The name alone often finds it when that doesn't.
      if (!rows.length && text.includes(",")) rows = await placeFinder.find(text.split(",")[0].trim(), near(), pressed);
    } catch { rows = null; }
    clearTimeout(slow);
    if (mine !== ticket || !input.isConnected || !input.closest("dialog").open) return;
    if (!rows && !pressed) {
      // The quick search is down. The backup is asked once, with a tap or the search key.
      const again = action("", () => { settled = text; void look(text, { pressed: true, lead }); }, "found-row found-again"), words = element("span");
      again.innerHTML = icon("search");
      words.append(element("strong", "Search for “" + text + "”"), element("small", "Or pick it on the map"));
      again.append(words);
      list.replaceChildren(again);
      list.hidden = false;
      return;
    }
    if (!rows) return tell("The search isn’t answering. Keep the name as it is, or pick it on the map.");
    if (!rows.length) return tell("Nothing by that name. Try fewer words, or pick it on the map.");
    list.replaceChildren(...(lead ? [element("p", lead, "found-note")] : []), ...rows.map((row) => {
      const button = action("", () => choose(row), "found-row"), words = element("span");
      button.innerHTML = icon("pin");
      words.append(element("strong", row.name), element("small", row.area));
      button.append(words);
      return button;
    }), element("p", "Search by OpenStreetMap", "found-credit"));
    list.hidden = false;
  }
  async function fromLink(text) {
    const spot = readMapSpot(text);
    if (spot?.coords) return choose({ name: spot.name || "Pinned place", city: "", coords: spot.coords });
    tell("Opening the map link…");
    const mine = ++ticket, found = await openLink(readPlanLink(text).url).catch(() => null);
    if (mine !== ticket) return;
    if (found?.coords) return choose({ name: found.name || "Pinned place", city: "", coords: found.coords });
    if (!found?.name) return tell("Couldn’t open that map link. Type the name instead.");
    input.value = found.name.slice(0, 120);
    void look(found.name, { pressed: true, lead: "Which one is it?" });
  }
  input.addEventListener("input", () => {
    const text = input.value.trim();
    ticket += 1;
    clearTimeout(timer);
    if (!text) { hide(); if (settled) empty?.(); settled = ""; return; }
    if (readPlanLink(text)?.kind === "maps") return void fromLink(text);
    if (text.length < 3 || text === settled) return hide();
    timer = setTimeout(look, 350, text);
  });
  input.addEventListener("keydown", (event) => {
    const text = input.value.trim(), rows = [...list.querySelectorAll("button")], answers = rows.filter((row) => !row.classList.contains("found-again"));
    if (event.key === "ArrowDown" && rows.length) { event.preventDefault(); rows[0].focus(); }
    else if (event.key === "Escape" && !list.hidden) { event.preventDefault(); event.stopPropagation(); hide(); }
    // The search key looks first. With the answer on screen, or the place settled, it goes on to the form.
    else if (event.key === "Enter" && (list.hidden || !answers.length) && text.length > 2 && text !== settled) { event.preventDefault(); settled = text; void look(text, { pressed: true }); }
  });
  list.addEventListener("keydown", (event) => {
    const rows = [...list.querySelectorAll("button")], at = rows.indexOf(document.activeElement);
    if (event.key === "ArrowDown") { event.preventDefault(); rows[Math.min(rows.length - 1, at + 1)].focus(); }
    else if (event.key === "ArrowUp") { event.preventDefault(); (rows[at - 1] ?? input).focus(); }
    else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); hide(); input.focus(); }
  });
  document.addEventListener("pointerdown", (event) => { if (!list.hidden && !list.contains(event.target) && !label.contains(event.target)) hide(); });
  input.closest("dialog").addEventListener("close", hide);
  return { hide, settle() { settled = input.value.trim(); hide(); }, suggest: (text) => look(text, { pressed: true, lead: "Which one is it?" }) };
}
