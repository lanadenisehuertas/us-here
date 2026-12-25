"use strict";

// people() gives both names and colors. remove() runs the shared confirm, delete and undo steps.
function createPromiseBook(client, { people, remove, changed, notify }) {
  const byId = (id) => document.getElementById(id);
  const view = byId("promises-view");
  const sheet = byId("promise-sheet");
  const form = byId("promise-form");
  const body = byId("promise-body");
  const who = byId("promise-who");
  const date = byId("promise-date");
  const add = byId("new-promise");
  const save = byId("save-promise");
  const cancel = byId("cancel-promise");
  const message = byId("promise-message");
  const problem = byId("promise-error");
  const openFilter = byId("open-promises");
  const keptFilter = byId("kept-promises");
  const foreverFilter = byId("forever-promises");
  const hint = byId("promise-hint");
  const garden = byId("garden");
  const list = byId("promise-list");
  const more = byId("more-promises");
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });
  const keptFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
  const pageSize = 30;

  let viewer;
  let channel;
  let plot = { ids: [], kinds: [], tones: [] };
  let shown = "keep";
  let rows = [];
  let nextOffset = 0;
  let editing;
  let draftId;
  let request = 0;
  let planted = 0;
  let session = 0;
  let saving = false;
  let flying = 0;
  let drawn = "";

  function node(tag, text, className) {
    const item = document.createElement(tag);
    if (text) item.textContent = text;
    if (className) item.className = className;
    return item;
  }

  function flip(direction) {
    return { both: "both", self: "partner", partner: "self" }[direction];
  }

  function directionForViewer(promise) {
    return promise.created_by === viewer ? promise.made_by : flip(promise.made_by);
  }

  function resetEditor() {
    form.reset();
    problem.textContent = "";
    editing = undefined;
    draftId = undefined;
  }

  // The tray is held by whoever is making the promise.
  function holder() {
    trays.dress(sheet, people()[who.value === "partner" ? "them" : "me"], "happy");
  }

  // A forever promise is never finished, so it has no date and nothing to tick off.
  const kindNow = () => form.elements.kind.value;
  function showKind() {
    const forever = kindNow() === "forever";
    byId("promise-when").hidden = forever;
    hint.textContent = forever ? "No finish line. It just stays true." : "Something to do. Mark it kept when it happens.";
    body.placeholder = forever ? "Always text when you land" : "Try a new café together every month";
  }

  const draft = trays.draft(sheet, form, () => Boolean(viewer));
  function openEditor(promise) {
    if (saving) return;
    if (!promise && !editing && draft.unsaved()) return trays.open(sheet);
    resetEditor();
    editing = promise;
    draftId = promise?.id ?? crypto.randomUUID();
    body.value = promise?.body ?? "";
    who.value = promise ? directionForViewer(promise) : "both";
    date.value = promise?.target_date ?? "";
    form.elements.kind.value = promise?.kind ?? (shown === "forever" ? "forever" : "keep");
    showKind();
    byId("promise-title").textContent = promise ? "Edit promise" : "New promise";
    who.querySelector('[value="partner"]').textContent = people().them.name || "Them";
    save.textContent = promise ? "Save changes" : "Save promise";
    cancel.textContent = promise ? "Delete" : "Cancel";
    cancel.classList.toggle("danger", Boolean(promise));
    message.textContent = "";
    holder();
    draft.start();
    trays.open(sheet);
    if (matchMedia("(hover: hover)").matches) body.focus();
  }

  // What the cards on the screen say. The day is part of it, because a forever promise counts days.
  const saying = () => JSON.stringify([rows, new Date().toDateString()]);

  // A card goes and the others close up. What is left is what the next load brings, so nothing has to be drawn a second time.
  function leave(card) {
    const rest = [...list.children].filter((other) => other !== card), before = rest.map((other) => other.getBoundingClientRect().top);
    rows = rows.filter((row) => row.id !== card.dataset.id);
    drawn = saying();
    card.remove();
    if (!rest.length) {
      render();
      play(list.firstChild, [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 320, delay: 220, easing: easeOut, fill: "backwards" });
      return;
    }
    rest.forEach((other, n) => other.style.setProperty("--n", Math.min(n, 7)));
    const after = rest.map((other) => other.getBoundingClientRect().top);
    rest.forEach((other, n) => {
      const moved = before[n] - after[n];
      if (Math.abs(moved) > 1 && Math.min(before[n], after[n]) < innerHeight) play(other, [{ transform: "translateY(" + moved + "px)" }, { transform: "none" }], { duration: 420, delay: 60, easing: easeTray, fill: "backwards" });
    });
  }

  function render() {
    drawn = saying();
    list.replaceChildren();
    if (!rows.length) {
      list.append(node("li", { keep: "No open promises. Tap + and make one you’ll keep.", forever: "Nothing forever yet. Tap + for the kind that never runs out.", kept: "Nothing kept yet. Mark a promise when you do it." }[shown], "empty-card"));
      return;
    }
    const pair = people(), partner = pair.them.name || "They";
    rows.forEach((promise, index) => {
      const direction = directionForViewer(promise);
      const item = node("li", "", "promise-card" + (promise.kind === "forever" ? " forever" : "") + (direction === "both" ? " both" : "") + (promise.body.length > 150 ? " long" : ""));
      const color = direction === "partner" ? pair.them.color : pair.me.color;
      item.dataset.id = promise.id;
      item.style.setProperty("--n", Math.min(index, 7));
      item.style.setProperty("--fill", color);
      item.style.setProperty("--on", onColor(color));
      const details = [{ both: "Both of us", self: "You promised", partner: partner + " promised" }[direction]];
      const forever = promise.kind === "forever";
      if (forever) {
        const days = Math.max(1, Math.floor((Date.now() - Date.parse(promise.created_at)) / 864e5) + 1);
        details.push(days === 1 ? "from today" : days.toLocaleString() + " days so far");
        item.insertAdjacentHTML("afterbegin", '<svg class="endless" viewBox="0 0 120 60" aria-hidden="true"><path pathLength="100" d="M60 30C48 12 38 8 28 8a22 22 0 0 0 0 44c10 0 20-4 32-22S82 8 92 8a22 22 0 0 1 0 44c-10 0-20-4-32-22Z"/></svg>');
      }
      if (promise.target_date) details.push("by " + dateFormat.format(new Date(promise.target_date + "T00:00:00Z")));
      if (promise.kept_at) details.push("kept " + keptFormat.format(new Date(promise.kept_at)));
      const controls = node("div", "", "actions");
      // Lighten under dark words and darken under light ones, so Edit stays readable on any color.
      controls.style.setProperty("--tint", onColor(color) === "#ffffff" ? "#0000004d" : "#ffffff75");
      const toggle = node("button", promise.kept_at ? "Reopen" : "Mark kept");
      toggle.type = "button";
      toggle.onclick = () => void setKept(promise, toggle);
      const edit = node("button", "Edit");
      edit.type = "button";
      edit.setAttribute("aria-label", "Edit promise: " + promise.body);
      edit.onclick = () => openEditor(promise);
      controls.append(...(forever ? [edit] : [toggle, edit]));
      const meta = node("p", details.join(", "), "promise-meta");
      const makers = { both: [pair.them, pair.me], self: [pair.me], partner: [pair.them] }[direction];
      meta.insertAdjacentHTML("afterbegin", makers.map(headIcon).join(""));
      item.append(node("p", promise.body, "promise-body"), meta, controls);
      list.append(item);
    });
  }

  async function load(append = false) {
    if (!viewer || view.hidden) return;
    append = append === true;
    if (!append) void plant();
    const current = ++request;
    const offset = append ? nextOffset : 0;
    more.disabled = true;
    try {
      let query = client.from("promises").select("id, created_by, body, made_by, target_date, kept_at, created_at, kind").is("removed_at", null);
      query = shown === "kept"
        ? query.not("kept_at", "is", null).order("kept_at", { ascending: false })
        : query.is("kept_at", null).eq("kind", shown).order("created_at", { ascending: false });
      const { data, error } = await query.order("id", { ascending: false }).range(offset, offset + pageSize);
      if (current !== request) return;
      if (error) throw error;
      const page = data.slice(0, pageSize);
      const combined = append ? [...rows, ...page] : page;
      rows = [...new Map(combined.map((item) => [item.id, item])).values()];
      nextOffset = offset + page.length;
      more.hidden = data.length <= pageSize;
      message.textContent = "";
      // The same cards stay as they are.
      if (!list.firstChild || saying() !== drawn) render();
    } catch {
      if (current === request) message.textContent = "Couldn’t load promises. Open this tab again to retry.";
    } finally {
      if (current === request) more.disabled = false;
    }
  }

  // The garden above the list holds every promise, whichever list is open. With many of them it goes on to the left, back to the first one,
  // and only the beds that are in view or next to it are drawn.
  const fill = (box) => { if (!box.firstChild) box.innerHTML = worlds.bed(box.bed, plot.tones); };
  const gardener = new IntersectionObserver((seen) => { for (const { target, isIntersecting } of seen) if (isIntersecting) fill(target); else target.replaceChildren(); }, { root: garden, rootMargin: "0px 60%" });
  let due = false;
  function draw() {
    // Nobody sees it on another screen, so it waits until this one opens.
    due = view.hidden;
    if (due) return;
    const beds = worlds.beds(plot.kinds), same = beds.length === garden.childElementCount, was = garden.scrollLeft;
    gardener.disconnect();
    garden.classList.toggle("many", beds.length > 1);
    garden.replaceChildren(...beds.map((bed) => Object.assign(node("div", "", "bed"), { bed })));
    garden.scrollLeft = same ? was : garden.scrollWidth;
    for (const box of garden.children) {
      if (Math.abs(box.offsetLeft - garden.scrollLeft) < garden.clientWidth) fill(box);
      gardener.observe(box);
    }
  }
  const seatOf = (id) => {
    const spot = plot.ids.indexOf(id), box = spot < 0 ? null : [...garden.children].find(({ bed }) => bed.some(({ n }) => n === spot));
    if (box) fill(box);
    return { spot, box, seat: box?.querySelector('[data-n="' + spot + '"]') };
  };
  // A plant leads to its promise.
  garden.addEventListener("click", (event) => {
    const spot = Number(event.target.closest(".plant")?.dataset.n ?? -1);
    if (spot >= 0) void find({ id: plot.ids[spot], kind: plot.kinds[spot] });
  });
  async function find({ id, kind }) {
    const { seat } = seatOf(id), activeSession = session;
    if (seat) play(seat, [{ transform: "none" }, { transform: "scale(1.08,.9)" }, { transform: "scale(.96,1.06)" }, { transform: "none" }], { duration: 360, easing: "ease-out", fill: "none" });
    feel.play("tap");
    if (shown !== kind) press(kind);
    // As far down as the promise is. Another load can get in between, so it stops when nothing more comes.
    for (let had = -1; !rows.some((row) => row.id === id) && rows.length > had;) {
      had = rows.length;
      await load(rows.length > 0);
      if (activeSession !== session || view.hidden) return;
    }
    const card = [...list.children].find((item) => item.dataset.id === id);
    if (!card) return;
    // The cards stick while they scroll, so their real places only show without that.
    list.classList.add("flat");
    const top = Math.max(0, scrollY + card.getBoundingClientRect().top - 90), far = top - scrollY;
    list.classList.remove("flat");
    // A long way is a jump and a short glide, not a ride past everything in between.
    if (Math.abs(far) > 900) scrollTo(0, top - Math.sign(far) * 420);
    scrollTo({ top, behavior: calmMotion.matches ? "auto" : "smooth" });
    play(card, [{ transform: "none" }, { transform: "scale(1.03)" }, { transform: "none" }], { duration: 420, delay: 260, easing: "ease-in-out", fill: "none" });
  }
  // New colors reach the plants that already stand there.
  function recolor() {
    const pair = people(), tones = [pair.me.color, pair.them.color];
    if (!plot.ids || String(plot.tones) === String(tones)) return;
    plot = { ...plot, tones };
    draw();
  }
  const kindOf = (promise) => promise.kept_at ? "kept" : promise.kind;
  async function plant() {
    const current = ++planted;
    try {
      const { data, error } = await client.from("promises").select("id, kind, kept_at, created_at").is("removed_at", null).order("created_at", { ascending: true });
      if (error || current !== planted) return;
      const pair = people(), next = { ids: data.map(({ id }) => id), kinds: data.map(kindOf), tones: [pair.me.color, pair.them.color] };
      if (JSON.stringify(next) !== JSON.stringify(plot)) {
        plot = next;
        draw();
      }
      tally();
    } catch {}
  }
  function tally() {
    for (const [button, name] of [[openFilter, "keep"], [foreverFilter, "forever"], [keptFilter, "kept"]]) button.querySelector("small").textContent = plot.kinds.filter((kind) => kind === name).length || "";
  }

  function press(next) {
    shown = next;
    for (const [button, name] of [[openFilter, "keep"], [foreverFilter, "forever"], [keptFilter, "kept"]]) button.setAttribute("aria-pressed", String(name === next));
    rows = [];
    nextOffset = 0;
    list.replaceChildren();
    more.hidden = true;
  }
  function filter(next) {
    press(next);
    void load();
  }

  async function setKept(promise, button) {
    const activeSession = session, card = button.closest(".promise-card");
    const keep = !promise.kept_at;
    button.disabled = true;
    message.textContent = "";
    // The card answers the tap at once, whatever the network takes. The land stops now too, so the flight starts with nothing else to do.
    settleLand(2400);
    const press = calmMotion.matches ? null : play(card, [{ transform: "none" }, { transform: "scale(.97)" }], { duration: 140, easing: easeOut });
    try {
      let query = client.from("promises").update({ kept_at: keep ? new Date().toISOString() : null }).eq("id", promise.id);
      query = keep ? query.is("kept_at", null) : query.eq("kept_at", promise.kept_at);
      const { data, error } = await query.select("id").maybeSingle();
      if (activeSession !== session) return;
      if (error) throw error;
      if (data && keep) {
        if (!plot.ids.includes(promise.id)) await plant();
        if (activeSession !== session) return;
        await bloom(promise, card);
        if (activeSession !== session) return;
      } else toast.show(data ? "Back in open promises." : "This promise was already updated.");
      if (data && !keep && card.isConnected) {
        await play(card, [{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: "ease-out" }).finished.catch(() => {});
        if (activeSession !== session) return;
        if (card.isConnected) leave(card);
      }
      await load();
      changed();
    } catch {
      if (activeSession === session) message.textContent = "Couldn’t update the promise. Try again.";
    } finally {
      button.disabled = false;
      if (card.isConnected) press?.reverse();
    }
  }

  const wait = (time) => new Promise((done) => setTimeout(done, time));
  const ease = (share) => share < .5 ? 4 * share ** 3 : 1 - (2 - 2 * share) ** 3 / 2;

  // A kept promise shrinks into a seed in its own colors, flies up into the garden in one arc and opens there, on the plant it always had.
  // Only transform and opacity move, and nothing is loaded or drawn again before the flower stands: our own change comes back from the
  // project while the seed is still in the air.
  async function bloom(promise, card) {
    request += 1;
    planted += 1;
    flying += 1;
    try {
      const { spot, box, seat } = seatOf(promise.id);
      if (spot >= 0) plot.kinds[spot] = "kept";
      if (card?.isConnected && seat && !view.hidden && !calmMotion.matches) await fly(card, box, seat);
      else if (card?.isConnected) leave(card);
      toast.show("Promise kept.");
      tally();
      // Someone who already went to another screen finds the flower open when they come back.
      if (view.hidden) due = true;
      else if (spot >= 0) await open(promise.id);
    } finally {
      flying -= 1;
    }
  }

  async function open(id) {
    // Another list may have drawn the garden again since.
    const { spot, box, seat } = seatOf(id);
    if (!seat) return;
    const own = box.bed.find(({ n }) => n === spot);
    own.kind = "kept";
    seat.querySelector(".grown").innerHTML = worlds.plant("kept", plot.tones, spot);
    const shade = seat.querySelector(".under"), ground = shade.getBoundingClientRect();
    scene.watch(ground.left + ground.width / 2, ground.top - 50);
    feel.play("bloom");
    if (calmMotion.matches) return;
    play(seat, [{ transform: "scale(1.1,.4)" }, { transform: "none" }], { duration: 460, easing: easeSpring, fill: "none" });
    play(shade, [{ transform: "scale(1.7,1.4)" }, { transform: "none" }], { duration: 420, easing: easeOut, fill: "none" });
    seat.querySelectorAll(".petal").forEach((petal, n) => play(petal, [{ transform: "scale(0)" }, { transform: "none" }], { duration: 340, delay: 60 + (n % 6) * 28 + (n > 5 ? 70 : 0), easing: easeSpring, fill: "backwards" }));
    play(seat.querySelector(".heartwood"), [{ transform: "scale(0)" }, { transform: "none" }], { duration: 280, delay: 300, easing: easeSpring, fill: "backwards" });
    await wait(640);
  }

  async function fly(card, box, seat) {
    const base = garden.parentElement, from = card.getBoundingClientRect(), bed = garden.getBoundingClientRect(), hole = seat.querySelector(".under").getBoundingClientRect(), origin = base.getBoundingClientRect();
    // The bed with its plant comes into view first, and the seed aims at where the plant will be then.
    const left = Math.max(0, Math.min(garden.scrollWidth - garden.clientWidth, box.offsetLeft - (garden.clientWidth - box.offsetWidth) / 2)), aside = left - garden.scrollLeft;
    const near = bed.bottom > 0 && Math.abs(aside) < garden.clientWidth * 1.5;
    // The seed flies over the page, not over the screen, so the page can go up to the garden meanwhile. It stops where it can stay without the card.
    const top = scrollY, most = document.documentElement.scrollHeight - innerHeight - from.height, goal = Math.max(0, Math.min(top, top + bed.top - 96, Math.max(0, most)));
    const wide = card.offsetWidth, high = card.offsetHeight, tall = list.offsetHeight, round = Math.min(wide, high), small = 30 / round, held = from.width / wide;
    const start = { x: from.left + from.width / 2 - origin.left, y: from.top + from.height / 2 - origin.top }, end = { x: hole.left - aside + hole.width / 2 - origin.left, y: hole.top + hole.height / 2 - origin.top };
    const seed = node("div", "", "seed"), disc = node("i", "", card.classList.contains("both") ? "both" : ""), paper = card.cloneNode(true);
    seed.setAttribute("aria-hidden", "true");
    paper.inert = true;
    Object.assign(seed.style, { left: start.x - wide / 2 + "px", top: start.y - high / 2 + "px", width: wide + "px", height: high + "px" });
    seed.style.setProperty("--fill", card.style.getPropertyValue("--fill"));
    seed.style.setProperty("--round", round + "px");
    seed.append(disc, paper);
    const time = Math.min(860, 480 + Math.hypot(end.x - start.x, end.y - start.y) * .7);
    // Everything is measured above, and only what is left of the list is measured again.
    list.style.minHeight = tall + "px";
    leave(card);
    base.append(seed);
    settleLand(time + 900);
    feel.play("fold");
    if (Math.abs(aside) > 1) garden.scrollTo({ left, behavior: near ? "smooth" : "instant" });

    // One curve: straight up from the card, over the flowers, and down into the ground from above.
    const bend = [start, { x: start.x, y: start.y - 40 }, { x: end.x, y: end.y - 190 }, end];
    const along = (share, axis) => (1 - share) ** 3 * bend[0][axis] + 3 * (1 - share) ** 2 * share * bend[1][axis] + 3 * (1 - share) * share ** 2 * bend[2][axis] + share ** 3 * bend[3][axis];
    const steps = 36, frames = [];
    for (let n = 0; n <= steps; n += 1) {
      const share = n / steps, way = share * share * (1.7 - .7 * share), sunk = Math.max(0, (share - .92) / .08);
      const scale = (held + (small - held) * ease(Math.min(1, share / .62))) * (1 - .5 * sunk);
      frames.push({ transform: "translate(" + (along(way, "x") - start.x).toFixed(2) + "px," + (along(way, "y") - start.y).toFixed(2) + "px) scale(" + scale.toFixed(4) + ")" });
    }
    const flight = play(seed, frames, { duration: time });
    // The words go first. Then the card melts into the round seed that lay behind it the whole time.
    for (const part of paper.children) play(part, [{ opacity: 1 }, { opacity: 0 }], { duration: 110, easing: "ease-out" });
    play(paper, [{ transform: "none" }, { transform: "scale(" + round / wide + "," + round / high + ")" }], { duration: time * .4, easing: "cubic-bezier(.3,0,.5,1)" });
    play(paper, [{ opacity: 1 }, { opacity: 0 }], { duration: time * .24, delay: 70, easing: "ease-in-out" });
    // The sprout ducks just before it is hit.
    play(seat, [{ transform: "none" }, { transform: "scale(1.1,.4)" }], { duration: 120, delay: time - 120, easing: "ease-in", fill: "forwards" });
    if (goal < top) {
      const began = performance.now(), last = time * .8;
      const step = (now) => {
        const share = Math.min(1, Math.max(0, (now - began) / last));
        scrollTo(0, top + (goal - top) * ease(share));
        if (share < 1 && seed.isConnected && !view.hidden) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    await Promise.race([flight.finished.catch(() => {}), wait(time + 500)]);
    seed.remove();
    seat.getAnimations().forEach((one) => one.cancel());
    list.style.minHeight = "";
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!viewer || saving || !draftId) return;
    const text = body.value.trim();
    if (!text) {
      problem.textContent = "Write your promise before saving.";
      return;
    }
    if (kindNow() === "keep" && date.value && !/^\d{4}-\d{2}-\d{2}$/.test(date.value)) {
      problem.textContent = "Choose a date with a four-digit year.";
      return;
    }

    const activeSession = session;
    const edited = editing;
    const fields = {
      body: text,
      made_by: edited && edited.created_by !== viewer ? flip(who.value) : who.value,
      kind: kindNow(),
      target_date: kindNow() === "forever" ? null : date.value || null,
    };
    if (edited && fields.kind === "forever") fields.kept_at = null;
    const id = draftId;
    saving = true;
    save.disabled = true;
    cancel.disabled = true;
    problem.textContent = "Saving…";
    try {
      const result = edited
        ? await client.from("promises").update(fields).eq("id", id).select("id").single()
        : await client.from("promises").insert({ id, created_by: viewer, ...fields });
      if (activeSession !== session) return;
      if (result.error) {
        if (edited) throw result.error;
        const existing = await client.from("promises").select("id").eq("id", id).eq("created_by", viewer).maybeSingle();
        if (!existing.data) throw result.error;
      }
      if (!edited) notify({ news: "promise", ref: id });
      if (activeSession !== session) return;
      draft.done();
      trays.close(sheet);
      feel.play("success");
      // Land on the list the promise is in now.
      const home = edited?.kept_at && fields.kind === "keep" ? "kept" : fields.kind;
      if (home !== shown) filter(home);
      else await load();
      if (activeSession !== session) return;
      toast.show(edited ? "Promise updated." : "Promise saved.");
      changed();
    } catch {
      if (activeSession === session) problem.textContent = "Couldn’t confirm the save. Try again.";
    } finally {
      if (activeSession === session) {
        saving = false;
        save.disabled = false;
        cancel.disabled = false;
      }
    }
  });

  who.onchange = holder;
  byId("promise-kind").onchange = showKind;
  add.onclick = () => openEditor();
  // A new draft can be cancelled. A saved promise can be deleted, and the tray still closes from its own button.
  cancel.onclick = () => {
    if (!editing) { draft.done(); return trays.close(sheet); }
    const { id, body: text } = editing;
    remove({
      from: sheet, kind: "promise", id, title: "Delete this promise?", said: "Promise deleted.",
      text: "“" + text.slice(0, 90) + (text.length > 90 ? "…" : "") + "” goes away on both phones.",
      done: () => { changed(); return load(); }
    });
  };
  more.onclick = () => void load(true);
  openFilter.onclick = () => filter("keep");
  foreverFilter.onclick = () => filter("forever");
  keptFilter.onclick = () => filter("kept");
  trays.prepare(sheet, () => saving);

  return {
    start(userId) {
      if (viewer === userId) return;
      viewer = userId;
      session += 1;
      channel = client.channel("couple-promises")
        .on("postgres_changes", { event: "*", schema: "public", table: "promises" }, () => { if (flying) return; void load(); changed(); })
        .subscribe();
    },
    refresh() {
      if (due) draw();
      return flying ? undefined : load();
    },
    // From Look back: who made it, and the way to it.
    about: (promise) => ({ both: "Both of us", self: "You promised", partner: (people().them.name || "They") + " promised" }[directionForViewer(promise)]) + (promise.kept_at ? ", kept" : promise.kind === "forever" ? ", forever" : ""),
    show: (promise) => find({ id: promise.id, kind: kindOf(promise) }),
    render() {
      recolor();
      if (rows.length) render();
    },
    clear() {
      viewer = undefined;
      session += 1;
      request += 1;
      planted += 1;
      plot = { ids: [], kinds: [], tones: [] };
      gardener.disconnect();
      garden.replaceChildren();
      if (channel) void client.removeChannel(channel);
      channel = undefined;
      saving = false;
      save.disabled = false;
      cancel.disabled = false;
      more.disabled = false;
      message.textContent = "";
      draft.done();
      resetEditor();
      if (sheet.open) sheet.close();
      filter("keep");
    },
  };
}
