"use strict";
// Dates ahead: ideas without a day, plans with one, and turning a plan into a kept date.
// today() is the pair's day. pin moves the shared map picker into this form. openAlbum shows a kept date.
function createPlanBook(client, { people, remove, changed, notify, today, pin, openAlbum, refreshDates, shrink }) {
  const byId = (id) => document.getElementById(id);
  const form = byId("plan-form"), editor = byId("plan-editor"), sheet = byId("plan-sheet"), message = byId("plan-error"), save = byId("save-plan");
  const fields = form.elements;
  const columns = "id, created_by, title, link, place, latitude, longitude, day, starts, price_low, price_high, currency, price_for, price_seen, steps, note, version, memory_id, went_at, created_at";
  // What the reader filled in last. Only that, and empty fields, may be filled in again.
  const filled = new Map();
  let viewer, channel, rows = [], loaded = false, request = 0, session = 0, editing = null, draftId = null, openId = null, saving = false, unsent = false;

  function node(tag, text, className) {
    const item = document.createElement(tag);
    if (text) item.textContent = text;
    if (className) item.className = className;
    return item;
  }
  function button(text, run, className) {
    const item = node("button", text, className);
    item.type = "button";
    item.onclick = run;
    return item;
  }
  const at = (day) => Date.parse(day + "T00:00:00Z");
  const daysTo = (day) => Math.round((at(day) - at(today())) / 864e5);
  const say = dayWords;
  const sayTime = (time) => new Date("2000-01-01T" + time.slice(0, 5) + ":00Z").toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).replace(":00", "").replace(/\s/, "\u00a0");
  function soon(day) {
    const left = daysTo(day);
    if (left === 0) return "Today";
    if (left === 1) return "Tomorrow";
    if (left === -1) return "Yesterday";
    return left > 0 ? "In " + left + " days" : -left + " days ago";
  }
  // Making one of these takes longer than using it a hundred times.
  const purses = new Map(), moneyIn = (currency, digits) => {
    const key = currency + digits;
    if (!purses.has(key)) purses.set(key, new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol", maximumFractionDigits: digits }));
    return purses.get(key);
  };
  function price(plan) {
    if (plan.price_low == null) return "";
    const money = (value) => moneyIn(plan.currency, value % 1 ? 2 : 0).format(value);
    const low = Number(plan.price_low), high = plan.price_high == null ? null : Number(plan.price_high);
    if (!low && !high) return "Free";
    return (high != null && high !== low ? money(low) + " to " + money(high) : money(low)) + (plan.price_for === "person" ? " each" : " total");
  }
  const mapUrl = (plan) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(plan.latitude != null ? plan.latitude + "," + plan.longitude : plan.place);
  const holder = (plan) => people()[plan.created_by === viewer ? "me" : "them"];

  /* A plan is a ticket: the day is on the stub. An idea has no day yet, so whoever added it is there instead. */
  function ticket(plan) {
    const item = button("", () => open(plan.id), "ticket"), stub = node("span", "", "stub"), text = node("span", "", "ticket-text");
    if (plan.day) stub.append(node("b", say(plan.day, { day: "numeric" })), node("small", say(plan.day, { month: "short" })));
    else stub.innerHTML = headIcon(holder(plan));
    text.append(node("strong", plan.title));
    for (const line of [plan.day ? soon(plan.day) + (plan.starts ? ", " + sayTime(plan.starts) : "") : "", plan.place, price(plan)]) if (line) text.append(node("span", line));
    const color = holder(plan).color;
    item.style.setProperty("--fill", color);
    item.style.setProperty("--on", onColor(color));
    item.append(stub, text);
    return item;
  }
  const ahead = () => rows.filter((plan) => plan.day && daysTo(plan.day) >= 0);
  function render() {
    const now = ahead(), past = rows.filter((plan) => plan.day && daysTo(plan.day) < 0), ideas = rows.filter((plan) => !plan.day);
    const parts = [];
    for (const plan of past) {
      const card = node("div", "", "went card"), actions = node("div", "", "actions");
      actions.append(button("Not yet", () => edit(plan)), button("We went", (event) => finish(plan, event.currentTarget), "primary"));
      card.append(node("strong", "Did you go to “" + plan.title + "”?"), node("span", "It was planned for " + say(plan.day, { weekday: "long", month: "short", day: "numeric" }) + "."), actions);
      parts.push(card);
    }
    parts.push(...now.map(ticket));
    if (ideas.length) parts.push(node("h2", "Someday"), ...ideas.map(ticket));
    if (!rows.length) parts.push(node("p", loaded ? "Nothing planned. Saw somewhere good? Save it here." : "Looking for your plans.", "empty-card"));
    byId("plan-list").replaceChildren(...parts);
    byId("ahead-count").textContent = rows.length || "";
  }

  async function load() {
    if (!viewer) return;
    const current = ++request;
    try {
      const { data, error } = await client.from("plans").select(columns).is("removed_at", null).is("went_at", null).order("created_at", { ascending: false }).limit(200);
      if (current !== request) return;
      if (error) throw error;
      const order = (plan) => plan.day ? plan.day + (plan.starts ?? "24") : "9999";
      rows = [...data].sort((a, b) => order(a).localeCompare(order(b)));
      loaded = true;
      byId("plan-message").textContent = "";
      render();
      changed();
    } catch {
      if (current === request) byId("plan-message").textContent = "Couldn’t load your plans. Open Days again to retry.";
    }
  }

  function open(id) {
    const plan = rows.find((item) => item.id === id);
    if (!plan) return;
    openId = id;
    byId("plan-title").textContent = plan.title;
    const facts = [];
    if (plan.day) facts.push(["When", say(plan.day, { weekday: "long", month: "long", day: "numeric" }) + (plan.starts ? ", " + sayTime(plan.starts) : ""), soon(plan.day)]);
    if (plan.place) facts.push(["Where", plan.place]);
    if (price(plan)) facts.push(["Price", price(plan), plan.price_seen ? "Seen " + say(plan.price_seen, { month: "short", day: "numeric", year: "numeric" }) + ". Check before you go." : ""]);
    byId("plan-facts").replaceChildren(...facts.flatMap(([name, value, extra]) => {
      const detail = node("dd", value);
      if (extra) detail.append(node("small", extra));
      return [node("dt", name), detail];
    }));
    const steps = plan.steps.split("\n").map((step) => step.trim()).filter(Boolean);
    byId("plan-steps").replaceChildren(...steps.map((step) => {
      // "6 pm Dinner" and "18:00 - Dinner" have a time in front. "2 tickets" doesn't.
      const found = step.match(/^(\d{1,2}(?::\d{2})?\s?(?:am|pm)|\d{1,2}:\d{2})\s*[-–:]?\s+(.+)$/i), item = node("li");
      if (found) item.append(node("b", /^\d{2}:\d{2}$/.test(found[1]) ? sayTime(found[1]) : found[1]), node("span", found[2]));
      else item.append(node("span", step));
      return item;
    }));
    byId("plan-steps").hidden = !steps.length;
    byId("plan-note").textContent = plan.note;
    byId("plan-note").hidden = !plan.note;
    const link = readPlanLink(plan.link), links = [];
    if (link) links.push([link.url, "Open on " + link.service]);
    if (plan.place || plan.latitude != null) links.push([mapUrl(plan), "Directions"]);
    byId("plan-links").replaceChildren(...links.map(([href, text]) => Object.assign(node("a", text), { href, target: "_blank", rel: "noopener noreferrer" })));
    byId("plan-links").hidden = !links.length;
    byId("plan-status").textContent = "";
    // Plans get moved up. One that was still ahead, or had no day, asks which day it was.
    byId("plan-went").textContent = !plan.day ? "We did this" : daysTo(plan.day) > 0 ? "We already went" : "We went";
    byId("plan-went").className = plan.day && daysTo(plan.day) > 0 ? "" : "primary";
    byId("plan-went").hidden = false;
    early.hidden = true;
    trays.open(sheet, holder(plan), "happy");
  }

  const early = byId("plan-early"), earlyDay = byId("plan-early-day");
  function went(plan, control) {
    if (plan.day && daysTo(plan.day) <= 0) return void finish(plan, control);
    control.hidden = true;
    earlyDay.max = earlyDay.value = today();
    early.hidden = false;
    earlyDay.focus({ preventScroll: true });
    early.scrollIntoView({ block: "nearest" });
  }
  early.addEventListener("submit", (event) => {
    event.preventDefault();
    const plan = opened();
    if (!plan) return;
    if (!earlyDay.value || earlyDay.value > today()) return void (byId("plan-status").textContent = "Pick today or a day before it.");
    void finish(plan, event.submitter ?? early.querySelector("button"), earlyDay.value);
  });
  async function finish(plan, control, day = plan.day) {
    const current = session;
    control.disabled = true;
    try {
      const { data, error } = await client.rpc("finish_plan", { p_id: plan.id, p_day: day });
      if (current !== session) return;
      if (error) throw error;
      feel.play("coin");
      await Promise.all([refreshDates(), load()]);
      if (current !== session) return;
      trays.swap(sheet);
      openAlbum(data);
      toast.show("Saved to your dates. Add the photos.");
    } catch {
      if (current !== session) return;
      const failed = "Couldn’t save it to your dates. Try again.";
      if (sheet.open) byId("plan-status").textContent = failed;
      else toast.show(failed);
    } finally {
      control.disabled = false;
    }
  }

  // Price, itinerary and note stay out of the way until someone wants them or the reader found one.
  const extras = byId("plan-extras");
  function unfold() {
    for (const button of extras.children) {
      const part = byId(button.dataset.add);
      if ([...part.querySelectorAll("textarea,input[type=text]")].some((field) => field.value)) part.hidden = false;
      button.hidden = !part.hidden;
    }
    extras.hidden = [...extras.children].every((button) => button.hidden);
  }
  for (const button of extras.children) button.onclick = () => {
    const part = byId(button.dataset.add);
    part.hidden = false;
    feel.play("tap");
    unfold();
    if (part === byId("plan-stops") && !partsList.children.length) return void addPart();
    part.querySelector("textarea:not([hidden]),input").focus();
  };

  /* The date in parts: a time and what happens, a row each. The rows write the plain steps text, which is what is saved. */
  const partsList = byId("plan-parts");
  // "6 pm Dinner" and "18:00 - Dinner" have a time in front. "2 tickets" doesn't.
  function splitStep(line) {
    const found = line.match(/^(\d{1,2})(?::(\d{2}))?\s?(am|pm)\s*[-–:]?\s+(.+)$/i) ?? line.match(/^(\d{1,2}):(\d{2})()\s*[-–:]?\s+(.+)$/);
    if (!found) return { time: "", what: line };
    let hour = Number(found[1]);
    const minute = Number(found[2] ?? 0), half = found[3]?.toLowerCase();
    if (minute > 59 || hour > 23 || (half && (hour < 1 || hour > 12))) return { time: "", what: line };
    if (half === "pm" && hour < 12) hour += 12;
    if (half === "am" && hour === 12) hour = 0;
    return { time: String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0"), what: found[4] };
  }
  function drawParts() {
    partsList.replaceChildren(...fields.steps.value.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 20).map((line) => partRow(splitStep(line))));
    byId("add-part").hidden = partsList.children.length >= 20;
  }
  function partRow({ time, what }) {
    const row = node("li", "", "part"), clock = document.createElement("input"), words = document.createElement("input"), drop = node("button", "", "round small");
    Object.assign(clock, { type: "time", value: time });
    Object.assign(words, { type: "text", value: what, maxLength: 180, placeholder: "What happens", autocomplete: "off", enterKeyHint: "next" });
    clock.setAttribute("aria-label", "Time, if there is one");
    words.setAttribute("aria-label", "What happens");
    drop.type = "button";
    drop.setAttribute("aria-label", "Remove this part");
    drop.insertAdjacentHTML("afterbegin", icon("close"));
    drop.onclick = () => {
      const near = row.nextElementSibling ?? row.previousElementSibling;
      row.remove();
      writeParts();
      byId("add-part").hidden = false;
      (near?.querySelector("input[type=text]") ?? byId("add-part")).focus();
      feel.play("tap");
    };
    clock.oninput = words.oninput = writeParts;
    // Enter in the last row starts the next one, the way a list in a notes app does.
    words.onkeydown = (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      if (row.nextElementSibling) row.nextElementSibling.querySelector("input[type=text]").focus();
      else if (words.value.trim()) addPart();
    };
    row.append(clock, words, drop);
    return row;
  }
  // Saved the way people write it, "6:30 pm Dinner", so a kept day's note and a widget read it as it is.
  const twelve = (value) => { const [hour, minute] = value.split(":").map(Number); return (hour % 12 || 12) + ":" + String(minute).padStart(2, "0") + " " + (hour < 12 ? "am" : "pm"); };
  function writeParts() {
    fields.steps.value = [...partsList.children].map((row) => {
      const [clock, words] = row.querySelectorAll("input"), what = words.value.trim();
      return what ? (clock.value ? twelve(clock.value) + " " : "") + what : "";
    }).filter(Boolean).join("\n").slice(0, 4000);
  }
  function addPart() {
    if (partsList.children.length >= 20) return;
    // A new part starts an hour after the last one with a time, so a quick plan needs one tap on the clock at most.
    // The first part starts when the date does.
    const last = [...partsList.querySelectorAll("input[type=time]")].map((input) => input.value).filter(Boolean).pop();
    const time = last ? String((Number(last.slice(0, 2)) + 1) % 24).padStart(2, "0") + last.slice(2) : partsList.children.length ? "" : fields.starts?.value ?? "";
    const row = partRow({ time, what: "" });
    partsList.append(row);
    byId("add-part").hidden = partsList.children.length >= 20;
    row.querySelector("input[type=text]").focus();
    feel.play("tap");
  }
  byId("add-part").onclick = addPart;
  function duplicate(typed) {
    offerReader(typed === true);
    const link = readPlanLink(fields.link.value)?.url, twin = link && rows.find((plan) => plan.link === link && plan.id !== draftId);
    byId("plan-twin").textContent = twin ? "Already saved as “" + twin.title + "”." : "";
  }
  const draft = trays.draft(editor, form, () => Boolean(viewer));
  let draftPin = null;
  editor.addEventListener("close", () => { draftPin = pin.value(); });
  function edit(plan, start) {
    if (saving) return;
    if (!plan && !start && !editing && draft.unsaved()) {
      pin.lend(byId("plan-pin"), draftPin);
      return trays.open(editor, people().me, "happy");
    }
    form.reset();
    editing = plan ?? null;
    draftId = plan?.id ?? crypto.randomUUID();
    unsent = false;
    const from = plan ?? start ?? {};
    for (const key of ["title", "link", "place", "day", "steps", "note", "price_low", "price_high"]) fields[key].value = from[key] ?? "";
    drawParts();
    fields.starts.value = from.starts?.slice(0, 5) ?? "";
    const currency = from.currency ?? "PHP";
    if (![...fields.currency.options].some((option) => option.value === currency)) fields.currency.add(new Option(currency, currency));
    fields.currency.value = currency;
    fields.price_for.value = from.price_for ?? "person";
    byId("plan-editor-title").textContent = plan ? "Edit plan" : "Plan a date";
    save.textContent = plan ? "Save changes" : "Save plan";
    byId("drop-plan").hidden = !plan;
    message.textContent = "";
    for (const button of extras.children) byId(button.dataset.add).hidden = true;
    byId("plan-link").hidden = !from.link;
    unfold();
    stopReading();
    pin.lend(byId("plan-pin"), from.latitude == null ? null : [from.latitude, from.longitude]);
    search.settle();
    draft.start();
    trays.swap(sheet);
    trays.open(editor, plan ? holder(plan) : people().me, "happy");
    // A link that was shared to the app is read right away. One on a saved plan was read before.
    duplicate(!plan);
  }

  /* Reading a post or a picture. It starts by itself, fills only what is empty, and nothing is saved until they save it. */
  const status = byId("read-status"), more = byId("read-more"), again = byId("read-link"), pictures = byId("read-images"), videos = byId("read-videos");
  const readers = [again, byId("read-pasted"), pictures, videos];
  const readable = /^(tiktok|instagram|facebook|youtube)$/;
  let reading = 0, readLink = "", soonRead = 0;
  const problems = {
    caption: "That post hides its caption. Paste it, or add a screenshot.",
    nothing: "Couldn’t find a date idea in that. Fill it in by hand.",
    unreadable: "Couldn’t read that one. Try the caption or a screenshot.",
    limit: "That’s 20 posts read today. Fill this one in by hand, or try tomorrow.",
    images: "Those pictures couldn’t be read. Try up to 4 of them.",
    map: "Couldn’t open that map link. Search the place by name instead.",
    setup: "Couldn’t find a day, place or price in that. Fill it in by hand.",
    pictures: "Reading the words in pictures isn’t switched on yet. Paste the caption instead.",
    credit: "The link reader is out of credit. Fill it in by hand.",
    busy: "The link reader is busy. Try again in a minute.",
    video: "Watching videos isn’t switched on yet. Add a screenshot of it instead.",
    "video-type": "That kind of video can’t be read. Try one saved as MP4 or MOV.",
    big: "That video is too long to read. Pick one under about two minutes, or add a screenshot."
  };
  // With a video reader, a post that hides its words can still be read from the video itself.
  const saveFirst = "That post hides its caption. Save the video to your phone and pick it under A video, or paste the caption.";
  function offerReader(typed) {
    const link = readPlanLink(fields.link.value), kind = link?.kind ?? "";
    clearTimeout(soonRead);
    again.hidden = true;
    // Other sites are never opened, so those start at the caption.
    more.hidden = !link || readable.test(kind) || kind === "maps";
    if (!link || !typed || link.url === readLink) return;
    if (kind === "maps") {
      const spot = readMapSpot(link.url);
      if (spot?.coords) { readLink = link.url; return void takeSpot(spot.name, spot.coords, "map link"); }
    } else if (!readable.test(kind)) return void (status.textContent = "This app can’t open " + link.service + ". Paste the words from the page, or add a screenshot.");
    // Reading costs a little, so it waits until the link stands still, and each link is read once.
    soonRead = setTimeout(() => { readLink = link.url; void read("link"); }, 500);
  }
  function takeSpot(name, coords, from) {
    const named = name && put("place", name);
    search.settle();
    pin.place(coords);
    status.textContent = (named || !fields.place.value.trim() ? "The place came from the " + from + ". " : "The pin came from the " + from + ". Your name for it stays. ") + (fields.title.value.trim() ? "" : "What will you do there?");
  }
  function stopReading() {
    reading += 1;
    clearTimeout(soonRead);
    readLink = "";
    filled.clear();
    byId("read-caption").value = pictures.value = videos.value = "";
    status.textContent = "";
    byId("reader").classList.remove("reading");
    for (const control of readers) control.disabled = false;
  }
  async function encode(file) {
    const picture = await shrink(file), bytes = new Uint8Array(await picture.arrayBuffer());
    let data = "";
    for (let i = 0; i < bytes.length; i += 32768) data += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return { type: "image/jpeg", data: btoa(data) };
  }
  // A field someone typed in is theirs. One the reader filled can be filled again by the next post.
  function put(key, value) {
    const now = fields[key].value.trim();
    if (!value || now && now !== filled.get(key)) return false;
    fields[key].value = value;
    filled.set(key, fields[key].value.trim());
    return true;
  }
  function fill({ draft, missing, several, from }) {
    const theirs = (key) => fields[key].value && fields[key].value !== filled.get(key), priced = theirs("price_low") || theirs("price_high");
    for (const key of ["title", "steps", "note"]) put(key, draft[key]);
    drawParts();
    if (draft.day && draft.day >= today() && put("day", draft.day) && draft.starts) put("starts", draft.starts);
    const placed = put("place", draft.place);
    if (!priced && draft.price_low != null) {
      fields.price_low.value = draft.price_low;
      fields.price_high.value = draft.price_high ?? "";
      if ([...fields.currency.options].some((option) => option.value === draft.currency)) fields.currency.value = draft.currency;
      else if (draft.currency) {
        fields.currency.add(new Option(draft.currency, draft.currency));
        fields.currency.value = draft.currency;
      }
      fields.price_for.value = draft.price_for;
      for (const key of ["price_low", "price_high"]) filled.set(key, fields[key].value);
    }
    unfold();
    // A name isn’t a spot yet. The map is asked, and they pick.
    if (placed && !pin.value()) void search.suggest(draft.place);
    feel.play("success");
    status.textContent = "Filled in from the " + from + ". Have a look before you save." + (several ? " The places are in the itinerary." : "") +
      (missing.length ? " Not mentioned: " + missing.join(", ") + "." : "");
  }
  async function read(what) {
    const caption = what === "caption" ? byId("read-caption").value.trim() : "", files = what === "pictures" ? [...pictures.files] : [];
    const film = what === "video" ? videos.files[0] : null;
    if (film && film.size > 45e6) {
      videos.value = "";
      status.textContent = problems.big;
      return;
    }
    if (what === "caption" && !caption) {
      status.textContent = "Paste the caption first.";
      return void byId("read-caption").focus();
    }
    if (files.length > 4) {
      status.textContent = problems.images;
      return;
    }
    const current = ++reading;
    for (const control of readers) control.disabled = true;
    again.hidden = true;
    byId("reader").classList.add("reading");
    status.textContent = film ? "Watching your video. It can take up to a minute…" : what === "pictures" ? files.length > 1 ? "Reading your pictures…" : "Reading your picture…" : what === "link" ? "Reading the " + (readPlanLink(fields.link.value)?.kind === "maps" ? "map link…" : "post…") : "Reading…";
    let result;
    try {
      const link = readPlanLink(fields.link.value);
      const images = files.length ? await Promise.all(files.map(encode)).catch(() => null) : [];
      if (!images) result = { problem: "images" };
      else if (film) {
        // The video goes as it is. It is read once and deleted, and nothing of it is kept.
        const { data, error } = await client.functions.invoke("read-link", { body: film, headers: { "Content-Type": film.type || "video/mp4" } });
        result = error ? { problem: error.context?.status === 413 ? "big" : error.context?.status === 404 ? "video" : "busy" } : data;
      } else if (what === "link" && link?.kind === "maps") {
        const map = await pin.openLink(link.url);
        result = map ? { map } : { problem: "map" };
      } else {
        const { data, error } = await client.functions.invoke("read-link", { body: what === "link" ? { link: link?.url } : { caption, images } });
        result = error ? { problem: error.context?.status === 404 ? "setup" : "busy" } : data;
      }
    } catch {
      result = { problem: "busy" };
    }
    // They closed the form or moved on to another plan while it was reading.
    if (current !== reading) return;
    for (const control of readers) control.disabled = false;
    byId("reader").classList.remove("reading");
    pictures.value = videos.value = "";
    if (result?.map?.coords) return takeSpot(result.map.name, result.map.coords, "map link");
    if (result?.map?.name) {
      if (put("place", result.map.name)) void search.suggest(result.map.name);
      return void (status.textContent = "The name came from the map link. Pick the right spot below.");
    }
    if (result?.draft) {
      more.hidden = true;
      fill(result);
      // Captions often leave the price or the place to the video itself.
      if (result.video && result.from === "post" && result.missing?.length && /^(tiktok|instagram|facebook)$/.test(readPlanLink(fields.link.value)?.kind ?? ""))
        status.textContent += " The video may say more: save it and pick it under A video.";
      return;
    }
    // When the reader couldn't, the phone reads the plain facts itself: from the post's words it sent back, or the caption pasted here.
    const guessed = guessPlan(result?.caption ?? caption, today());
    if (guessed) { more.hidden = true; return fill({ ...guessed, from: what === "link" ? "post" : "caption" }); }
    // A picture taken at the place still knows where it was, even when its words can't be read.
    if (files.length) {
      const spot = (await Promise.all(files.map(placeOf))).find(Boolean);
      if (current !== reading) return;
      if (spot) return takeSpot("", spot, "picture");
    }
    if (result?.problem === "setup" && files.length) result.problem = "pictures";
    status.textContent = !navigator.onLine ? "No connection. Fill it in by hand, or try again when you’re online." : result?.problem === "caption" && result.video ? saveFirst : problems[result?.problem] ?? problems.busy;
    if (["caption", "unreadable", "pictures"].includes(result?.problem)) more.hidden = false;
    else if (what === "link" && (!navigator.onLine || !["nothing", "limit", "setup", "credit", "map"].includes(result?.problem))) again.hidden = false;
  }
  again.onclick = () => void read("link");
  byId("read-pasted").onclick = () => void read("caption");
  pictures.onchange = () => { if (pictures.files.length) void read("pictures"); };
  videos.onchange = () => { if (videos.files.length) void read("video"); };
  const search = createPlaceSearch(fields.place, { near: pin.near, pick: pin.place, openLink: pin.openLink, empty: pin.drop });
  editor.addEventListener("close", stopReading);

  function readForm() {
    const text = (key) => fields[key].value.trim(), number = (key) => text(key) === "" ? null : Number(text(key).replaceAll(",", ""));
    const link = text("link") ? readPlanLink(text("link")) : null, spot = pin.value();
    const plan = {
      title: text("title"), link: link?.url ?? "", place: text("place"), latitude: spot?.[0] ?? null, longitude: spot?.[1] ?? null,
      day: text("day") || null, starts: text("day") && text("starts") ? text("starts") : null, price_low: number("price_low"), price_high: number("price_high"),
      currency: fields.currency.value, price_for: fields.price_for.value, steps: text("steps"), note: text("note")
    };
    if (!plan.title) return { field: "title", wrong: "Give it a name before saving." };
    if (text("link") && !link) return { field: "link", wrong: "That link doesn’t look right. It should start with https://" };
    if (text("starts") && !plan.day) return { field: "day", wrong: "Pick a day for that time, or clear the time." };
    for (const field of ["price_low", "price_high"]) {
      if (plan[field] != null && !(plan[field] >= 0 && plan[field] < 1e10)) return { field, wrong: "Use plain numbers for the price." };
    }
    plan.price_low ??= plan.price_high;
    if (plan.price_high != null && plan.price_high < plan.price_low) [plan.price_low, plan.price_high] = [plan.price_high, plan.price_low];
    if (plan.price_high === plan.price_low) plan.price_high = null;
    // The price is only as fresh as the last time someone changed it.
    const same = (key) => (editing[key] == null ? null : Number(editing[key])) === plan[key];
    const kept = editing && same("price_low") && same("price_high") && editing.currency === plan.currency;
    plan.price_seen = plan.price_low == null ? null : kept ? editing.price_seen : today();
    return { plan };
  }
  async function send(plan) {
    if (!editing) {
      const { error } = await client.from("plans").insert({ id: draftId, created_by: viewer, ...plan });
      // The first try may have been saved with only its answer lost.
      if (error && !(await client.from("plans").select("id").eq("id", draftId).maybeSingle()).data) throw error;
      notify({ news: "plan", ref: draftId });
      return "";
    }
    const { data, error } = await client.from("plans").update(plan).eq("id", editing.id).eq("version", editing.version).select("id").maybeSingle();
    if (error) throw error;
    if (data) return "";
    const latest = await client.from("plans").select(columns + ", removed_at").eq("id", editing.id).maybeSingle();
    if (latest.error) throw latest.error;
    if (!latest.data || latest.data.removed_at) return "This plan was just deleted. It’s in Us, under Photos, Recently deleted.";
    if (editing) editing = latest.data;
    return (people().them.name || "They") + " changed this while you were editing. Save again to use yours, or close to keep the other version.";
  }
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!viewer || saving) return;
    const current = session, { plan, field, wrong } = readForm();
    if (wrong) {
      message.textContent = wrong;
      fields[field].focus();
      return;
    }
    const updating = Boolean(editing);
    saving = save.disabled = true;
    message.textContent = "Saving…";
    try {
      const conflict = await send(plan);
      if (current !== session) return;
      unsent = false;
      if (conflict) {
        message.textContent = conflict;
        return;
      }
      draft.done();
      trays.close(editor);
      feel.play("success");
      toast.show(updating ? "Plan updated." : plan.day ? "It’s a date." : "Saved for someday.");
      await load();
    } catch {
      if (current !== session) return;
      unsent = !navigator.onLine;
      message.textContent = unsent ? "No connection. Keep this open and it saves when you’re back." : "Couldn’t save the plan. Try again.";
    } finally {
      if (current === session) saving = save.disabled = false;
    }
  });
  addEventListener("online", () => { if (unsent && editor.open) form.requestSubmit(); });

  const opened = () => rows.find((item) => item.id === openId);
  function drop(from, plan) {
    if (plan) remove({ from, kind: "plan", id: plan.id, title: "Delete “" + plan.title + "”?", said: "Plan deleted.", text: "It goes away on both phones.", done: load });
  }
  byId("new-plan").onclick = () => edit();
  byId("plan-edit").onclick = () => { if (opened()) edit(opened()); };
  byId("plan-went").onclick = (event) => { if (opened()) went(opened(), event.currentTarget); };
  byId("plan-delete").onclick = () => drop(sheet, opened());
  byId("drop-plan").onclick = () => drop(editor, editing);
  fields.link.addEventListener("input", () => duplicate(true));
  // The link that was just copied goes in by itself. Without one there is a field to paste into.
  byId("paste-plan").onclick = async () => {
    byId("plan-link").hidden = false;
    fields.link.focus();
    const link = await navigator.clipboard?.readText().then(readPlanLink, () => null);
    if (!link) return void (fields.link.value.trim() || (status.textContent = "Paste a link from TikTok, Instagram, Facebook or a map."));
    fields.link.value = link.url;
    fields.link.blur();
    duplicate(true);
  };
  trays.prepare(editor, () => saving);
  trays.prepare(sheet);

  return {
    start(userId) {
      if (viewer === userId) return;
      viewer = userId;
      session += 1;
      channel = client.channel("couple-plans").on("postgres_changes", { event: "*", schema: "public", table: "plans" }, () => void load()).subscribe();
      return load();
    },
    refresh: load,
    render() { if (viewer) render(); },
    all: () => rows,
    // What Today counts down to.
    next() {
      const plan = ahead()[0];
      return plan ? { id: plan.id, title: plan.title, day: plan.day, days: daysTo(plan.day), time: plan.starts ? sayTime(plan.starts) : "" } : null;
    },
    open,
    // A shared link opens a draft. Nothing is saved until they tap Save.
    draft(link) {
      const twin = rows.find((plan) => plan.link === link);
      if (!twin) return edit(null, { link });
      open(twin.id);
      toast.show("You already saved this one.");
    },
    // A date that turned out to be ahead. What was typed comes along, and still has to be saved.
    plan: (start) => edit(null, start),
    // Words another app shared, such as a copied caption, fill a new draft the same way a pasted caption does. Nothing is saved until Save.
    words(text) {
      edit(null, {});
      byId("read-caption").value = text.slice(0, 4000);
      void read("caption");
    },
    clear() {
      viewer = undefined;
      session += 1;
      request += 1;
      if (channel) void client.removeChannel(channel);
      channel = undefined;
      rows = [];
      loaded = saving = unsent = save.disabled = false;
      draft.done();
      editing = draftId = openId = null;
      form.reset();
      stopReading();
      for (const id of ["plan-list", "plan-title", "plan-facts", "plan-steps", "plan-note", "plan-links", "plan-status", "plan-message", "plan-error", "plan-twin", "ahead-count"]) byId(id).replaceChildren();
    }
  };
}
