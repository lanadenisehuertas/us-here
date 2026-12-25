"use strict";
// Every photo at once, small and square, the way a phone's own gallery shows them: newest first, a month to a heading.
// A tap opens one full screen, and a swipe there goes on through all of them. Select picks some to save or delete. Small pictures load only near the screen.
const photoGrid = (() => {
  const byId = (id) => document.getElementById(id);
  const dialog = byId("grid-sheet"), body = byId("grid-body"), bar = byId("grid-bar"), pick = byId("grid-pick"), saving = byId("grid-save"), dropping = byId("grid-drop"), said = byId("grid-said");
  const monthName = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
  const dayName = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const onApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  const when = (day) => new Date(day + "T00:00:00Z");
  // The app hands in how a photo is fetched whole and how some are deleted.
  let tools = { file: async () => null, remove: () => {} };
  let list = [], link = null, shown = 0, heading = "", reload = null, picking = false, job = null;
  const chosen = new Set();
  const near = new IntersectionObserver((seen) => {
    for (const entry of seen) {
      if (!entry.isIntersecting) continue;
      const image = entry.target, ask = shown;
      near.unobserve(image);
      Promise.resolve(link(image.dataset.path)).then((url) => { if (url && ask === shown && image.isConnected) image.src = url; }, () => {});
    }
  }, { root: body, rootMargin: "900px 0px" });

  const tileAt = (n) => body.querySelector('[data-n="' + n + '"]');
  const say = (text) => { said.textContent = text; byId("viewer-said").textContent = text; };
  const picked = () => [...chosen].sort((a, b) => a - b).map((n) => list[n]).filter(Boolean);
  function mark() {
    const all = picked(), mine = all.filter((item) => item.own);
    byId("grid-title").textContent = picking ? all.length ? all.length + " selected" : "Select photos" : heading;
    byId("grid-count").hidden = picking;
    pick.textContent = picking ? "Cancel" : "Select";
    pick.hidden = !list.length;
    bar.hidden = !picking;
    if (!job) saving.disabled = !all.length;
    dropping.disabled = !mine.length || Boolean(job);
    dropping.textContent = mine.length && mine.length < all.length ? "Delete " + mine.length + " of yours" : "Delete";
    for (const tile of body.querySelectorAll(".grid-tile")) {
      const on = chosen.has(Number(tile.dataset.n));
      tile.toggleAttribute("data-chosen", on);
      if (picking) tile.setAttribute("aria-pressed", String(on)); else tile.removeAttribute("aria-pressed");
    }
  }
  function choose(on) {
    picking = on;
    chosen.clear();
    say("");
    dialog.toggleAttribute("data-picking", on);
    mark();
  }
  function toggle(n) {
    if (chosen.has(n)) chosen.delete(n); else chosen.add(n);
    feel.play("tap");
    mark();
  }

  // Saving: the Android app puts them straight into the gallery. An iPhone takes them through its share sheet, 20 at a time. Elsewhere they are downloads.
  function download(file) {
    const url = URL.createObjectURL(file), anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = file.name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  async function save(items, button) {
    if (job && job.button === button && job.ready.length) return hand(job);
    if (job && job.button === button && job.left.length) return gather(job);
    if (job || !items.length) return;
    say("");
    await gather(job = { button, label: button.textContent, left: [...items], ready: [], total: items.length, done: 0, missed: 0 });
  }
  async function gather(work) {
    work.button.disabled = true;
    dropping.disabled = true;
    while (work.left.length && work.ready.length < 20) {
      work.button.textContent = work.total === 1 ? "Getting it…" : "Getting " + (work.done + work.missed + work.ready.length + 1) + " of " + work.total + "…";
      const file = await tools.file(work.left.shift()).catch(() => null);
      if (job !== work) return;
      if (!file) { work.missed += 1; continue; }
      if (onApple && navigator.canShare?.({ files: [file] })) { work.ready.push(file); continue; }
      const kept = native.here ? await native.save(file) : (download(file), true);
      if (job !== work) return;
      if (kept) work.done += 1; else work.missed += 1;
      // Browsers drop downloads that start in the same instant.
      if (work.left.length) await new Promise((next) => setTimeout(next, 300));
    }
    if (work.ready.length) return hand(work);
    over(work);
  }
  async function hand(work) {
    work.button.disabled = true;
    try {
      await navigator.share({ files: work.ready });
      work.done += work.ready.length;
      work.ready = [];
    } catch (error) {
      if (job !== work) return;
      if (error.name === "AbortError") { work.ready = []; work.left = []; return over(work); }
      // Fetching took longer than a tap lasts, so the share sheet needs a second one.
      work.button.textContent = "Save " + (work.ready.length === 1 ? "it" : work.ready.length) + " now";
      work.button.disabled = false;
      return;
    }
    if (!work.left.length) return over(work);
    work.button.textContent = "Save the next " + Math.min(20, work.left.length);
    work.button.disabled = false;
  }
  function over(work) {
    if (job !== work) return;
    job = null;
    work.button.textContent = work.label;
    work.button.disabled = false;
    feel.play(work.done ? "send" : "error");
    const text = work.done && !work.missed ? (work.done === 1 ? "Saved." : work.done + " photos saved.")
      : work.missed ? "Couldn’t save " + (work.missed === 1 ? "one of them" : work.missed + " of them") + ". Check your connection and try again." : "";
    // All saved: choosing is over, and the note says so where the bar was.
    if (work.done && !work.missed && picking && work.button === saving) { choose(false); toast.show(text); return; }
    say(text);
    mark();
  }
  function drop(items) {
    const mine = items.filter((item) => item.own);
    if (!mine.length) return;
    byId("viewer").close();
    tools.remove(mine, () => {
      // Deleted, or brought back with Undo: the grid shows what is there now.
      if (!dialog.open) return;
      if (reload) return void reload();
      const gone = new Set(mine);
      draw(list.filter((item) => !gone.has(item)));
    });
  }

  function describe(n) {
    const item = list[n];
    if (!item) return null;
    const image = tileAt(n)?.querySelector("img");
    const keep = action("Save", () => void save([item], keep));
    return {
      image: image?.src && image.isConnected ? image : null, url: () => link(item.path), name: item.name, note: item.note,
      place: [item.title, dayName.format(when(item.day))].filter(Boolean).join(", "),
      actions: item.own ? [keep, action("Delete", () => drop([item]))] : [keep]
    };
  }
  function look(n) {
    feel.play("open");
    lightbox.open(n, describe, (at) => tileAt(at)?.scrollIntoView({ block: "nearest" }));
  }
  function tile(item, n) {
    // A box, not a button: a button in a grid does not keep its square.
    const box = document.createElement("div"), image = document.createElement("img");
    box.tabIndex = 0;
    box.setAttribute("role", "button");
    box.className = "grid-tile";
    box.dataset.n = n;
    box.setAttribute("aria-label", [item.title, dayName.format(when(item.day)), item.name].filter(Boolean).join(", "));
    image.alt = "";
    image.decoding = "async";
    image.draggable = false;
    image.dataset.path = item.path;
    image.onerror = () => image.removeAttribute("src");
    box.append(image);
    const go = () => picking ? toggle(n) : look(n);
    box.onclick = go;
    box.onkeydown = (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); go(); } };
    if (picking) box.setAttribute("aria-pressed", String(chosen.has(n)));
    if (chosen.has(n)) box.toggleAttribute("data-chosen", true);
    near.observe(image);
    return box;
  }
  function draw(items) {
    shown += 1;
    near.disconnect();
    chosen.clear();
    list = items;
    byId("grid-count").textContent = items.length ? items.length + (items.length === 1 ? " photo" : " photos") : "";
    byId("grid-empty").hidden = items.length > 0;
    const rows = [];
    items.forEach((item, n) => {
      const month = item.day.slice(0, 7);
      if (month !== rows.findLast((row) => row.month)?.month) rows.push({ month });
      rows.push({ item, n });
    });
    inPages(body, rows, (row) => {
      if (row.item) return tile(row.item, row.n);
      const head = document.createElement("h3");
      head.textContent = monthName.format(when(row.month + "-01"));
      return head;
    }, { size: 60, first: 72, root: body });
    if (picking && !items.length) choose(false); else mark();
  }
  // items: newest first, each { path, day "YYYY-MM-DD", name, own, title?, note?, photo? (an album photo's id), shot? (a day's photo path) }.
  // address(path) gives a small picture's signed address. again() opens it anew after a delete.
  function open({ title, items, address, empty = "No photos here yet.", again = null }) {
    heading = title;
    link = address;
    reload = again;
    byId("grid-empty").textContent = empty;
    const fresh = !dialog.open;
    if (fresh) { picking = false; dialog.removeAttribute("data-picking"); say(""); }
    draw(items);
    if (fresh) {
      body.scrollTop = 0;
      dialog.showModal();
      play(dialog, [{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: easeOut, fill: "none" });
    }
  }
  pick.onclick = () => { feel.play("tap"); choose(!picking); };
  saving.onclick = () => void save(picked(), saving);
  dropping.onclick = () => drop(picked());
  dialog.querySelector(".close").onclick = () => dialog.close();
  dialog.addEventListener("close", () => {
    shown += 1;
    job = null;
    saving.textContent = "Save";
    near.disconnect();
    body.pages?.disconnect();
    body.replaceChildren();
    list = [];
    chosen.clear();
    picking = false;
  });
  return { show: open, setup(given) { tools = given; }, close: () => { if (dialog.open) dialog.close(); } };
})();
