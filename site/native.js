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
  return {
    here: Boolean(shell),
    save,
    takeShare,
    share(text) { if (!shell) return false; shell.share(String(text).slice(0, 2000)); return true; },
  };
})();
