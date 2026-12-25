"use strict";
// Notifications for this phone. Off until someone taps the button, and dropped again on sign-out.
// asked() says whether this phone was asked before, and asked(true or false) keeps it.
function createNotices(client, { key, preview, open, asked }) {
  const box = document.getElementById("notices"), button = document.getElementById("notice-button"), message = document.getElementById("notice-message");
  const choices = document.getElementById("notice-choices"), photo = document.getElementById("notice-photo"), evening = document.getElementById("notice-evening");
  const hour = document.getElementById("notice-hour"), nudge = document.getElementById("notice-nudge"), state = document.getElementById("notice-state");
  const news = document.getElementById("notice-news");
  // Times are kept as "19:30". They count on the couple's clock, the same one that ends the day.
  const sayTime = (value) => { const [on, past] = value.split(":").map(Number); return (on % 12 || 12) + (past ? ":" + String(past).padStart(2, "0") : "") + (on < 12 ? " AM" : " PM"); };
  hour.value = "19:00";
  let kept = hour.value;
  // The Android app draws the page in a web view, which has no web pushes: there the app gets them through Firebase.
  const app = native.here;
  const able = preview || app || ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window);
  const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  let owner = null, on = false, working = false, address = null, off = false, starting = Promise.resolve();

  function show(text = "") {
    box.hidden = !key && !preview;
    choices.hidden = !on;
    button.textContent = on ? "Turn off on this phone" : "Turn on notifications";
    button.disabled = working;
    message.textContent = text;
    state.textContent = !on ? "Off" : evening.checked ? sayTime(kept) : "On";
  }
  const subscription = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();
  async function saveAddress(endpoint, p256dh, auth) {
    const { error } = await client.rpc("save_notice_device", { p_endpoint: endpoint, p_key: p256dh, p_auth: auth });
    if (error) throw error;
  }
  async function save(found) {
    const { endpoint, keys } = found.toJSON();
    await saveAddress(endpoint, keys.p256dh, keys.auth);
  }
  // In the Android app. Every way it can go wrong says what to do next.
  async function turnOnApp() {
    const said = await native.push("ask");
    if (said.state === "blocked" && said.reason === "settings") {
      native.pushSettings();
      return "Allow notifications for Us, Here in the settings that just opened, then tap this again.";
    }
    if (said.state === "blocked") return "Notifications stay off. Tap again if you change your mind.";
    if (said.state !== "ready" || !said.token) {
      if (said.reason === "old") return "Get the newest app from the site first. This one can’t show notifications.";
      if (said.reason === "setup") return "This copy of the app can’t show notifications yet.";
      return navigator.onLine ? "Google didn’t answer. Try again in a minute." : "No connection. Try again when you’re online.";
    }
    await saveAddress("fcm:" + said.token, "fcm", "fcm");
    address = "fcm:" + said.token;
    on = true;
    await loadChoices();
    return "On for this phone.";
  }
  async function loadChoices() {
    const person = owner, { data, error } = await client.rpc("notice_settings");
    if (error || person !== owner) return;
    photo.checked = data[0].photo;
    evening.checked = data[0].evening;
    hour.value = kept = data[0].remind_at?.slice(0, 5) ?? String(data[0].remind_hour ?? 19).padStart(2, "0") + ":00";
    nudge.checked = data[0].nudge ?? true;
    news.checked = data[0].news ?? true;
  }

  async function turnOn() {
    if (!able) return installed || !/iPhone|iPad/.test(navigator.userAgent) ? "This browser can’t show notifications." : "Add the app to your home screen first, then turn this on there.";
    if (app && !preview) return turnOnApp();
    if (!preview) {
      const allowed = await Notification.requestPermission();
      if (allowed === "denied") return "Notifications are blocked. Allow them for this app in your phone’s settings.";
      if (allowed !== "granted") return "";
      const { pushManager } = await navigator.serviceWorker.ready;
      const options = { userVisibleOnly: true, applicationServerKey: key };
      let found;
      try {
        found = await pushManager.subscribe(options);
      } catch {
        // A subscription made with an older key has to go before a new one fits.
        await (await pushManager.getSubscription())?.unsubscribe();
        found = await pushManager.subscribe(options);
      }
      await save(found);
    }
    on = true;
    await loadChoices();
    return "On for this phone.";
  }
  async function turnOff() {
    if (app && !preview) {
      // Without its token the phone hears nothing more, even if the server can't be reached now. The server forgets it at the next send.
      native.pushOff();
      const gone = address;
      address = null;
      if (gone) await client.rpc("drop_notice_device", { p_endpoint: gone }).then(() => {}, () => {});
    } else if (!preview) {
      const found = await subscription();
      if (found) {
        // Unsubscribing here is enough to stop messages, even if the server can't be reached.
        const gone = await found.unsubscribe();
        const { error } = await client.rpc("drop_notice_device", { p_endpoint: found.endpoint });
        if (!gone && error) throw error;
      }
    }
    on = false;
    return "Off for this phone.";
  }
  async function flip() {
    if (working) return;
    working = true;
    // Whoever tapped this once knows where it is, so nothing brings it up again.
    asked(true);
    show(on ? "Turning off…" : "Turning on…");
    let text;
    try {
      text = await (on ? turnOff() : turnOn());
    } catch {
      text = navigator.onLine ? "That didn’t work. Try again." : "No connection. Try again when you’re online.";
    }
    working = false;
    show(text);
  }
  button.onclick = () => void flip();
  async function choose() {
    // The job runs every five minutes, so the last few before midnight would slip into the next day.
    if (!/^\d\d:\d\d/.test(hour.value)) hour.value = kept;
    if (hour.value > "23:50") hour.value = "23:50";
    const time = hour.value.slice(0, 5), person = owner, choices = { p_photo: photo.checked, p_evening: evening.checked, p_at: time, p_nudge: nudge.checked };
    let { error } = await client.rpc("save_notice_time", { ...choices, p_news: news.checked }).then((result) => result, (failure) => ({ error: failure }));
    // Before notices-4.sql has run there is no switch for news yet, so the rest is saved alone.
    if (error?.code === "PGRST202") ({ error } = await client.rpc("save_notice_time", choices).then((result) => result, (failure) => ({ error: failure })));
    if (person !== owner) return;
    if (!error) kept = time;
    show(error ? "Couldn’t save that. Try again." : "Saved.");
    if (error) void loadChoices().then(() => show(message.textContent), () => {});
  }
  // A time field reports every turn of its wheel, so it is saved once it has settled.
  let settling = 0;
  hour.onchange = () => { clearTimeout(settling); settling = setTimeout(() => { if (owner) void choose(); }, 500); };
  photo.onchange = evening.onchange = nudge.onchange = news.onchange = () => void choose();

  async function begin(id) {
    owner = id;
    on = off = false;
    show();
    if (preview || !able || !key) return;
    if (app) {
      try {
        // The app's token changes now and then too, and a phone that turned them off in its settings is off here as well.
        const said = await native.push("quiet");
        if (owner !== id) return;
        off = said.state === "off";
        if (said.state !== "ready" || !said.token) return;
        await saveAddress("fcm:" + said.token, "fcm", "fcm");
        address = "fcm:" + said.token;
        if (owner !== id) return;
        on = true;
        await loadChoices();
        if (owner === id) show();
      } catch {}
      return;
    }
    if (Notification.permission !== "granted") { off = Notification.permission === "default"; return; }
    try {
      // Push services change addresses now and then, so the current one is sent on every start.
      const found = await subscription();
      if (owner !== id) return;
      off = !found;
      if (!found) return;
      await save(found);
      if (owner !== id) return;
      on = true;
      await loadChoices();
      if (owner === id) show();
    } catch {}
  }

  if (!preview && "serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", ({ data }) => { if (owner && data?.open) open(data.open); });

  return {
    // Whether this copy of the app can send notifications at all.
    ready: Boolean(key || preview), sayTime,
    // Whether this phone can show them. A browser without them gets no question about them.
    able: able && Boolean(key || preview),
    // True once for a phone where they are off and nobody was asked: a new phone, or an app that was installed again.
    async unasked() {
      if (preview || !able || !key || asked()) return false;
      await starting;
      return Boolean(owner) && off && !on && !working && !asked();
    },
    // From the welcome screens: pick a time and turn everything on in one tap.
    async remind(value) {
      if (!on) await flip();
      if (!on) return { on, text: message.textContent };
      hour.value = value;
      evening.checked = true;
      await choose();
      return { on, text: message.textContent };
    },
    // One a day. The database says no when it isn't needed, and the reason comes back.
    async nudge() {
      const { data, error } = await client.functions.invoke("notify", { body: { nudge: true } }).then((result) => result, (failure) => ({ error: failure }));
      return error || !data ? "failed" : data.ok ? "sent" : data.reason;
    },
    start(id) { return starting = begin(id); },
    // An ask or an answer. Silent when notifications aren't set up, because the app itself shows both.
    tell(body) { if (!preview && key) void client.functions.invoke("notify", { body }).catch(() => {}); },
    // The other phone hears about the first photo of the day, and then about each one after it. If this fails, the photo is still there when they open the app.
    posted(path) { if (!preview && key) void client.functions.invoke("notify", { body: path ? { shot: path } : {} }).catch(() => {}); },
    // Before signing out, while the server still knows who this is.
    async leave() {
      if (preview || !able || !key || !app && Notification.permission !== "granted") return;
      // Signing out turns them off here, so the next sign-in may ask again.
      if (on) asked(false);
      await Promise.race([turnOff().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 4000))]);
    },
    clear() { owner = null; on = off = false; address = null; show(); }
  };
}
