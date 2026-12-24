"use strict";
// Past days: the month as a road. Private paths stay in memory only.

function createCalendar({ today, load, people, saved, marked, open, history }) {
  const byId = (id) => document.getElementById(id);
  const grid = byId("calendar");
  let month = null, request = 0, rows = [];
  const pad = (value) => String(value).padStart(2, "0");
  const parts = (value) => value.split("-").map(Number);
  const lastDay = (value) => new Date(Date.UTC(parts(value)[0], parts(value)[1], 0)).getUTCDate();
  const say = dayWords;
  let drawn = "";

  function key() {
    const pair = people(), one = (theirs, mine, kept, words) => '<span>' + dayMark(theirs ? pair.them.color : "", mine ? pair.me.color : "", kept) + words + "</span>";
    byId("month-key").innerHTML = one(true, false, false, "Theirs") + one(false, true, false, "Yours") + one(true, true, false, "Both") + one(true, true, true, "Kept");
  }
  function render() {
    const pair = people(), now = today(), days = [], marks = [...Array(lastDay(month)).keys()].map((n) => { const day = month + "-" + pad(n + 1); return [saved(day)?.id, marked(day)?.title]; });
    // Most visits change nothing, and then the road stays as it is.
    const state = JSON.stringify([now, month, rows, marks, pair.me.id, pair.me.color, pair.them.color]);
    if (state === drawn && grid.childElementCount) return;
    drawn = state;
    key();
    const count = month === now.slice(0, 7) ? Number(now.slice(8)) : lastDay(month), { stops, height, art } = worlds.road(count);
    byId("month-title").textContent = say(month + "-01", { month: "long", year: "numeric" });
    byId("month-next").disabled = month >= now.slice(0, 7);
    // The newest day is where they stand. The road leads back from there.
    for (let date = count; date >= 1; date -= 1) {
      const day = month + "-" + pad(date), stone = document.createElement("button"), number = document.createElement("span"), spot = stops[count - date];
      const mine = rows.find((row) => row.day === day && row.user_id === pair.me.id);
      const theirs = rows.find((row) => row.day === day && row.user_id !== pair.me.id);
      const kept = saved(day), mark = marked(day), photos = mine || theirs || kept;
      stone.type = "button";
      stone.className = "day";
      stone.dataset.day = day;
      stone.style.left = spot.x + "%";
      stone.style.top = spot.y + "px";
      stone.innerHTML = dayMark(theirs || kept ? pair.them.color : "", mine || kept ? pair.me.color : "", Boolean(kept)) +
        (mark ? '<svg class="flag" viewBox="0 0 24 30" aria-hidden="true"><path class="pole" d="M4 29V3"/><path class="cloth" d="M4 3h17l-5 6 5 6H4Z"/></svg>' : "");
      number.textContent = date;
      stone.append(number);
      stone.disabled = !photos && !mark;
      stone.classList.toggle("now", day === now);
      stone.setAttribute("aria-label", say(day, { weekday: "long", month: "long", day: "numeric" }) + (mark ? ", " + mark.title : "") + ": " +
        (kept ? "kept" : mine && theirs ? "both photos" : mine ? "only your photo" : theirs ? "only their photo" : "no photos"));
      stone.onclick = () => photos ? open(day, mine, theirs, kept) : mark.open();
      days.push(stone);
    }
    grid.style.height = height + "px";
    grid.innerHTML = art;
    grid.append(...days);
  }
  async function refresh() {
    month ??= today().slice(0, 7);
    const current = ++request, asked = month;
    const found = await load(asked + "-01", asked + "-" + pad(lastDay(asked)));
    if (current !== request || asked !== month) return;
    byId("calendar-message").textContent = !found ? "Couldn’t load this month. Reopen Days to try again." : found.length || asked < today().slice(0, 7) ? "" : "Every stone is a day. Send a photo and today’s fills in.";
    if (found) rows = found;
    render();
  }
  function move(by) {
    const next = new Date(Date.UTC(parts(month)[0], parts(month)[1] - 1 + by, 1));
    go(next.getUTCFullYear() + "-" + pad(next.getUTCMonth() + 1), by);
  }
  function go(next, by) {
    month = next;
    rows = [];
    render();
    play(grid, [{ transform: "translateX(" + by * 34 + "px)", opacity: .2 }, { transform: "none", opacity: 1 }], { duration: 260, easing: easeOut, fill: "none" });
    void refresh();
  }
  // Every month since the first day, a year at a time, with how many days of it were kept. Tapping back through three years takes a while.
  const sheet = byId("month-sheet"), names = [...Array(12).keys()].map((n) => say("2024-" + pad(n + 1) + "-01", { month: "short" }));
  function choose() {
    const { first, counts } = history(), now = today().slice(0, 7), start = first && first.slice(0, 7) < now ? first.slice(0, 7) : now, years = [];
    for (let year = Number(now.slice(0, 4)); year >= Number(start.slice(0, 4)); year -= 1) {
      const box = document.createElement("section"), title = document.createElement("h3"), cells = document.createElement("div");
      title.textContent = year;
      cells.className = "month-cells";
      cells.append(...names.map((name, n) => {
        const key = year + "-" + pad(n + 1), cell = document.createElement("button"), small = document.createElement("small"), count = counts.get(key) ?? 0;
        cell.type = "button";
        small.textContent = count || "";
        cell.append(name, small);
        cell.disabled = key > now || key < start;
        cell.setAttribute("aria-pressed", String(key === month));
        cell.setAttribute("aria-label", say(key + "-01", { month: "long", year: "numeric" }) + (count ? ", " + count + " kept" : ""));
        cell.onclick = () => { trays.close(sheet); if (key !== month) { feel.play("flip"); go(key, key < month ? -1 : 1); } };
        return cell;
      }));
      box.append(title, cells);
      years.push(box);
    }
    byId("month-years").replaceChildren(...years);
    trays.open(sheet, people().them, "happy");
    byId("month-years").querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" });
  }
  byId("month-title").onclick = choose;
  trays.prepare(sheet);
  byId("month-back").onclick = () => move(-1);
  byId("month-next").onclick = () => move(1);
  return {
    refresh,
    render() { if (month) render(); },
    clear() {
      request += 1;
      month = null;
      rows = [];
      drawn = "";
      grid.replaceChildren();
      byId("month-title").textContent = "";
      byId("calendar-message").textContent = "";
    }
  };
}
