"use strict";
// The photo map. Every photo with a place stands on it as a print, prints that would overlap make a stack, and the shelf below shows what's in view.
// app.js hands in: memories(), people(), whoSent(id), base(node) for the Leaflet map, shrink(blob, edge), cover(photo) and openDate(id).
function createAtlas({ client, bucket, memories, people, whoSent, today, base, shrink, cover, link, openDate, openDaily, tiles, credit }) {
  const byId = (id) => document.getElementById(id);
  const view = byId("map-view"), sheet = byId("atlas-sheet"), shelf = byId("map-shelf"), strip = byId("places"), years = byId("map-years"), placeSheet = byId("place-sheet");
  // While the story plays or a photo gets its place, the map has the screen to itself.
  const busy = () => document.documentElement.toggleAttribute("data-map-busy", sheet.matches(".telling, .placing"));
  let map = null, layer = null, items = [], loose = [], daily = [], year = "", stacks = new Map(), homes = new Map(), framed = false, request = 0, lit = null, story = null, placer = null, deck = null;
  const say = (day, style = { month: "short", day: "numeric", year: "numeric" }) => dayWords(day, style);
  const range = (list) => {
    const days = list.map((item) => item.day).sort(), [first, last] = [days[0], days.at(-1)];
    return first === last ? say(first) : first.slice(0, 7) === last.slice(0, 7) ? say(first, { month: "short", day: "numeric" }) + " to " + say(last, { day: "numeric" }) + ", " + last.slice(0, 4)
      : first.slice(0, 4) === last.slice(0, 4) ? say(first, { month: "short", day: "numeric" }) + " to " + say(last) : say(first, { month: "short", year: "numeric" }) + " to " + say(last, { month: "short", year: "numeric" });
  };
  const many = (count, one, more = one + "s") => count + " " + (count === 1 ? one : more);

  /* Small copies. A map full of full-size photos would fill a phone's memory, so each one is shrunk once and kept until sign-out. */
  const small = new Map();
  let running = 0;
  const line = [];
  function next() {
    while (running < 4 && line.length) {
      const [path, done] = line.shift();
      running += 1;
      bucket().download(path).then(({ data }) => data && shrink(data, 260)).then((blob) => done(blob ? URL.createObjectURL(blob) : ""), () => done("")).finally(() => { running -= 1; next(); });
    }
  }
  function thumb(path) {
    if (!small.has(path)) small.set(path, new Promise((resolve) => { line.push([path, resolve]); next(); }));
    return small.get(path);
  }
  function picture(item) {
    const image = element("img");
    image.alt = "";
    image.draggable = false;
    image.dataset.photo = item.path;
    nearby.observe(image);
    return image;
  }
  // Only pictures close to the screen are fetched.
  const nearby = new IntersectionObserver((entries) => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      nearby.unobserve(target);
      const path = target.dataset.photo;
      void thumb(path).then((url) => { if (url && small.has(path)) target.src = url; else if (!url) small.delete(path); });
    }
  }, { rootMargin: "160px" });

  /* What goes on the map */
  function gather() {
    const seen = new Set(), found = [], without = [];
    for (const memory of memories()) {
      const pin = memory.latitude == null ? null : [memory.latitude, memory.longitude], photos = (memory.photos ?? []).filter((photo) => !photo.removed_at && photo.preview_path);
      const nowhere = [];
      for (const photo of photos) {
        seen.add(photo.original_path);
        const at = photo.latitude == null ? pin : [photo.latitude, photo.longitude];
        const item = { id: photo.id, path: photo.preview_path, who: whoSent(photo.uploaded_by), day: memory.date, title: memory.title, place: memory.place || "", memory: memory.id, at };
        (at ? found : nowhere).push(item);
      }
      if (nowhere.length) without.push({ kind: "date", id: memory.id, day: memory.date, title: memory.title, photos: nowhere });
    }
    const days = new Map();
    for (const row of daily) {
      if (seen.has(row.photo_path)) continue;
      const item = { id: row.photo_path, path: row.photo_path, who: whoSent(row.user_id), day: row.day, title: say(row.day), place: "", memory: null, at: row.latitude == null ? null : [row.latitude, row.longitude] };
      if (item.at) { found.push(item); continue; }
      if (!days.has(row.day)) days.set(row.day, { kind: "day", id: row.day, day: row.day, title: say(row.day), photos: [] });
      days.get(row.day).photos.push(item);
    }
    items = found.sort((a, b) => b.day.localeCompare(a.day));
    loose = [...without, ...days.values()].sort((a, b) => b.day.localeCompare(a.day));
  }
  async function refresh() {
    const mine = ++request, rows = [];
    const back = new Date(Date.parse(today() + "T00:00:00Z") - 120 * 864e5).toISOString().slice(0, 10);
    const read = async (narrow, table = "daily_photos") => {
      for (let from = 0; ; from += 500) {
        const { data, error } = await narrow(client().from(table).select("day, user_id, photo_path, latitude, longitude").is("removed_at", null)).order("day", { ascending: false }).range(from, from + 499);
        if (error) return;
        rows.push(...data);
        if (data.length < 500) return;
      }
    };
    // Without places.sql the daily photos stay off the map, and dates with a pin still show.
    try { await Promise.all([read((query) => query.not("latitude", "is", null)), read((query) => query.is("latitude", null).gte("day", back)),
      read((query) => query.not("latitude", "is", null), "day_shots"), read((query) => query.is("latitude", null).gte("day", back), "day_shots")]); } catch {}
    if (mine !== request) return;
    daily = rows;
    draw();
  }

  /* Stacks */
  const pane = () => map.getPane("markerPane");
  const shown = () => year ? items.filter((item) => item.day.startsWith(year)) : items;
  const room = () => ({ paddingTopLeft: [44, years.hidden ? 190 : 236], paddingBottomRight: [70, (shelf.hidden ? 60 : shelf.offsetHeight) + 34] });
  function frame(list = shown(), gently) {
    if (!map || !list.length) return;
    const box = L.latLngBounds(list.map((item) => item.at)), options = { ...room(), maxZoom: 15 };
    if (gently && !calmMotion.matches) map.flyToBounds(box, { ...options, duration: .8 });
    else map.fitBounds(box, { ...options, animate: false });
  }
  function group(list, zoom, reach = 66) {
    const groups = [];
    for (const item of list) {
      const spot = map.project(item.at, zoom);
      const near = groups.find((other) => Math.abs(other.spot.x - spot.x) < reach && Math.abs(other.spot.y - spot.y) < reach);
      if (near) near.items.push(item); else groups.push({ spot, items: [item] });
    }
    return groups;
  }
  function stackIcon({ items: list }) {
    const node = element("div", "", "stack" + (list.length > 1 ? " many" : ""));
    node.style.setProperty("--c", people()[list[0].who].color);
    node.style.setProperty("--d", people()[(list[1] ?? list[0]).who].color);
    node.append(element("i", "", "ground"), element("i", "", "stem"));
    if (list.length > 2) node.append(element("i", "", "sheet two"));
    if (list.length > 1) node.append(element("i", "", "sheet one"));
    const print = element("span", "", "print");
    print.append(picture(list[0]));
    node.append(print);
    if (list.length > 1) node.append(element("b", list.length > 999 ? "999+" : String(list.length)));
    return L.divIcon({ className: "stack-spot", html: node, iconSize: [60, 84], iconAnchor: [30, 80] });
  }
  function restack(entering) {
    if (!map || !map.getSize().x || story) return;
    const zoom = map.getZoom(), near = map.getBounds().pad(.6), wanted = new Map();
    for (const one of group(shown(), zoom)) if (one.items.some((item) => near.contains(item.at))) wanted.set(one.items[0].id + ":" + one.items.length + ":" + zoom, one);
    const before = homes;
    homes = new Map();
    for (const [key, marker] of stacks) if (!wanted.has(key)) { marker.remove(); stacks.delete(key); }
    let order = 0;
    for (const [key, one] of wanted) {
      const at = map.unproject(one.spot, zoom);
      for (const item of one.items) homes.set(item.id, at);
      if (stacks.has(key)) continue;
      const names = one.items.length === 1 ? one.items[0].title + ", " + say(one.items[0].day) : many(one.items.length, "photo") + (placeName(one.items) ? ", " + placeName(one.items) : "");
      const marker = L.marker(at, { icon: stackIcon(one), title: names, riseOnHover: true }).addTo(layer);
      marker.items = one.items;
      marker.on("click", () => openStack(marker.items));
      const node = marker.getElement(), stack = node.firstElementChild;
      node.setAttribute("aria-label", names);
      node.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openStack(marker.items); } });
      stacks.set(key, marker);
      // A stack that splits lets its prints jump out from where it stood. New ones drop in from above.
      const home = before.get(one.items[0].id);
      if (calmMotion.matches) continue;
      if (home) {
        const from = map.latLngToLayerPoint(home).subtract(map.latLngToLayerPoint(at));
        if (Math.abs(from.x) + Math.abs(from.y) > 3) stack.animate([{ translate: from.x + "px " + from.y + "px" }, { translate: from.x * .3 + "px " + (from.y * .3 - 22) + "px", offset: .55 }, { translate: "0 0" }], { duration: 380, easing: easeOut });
      } else if (entering) stack.animate([{ translate: "0 -130px", opacity: 0 }, { translate: "0 0", opacity: 1 }], { duration: 320, delay: Math.min(order++, 8) * 28, easing: easeOut, fill: "backwards" });
    }
    stand();
    if (lit) light(lit);
  }
  // Prints further down the sheet stand closer, so they are larger. Moving the map makes them all lean and settle.
  let lean = 0, push = 0, leaning = 0, center = null;
  function stand() {
    const tall = map.getSize().y || 1;
    for (const marker of stacks.values()) {
      const node = marker.getElement(), y = map.latLngToContainerPoint(marker.getLatLng()).y / tall;
      if (!node) continue;
      node.firstElementChild.style.setProperty("--near", (.86 + Math.max(0, Math.min(1, y)) * .3).toFixed(3));
    }
  }
  function sway() {
    push += (0 - lean) * .16;
    push *= .74;
    lean += push;
    if (Math.abs(lean) < .05 && Math.abs(push) < .05) { lean = push = leaning = 0; }
    sheet.style.setProperty("--lean", lean.toFixed(2) + "deg");
    sheet.style.setProperty("--drift", (lean * -2.4).toFixed(1) + "px");
    if (leaning) leaning = requestAnimationFrame(sway);
  }
  function moved() {
    const now = map.latLngToLayerPoint(map.getCenter());
    if (center && !calmMotion.matches && !story) {
      push += Math.max(-3.2, Math.min(3.2, (now.x - center.x) * .16));
      if (!leaning) leaning = requestAnimationFrame(sway);
    }
    center = now;
    stand();
  }

  function placeName(list) {
    const counts = new Map();
    for (const { place } of list) if (place) counts.set(place, (counts.get(place) ?? 0) + 1);
    const [best] = [...counts].sort((a, b) => b[1] - a[1]);
    // A name only stands for the whole stack when most of it carries that name.
    return best && best[1] * 2 > list.length ? best[0] : "";
  }

  /* The shelf: whatever is standing in view, newest first */
  let shelfTimer = 0;
  function stock() {
    if (!map || story || placer) return;
    const inside = map.getBounds(), here = shown().filter((item) => inside.contains(item.at));
    const key = here.map((item) => item.id).join();
    byId("shelf-title").textContent = here.length ? many(here.length, "photo") + " here" : "None right here";
    shelf.toggleAttribute("data-none", !here.length);
    byId("map-play").hidden = stops().length < 2;
    if (strip.dataset.key === key) return;
    strip.dataset.key = key;
    strip.scrollLeft = 0;
    inPages(strip, here, (item, index) => {
      const button = action("", () => { feel.play("flip"); openStack(near(item), item); }, "shelf-print");
      button.style.setProperty("--c", people()[item.who].color);
      button.dataset.id = item.id;
      button.setAttribute("aria-label", item.title + ", " + say(item.day) + ", photo by " + (item.who === "me" ? "you" : people().them.name || "them"));
      button.append(picture(item), element("span", say(item.day, { month: "short", day: "numeric" })));
      if (index < 6) swing(button, index);
      return button;
    }, { size: 30, root: strip });
    lit = null;
  }
  // A print on a string: it is hung up and swings itself out.
  function swing(print, index = 0) {
    const way = index % 2 ? 1 : -1;
    play(print, [{ transform: "rotate(" + way * 11 + "deg)", opacity: 0 }, { transform: "rotate(" + way * -5 + "deg)", opacity: 1, offset: .4 }, { transform: "rotate(" + way * 2 + "deg)", offset: .72 }, { transform: "none", opacity: 1 }], { duration: 760, delay: index * 45, easing: "ease-in-out", fill: "backwards" });
  }
  const near = (item) => [...stacks.values()].find((marker) => marker.items.some((other) => other.id === item.id))?.items ?? [item];
  // Sliding along the shelf points out each photo on the map.
  function light(id) {
    lit = id;
    for (const marker of stacks.values()) marker.getElement()?.classList.toggle("lit", marker.items.some((item) => item.id === id));
  }
  strip.addEventListener("scroll", () => {
    clearTimeout(shelfTimer);
    shelfTimer = setTimeout(() => {
      if (!strip.scrollLeft) return light(null);
      const middle = strip.getBoundingClientRect().left + 60, first = [...strip.querySelectorAll("[data-id]")].find((node) => node.getBoundingClientRect().right > middle);
      if (first && first.dataset.id !== lit) { light(first.dataset.id); feel.play("tap"); }
    }, 90);
  }, { passive: true });

  /* One stack, opened: a deck to flick through, with everything in it below */
  function openStack(list, first = list[0]) {
    deck = { list, at: Math.max(0, list.findIndex((item) => item.id === first.id)) };
    byId("place-title").textContent = placeName(list) || (list.length === 1 ? first.title : many(list.length, "photo") + " here");
    byId("place-dates").textContent = (placeName(list) ? many(list.length, "photo") + ", " : "") + range(list);
    const spread = map && L.latLngBounds(list.map((item) => item.at));
    byId("place-closer").hidden = !map || list.length < 2 || map.getZoom() >= 18 || spread.getNorthEast().distanceTo(spread.getSouthWest()) < 12;
    byId("place-closer").onclick = () => { trays.close(placeSheet); feel.play("fly"); frame(list, true); };
    const grid = byId("place-grid");
    grid.hidden = list.length < 4;
    inPages(grid, list.length < 4 ? [] : list, (item, index) => {
      const button = action("", () => { deck.at = index; feel.play("flip"); deal(); placeSheet.querySelector(".tray-body").scrollTo({ top: 0, behavior: calmMotion.matches ? "auto" : "smooth" }); });
      button.setAttribute("aria-label", "Show " + item.title + ", " + say(item.day));
      button.append(picture(item));
      return button;
    }, { size: 60, root: placeSheet.querySelector(".tray-body") });
    feel.play("pop");
    trays.open(placeSheet, people()[first.who], "happy");
    deal(true);
  }
  function deal(entering) {
    const { list, at } = deck, box = byId("place-deck"), current = list[at];
    const cards = [2, 1, 0].filter((depth) => depth < list.length).map((depth) => {
      const item = list[(at + depth) % list.length], card = element("div", "", "deck-card");
      card.style.setProperty("--c", people()[item.who].color);
      card.style.setProperty("--depth", depth);
      card.append(cover({ preview_path: item.path }));
      return card;
    });
    box.replaceChildren(...cards);
    const top = cards.at(-1), turned = [-7, 6, -2];
    cards.forEach((card, index) => {
      const depth = cards.length - 1 - index;
      card.style.rotate = turned[(at + depth) % 3] + "deg";
      if (entering) play(card, [{ translate: "0 90px", rotate: "0deg", opacity: 0 }, { translate: "0 0", rotate: card.style.rotate, opacity: 1 }], { duration: 420, delay: index * 60, easing: easeOut, fill: "backwards" });
    });
    byId("deck-title").textContent = current.title;
    byId("deck-meta").textContent = (current.who === "me" ? "You" : people().them.name || "Them") + (current.title === say(current.day) ? "" : ", " + say(current.day)) + (list.length > 1 ? " · " + (at + 1) + " of " + list.length : "");
    byId("deck-back").hidden = byId("deck-next").hidden = list.length < 2;
    byId("deck-open").textContent = current.memory && !memories().find((memory) => memory.id === current.memory)?.pair_day ? "Open this date" : "Open this day";
    byId("deck-open").onclick = () => { trays.swap(placeSheet); if (current.memory) openDate(current.memory); else openDaily(current.day); };
    byId("deck-move").onclick = () => { trays.close(placeSheet); startPlacer([current.memory ? { kind: memories().find((memory) => memory.id === current.memory)?.pair_day ? "photo" : "date", id: current.memory, photo: current.id, day: current.day, title: current.title, photos: [current] } : { kind: "day", id: current.day, day: current.day, title: current.title, photos: [current] }], current.at); };
    grip(top);
  }
  function flick(way) {
    const { list } = deck, card = byId("place-deck").lastElementChild;
    if (list.length < 2 || deck.busy) return;
    feel.play("flip");
    const settle = () => { if (!deck) return; deck.at = (deck.at + way + list.length) % list.length; deck.busy = false; deal(); };
    if (calmMotion.matches) return settle();
    deck.busy = true;
    const from = getComputedStyle(card).translate;
    play(card, [{ translate: from === "none" ? "0 0" : from, rotate: card.style.rotate }, { translate: -way * 380 + "px 20px", rotate: -way * 16 + "deg" }], { duration: 200, easing: "ease-in" }).onfinish = settle;
  }
  // Full screen, and still the same stack: what you swipe to there is on top here when you come back.
  function look(image) {
    const { list } = deck;
    lightbox.open(deck.at, (n) => list[n] && { image: n === deck?.at && image?.isConnected ? image : null, url: () => link(list[n].path), name: list[n].title, place: list.length > 1 ? n + 1 + " of " + list.length : "" },
      (n) => { if (deck) { deck.at = n; deal(); } });
  }
  function grip(card) {
    let start = null, dx = 0;
    card.addEventListener("pointerdown", (event) => { start = event.clientX; dx = 0; card.setPointerCapture(event.pointerId); });
    card.addEventListener("pointermove", (event) => {
      if (start === null) return;
      dx = event.clientX - start;
      card.style.translate = dx + "px " + Math.abs(dx) * .06 + "px";
    });
    const release = () => {
      if (start === null) return;
      start = null;
      if (Math.abs(dx) > 64) return flick(dx < 0 ? 1 : -1);
      const from = card.style.translate;
      card.style.translate = "";
      if (from) play(card, [{ translate: from }, { translate: "0 0" }], { duration: 260, easing: easeOut, fill: "none" });
      if (Math.abs(dx) < 6) look(card.querySelector("img"));
    };
    card.addEventListener("pointerup", release);
    card.addEventListener("pointercancel", () => { dx = 20; release(); });
  }
  byId("deck-back").onclick = () => flick(-1);
  byId("deck-next").onclick = () => flick(1);

  /* Our story: a short film of everywhere, first to latest. journey.js draws it, and the same frames can be saved as a video. */
  const metres = (a, b) => L.latLng(a.at).distanceTo(b.at), still = () => calmMotion.matches;
  function stops() {
    const list = [];
    for (const item of [...shown()].reverse()) {
      const last = list.at(-1);
      if (last && metres(last, item) < 400) last.items.push(item); else list.push({ at: item.at, items: [item] });
    }
    return list;
  }
  // Ten stops at most. Every place gets in before any place gets in twice, and the visit with the most photos goes first.
  function chapters(all) {
    if (all.length <= 10) return all;
    const kinds = [];
    for (const stop of all) { const same = kinds.find(([first]) => metres(first, stop) < 400); if (same) same.push(stop); else kinds.push([stop]); }
    for (const kind of kinds) kind.sort((a, b) => b.items.length - a.items.length);
    const picked = new Set();
    for (let round = 0; picked.size < 10; round += 1) for (const kind of kinds) if (kind[round] && picked.size < 10) picked.add(kind[round]);
    // Two in a row at one place are one stop.
    return all.filter((stop) => picked.has(stop)).reduce((list, stop) => {
      const last = list.at(-1);
      if (last && metres(last, stop) < 400) list[list.length - 1] = { at: last.at, items: [...last.items, ...stop.items] }; else list.push(stop);
      return list;
    }, []);
  }
  // A daily photo has no place name of its own. The nearest one that does lends it, if it is just around the corner.
  function named(some) {
    if (placeName(some)) return placeName(some);
    if (some.length === 1 && some[0].memory) return some[0].title;
    const [closest] = items.filter((item) => item.place).map((item) => [L.latLng(item.at).distanceTo(some[0].at), item.place]).sort((a, b) => a[0] - b[0]);
    return closest?.[0] < 12000 ? closest[1] : "";
  }
  const spread = (list) => list.length <= 3 ? list : [list[0], list[Math.floor(list.length / 2)], list.at(-1)];
  function script() {
    const all = stops(), route = chapters(all), places = all.filter((stop, n) => !all.slice(0, n).some((other) => metres(other, stop) < 400)).length, list = all.flatMap((stop) => stop.items);
    const far = all.reduce((sum, stop, n) => sum + (n ? metres(all[n - 1], stop) : 0), 0), km = far / 1000;
    return {
      stops: route.map(({ at, items: some }) => ({ at, name: named(some) || range(some), when: named(some) ? range(some) : many(some.length, "photo"), who: some.at(-1).who, photos: spread(some).map((item) => item.path) })),
      title: { lines: year ? ["Our year", year] : ["Everywhere", "we’ve been"], when: year ? many(list.length, "photo") : range(list) },
      totals: { big: many(places, "place") + ", " + many(list.length, "photo"), small: (km >= 1 ? Math.round(km).toLocaleString("en-US") + " km" : Math.round(far) + " m") + " from first to latest" },
      people: people(), look: mapLook(), tiles, credit,
      load: async (path) => { const { data } = await bucket().download(path); if (!data) throw new Error("photo"); return data; }
    };
  }
  const canvas = byId("story-film"), clip = byId("story-video"), storyCard = byId("story-card"), saveVideo = byId("story-save");
  function plate(title, text, ...buttons) {
    const card = element("div", "", "story-end"), row = element("div", "", "actions");
    if (title) card.append(element("strong", title));
    if (text) card.append(element("span", text));
    row.append(...buttons);
    if (buttons.length) card.append(row);
    storyCard.replaceChildren(card);
    return card;
  }
  async function tell(filming = false) {
    const plan = script();
    if (plan.stops.length < 2) return;
    // Sound has to be asked for right on the tap, before anything else is waited for.
    const sound = filming ? feel.film() : null, film = journey.create(plan), mine = story = { film, plan, filming, at: 0, cue: 0, held: false, slow: 0 }, alive = () => story === mine;
    sheet.classList.add("telling");
    busy();
    sheet.classList.toggle("filming", filming);
    byId("story").hidden = false;
    canvas.hidden = true;
    saveVideo.hidden = filming || !savable();
    const steps = byId("story-steps");
    steps.replaceChildren(...(filming ? [element("i")] : film.scenes.map(() => element("i"))));
    const words = plate("", filming ? "Getting every photo ready…" : "Getting your photos…");
    const box = byId("story").getBoundingClientRect(), tall = filming ? 390 * 16 / 9 : 390 * box.height / box.width, sharp = Math.min(devicePixelRatio || 1, 2.5);
    canvas.width = filming ? 1080 : Math.round(box.width * sharp);
    canvas.height = filming ? 1920 : Math.round(box.height * sharp);
    const context = canvas.getContext("2d", { alpha: false }), warmed = filming ? journey.warm() : null;
    try { mine.awake = await navigator.wakeLock?.request("screen"); } catch {}
    const late = (time) => new Promise((resolve) => setTimeout(resolve, time));
    await Promise.race([film.ready(tall, (part) => { if (alive() && canvas.hidden) steps.firstChild.style.setProperty("--part", part); }, filming ? Infinity : 6), late(filming ? 40000 : 9000)]);
    if (!alive()) return void mine.awake?.release?.();
    steps.firstChild.style.removeProperty("--part");
    canvas.hidden = false;
    storyCard.replaceChildren();
    if (!filming) mine.making = develop(mine);
    const show = () => film.draw(context, canvas.width, canvas.height, mine.at);
    const mark = () => {
      if (filming) return steps.firstChild.style.setProperty("--part", mine.at / film.length);
      const here = film.scenes.findLastIndex((scene) => mine.at >= scene.arrive - .3);
      [...steps.children].forEach((step, n) => { step.className = n <= Math.max(0, here) ? "on" : ""; });
    };
    mine.go = (time) => { mine.at = Math.max(0, Math.min(film.length, time)); mine.cue = film.cues.findIndex(([at]) => at >= mine.at); if (mine.cue < 0) mine.cue = film.cues.length; };
    if (still() && !filming) {
      // Without motion it is a set of pictures, one for each stop, and one with all of them.
      const pictures = [...film.scenes.map((scene) => scene.leave - .01), film.length];
      const turn = (n) => {
        if (!alive()) return;
        clearTimeout(mine.timer);
        mine.at = pictures[Math.max(0, n)];
        mine.turn = (by) => turn(Math.max(0, n + by));
        show();
        mark();
        if (n >= pictures.length - 1) return over();
        mine.timer = setTimeout(turn, 3200, n + 1);
      };
      return turn(0);
    }
    if (filming) {
      const stream = await sound;
      await warmed;
      if (!alive()) return;
      // A phone that can't draw this size in time gets a smaller picture instead of a stuttering one.
      const began = performance.now();
      for (let n = 0; n < 5; n += 1) { film.draw(context, canvas.width, canvas.height, film.scenes[1].cards[0] + n * .1); context.getImageData(0, 0, 1, 1); }
      if ((performance.now() - began) / 5 > 24) { canvas.width = 720; canvas.height = 1280; }
      show();
      try { mine.recorder = journey.record(canvas, stream); } catch { feel.cut(); return void plate("This phone couldn’t film it.", "You can still record the screen while the story plays.", action("Close", () => stop(), "primary")); }
      words.replaceChildren();
      plate("", "Making your video. Keep this open.");
    }
    const end = filming ? film.length : film.length - .9;
    let before = 0;
    const frame = (stamp) => {
      if (!alive() || mine.saving) return;
      const passed = before ? Math.min(.25, (stamp - before) / 1000) : 0;
      before = stamp;
      // Photos that are still on their way get a few seconds.
      const waiting = !film.settled(mine.at) && mine.slow < 5;
      if (waiting) mine.slow += passed; else if (!mine.held && !document.hidden && (!filming || mine.recorder.rolling)) mine.at = Math.min(film.length, mine.at + passed);
      for (; (!filming || mine.recorder.rolling) && mine.cue < film.cues.length && film.cues[mine.cue][0] <= mine.at; mine.cue += 1) feel.cue(film.cues[mine.cue][1], film.cues[mine.cue][2]);
      show();
      mark();
      // A phone with time to spare makes one picture of the video in between.
      if (passed < .024) mine.reel?.feed();
      if (mine.at < end) return void requestAnimationFrame(frame);
      if (filming) void wrap(mine); else over();
    };
    requestAnimationFrame(frame);
  }
  /* The video is made quietly while the story plays, so it is usually there before anyone asks for it. */
  const upright = 390 * 16 / 9, nameOf = ({ stops, title, totals, people, dark }) => JSON.stringify([stops, title, totals, people, dark]);
  let kept = null;
  const savable = () => reel.has() || Boolean(journey.kind());
  async function develop(mine) {
    const { film, plan } = mine;
    if (kept?.name === nameOf(plan)) return void (mine.blob = kept.blob);
    // A photo that never arrives doesn't hold the video up for longer than this.
    const wait = Promise.race([film.all(upright), new Promise((resolve) => setTimeout(resolve, 40000))]);
    const made = await reel.make({ length: film.length, draw: film.draw, track: () => feel.track(film.cues, film.length), wait, modest: comfort.calm() }).catch(() => null);
    if (story !== mine) return made?.stop();
    mine.reel = made;
  }
  // The rest of it at full speed.
  async function rush(mine, progress) {
    await mine.making;
    if (mine.blob || !mine.reel) return mine.blob;
    const blob = await mine.reel.rush(progress);
    if (story === mine) { mine.blob = blob; kept = { name: nameOf(mine.plan), blob }; }
    return blob;
  }
  async function save() {
    const mine = story;
    if (!mine || mine.saving) return;
    const slowly = () => { stop(true); void tell(true); };
    if (!reel.has() || mine.failed) return slowly();
    mine.saving = true;
    clearTimeout(mine.timer);
    saveVideo.hidden = true;
    if (mine.blob) return deliver(mine, mine.blob, true);
    const bar = element("i");
    byId("story-steps").replaceChildren(bar);
    plate("", "Making your video…");
    try {
      const blob = await rush(mine, (part) => bar.style.setProperty("--part", part));
      if (story !== mine) return;
      if (blob) deliver(mine, blob); else slowly();
    } catch { if (story === mine) slowly(); }
  }
  function over() {
    const mine = story;
    story.over = true;
    // Nothing else moves now, so the rest is quick.
    void rush(mine).catch(() => { mine.failed = true; });
    saveVideo.hidden = true;
    const again = action("Again", () => { stop(true); void tell(); });
    plate("", "", ...(savable() ? [action("Save video", save, "primary"), again] : [again]), action("Done", () => stop(), savable() ? "" : "primary")).classList.add("bare");
  }
  async function wrap(mine) {
    mine.recorder.stop();
    let blob;
    try { blob = await mine.recorder.done; } catch { if (story === mine) plate("The video didn’t come out.", "Try once more. Nothing was lost.", action("Try again", () => { stop(true); void tell(true); }, "primary"), action("Done", () => stop())); feel.cut(); return; }
    feel.cut();
    if (story === mine) deliver(mine, blob);
  }
  // "fresh": the tap that asked for it was just now, so the phone may open its own sheet or save at once.
  function deliver(mine, blob, fresh = false) {
    void mine.awake?.release?.();
    const file = new File([blob], "our-map-" + today() + (blob.type.includes("mp4") ? ".mp4" : ".webm"), { type: blob.type }), onApple = /iPhone|iPad/.test(navigator.userAgent), shares = Boolean(navigator.canShare?.({ files: [file] }));
    mine.url = URL.createObjectURL(blob);
    clip.src = mine.url;
    clip.hidden = false;
    canvas.hidden = true;
    byId("story-steps").replaceChildren();
    const note = element("p", "", "feedback");
    note.setAttribute("role", "status");
    const send = async () => { try { await navigator.share({ files: [file] }); } catch (problem) { if (problem?.name !== "AbortError") note.textContent = "Couldn’t open sharing. Try again."; } };
    const keep = async () => {
      if (native.here) {
        note.textContent = "Saving…";
        const saved = await native.save(file);
        note.textContent = saved ? "Saved to your gallery." : "Couldn’t save it. Try again.";
        if (saved) feel.play("success");
        return;
      }
      const anchor = document.createElement("a");
      anchor.href = mine.url;
      anchor.download = file.name;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      note.textContent = "Saved to your downloads.";
      feel.play("success");
    };
    const buttons = onApple && shares ? [action("Save or send", send, "primary")] : [action("Save video", keep, "primary"), ...(shares ? [action("Send it", send)] : [])];
    plate("Your video is ready.", Math.round(mine.film.length) + " seconds, " + Math.max(1, Math.round(blob.size / 1e6)) + " MB" + (onApple && shares ? ". “Save Video” puts it in your photos." : ""), ...buttons, action("Done", () => stop())).append(note);
    if (!fresh) feel.play("success"); else if (onApple && shares) void send(); else void keep();
    if (!still()) void clip.play().catch(() => {});
  }
  function stop(quietly) {
    if (!story) return;
    const { film, timer, recorder, url, awake, filming } = story;
    story.reel?.stop();
    story = null;
    clearTimeout(timer);
    recorder?.stop();
    if (filming) feel.cut();
    void awake?.release?.();
    clip.pause();
    clip.removeAttribute("src");
    clip.load();
    clip.hidden = canvas.hidden = true;
    if (url) URL.revokeObjectURL(url);
    film.free();
    canvas.width = canvas.height = 1;
    byId("story").hidden = true;
    storyCard.replaceChildren();
    sheet.classList.remove("telling", "filming");
    busy();
    if (quietly) return;
    restack();
    stock();
  }
  byId("map-play").onclick = () => { feel.play("pop"); void tell(); };
  saveVideo.onclick = save;
  byId("story-close").onclick = () => stop();
  document.addEventListener("visibilitychange", () => story?.recorder?.hold(document.hidden));
  // Like any other story: a tap goes on, a tap on the left goes back, and holding it waits.
  let pressed = 0;
  byId("story").addEventListener("pointerdown", (event) => {
    if (!story || story.filming || event.target.closest("button,.story-end")) return;
    const mine = story;
    pressed = event.timeStamp;
    mine.hold = setTimeout(() => { mine.held = true; }, 200);
  });
  for (const kind of ["pointerup", "pointercancel"]) byId("story").addEventListener(kind, (event) => {
    if (!story || !pressed) return;
    const quick = event.timeStamp - pressed < 200, back = event.clientX < sheet.getBoundingClientRect().left + sheet.clientWidth * .33;
    pressed = 0;
    clearTimeout(story.hold);
    story.held = false;
    if (kind === "pointercancel" || !quick || story.over || canvas.hidden) return;
    if (story.turn) return story.turn(back ? -1 : 1);
    const { scenes } = story.film, here = scenes.findLastIndex((scene) => story.at >= scene.arrive - .05);
    const target = back ? scenes[Math.max(0, story.at - (scenes[here]?.arrive ?? 0) > 1.4 ? here : here - 1)]?.arrive ?? 0 : here + 1 < scenes.length ? scenes[here + 1].arrive : scenes.at(-1).leave;
    story.go(target - .02);
  });

  /* Putting photos on the map: the print hangs in the middle, the map moves under it */
  function startPlacer(list, from) {
    if (!map || !list.length) return;
    placer = { list, at: 0, single: Boolean(from) };
    sheet.classList.add("placing");
    busy();
    byId("placer").hidden = false;
    pane().style.opacity = .35;
    if (from) map.setView(from, Math.max(map.getZoom(), 15), { animate: false });
    else if (map.getZoom() < 11) map.setView(items[0]?.at ?? map.getCenter(), 12, { animate: false });
    hang();
  }
  function hang() {
    const one = placer.list[placer.at], box = byId("placer-print");
    if (!one) return endPlacer(true);
    const prints = one.photos.slice(0, 2).map((item, index) => {
      const print = element("span", "", "print");
      print.style.setProperty("--c", people()[item.who].color);
      print.style.rotate = (one.photos.length > 1 ? (index ? 6 : -7) : -2) + "deg";
      print.append(picture(item));
      return print;
    });
    box.replaceChildren(...prints);
    play(box, [{ translate: "0 -200px" }, { translate: "0 0" }], { duration: 420, easing: easeOut, fill: "none" });
    byId("placer-title").textContent = one.title;
    byId("placer-count").textContent = placer.single ? "Move the map to its spot." : (placer.at ? "" : "Move the map, then drop it. ") + many(placer.list.length - placer.at, "to go", "to go");
    byId("placer-skip").hidden = placer.single;
    byId("placer-off").hidden = !placer.single;
  }
  function endPlacer(finished) {
    if (!placer) return;
    const { single } = placer;
    placer = null;
    sheet.classList.remove("placing");
    busy();
    byId("placer").hidden = true;
    byId("placer-print").replaceChildren();
    if (map) pane().style.opacity = "";
    if (finished && !single) toast.show("All placed.");
    delete strip.dataset.key;
    draw();
  }
  async function store(one, at) {
    const [latitude, longitude] = at ?? [null, null];
    const call = one.kind === "date" ? client().from("memories").update({ latitude, longitude }).eq("id", one.id)
      : one.kind === "photo" ? client().rpc("place_photo", { p_id: one.photo, p_latitude: latitude, p_longitude: longitude })
      : client().rpc("place_day", { p_day: one.id, p_latitude: latitude, p_longitude: longitude });
    const { error } = await call.then((result) => result, (failure) => ({ error: failure }));
    if (error) return false;
    // Show it here at once. The other phone hears about dates by itself.
    if (one.kind === "date") Object.assign(memories().find((memory) => memory.id === one.id) ?? {}, { latitude, longitude });
    if (one.kind === "photo") for (const memory of memories()) for (const photo of memory.photos ?? []) if (photo.id === one.photo) Object.assign(photo, { latitude, longitude });
    if (one.kind === "day") for (const row of daily) if (row.day === one.id) Object.assign(row, { latitude, longitude });
    return true;
  }
  async function land(at) {
    if (!placer || placer.busy) return;
    const mine = placer, one = placer.list[placer.at];
    mine.busy = true;
    byId("placer-drop").disabled = byId("placer-off").disabled = true;
    const good = await store(one, at);
    byId("placer-drop").disabled = byId("placer-off").disabled = false;
    if (placer !== mine) return;
    mine.busy = false;
    if (!good) { feel.play("error"); return void (byId("placer-count").textContent = "Didn’t save. Try again."); }
    if (at) {
      feel.play("thud");
      play(byId("placer-print"), [{ translate: "0 0" }, { translate: "0 26px", scale: ".9" }], { duration: 150, easing: "ease-in", fill: "none" });
    } else feel.play("pop");
    placer.at += 1;
    gather();
    homes = new Map();
    restack();
    if (placer.single) { endPlacer(true); return toast.show(at ? "Moved." : "Off the map.", ""); }
    hang();
  }
  // Everything but adding photos is behind one button, in words.
  const menu = byId("map-menu"), more = byId("map-more");
  const unfold = (open) => { menu.hidden = !open; more.setAttribute("aria-expanded", String(open)); };
  more.onclick = () => { feel.play("tap"); unfold(menu.hidden); };
  document.addEventListener("pointerdown", (event) => { if (!menu.hidden && !event.target.closest(".map-tools")) unfold(false); }, true);
  view.addEventListener("keydown", (event) => { if (event.key === "Escape" && !menu.hidden) { unfold(false); more.focus(); } });
  menu.addEventListener("click", (event) => { if (event.target.closest("button") && !event.target.closest(".zoom")) unfold(false); });
  byId("map-place").onclick = () => { feel.play("pop"); startPlacer([...loose]); };
  byId("placer-close").onclick = () => endPlacer();
  byId("placer-skip").onclick = () => { feel.play("tap"); placer.at += 1; hang(); };
  byId("placer-off").onclick = () => void land(null);
  byId("placer-drop").onclick = () => {
    const box = byId("map").getBoundingClientRect(), pin = byId("placer-pin").getBoundingClientRect();
    const { lat, lng } = map.containerPointToLatLng([pin.left + pin.width / 2 - box.left, pin.bottom - box.top]).wrap();
    void land([lat, lng]);
  };
  byId("placer-here").onclick = async (event) => {
    const button = event.currentTarget, working = placer, words = byId("placer-count"), before = words.textContent;
    button.disabled = true;
    words.textContent = "Finding you…";
    const found = await hereNow();
    button.disabled = false;
    if (placer !== working || words.textContent !== "Finding you…") return;
    if (found.at) map.setView(found.at, found.rough ? 14 : 18);
    words.textContent = found.at && !found.rough ? before : locationHelp(found.problem ?? "rough");
  };

  function drawYears() {
    const all = [...new Set(items.map((item) => item.day.slice(0, 4)))].sort().reverse();
    if (year && !all.includes(year)) year = "";
    years.hidden = all.length < 2;
    years.replaceChildren(...["", ...all].map((value) => {
      const button = action(value || "All", () => {
        if (year === value) return;
        year = value;
        feel.play("pop");
        homes = new Map();
        drawYears();
        frame(shown(), true);
        restack(true);
        stock();
      });
      button.setAttribute("aria-pressed", String(value === year));
      return button;
    }));
  }
  function draw() {
    if (view.hidden) return void unfold(false);
    gather();
    const places = map ? group([...items], 12, 40).length : 0;
    byId("map-summary").textContent = items.length ? many(items.length, "photo") + (places ? " in " + many(places, "place") : "") : "";
    byId("map-place").hidden = !loose.length || !map;
    byId("map-place-words").textContent = "Place " + many(loose.length, "photo");
    byId("map-place-count").textContent = loose.length > 99 ? "99+" : loose.length;
    byId("map-place-count").hidden = byId("map-place").hidden;
    byId("map-empty").hidden = items.length > 0 || Boolean(placer);
    byId("map-empty-place").hidden = !loose.length;
    shelf.hidden = byId("map-grid").hidden = !items.length;
    drawYears();
    if (!map || story || placer) return;
    if (!framed && items.length) { framed = true; frame(); restack(true); } else restack();
    stock();
  }
  byId("map-empty-place").onclick = () => { byId("map-empty").hidden = true; startPlacer([...loose]); };
  byId("map-all").onclick = () => { feel.play("fly"); frame(shown(), true); };
  // The photos in view as one grid, like the phone's own gallery. With none in view, all of them.
  byId("map-grid").onclick = () => {
    const inside = map?.getBounds(), here = shown().filter((item) => !inside || inside.contains(item.at)), all = here.length ? here : shown();
    photoGrid.show({
      title: here.length && here.length < shown().length ? "Photos here" : "Photos on the map", address: link,
      items: [...all].sort((a, b) => b.day.localeCompare(a.day)).map((item) => ({
        path: item.path, day: item.day, name: item.who === "me" ? "You" : people().them.name || "Them", own: item.who === "me", title: item.title === say(item.day) ? "" : item.title,
        photo: item.memory ? item.id : null, shot: item.memory ? null : item.path
      }))
    });
  };
  byId("map-in").onclick = () => map?.zoomIn();
  byId("map-out").onclick = () => map?.zoomOut();

  return {
    sheet: placeSheet,
    show() {
      if (!window.L) {
        draw();
        byId("map-summary").textContent = "Opening the map…";
        return void mapLibrary().then(() => { if (!view.hidden) this.show(); }, () => { byId("map-summary").textContent = "The map needs a connection the first time."; });
      }
      if (!map) {
        map = base("map");
        layer = L.layerGroup().addTo(map);
        map.on("move", moved);
        map.on("moveend zoomend", () => { center = null; restack(); clearTimeout(this.timer); this.timer = setTimeout(stock, 120); });
        map.on("zoomstart", () => { center = null; });
      }
      map.invalidateSize({ animate: false });
      reel.warm();
      draw();
      void refresh();
    },
    leave() { stop(true); endPlacer(); },
    draw, refresh,
    // Fresh memories came in from the other phone or from an edit.
    changed() { if (!view.hidden && !story && !placer) draw(); },
    clear() {
      request += 1;
      if (story) stop(true);
      placer = deck = lit = kept = null;
      sheet.classList.remove("placing", "telling");
      busy();
      byId("placer").hidden = byId("story").hidden = true;
      for (const waiting of line.splice(0)) waiting[1]("");
      for (const url of small.values()) void Promise.resolve(url).then((link) => link && URL.revokeObjectURL(link));
      small.clear();
      items = []; loose = []; daily = []; year = ""; framed = false; homes = new Map(); stacks.clear();
      layer?.clearLayers();
      delete strip.dataset.key;
      for (const id of ["places", "place-deck", "place-grid", "place-title", "place-dates", "deck-title", "deck-meta", "story-card", "placer-print", "placer-title", "map-summary", "shelf-title", "map-years"]) byId(id).replaceChildren();
      byId("deck-open").onclick = byId("deck-move").onclick = byId("place-closer").onclick = null;
    }
  };
}
