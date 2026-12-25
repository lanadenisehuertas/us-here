"use strict";
// How full the storage is, and one file with everything in it. The file is made on this phone and goes nowhere else.
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let bit = 0; bit < 8; bit += 1) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(bytes) {
  let sum = 0xffffffff;
  for (const byte of bytes) sum = crcTable[(sum ^ byte) & 255] ^ (sum >>> 8);
  return (sum ^ 0xffffffff) >>> 0;
}
// A plain zip without compression, because photos don't get smaller. Adding a file keeps the browser's own Blob, not a second copy.
function createZip() {
  const parts = [], index = [], names = new Set();
  let size = 0, indexSize = 0;
  const record = (signature, fields) => {
    const view = new DataView(new ArrayBuffer(4 + fields.reduce((sum, [, width]) => sum + width, 0)));
    view.setUint32(0, signature, true);
    let at = 4;
    for (const [value, width] of fields) { if (width === 2) view.setUint16(at, value, true); else view.setUint32(at, value, true); at += width; }
    return view.buffer;
  };
  return {
    async add(name, blob, when = new Date()) {
      const [stem, ending] = [name.replace(/\.[^./]*$/, ""), name.match(/\.[^./]*$/)?.[0] ?? ""];
      for (let copy = 2; names.has(name.toLowerCase()); copy += 1) name = stem + " " + copy + ending;
      names.add(name.toLowerCase());
      const label = new TextEncoder().encode(name), sum = crc32(new Uint8Array(await blob.arrayBuffer()));
      const time = when.getHours() << 11 | when.getMinutes() << 5 | when.getSeconds() >> 1, day = Math.max(0, when.getFullYear() - 1980) << 9 | when.getMonth() + 1 << 5 | when.getDate();
      // 0x800 says that names are UTF-8.
      const shared = [[20, 2], [0x800, 2], [0, 2], [time, 2], [day, 2], [sum, 4], [blob.size, 4], [blob.size, 4], [label.length, 2], [0, 2]];
      index.push(record(0x02014b50, [[20, 2], ...shared, [0, 2], [0, 2], [0, 2], [0, 4], [size, 4]]), label);
      indexSize += 46 + label.length;
      parts.push(record(0x04034b50, shared), label, blob);
      size += 30 + label.length + blob.size;
      if (size > 4e9 || names.size > 65000) throw new Error("Too much for one file.");
    },
    finish: () => new Blob([...parts, ...index, record(0x06054b50, [[0, 2], [0, 2], [names.size, 2], [names.size, 2], [indexSize, 4], [size, 4], [0, 2]])], { type: "application/zip" })
  };
}

function createBackup(client, bucket, { limit, more, today, person, memories, answers }) {
  const byId = (id) => document.getElementById(id), button = byId("backup"), message = byId("backup-message"), meter = byId("storage-meter"), words = byId("storage-words");
  let run = 0, ready = null, link = "";
  const say = (bytes) => bytes < 1e6 ? "Under 1 MB" : bytes < 1e9 ? Math.round(bytes / 1e6) + " MB" : Number((bytes / 1e9).toFixed(1)) + " GB";
  const safe = (text) => text.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+|\.+$/g, "").slice(0, 60) || "Untitled";

  // Supabase answers with 1,000 rows at most, so everything is read in pages.
  async function rows(table, first, second) {
    const found = [];
    for (;;) {
      const { data, error } = await client.from(table).select("*").is("removed_at", null).order(first, { ascending: true }).order(second, { ascending: true }).range(found.length, found.length + 499);
      if (error) throw error;
      found.push(...data);
      if (data.length < 500) return found;
    }
  }
  function reset(text = "") {
    ready = null;
    if (link) URL.revokeObjectURL(link);
    link = "";
    button.querySelector("strong").firstChild.nodeValue = "Download everything";
    button.disabled = false;
    message.textContent = text;
  }
  async function make() {
    const mine = ++run, stopped = () => mine !== run;
    button.disabled = true;
    message.textContent = "Gathering…";
    try {
      const dates = await memories(), daily = await rows("daily_photos", "day", "user_id"), shots = await rows("day_shots", "taken_at", "id").catch(() => []);
      const [promises, plans, songs] = [await rows("promises", "created_at", "id"), await rows("plans", "created_at", "id"), await rows("music_shares", "created_at", "id")];
      const asks = await rows("asks", "created_at", "id"), questions = await answers();
      const { data: people, error: unnamed } = await client.rpc("pair_profiles");
      if (unnamed) throw unnamed;
      const since = await client.rpc("pair_since").then(({ data }) => data ?? null, () => null);
      if (stopped()) return;
      const files = new Map();
      for (const photo of daily) files.set(photo.photo_path, "Every day/" + photo.day + " " + safe(person(photo.user_id)) + ".jpg");
      // The others of a day are numbered by the time they were sent.
      const counted = new Map();
      for (const photo of [...shots].sort((a, b) => a.taken_at.localeCompare(b.taken_at))) {
        const name = photo.day + " " + safe(person(photo.user_id)), n = (counted.get(name) ?? 0) + 1;
        counted.set(name, n);
        files.set(photo.photo_path, "Every day/" + name + " (" + n + ").jpg");
      }
      for (const memory of dates) for (const photo of memory.photos ?? []) {
        if (!photo.removed_at && !files.has(photo.original_path)) files.set(photo.original_path, safe(memory.date + " " + memory.title) + "/" + safe(photo.filename));
      }
      const zip = createZip(), missing = [];
      let done = 0;
      for (const [path, name] of files) {
        const { data, error } = await bucket.download(path).catch((failure) => ({ error: failure }));
        if (stopped()) return;
        if (error || !data) missing.push(name); else await zip.add(name, data);
        done += 1;
        message.textContent = "Photo " + done + " of " + files.size + ". Keep this page open.";
      }
      if (missing.length && missing.length === files.size) throw new Error("No photos arrived.");
      await zip.add("us-here.json", new Blob([JSON.stringify({ saved: new Date().toISOString(), people, since, dates, daily, shots, promises, plans, songs, asks, questions, missing }, null, 2)]));
      if (stopped()) return;
      const file = zip.finish();
      ready = new File([file], "us-here-" + today() + ".zip", { type: "application/zip" });
      // Phones only open the save sheet straight from a tap, so saving is a second one.
      button.querySelector("strong").firstChild.nodeValue = "Save the file, " + say(file.size).replace("Under", "under");
      message.textContent = missing.length ? missing.length + (missing.length === 1 ? " photo" : " photos") + " didn’t load. The list is inside us-here.json." : "Ready. Nothing is missing.";
    } catch (error) {
      if (!stopped()) message.textContent = error.message === "Too much for one file." ? error.message : navigator.onLine ? "That stopped partway. Try again." : "No connection. Try again when you’re online.";
    } finally {
      if (!stopped()) button.disabled = false;
    }
  }
  async function save() {
    if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [ready] })) {
      try { await navigator.share({ files: [ready] }); } catch (error) { if (error.name !== "AbortError") message.textContent = "Couldn’t open the save sheet. Try again."; return; }
      return reset("Saved.");
    }
    // The Android app writes it into the phone's Downloads folder itself.
    if (native.here) {
      message.textContent = "Saving…";
      message.textContent = await native.save(ready) ? "Saved to Downloads." : "Couldn’t save it. Try again.";
      return;
    }
    link ||= URL.createObjectURL(ready);
    const anchor = document.createElement("a");
    anchor.href = link;
    anchor.download = ready.name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    message.textContent = "Check your downloads.";
  }
  button.onclick = () => void (ready ? save() : make());

  return {
    async measure() {
      const mine = run, ask = (name) => client.rpc(name).then((result) => result, (failure) => ({ error: failure }));
      const [{ data: near, error: unread }, { data: far, error: unknown }] = await Promise.all([ask("storage_used"), more ? ask("storage_far") : { data: 0 }]);
      if (mine !== run) return;
      // Daily photos and previews need the first store, so its own limit matters even when the second has plenty of room.
      const error = unread || unknown, data = near + far, room = limit + more, tight = near > limit * .8 || (more > 0 && far > more * .8);
      meter.hidden = Boolean(error);
      // A photo saved the usual way is about 1 MB, with its small copy.
      const left = Math.max(0, room - data) / 1e6, about = left < 100 ? Math.floor(left / 10) * 10 : left < 1e4 ? Math.floor(left / 100) * 100 : Math.floor(left / 1000) * 1000;
      words.textContent = error ? "Couldn’t check how much space is left." : say(data) + " of " + say(room) + ". " + (tight ? "Nearly full: save a copy, then make room." : "Room for " + about.toLocaleString("en-US") + " more.");
      if (error) return;
      const full = Math.min(100, Math.round(data / room * 100));
      meter.setAttribute("aria-valuenow", full);
      meter.firstElementChild.style.width = full + "%";
    },
    clear() { run += 1; reset(); words.textContent = ""; meter.hidden = true; }
  };
}
