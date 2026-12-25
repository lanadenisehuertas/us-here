"use strict";
// The widget tray in Us. It draws the real thing with widget-paint.js, so what you pick here is what the phone shows.
const widgetChoices = {
  layout: [["pair", "Both photos"], ["them", "Just theirs"], ["drawn", "Us, drawn"], ["count", "Countdown"], ["since", "Together"], ["days", "This month"], ["note", "Their note"], ["song", "Last song"], ["promise", "Promise"]],
  style: [["soft", "Soft", "Round and full of color"], ["dots", "Dots", "Dot matrix, for a Nothing phone"]],
  ground: [["dark", "Dark"], ["paper", "Light"], ["theirs", "Their color"], ["mine", "Your color"]],
  veil: [["", "Solid"], ["glass", "A little"], ["clear", "A lot"]],
  foot: [["since", "Together"], ["date", "Next date"], ["promise", "Promise"], ["kept", "Days kept"], ["none", "Nothing"]]
};
// Whole looks for one tap. Each one goes well together and differs from the others in what it shows and in how it looks.
const widgetSets = [
  ["Daily", { layout: "pair", style: "soft", ground: "dark", foot: "date" }], ["Love letter", { layout: "them-note", style: "soft", ground: "paper", foot: "none" }],
  ["Clear", { layout: "pair", style: "soft", ground: "dark-clear", foot: "since" }], ["Mixtape", { layout: "them-song", style: "soft", ground: "theirs", foot: "none" }],
  ["Dot matrix", { layout: "pair-days", style: "dots", ground: "dark", foot: "none" }], ["Day count", { layout: "since-drawn", style: "soft", ground: "mine", foot: "none" }],
  ["Next up", { layout: "count-pair", style: "soft", ground: "paper-glass", foot: "none" }], ["Pinky swear", { layout: "drawn-promise", style: "soft", ground: "theirs-clear", foot: "none" }],
  ["Quiet dots", { layout: "since-note", style: "dots", ground: "dark-clear", foot: "none" }], ["Our month", { layout: "days-drawn", style: "soft", ground: "mine-glass", foot: "none" }]
];
const widgetStart = { layout: "pair", ground: "dark", foot: "date", title: "us, here", style: "soft" };

// The canvas side of the pen that widget-paint.js draws with.
function canvasPen(paint) {
  const font = (size, bold) => { const wanted = (bold ? 850 : 650) + " " + size + "px Gabarito, sans-serif"; if (wanted !== canvasPen.font.get(paint)) { paint.font = wanted; canvasPen.font.set(paint, wanted); } };
  // The same few words are measured again and again until they fit, in every small picture.
  const measured = (text, size, bold) => {
    const key = (bold ? "b" : "") + size + " " + text;
    let wide = canvasPen.widths.get(key);
    if (wide === undefined) {
      if (canvasPen.widths.size > 3000) canvasPen.widths.clear();
      font(size, bold);
      canvasPen.widths.set(key, wide = paint.measureText(text).width);
    }
    return wide;
  };
  const shape = (x, y, w, h, round) => { paint.beginPath(); paint.roundRect(x, y, w, h, round); };
  return {
    box(x, y, w, h, round, color) { paint.fillStyle = color; shape(x, y, w, h, round); paint.fill(); },
    dot(x, y, r, color) { paint.fillStyle = color; paint.beginPath(); paint.arc(x, y, r, 0, Math.PI * 2); paint.fill(); },
    width: measured,
    words(text, x, middle, size, color, bold) { font(size, bold); paint.fillStyle = color; paint.textBaseline = "middle"; paint.fillText(text, x, middle + size * .04); },
    picture(image, x, y, w, h, round, whole) {
      const iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height, scale = (whole ? Math.min : Math.max)(w / iw, h / ih);
      paint.save();
      shape(x, y, w, h, round);
      paint.clip();
      paint.drawImage(image, x + (w - iw * scale) / 2, whole ? y + h - ih * scale : y + (h - ih * scale) / 2, iw * scale, ih * scale);
      paint.restore();
    }
  };
}
canvasPen.widths = new Map();
canvasPen.font = new WeakMap();
// Until the app's own font is there, everything measures differently.
document.fonts?.addEventListener?.("loadingdone", () => canvasPen.widths.clear());
function drawWidget(canvas, width, height, data, button) {
  const sharp = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = width * sharp;
  canvas.height = height * sharp;
  const paint = canvas.getContext("2d");
  canvasPen.font.delete(paint);
  paint.scale(sharp, sharp);
  if (button) paintButton(canvasPen(paint), width, height, data, button); else paintWidget(canvasPen(paint), width, height, data);
}

function createWidget(client, { people, data, settings, go }) {
  const byId = (id) => document.getElementById(id);
  const group = byId("widget-sheet"), canvas = byId("widget-view"), title = byId("widget-title"), message = byId("widget-message"), copy = byId("copy-iphone");
  const lists = [["layout", "widget-layouts"], ["beside", "widget-besides"], ["ground", "widget-grounds"], ["veil", "widget-veils"], ["foot", "widget-feet"], ["style", "widget-styles"]];
  let owner = null, look = { ...widgetStart }, ready = false, wide = true, drawing = null, drawnOf = "", savedOf = null, extra = {}, timer = 0, script = null, saving = Promise.resolve();

  /* The two of you, as one small picture both phones can show */
  const outfit = () => {
    let sum = 7;
    for (const letter of JSON.stringify([people().them.look, people().them.color, people().me.look, people().me.color])) sum = (sum * 31 + letter.charCodeAt(0)) % 4294967291;
    return "v2-" + sum.toString(36);
  };
  async function sketch() {
    const of = outfit(), person = owner;
    if (drawnOf !== of) {
      const { them, me } = people(), bust = (one, x) => '<g transform="translate(' + x + ' 60) scale(.8)">' + avatarMarkup(one.look ?? starterLook, one.color, { body: "bust", y: .15 }) + "</g>";
      const url = URL.createObjectURL(new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300" viewBox="0 0 300 150">' + bust(them, 82) + bust(me, 218) + "</svg>"], { type: "image/svg+xml" }));
      try {
        const image = new Image(), sheet = document.createElement("canvas");
        await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url; });
        sheet.width = 600;
        sheet.height = 300;
        sheet.getContext("2d").drawImage(image, 0, 0, 600, 300);
        if (person !== owner || of !== outfit()) return;
        drawing = sheet;
        drawnOf = of;
      } finally { URL.revokeObjectURL(url); }
      paint();
    }
    if (!ready || !shows().includes("drawn") || savedOf === of) return;
    const { error } = await client.rpc("save_widget_drawing", { p_drawn: drawing.toDataURL("image/png").split(",")[1], p_of: of });
    if (person === owner && !error) savedOf = of;
  }

  const shows = () => look.layout.split("-");
  // Theirs is in "both photos" already.
  const same = (one, other) => one === other || ["pair", "them"].includes(one) && ["pair", "them"].includes(other);
  function facts() { return { ...data(), ...extra, look, drawing }; }
  function paint() {
    if (!owner || !group.open) return;
    const now = facts(), size = wide ? [338, 158] : [158, 158];
    canvas.classList.toggle("small", !wide);
    drawWidget(canvas, ...size, now);
    canvas.setAttribute("aria-label", "Your widget. " + widgetLabel(now));
    // Signing out empties every picture. One that was still waiting must not bring a photo back.
    const person = owner, small = (button, ...how) => { const picture = button.querySelector("canvas"); whenNear(picture, () => { if (owner && owner === person) drawWidget(picture, ...how); }); };
    for (const button of byId("widget-layouts").children) small(button, 158, 158, { ...now, look: { ...look, layout: button.dataset.value, foot: "none" } });
    for (const [at, [, set]] of widgetSets.entries()) small(byId("widget-sets").children[at], 338, 158, { ...now, look: { ...look, ...set } });
    for (const button of byId("widget-styles").children) small(button, 158, 158, { ...now, look: { ...look, style: button.dataset.value } });
    for (const button of byId("widget-buttons").children) small(button, 60, 60, now, button.dataset.kind);
    const [, how] = parts();
    group.toggleAttribute("data-clear", Boolean(how));
    for (const button of byId("widget-grounds").children) button.querySelector("i").style.setProperty("--fill", widgetTones({ ...now, look: { ...look, ground: button.dataset.value + (how && "-" + how) } })[how === "clear" ? "pill" : "sheet"]);
    veilHow();
  }
  // An iPhone widget can't look behind itself, so the script asks for the wallpaper. Said where it is picked, or it looks broken.
  const veilHow = () => { byId("widget-veil-how").hidden = !parts()[1] || byId("phone-iphone").hidden; };
  // The color and how see-through it is are two choices, kept as one word: "dark", "dark-glass" or "dark-clear".
  const parts = () => { const [ground, how = ""] = look.ground.split("-"); return [ground, how]; };
  function mark() {
    const [ground, veil] = parts(), [layout, beside = ""] = shows(), now = { ...look, ground, veil, layout, beside };
    for (const [key, list] of lists)
      for (const button of byId(list).children) button.setAttribute("aria-pressed", String(button.dataset.value === now[key]));
    for (const button of byId("widget-besides").children) button.hidden = same(button.dataset.value, layout);
    for (const [at, [, set]] of widgetSets.entries()) byId("widget-sets").children[at].setAttribute("aria-pressed", String(Object.keys(set).every((key) => set[key] === look[key])));
    byId("widget-feet").parentNode.hidden = Boolean(beside) || layout === "count" || layout === "since";
    if (document.activeElement !== title) title.value = look.title;
  }
  async function save() {
    const person = owner, wanted = { ...look };
    message.textContent = "";
    const asked = { p_layout: wanted.layout, p_ground: wanted.ground, p_foot: wanted.foot, p_title: wanted.title };
    const send = (body) => client.rpc("save_widget_look", body).then((result) => result, (failure) => ({ error: failure }));
    let { error } = await send({ ...asked, p_style: wanted.style });
    // Before widget-3.sql has run, the older function still takes the older choices.
    if (error?.code === "PGRST202") ({ error } = await send(asked));
    if (person !== owner) return;
    // Something newer was picked meanwhile, so its own save will answer.
    if (Object.keys(wanted).some((key) => wanted[key] !== look[key])) return;
    message.textContent = error?.code === "23514" ? "This look needs widget-4.sql. Run it once in your database, then pick it again." : error ? "Didn’t save. Check your connection and pick it again." : "Saved. Your home screen follows soon.";
    if (!error) await sketch().catch(() => {});
  }
  // Quick taps end up as one save, and saves never overtake each other.
  const change = (key, value) => wear({ [key]: value });
  function wear(picked) {
    if (Object.keys(picked).every((key) => look[key] === picked[key])) return;
    look = { ...look, ...picked };
    mark();
    paint();
    if (!ready) return;
    clearTimeout(timer);
    timer = setTimeout(() => { saving = saving.then(save); }, 500);
  }
  for (const [key, list] of lists) {
    byId(list).replaceChildren(...(key === "beside" ? [["", "Nothing"], ...widgetChoices.layout] : widgetChoices[key]).map(([value, words, more]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.value = value;
      if (key === "layout" || key === "style") button.append(Object.assign(document.createElement("canvas"), { ariaHidden: "true" }));
      if (key === "ground") button.append(document.createElement("i"));
      button.append(Object.assign(document.createElement("span"), { textContent: words }));
      if (more) button.lastChild.append(Object.assign(document.createElement("small"), { textContent: more }));
      button.onclick = () => {
        const [ground, veil] = parts(), [layout, beside] = shows();
        feel.play("pick");
        if (key === "layout") change("layout", beside && !same(value, beside) ? value + "-" + beside : value); else if (key === "beside") change("layout", layout + (value && "-" + value)); else if (key === "ground") change("ground", value + (veil && "-" + veil)); else if (key === "veil") change("ground", ground + (value && "-" + value)); else change(key, value);
      };
      return button;
    }));
  }
  byId("widget-sets").replaceChildren(...widgetSets.map(([name, set]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.toggleAttribute("data-clear", set.ground.includes("-"));
    button.append(Object.assign(document.createElement("canvas"), { ariaHidden: "true" }), Object.assign(document.createElement("span"), { textContent: name }));
    button.onclick = () => { feel.play("pick"); wear(set); };
    return button;
  }));
  // Tapping one here does what it does on the home screen, so it can be tried before it is added.
  byId("widget-buttons").replaceChildren(...Object.entries(widgetButtons).map(([kind, [name, place]]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.kind = kind;
    button.append(Object.assign(document.createElement("canvas"), { ariaHidden: "true" }), Object.assign(document.createElement("span"), { textContent: name }));
    button.setAttribute("aria-label", (insideAndroidApp ? "Add the " : "Try the ") + name + " widget");
    button.onclick = () => {
      // Inside our Android app a tap puts it on the home screen. Android still asks first.
      if (insideAndroidApp) { feel.play("tap"); location.href = "us-here://widgets?add=" + kind; return; }
      group.addEventListener("close", () => go(place), { once: true });
      trays.close(group);
    };
    return button;
  }));
  title.oninput = () => change("title", title.value.trim().slice(0, 14));
  title.onblur = mark;
  for (const button of byId("widget-size").children) button.onclick = () => {
    wide = button.dataset.size === "wide";
    for (const other of byId("widget-size").children) other.setAttribute("aria-pressed", String(other === button));
    feel.play("tap");
    paint();
  };

  /* The iPhone widget is one script. It holds this app's public address and key, never a password. */
  async function fetchScript() {
    if (!settings) return;
    const [painter, body] = await Promise.all(["./widget-paint.js", "./iphone-widget.js"].map((file) => fetch(file).then((reply) => { if (!reply.ok) throw new Error(file); return reply.text(); })));
    const fill = { __SITE__: location.origin + location.pathname, __URL__: settings.supabaseUrl, __KEY__: settings.supabaseKey, __ZONE__: settings.pairTimeZone };
    script = painter + "\n" + body.replace(/__(SITE|URL|KEY|ZONE)__/g, (name) => fill[name]);
  }
  copy.onclick = async () => {
    const say = byId("copy-message");
    if (!settings) return void (say.textContent = "This is the preview. It copies once you’re signed in to your own app.");
    try {
      // iPhones only allow a copy right on the tap, so the script is fetched when this tray opens.
      if (!script) throw new Error("not ready");
      await navigator.clipboard.writeText(script);
      say.textContent = "Copied. Paste it in Scriptable.";
      copy.hidden = true;
      byId("open-scriptable").hidden = false;
      feel.play("success");
    } catch {
      say.textContent = script ? "Couldn’t copy. Tap it once more." : "Couldn’t load it. Check your connection and tap again.";
      feel.play("error");
      if (!script) void fetchScript().catch(() => {});
    }
  };
  // What the other layouts show. Read only while this tray is open.
  async function gather() {
    const person = owner, facts = data(), first = facts.today.slice(0, 8) + "01", quiet = (query) => query.then(({ data: rows }) => rows ?? [], () => []);
    const [promises, notes, photos] = await Promise.all([
      quiet(client.from("promises").select("body,kept_at,removed_at,created_at").is("kept_at", null).is("removed_at", null).order("created_at", { ascending: false }).limit(1)),
      quiet(client.from("asks").select("*").eq("kind", "note").is("removed_at", null).order("send_at", { ascending: false }).limit(12)),
      quiet(client.from("daily_photos").select("day, user_id").gte("day", first).lte("day", facts.today).is("removed_at", null))
    ]);
    if (person !== owner) return;
    let month = "";
    for (let date = 1; date <= Number(facts.today.slice(8)); date += 1) {
      const day = facts.today.slice(0, 8) + String(date).padStart(2, "0"), sent = photos.filter((photo) => photo.day === day), mine = sent.some((photo) => photo.user_id === person), theirs = sent.some((photo) => photo.user_id !== person);
      month += facts.keptDays.includes(day) ? "k" : mine && theirs ? "b" : mine ? "m" : theirs ? "t" : "n";
    }
    extra = { promise: promises[0]?.body?.slice(0, 160) ?? "", note: notes.find((row) => row.from_user !== person)?.body ?? "", month };
    paint();
  }
  const android = /Android/.test(navigator.userAgent);
  function pickPhone(name) {
    for (const button of byId("widget-phone").children) button.setAttribute("aria-pressed", String(button.dataset.phone === name));
    byId("phone-iphone").hidden = name !== "iphone";
    byId("phone-android").hidden = name !== "android";
    veilHow();
  }
  for (const button of byId("widget-phone").children) button.onclick = () => { feel.play("tap"); pickPhone(button.dataset.phone); };
  pickPhone(android ? "android" : "iphone");
  if (insideAndroidApp) byId("widget-buttons-how").textContent = "Tap one to put it on your home screen.";
  byId("set-up-widgets").hidden = !insideAndroidApp;
  byId("get-first").hidden = insideAndroidApp;
  // An app from before 1.7 can't add the widgets that show one thing, so it offers the update instead.
  const stale = insideAndroidApp && !native.ownWidgets;
  byId("more-widgets").hidden = byId("more-widgets-name").hidden = stale;
  byId("get-widgets").hidden = (insideAndroidApp && !stale) || window.US_HERE?.androidApp !== true;
  if (stale) Object.assign(byId("get-widgets"), { textContent: "Update the app", href: native.download() });
  trays.prepare(group);
  byId("open-widgets").onclick = () => {
    if (!owner) return;
    copy.hidden = false;
    byId("open-scriptable").hidden = true;
    byId("copy-message").textContent = "";
    trays.open(group, people().them, "happy");
    paint();
    void document.fonts?.ready.then(paint);
    void sketch().catch(() => {});
    if (!script) void fetchScript().catch(() => {});
    void gather();
  };

  return {
    async start(userId) {
      if (owner === userId) return;
      owner = userId;
      const { data: rows, error } = await client.rpc("widget_look").then((result) => result, (failure) => ({ error: failure }));
      if (owner !== userId) return;
      // Without widget-2.sql the editor still shows the plain widget, it just can't be changed.
      byId("widget-editor").hidden = Boolean(error);
      if (error) return;
      const { drawn_of, ...found } = rows?.[0] ?? {};
      look = { ...widgetStart, ...found };
      savedOf = drawn_of ?? null;
      ready = true;
      mark();
      paint();
      if (shows().includes("drawn")) void sketch().catch(() => {});
    },
    // New clothes or colors: redraw, and send the new picture only if the widget shows it.
    dressed() { if (owner && (group.open || look.layout === "drawn")) void sketch().catch(() => {}); },
    paint,
    clear() {
      clearTimeout(timer);
      owner = null;
      ready = false;
      look = { ...widgetStart };
      drawing = savedOf = null;
      drawnOf = "";
      extra = {};
      for (const sheet of group.querySelectorAll("canvas")) sheet.width = sheet.height = 0;
      canvas.setAttribute("aria-label", "Your widget");
      message.textContent = byId("copy-message").textContent = title.value = "";
    }
  };
}
