"use strict";

// people() gives both names and colors. remove() runs the shared confirm, delete and undo steps.
function createPromiseBook(client, { people, remove, changed }) {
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

  function render() {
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
      render();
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
      const kinds = data.map(kindOf);
      for (const [button, name] of [[openFilter, "keep"], [foreverFilter, "forever"], [keptFilter, "kept"]]) {
        const count = kinds.filter((kind) => kind === name).length;
        button.querySelector("small").textContent = count || "";
      }
    } catch {}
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
    const activeSession = session;
    const keep = !promise.kept_at;
    button.disabled = true;
    message.textContent = "";
    try {
      let query = client.from("promises").update({ kept_at: keep ? new Date().toISOString() : null }).eq("id", promise.id);
      query = keep ? query.is("kept_at", null) : query.eq("kept_at", promise.kept_at);
      const { data, error } = await query.select("id").maybeSingle();
      if (activeSession !== session) return;
      if (error) throw error;
      if (data && keep) {
        if (!plot.ids.includes(promise.id)) await plant();
        if (activeSession !== session) return;
        await bloom(promise, button.closest(".promise-card"));
        if (activeSession !== session) return;
      }
      toast.show(data ? (keep ? "Promise kept." : "Back in open promises.") : "This promise was already updated.");
      await load();
      changed();
    } catch {
      if (activeSession === session) message.textContent = "Couldn’t update the promise. Try again.";
    } finally {
      button.disabled = false;
    }
  }

  // A kept promise folds into a seed in its own colors, goes up into the garden and opens there, on the plant it always had.
  async function bloom(promise, card) {
    const { spot, box, seat } = seatOf(promise.id);
    if (box) garden.scrollLeft = box.offsetLeft - (garden.clientWidth - box.offsetWidth) / 2;
    const open = () => {
      if (!seat?.isConnected) return;
      seat.querySelector(".grown").innerHTML = worlds.plant("kept", plot.tones, spot);
      plot.kinds[spot] = "kept";
      const ground = seat.querySelector(".under").getBoundingClientRect();
      scene.watch(ground.left + ground.width / 2, ground.top - 50);
      play(seat, [{ transform: "scale(1.06,.5)" }, { transform: "scale(.95,1.07)", offset: .55 }, { transform: "none" }], { duration: 480, easing: easeOut, fill: "none" });
      play(seat.querySelector(".under"), [{ transform: "scale(.4)" }, { transform: "scale(1.7,1.4)", offset: .4 }, { transform: "none" }], { duration: 420, easing: easeOut, fill: "none" });
      seat.querySelectorAll(".petal").forEach((petal, n) => play(petal, [{ transform: "scale(0)" }, { transform: "none" }], { duration: 300, delay: 150 + (n % 6) * 34 + (n > 5 ? 90 : 0), easing: easeSpring, fill: "backwards" }));
      play(seat.querySelector(".heartwood"), [{ transform: "scale(0)" }, { transform: "none" }], { duration: 260, delay: 430, easing: easeSpring, fill: "backwards" });
    };
    if (!card || !seat || calmMotion.matches) { open(); feel.play("bloom"); return; }

    const from = card.getBoundingClientRect(), bed = garden.getBoundingClientRect(), hole = seat.querySelector(".under").getBoundingClientRect();
    // The garden may be above the screen. The page goes back up to it while the seed is in the air.
    const top = scrollY, lift = Math.max(-top, Math.min(0, bed.top - 96));
    const x = hole.left + hole.width / 2 - from.left - from.width / 2, y = hole.top + hole.height / 2 - lift - from.top - from.height / 2;
    const across = node("div", "", "seed"), down = node("div"), paper = card.cloneNode(true), size = 34;
    across.setAttribute("aria-hidden", "true");
    Object.assign(across.style, { left: from.left + "px", top: from.top + "px", width: from.width + "px", height: from.height + "px" });
    paper.inert = true;
    down.append(paper);
    across.append(down);
    document.body.append(across);
    // What stays closes up at once, while the seed is still leaving.
    const rest = [...list.children].filter((other) => other !== card), before = rest.map((other) => other.getBoundingClientRect().top);
    card.remove();
    rest.forEach((other, n) => {
      const moved = before[n] - other.getBoundingClientRect().top;
      if (Math.abs(moved) > 1 && before[n] < innerHeight) play(other, [{ transform: "translateY(" + moved + "px)" }, { transform: "none" }], { duration: 340, delay: 60, easing: easeTray, fill: "backwards" });
    });
    feel.play("fold");
    const flight = 560, hold = 150;
    for (const part of paper.children) play(part, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: "ease-out" });
    play(paper, [{ clipPath: "inset(0px round 34px)" }, { clipPath: "inset(" + (from.height - size) / 2 + "px " + (from.width - size) / 2 + "px round " + size / 2 + "px)" }], { duration: 270, easing: "cubic-bezier(.5,0,.1,1)" });
    play(across, [{ transform: "none" }, { transform: "translateX(" + x + "px)" }], { duration: flight, delay: hold, easing: "cubic-bezier(.45,.1,.6,.95)" });
    if (lift) {
      const began = performance.now() + hold;
      const step = (now) => {
        const share = Math.min(1, Math.max(0, (now - began) / (flight * .8)));
        scrollTo(0, top + lift * (1 - (1 - share) ** 3));
        if (share < 1 && across.isConnected && !view.hidden) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    // Up past the flowers, then straight down into the ground.
    await play(down, [{ transform: "none", easing: "cubic-bezier(.2,.6,.3,1)" }, { transform: "translateY(" + (y - 88) + "px) scale(.8)", offset: .66, easing: "cubic-bezier(.5,0,.9,.6)" }, { transform: "translateY(" + y + "px) scale(.3)" }],
      { duration: flight, delay: hold }).finished.catch(() => {});
    across.remove();
    if (view.hidden) return;
    open();
    feel.play("bloom");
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
        .on("postgres_changes", { event: "*", schema: "public", table: "promises" }, () => { void load(); changed(); })
        .subscribe();
    },
    refresh() {
      if (due) draw();
      return load();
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
