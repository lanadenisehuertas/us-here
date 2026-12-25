"use strict";
// Every photo at once, small and square, the way a phone's own gallery shows them: newest first, a month to a heading.
// A tap opens one full screen, and a swipe there goes on through all of them. Small pictures load only near the screen.
const photoGrid = (() => {
  const byId = (id) => document.getElementById(id);
  const dialog = byId("grid-sheet"), body = byId("grid-body");
  const monthName = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
  const dayName = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const when = (day) => new Date(day + "T00:00:00Z");
  let list = [], link = null, shown = 0;
  const near = new IntersectionObserver((seen) => {
    for (const entry of seen) {
      if (!entry.isIntersecting) continue;
      const image = entry.target, ask = shown;
      near.unobserve(image);
      Promise.resolve(link(image.dataset.path)).then((url) => { if (url && ask === shown && image.isConnected) image.src = url; }, () => {});
    }
  }, { root: body, rootMargin: "900px 0px" });

  const tileAt = (n) => body.querySelector('[data-n="' + n + '"] img');
  function describe(n) {
    const item = list[n];
    if (!item) return null;
    const image = tileAt(n);
    return {
      image: image?.src && image.isConnected ? image : null, url: () => link(item.path), name: item.name, note: item.note,
      place: [item.title, dayName.format(when(item.day))].filter(Boolean).join(", "), actions: item.actions?.() ?? []
    };
  }
  function look(n) {
    feel.play("open");
    lightbox.open(n, describe, (at) => byId("grid-sheet").querySelector('[data-n="' + at + '"]')?.scrollIntoView({ block: "nearest" }));
  }
  function tile(item, n) {
    // A box, not a button: a button in a grid does not keep its square.
    const button = document.createElement("div"), image = document.createElement("img");
    button.tabIndex = 0;
    button.setAttribute("role", "button");
    button.className = "grid-tile";
    button.onkeydown = (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); look(n); } };
    button.dataset.n = n;
    button.setAttribute("aria-label", [item.title, dayName.format(when(item.day)), item.name].filter(Boolean).join(", "));
    image.alt = "";
    image.decoding = "async";
    image.draggable = false;
    image.dataset.path = item.thumb ?? item.path;
    image.onerror = () => image.removeAttribute("src");
    button.append(image);
    button.onclick = () => look(n);
    near.observe(image);
    return button;
  }
  // items: newest first, each { path, thumb?, day "YYYY-MM-DD", name, title?, note?, actions?() }. address(path) gives a picture's signed address.
  function open({ heading, items, address, empty = "No photos here yet." }) {
    shown += 1;
    near.disconnect();
    list = items;
    link = address;
    byId("grid-title").textContent = heading;
    byId("grid-count").textContent = items.length ? items.length + (items.length === 1 ? " photo" : " photos") : "";
    byId("grid-empty").textContent = empty;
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
    body.scrollTop = 0;
    if (!dialog.open) {
      dialog.showModal();
      play(dialog, [{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: easeOut, fill: "none" });
    }
  }
  dialog.querySelector(".close").onclick = () => dialog.close();
  dialog.addEventListener("close", () => {
    shown += 1;
    near.disconnect();
    body.pages?.disconnect();
    body.replaceChildren();
    list = [];
  });
  return { show: open, close: () => { if (dialog.open) dialog.close(); } };
})();
