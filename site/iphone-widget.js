// Us, Here on an iPhone home screen. It runs inside the free app Scriptable.
// It signs in on its own, asks for one small snapshot, and keeps the session in the iPhone's keychain. Photos stay off until you turn them on here.
const HOME = "__SITE__", BASE = "__URL__", KEY = "__KEY__", ZONE = "__ZONE__";
const SESSION = "us-here-session", PHOTOS = "us-here-photos", LAST = "us-here-last", WALL = "us-here-wall", SIZES = "us-here-sizes", BUTTON = "us-here-button";

const wide = (text, size, bold) => [...String(text)].reduce((sum, letter) => sum + (/[iljI.,:;'’!| ]/.test(letter) ? .3 : /[mwMW]/.test(letter) ? .9 : /[A-Z0-9]/.test(letter) ? .66 : .55), 0) * size * (bold ? 1.06 : 1);
// iPhones never let a widget look behind itself. A see-through one paints a blurry copy of your wallpaper first, taken from the spot where it sits.
// The copy is a small grid of colors, too coarse to make anything out in.
const COLUMNS = 24, ROWS = 52;
function behind(family, spot) {
  const wall = JSON.parse(read(WALL) ?? "null");
  if (!wall) return null;
  const screen = Device.screenSize(), wide = Math.min(screen.width, screen.height), high = Math.max(screen.width, screen.height), [small] = sizeOf("small"), [medium] = sizeOf("medium");
  const left = (wide - medium) / 2 + (family === "small" && spot.right ? medium - small : 0), top = high * (.095 + .234 * (family === "large" ? Math.min(1, spot.row) : spot.row));
  return {
    image: Image.fromData(Data.fromBase64String(wall.picture)), area: new Rect(-left, -top, wide, high),
    color(x, y) {
      const column = Math.max(0, Math.min(COLUMNS - 1.001, (left + x) / wide * COLUMNS - .5)), row = Math.max(0, Math.min(ROWS - 1.001, (top + y) / high * ROWS - .5)), c = Math.floor(column), r = Math.floor(row);
      const at = (dx, dy) => "#" + wall.colors.slice(((r + dy) * COLUMNS + c + dx) * 6).slice(0, 6);
      return hexToward(hexToward(at(0, 0), at(1, 0), column - c), hexToward(at(0, 1), at(1, 1), column - c), row - r);
    }
  };
}
function makePen(width, height, wall = null) {
  const paper = new DrawContext();
  paper.size = new Size(width, height);
  paper.respectScreenScale = true;
  paper.opaque = true;
  const rounded = (x, y, w, h, round) => { const path = new Path(); path.addRoundedRect(new Rect(x, y, w, h), round, round); return path; };
  // Colors may end in two more digits that say how solid they are.
  const solid = (color) => color.length > 7 ? parseInt(color.slice(7), 16) / 255 : 1, ink = (color) => new Color(color.slice(0, 7), solid(color));
  let ground = () => "#000000";
  return {
    paper,
    box(x, y, w, h, round, color) {
      if (!x && !y) {
        const base = color.slice(0, 7), thick = solid(color);
        if (wall && thick < 1) paper.drawImageInRect(wall.image, wall.area); else color = base;
        ground = (cx, cy) => wall && thick < 1 ? hexToward(wall.color(cx, cy), base, thick) : base;
      }
      paper.setFillColor(ink(color));
      paper.addPath(rounded(x, y, w, h, round));
      paper.fillPath();
    },
    dot(x, y, r, color) { paper.setFillColor(ink(color)); paper.fillEllipse(new Rect(x - r, y - r, r * 2, r * 2)); },
    width: wide,
    words(text, x, middle, size, color, bold) {
      paper.setFont(bold ? Font.heavyRoundedSystemFont(size) : Font.semiboldRoundedSystemFont(size));
      paper.setTextColor(new Color(color));
      paper.drawTextInRect(text, new Rect(x, middle - size * .62, width - x, size * 1.4));
    },
    picture(image, x, y, w, h, round, whole) {
      const scale = (whole ? Math.min : Math.max)(w / image.size.width, h / image.size.height), iw = image.size.width * scale, ih = image.size.height * scale;
      if (whole) return paper.drawImageInRect(image, new Rect(x + (w - iw) / 2, y + h - ih, iw, ih));
      // A small sheet of its own cuts off what sticks out. The corners are then painted over in the ground's color.
      const cut = new DrawContext();
      cut.size = new Size(w, h);
      cut.respectScreenScale = true;
      cut.drawImageInRect(image, new Rect((w - iw) / 2, (h - ih) / 2, iw, ih));
      paper.drawImageInRect(cut.getImage(), new Rect(x, y, w, h));
      for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
        const corner = new Path();
        paper.setFillColor(new Color(ground(cx, cy)));
        corner.move(new Point(cx - sx, cy - sy));
        corner.addLine(new Point(cx + sx * round, cy - sy));
        corner.addLine(new Point(cx + sx * round, cy));
        corner.addCurve(new Point(cx, cy + sy * round), new Point(cx + sx * round * .448, cy), new Point(cx, cy + sy * round * .448));
        corner.addLine(new Point(cx - sx, cy + sy * round));
        corner.closeSubpath();
        paper.addPath(corner);
        paper.fillPath();
      }
    }
  };
}

const read = (key) => Keychain.contains(key) ? Keychain.get(key) : null;
function forget() { for (const key of [SESSION, PHOTOS, LAST, WALL, SIZES, BUTTON]) if (Keychain.contains(key)) Keychain.remove(key); }
async function ask(path, { token, body, method = "POST" } = {}) {
  const request = new Request(BASE + path);
  request.method = method;
  request.timeoutInterval = 15;
  request.headers = { apikey: KEY, "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) };
  if (body) request.body = JSON.stringify(body);
  const text = await request.loadString();
  let found = null;
  try { found = JSON.parse(text); } catch {}
  return { status: request.response.statusCode, body: found };
}
function keep(session) { Keychain.set(SESSION, JSON.stringify({ access: session.access_token, refresh: session.refresh_token, until: Date.now() + (session.expires_in ?? 3600) * 1000 })); }
const ended = ["refresh_token_not_found", "refresh_token_already_used", "session_not_found", "session_expired", "user_not_found", "user_banned", "invalid_grant"];
async function token() {
  const session = JSON.parse(read(SESSION) ?? "null");
  if (!session) return null;
  if (session.until > Date.now() + 60000) return session.access;
  const reply = await ask("/auth/v1/token?grant_type=refresh_token", { body: { refresh_token: session.refresh } });
  if (reply.status === 200) { keep(reply.body); return reply.body.access_token; }
  if (reply.status < 500 && ended.includes(reply.body?.error_code ?? reply.body?.error)) {
    // Another copy of the widget may have renewed it a moment ago.
    const now = JSON.parse(read(SESSION) ?? "null");
    if (now && now.refresh !== session.refresh) return now.access;
    forget();
    return null;
  }
  throw new Error("offline");
}
// A number that was removed in the app turns into the first one.
const worn = (data, slot) => data.looks?.[slot] ?? data.look;
const today = () => { const part = new DateFormatter(); part.locale = "en_US_POSIX"; part.dateFormat = "yyyy-MM-dd"; return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date()) || part.string(new Date()); };
// One snapshot for every widget. slot is the number of the look to wear, also is one thing to show in place of what that look shows.
async function load(also = "", slot = 1) {
  let data = null;
  try {
    const access = await token();
    if (!access) return null;
    let reply = await ask("/rest/v1/rpc/widget_snapshot_all", { token: access, body: { p_also: also } });
    // A project without widget-6.sql has only the first look, and one without widget-5.sql only sends what that one shows.
    if (reply.status === 404 && also) reply = await ask("/rest/v1/rpc/widget_snapshot_with", { token: access, body: { p_also: also } });
    if (reply.status === 404) {
      also = "";
      reply = await ask("/rest/v1/rpc/widget_snapshot", { token: access, body: {} });
    }
    if (reply.body?.message === "Invite required") { forget(); return null; }
    if (reply.status !== 200) throw new Error("offline");
    data = reply.body;
    const { drawn, mine, theirs, ...rest } = data;
    // Kept for the times there's no connection. Never a photo or its address.
    Keychain.set(LAST, JSON.stringify({ ...rest, mine: Boolean(mine), theirs: Boolean(theirs) }));
    data.photos = {};
    if (read(PHOTOS) === "yes" && ["pair", "them", "count", "since"].some((kind) => (also || worn(data, slot)?.layout || "pair").split("-").includes(kind))) for (const who of ["mine", "theirs"]) {
      if (!data[who] || !/^[0-9a-f-]{36}\/daily\/\d{4}-\d\d-\d\d\/[0-9a-f-]{36}\.jpg$/.test(data[who])) continue;
      try {
        const request = new Request(BASE + "/storage/v1/object/authenticated/date-photos/" + data[who]);
        request.headers = { apikey: KEY, Authorization: "Bearer " + access };
        data.photos[who] = await request.loadImage();
      } catch {}
    }
    if (drawn) data.drawing = Image.fromData(Data.fromBase64String(drawn));
  } catch {
    data = JSON.parse(read(LAST) ?? "null");
    if (!data) throw new Error("offline");
    if (data.day !== today()) data.mine = data.theirs = false;
  }
  data.look = { layout: "pair", ground: "dark", foot: "date", title: "us, here", style: "soft", ...worn(data, slot), ...(also ? { layout: also } : {}) };
  data.today = today();
  data.date = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, weekday: "short", month: "short", day: "numeric" }).format(new Date());
  return data;
}
// iOS hands out some 40 to 70 refreshes a day and picks the moment itself. So they are asked for when something is likely to change:
// often while a photo is still missing, rarely at night, and right after midnight, when the new day starts empty.
function again(data) {
  const now = new Date(), [hour, minute] = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now).split(":").map(Number);
  const wait = !data ? 10 : hour < 6 ? 60 : data.mine && data.theirs ? 30 : 15, midnight = 1441 - hour * 60 - minute;
  return new Date(now.getTime() + Math.min(wait, midnight) * 60000);
}
function sizeOf(family) {
  // Widget sizes in points by screen width, from Apple's own table. Anything unknown uses a close match.
  const [small, medium, large] = { 320: [141, 292, 311], 375: [155, 329, 345], 390: [158, 338, 354], 393: [158, 338, 354], 402: [170, 364, 382], 414: [169, 360, 379], 428: [170, 364, 382], 430: [170, 364, 382], 440: [170, 364, 382] }[Math.min(Device.screenSize().width, Device.screenSize().height)] ?? [158, 338, 354];
  return family === "small" ? [small, small] : family === "large" ? [medium, large] : [medium, small];
}
function note(text) {
  const widget = new ListWidget();
  widget.backgroundColor = new Color("#0c0b0d");
  const line = widget.addText(text);
  line.font = Font.semiboldRoundedSystemFont(15);
  line.textColor = new Color("#f8f4f6");
  widget.url = URLScheme.forRunningScript();
  // Without this a widget that once had no connection could keep saying so for hours.
  widget.refreshAfterDate = again(null);
  return widget;
}
// A web address for one place in the app. iPhones open it in Safari, so sign in there once, too.
const place = (name) => HOME + "#open=" + name;
const wants = { photo: "photo", picture: "photo", pic: "photo", camera: "photo", note: "note", song: "song", music: "song", date: "date", plan: "date", ask: "ask", hug: "ask", buttons: "buttons", all: "buttons" };
// A widget that shows one thing of its own, whatever the app picked. These words win over the buttons' words.
const things = { them: "them", both: "pair", countdown: "count", together: "since", month: "days", letter: "note", record: "song", promise: "promise" };
const signs = { photo: "camera.fill", note: "note.text", song: "music.note", date: "calendar.badge.plus", ask: "heart.fill" };
// One-tap widgets need no connection. They only borrow the colors from last time.
function makeButtons(family, kind, spot) {
  const last = JSON.parse(read(LAST) ?? "{}"), widget = new ListWidget(), [width, height] = sizeOf(family), wall = behind(family, spot);
  widget.setPadding(0, 0, 0, 0);
  if (kind !== "buttons" || family === "small") {
    const one = kind === "buttons" ? "photo" : kind, pen = makePen(width, height, wall);
    paintButton(pen, width, height, last, one);
    widget.backgroundImage = pen.paper.getImage();
    widget.url = place(widgetButtons[one][1]);
    return widget;
  }
  const under = last.look?.style === "dots" ? "#0c0b0d" : "#f1e6fa", [chosen, how] = String(last.look?.ground ?? "dark").split("-"), sheet = makePen(width, height, wall);
  sheet.box(0, 0, width, height, 0, how ? hexGlass(under, widgetVeil(under, inkOn(under))) : under);
  widget.backgroundImage = sheet.paper.getImage();
  // On glass the row is what you see through. Each button keeps its own solid color.
  const plain = { ...last, look: { ...last.look, ground: chosen } };
  const gap = 8, each = Math.floor((width - 28 - gap * 4) / 5);
  widget.addSpacer();
  const row = widget.addStack();
  row.addSpacer();
  Object.entries(widgetButtons).forEach(([one, [name, where]], at) => {
    if (at) row.addSpacer(gap);
    const stack = row.addStack(), pen = makePen(each, each);
    stack.layoutVertically();
    stack.url = place(where);
    paintButton(pen, each, each, plain, one);
    const picture = stack.addImage(pen.paper.getImage());
    picture.imageSize = new Size(each, each);
    picture.cornerRadius = each * .34;
    stack.addSpacer(6);
    const label = stack.addStack();
    label.size = new Size(each, 18);
    const words = label.addText(name);
    words.font = Font.boldRoundedSystemFont(14);
    words.textColor = new Color(last.look?.style === "dots" ? "#f8f4f6" : "#2a1140");
  });
  row.addSpacer();
  widget.addSpacer();
  return widget;
}
// The lock screen is one color, drawn by iOS, so these are words and signs only.
async function makeLock(family, kind) {
  const widget = new ListWidget();
  widget.addAccessoryWidgetBackground = family === "accessoryCircular";
  if (signs[kind]) {
    const [name, where] = widgetButtons[kind];
    widget.url = place(where);
    if (family === "accessoryInline") { widget.addText(name); return widget; }
    const image = widget.addImage(SFSymbol.named(signs[kind]).image);
    image.imageSize = new Size(26, 26);
    image.tintColor = Color.white();
    image.centerAlignImage();
    if (family === "accessoryRectangular") { const words = widget.addText(name); words.font = Font.boldRoundedSystemFont(15); words.centerAlignText(); }
    return widget;
  }
  if (/^https:/.test(HOME)) widget.url = HOME;
  let data = null;
  try { data = await load(); } catch {}
  widget.refreshAfterDate = again(data);
  if (!data) { widget.addText("us, here"); return widget; }
  const { count: [number, words] } = widgetWords(data), line = (text, font) => { const added = widget.addText(text); added.font = font; added.lineLimit = 1; added.minimumScaleFactor = .6; return added; };
  if (family === "accessoryInline") widget.addText(number + " " + words);
  else if (family === "accessoryCircular") { line(number, Font.heavyRoundedSystemFont(24)).centerAlignText(); line(words.split(" ")[0], Font.semiboldRoundedSystemFont(11)).centerAlignText(); }
  else {
    line(number + " " + words, Font.heavyRoundedSystemFont(16));
    line(data.theirs ? (data.their_name || "They") + (data.their_name ? " is in" : "’re in") : "Waiting on " + (data.their_name || "them"), Font.semiboldRoundedSystemFont(14));
    line(data.mine ? "Yours is in" : "Your turn", Font.semiboldRoundedSystemFont(14));
  }
  return widget;
}
async function make(family, wanted) {
  // The menu keeps one choice for each size. A parameter on the widget itself wins, for two of the same size: "2", "photo", "month", "bottom right", "3 top left".
  const said = String(wanted || chosen()[family] || "").toLowerCase().split(/[\s,]+/), shown = said.map((word) => things[word]).find(Boolean), kind = shown ? null : said.map((word) => wants[word]).find(Boolean), slot = Number(said.find((word) => /^[1-6]$/.test(word)) ?? 1);
  const spot = { row: said.includes("bottom") ? 2 : said.includes("middle") ? 1 : 0, right: said.includes("right") };
  if (/^accessory/.test(family)) return makeLock(family, kind);
  if (kind) return makeButtons(family, kind, spot);
  let data;
  try { data = await load(shown, slot); } catch { return note("No connection. It tries again on its own."); }
  if (!data) return note("Tap to sign in.");
  const [width, height] = sizeOf(family), wall = behind(family, spot), [solid, how] = String(data.look.ground).split("-"), widget = new ListWidget();
  // Without a picture of the wallpaper nothing can shine through. It stays solid then and says what is missing.
  if (how && !wall) { data.look.ground = solid; data.hint = "Tap to add your wallpaper"; }
  const pen = makePen(width, height, wall);
  paintWidget(pen, width, height, data);
  widget.backgroundImage = pen.paper.getImage();
  widget.setPadding(0, 0, 0, 0);
  if (data.hint) widget.url = URLScheme.forRunningScript(); else if (/^https:/.test(HOME)) widget.url = HOME;
  widget.refreshAfterDate = again(data);
  // A tap on this always refreshes, whatever iOS has left for the day. It needs iOS 17 and a newer Scriptable.
  if (read(BUTTON) === "yes" && widget.addRefreshButton) {
    widget.setPadding(0, 0, 10, 12);
    widget.addSpacer();
    const corner = widget.addStack();
    corner.addSpacer();
    corner.addRefreshButton("↻");
  }
  return widget;
}
async function signIn() {
  const box = new Alert();
  box.title = "Us, Here";
  box.message = "Sign in once. Only this iPhone keeps it.";
  box.addTextField("Email");
  box.addSecureTextField("Password");
  box.addAction("Sign in");
  box.addCancelAction("Cancel");
  if (await box.presentAlert() !== 0) return false;
  const reply = await ask("/auth/v1/token?grant_type=password", { body: { email: box.textFieldValue(0).trim(), password: box.textFieldValue(1) } }).catch(() => ({ status: 0 }));
  if (reply.status === 200) { keep(reply.body); return true; }
  const no = new Alert();
  no.title = reply.status === 400 ? "That email or password didn’t match." : reply.status === 429 ? "Too many tries. Wait a minute." : "Couldn’t reach it. Check your connection.";
  no.addAction("OK");
  await no.presentAlert();
  return false;
}
async function say(title, message, button = "OK") {
  const box = new Alert();
  box.title = title;
  box.message = message;
  box.addAction(button);
  await box.presentAlert();
}
// One question with a few answers. Says which one was tapped, or -1.
async function pick(title, message, answers, way = "Back") {
  const box = new Alert();
  box.title = title;
  if (message) box.message = message;
  for (const answer of answers) box.addAction(answer);
  box.addCancelAction(way);
  return box.presentAlert();
}
const shows = [["Widget 1", ""], ["Their photo", "them"], ["Countdown to our next date", "countdown"], ["Days together", "together"], ["This month", "month"], ["Their latest note", "letter"], ["The latest song", "record"], ["A promise", "promise"], ["Photo button", "photo"], ["Note button", "note"], ["Song button", "song"], ["Date button", "date"], ["Ask button", "ask"], ["All five buttons", "buttons"]];
const families = ["small", "medium", "large"], present = { small: "presentSmall", medium: "presentMedium", large: "presentLarge" };
const chosen = () => JSON.parse(read(SIZES) ?? "{}");
// What each size shows, picked from a list instead of typed on the widget.
async function setSize() {
  const size = await pick("Which size?", "", ["Small", "Wide", "Large"]);
  if (size < 0) return;
  // The numbers of the widgets made in the app, as of the last time one of them loaded.
  const others = Object.keys(JSON.parse(read(LAST) ?? "{}").looks ?? {}).map((slot) => ["Widget " + slot, slot]);
  const family = families[size], offered = [shows[0], ...others, ...shows.slice(1).filter(([, kind]) => kind !== "buttons" || family !== "small")];
  const show = await pick("What does it show?", "For two of this size that differ, hold one, tap Edit Widget and type its number in Parameter, like 2. You make them in the app, under Widgets.", offered.map(([name]) => name));
  if (show < 0) return;
  const words = [offered[show][1]];
  // Only a see-through one has to know where it sits.
  if (read(WALL)) {
    const rows = family === "large" ? ["top", "bottom"] : ["top", "middle", "bottom"], row = await pick("Where does it sit?", "", rows.map((name) => name[0].toUpperCase() + name.slice(1)));
    if (row < 0) return;
    words.push(rows[row]);
    if (family === "small") {
      const side = await pick("Which side?", "", ["Left", "Right"]);
      if (side < 0) return;
      words.push(["left", "right"][side]);
    }
  }
  Keychain.set(SIZES, JSON.stringify({ ...chosen(), [family]: words.filter(Boolean).join(" ") }));
  await (await make(family))[present[family]]();
}
async function setWall() {
  await say("Your wallpaper", "First take a screenshot of an empty home screen page: hold the screen, swipe to the last page, then press the side and volume up buttons. Pick that picture next.", "Pick the picture");
  let picture;
  try { picture = await Photos.fromLibrary(); } catch { return; }
  const screen = Device.screenSize(), shape = Math.max(screen.width, screen.height) / Math.min(screen.width, screen.height);
  if (Math.abs(picture.size.height / picture.size.width - shape) > .03) return void await say("That isn’t a screenshot from this iPhone", "Take one of an empty home screen page, then pick it.");
  const less = new DrawContext();
  less.size = new Size(240, 520);
  less.respectScreenScale = false;
  less.drawImageInRect(picture, new Rect(0, 0, 240, 520));
  const view = new WebView();
  await view.loadHTML("<canvas></canvas>");
  const found = await view.evaluateJavaScript("(" + coarse + ")(" + JSON.stringify(Data.fromPNG(less.getImage()).toBase64String()) + "," + COLUMNS + "," + ROWS + ",completion)", true);
  if (!found) return void await say("Couldn’t read that picture", "Try it once more.");
  Keychain.set(WALL, JSON.stringify(found));
  await say("Done", "Pick a see-through look in the app, under Us, Widgets. Next, say where your widget sits.", "Next");
  await setSize();
}
// Runs in a blank page, because only a page can read a picture's colors. Nothing is loaded and nothing is sent.
function coarse(png, columns, rows, done) {
  const image = new Image();
  image.onerror = () => done(null);
  image.onload = () => {
    const sheet = document.createElement("canvas"), paint = sheet.getContext("2d");
    sheet.width = image.width;
    sheet.height = image.height;
    paint.drawImage(image, 0, 0);
    const dots = paint.getImageData(0, 0, image.width, image.height).data, w = image.width / columns, h = image.height / rows, tiny = new ImageData(columns, rows);
    let colors = "";
    for (let row = 0; row < rows; row += 1) for (let column = 0; column < columns; column += 1) {
      const sum = [0, 0, 0];
      let many = 0;
      // Each spot takes in its neighbors as well, so no edge survives.
      for (let y = Math.max(0, Math.round((row - 1) * h)); y < Math.min(image.height, Math.round((row + 2) * h)); y += 1) for (let x = Math.max(0, Math.round((column - 1) * w)); x < Math.min(image.width, Math.round((column + 2) * w)); x += 1) {
        for (let part = 0; part < 3; part += 1) sum[part] += dots[(y * image.width + x) * 4 + part];
        many += 1;
      }
      sum.forEach((part, at) => { const mean = Math.round(part / many); tiny.data[(row * columns + column) * 4 + at] = mean; colors += mean.toString(16).padStart(2, "0"); });
      tiny.data[(row * columns + column) * 4 + 3] = 255;
    }
    sheet.width = columns;
    sheet.height = rows;
    paint.putImageData(tiny, 0, 0);
    done({ colors, picture: sheet.toDataURL("image/png").split(",")[1] });
  };
  image.src = "data:image/png;base64," + png;
}
async function menu() {
  if (!read(SESSION) && !await signIn()) return;
  if (!read(WALL)) {
    const now = await load().catch(() => null);
    if (String(now?.look?.ground).includes("-") && await pick("Your widget is see-through", "iPhones don’t let a widget look behind itself. It needs a picture of your wallpaper once.", ["Add my wallpaper"], "Not now") === 0) await setWall();
  }
  for (;;) {
    const shown = read(PHOTOS) === "yes", box = new Alert();
    box.title = "Your widget";
    box.message = "To add it, hold your home screen and tap Edit, Add Widget, Scriptable. Then hold the new widget, tap Edit Widget and choose this script.\n\nIts style and colors come from the app, under Us, Widgets.";
    box.addAction("Choose what it shows");
    box.addAction("See it");
    box.addAction(shown ? "Hide photos" : "Show photos");
    box.addAction("See-through: set your wallpaper");
    const button = read(BUTTON) === "yes";
    box.addAction(button ? "Remove the refresh button" : "Add a refresh button");
    box.addDestructiveAction("Sign out and clear");
    box.addCancelAction("Done");
    const tapped = await box.presentAlert();
    if (tapped === 0) await setSize();
    else if (tapped === 1) {
      const family = families[await pick("Which size?", "", ["Small", "Wide", "Large"])];
      if (family) await (await make(family))[present[family]]();
    }
    else if (tapped === 2) Keychain.set(PHOTOS, shown ? "no" : "yes");
    else if (tapped === 3) await setWall();
    else if (tapped === 4) {
      if (!button && !new ListWidget().addRefreshButton) { await say("Update Scriptable first", "The refresh button needs the newest Scriptable from the App Store, and iOS 17 or later."); continue; }
      Keychain.set(BUTTON, button ? "no" : "yes");
      await say(button ? "Removed" : "Added", "Your widget changes at its next refresh.");
    }
    else if (tapped === 5) {
      const session = JSON.parse(read(SESSION) ?? "null");
      forget();
      if (session) await ask("/auth/v1/logout?scope=local", { token: session.access }).catch(() => {});
      return;
    } else return;
  }
}
if (config.runsInWidget || config.runsInAccessoryWidget) Script.setWidget(await make(config.widgetFamily, args.widgetParameter));
else await menu();
Script.complete();
