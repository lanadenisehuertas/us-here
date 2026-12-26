"use strict";
// The Android app draws this page itself and lends it a few things a browser can't do: put a photo or a video straight into the phone's gallery,
// open the phone's own share sheet, and hand over what another app shared. In a browser, or on an iPhone, none of this exists and every caller
// falls back to what it did before.
const native = (() => {
  const shell = typeof window !== "undefined" && window.UsHereApp && typeof window.UsHereApp.begin === "function" ? window.UsHereApp : null;
  // 768 KB is a multiple of 3, so every piece turns into base64 without padding and the app can decode each piece alone.
  const piece = 768 * 1024;
  async function save(file, name = file.name) {
    if (!shell) return false;
    const token = shell.begin(String(name).slice(0, 120), file.type || "application/octet-stream", file.size);
    if (!token) return false;
    try {
      for (let at = 0; at < file.size; at += piece) {
        const bytes = new Uint8Array(await file.slice(at, at + piece).arrayBuffer());
        let text = "";
        for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
        if (!shell.part(token, btoa(text))) return false;
      }
      return shell.end(token) === "saved";
    } catch {
      shell.drop(token);
      return false;
    }
  }
  // What another app shared: { text } or { photo: File }, once.
  function takeShare() {
    if (!shell) return null;
    let held = null;
    try { held = JSON.parse(shell.takeShare() || "null"); } catch { return null; }
    if (!held) return null;
    if (typeof held.text === "string") return { text: held.text.slice(0, 4000) };
    if (typeof held.data !== "string") return null;
    const bytes = Uint8Array.from(atob(held.data), (letter) => letter.charCodeAt(0));
    return { photo: new File([bytes], String(held.name || "shared.jpg").slice(0, 120), { type: /^image\/[\w.+-]+$/.test(held.type) ? held.type : "image/jpeg" }) };
  }
  // Notifications: a web view can't take web pushes, so the app gets them through Firebase. push("quiet") says how things are,
  // push("ask") asks the phone first. The answer is { state, reason, token }: ready with a token, off, blocked (reason settings when
  // only the phone's settings can allow them), or none with a reason: old (an app from before this), setup, token or browser.
  let waiting = null;
  if (shell) window.usHerePush = (text) => {
    const done = waiting;
    waiting = null;
    let said = { state: "none", reason: "token" };
    try { said = JSON.parse(text); } catch {}
    done?.(said);
  };
  function push(mode) {
    if (!shell) return Promise.resolve({ state: "none", reason: "browser" });
    if (typeof shell.pushOn !== "function") return Promise.resolve({ state: "none", reason: "old" });
    waiting?.({ state: "none", reason: "busy" });
    return new Promise((resolve) => {
      const finish = (said) => { clearTimeout(timer); resolve(said); };
      // The phone's question can stay open a while. Google's answer shouldn't take this long.
      const timer = setTimeout(() => { if (waiting !== finish) return; waiting = null; resolve({ state: "none", reason: "token" }); }, mode === "ask" ? 180000 : 20000);
      waiting = finish;
      shell.pushOn(mode);
    });
  }
  return {
    here: Boolean(shell),
    // 1.7 and later: widgets that each show one thing, and the camera straight from the photo button.
    ownWidgets: Boolean(shell && typeof shell.version === "function"),
    // The app's own version, from 1.7 on. Older ones say nothing.
    version() { try { return typeof shell?.version === "function" ? String(shell.version() || "") : ""; } catch { return ""; } },
    // True when this app is that version or newer.
    atLeast(wanted) {
      const parts = (text) => String(text).split(".").map((part) => parseInt(part, 10) || 0), mine = parts(this.version() || "0"), theirs = parts(wanted);
      for (let at = 0; at < Math.max(mine.length, theirs.length); at += 1) if ((mine[at] ?? 0) !== (theirs[at] ?? 0)) return (mine[at] ?? 0) > (theirs[at] ?? 0);
      return true;
    },
    // The app keeps only the site's https addresses for itself and sends the rest to the phone's browser, which downloads the new app.
    // The plain http address of the same file is one of the rest, and the site moves it to https on the way.
    download() { return shell ? "http://" + location.host + new URL("./us-here.apk", location.href).pathname : "./us-here.apk"; },
    save,
    takeShare,
    push,
    pushOff() { if (typeof shell?.pushOff === "function") shell.pushOff(); },
    pushSettings() { if (typeof shell?.pushSettings === "function") shell.pushSettings(); },
    share(text) { if (!shell) return false; shell.share(String(text).slice(0, 2000)); return true; },
  };
})();
