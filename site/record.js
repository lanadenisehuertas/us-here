"use strict";
// Songs as records. A record spins while a short clip plays. Clips come from Apple's public catalog, only after someone taps play or looks for a song.
// Only the song's link, title or number leaves the phone. Never who sent it, a name or a photo.
const recordArt = (() => {
  const rings = [47, 43.5, 40, 36.5, 33, 29.5].map((r, n) => '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke="#fff" stroke-opacity="' + (n % 2 ? .07 : .15) + '" stroke-width=".8"/>').join("");
  return '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="50" fill="#17101f"/>' + rings +
    '<path d="M50 50 22 8A50 50 0 0 1 50 0ZM50 50l28 42a50 50 0 0 1-28 8Z" fill="#fff" opacity=".1"/></svg>' +
    '<span class="record-label"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M0 0h40v24Q20 12 0 24Z" fill="var(--them)"/><path d="M0 24Q20 12 40 24V40H0Z" fill="var(--me)"/></svg></span><i class="record-hole"></i>';
})();
function makeRecord(node) { node.innerHTML = '<span class="platter">' + recordArt + "</span>"; return node; }

function createRecords({ changed }) {
  // A tenth of a second of silence. An iPhone lets a page play sound later only if something started right on the tap.
  const silence = () => { const bytes = new Uint8Array(844); bytes.set([82, 73, 70, 70, 68, 3, 0, 0, 87, 65, 86, 69, 102, 109, 116, 32, 16, 0, 0, 0, 1, 0, 1, 0, 64, 31, 0, 0, 64, 31, 0, 0, 1, 0, 8, 0, 100, 97, 116, 97, 32, 3, 0, 0]); bytes.fill(128, 44); return URL.createObjectURL(new Blob([bytes], { type: "audio/wav" })); };
  const audio = new Audio();
  audio.preload = "none";
  let hush = null, state = { id: null, playing: false, loading: false, problem: "" }, request = 0;
  const known = new Map();

  async function get(url, signal = AbortSignal.timeout?.(9000)) {
    const reply = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal });
    // Apple refuses for a while after about 20 searches in a minute.
    if (!reply.ok) throw new Error(reply.status === 429 || reply.status === 403 ? "busy" : "offline");
    return reply.json();
  }
  const read = (row) => row?.previewUrl && /^https:\/\/[a-z0-9-]+\.itunes\.apple\.com\//.test(row.previewUrl) ? {
    clip: String(row.trackId), title: String(row.trackName ?? ""), artist: String(row.artistName ?? ""), sound: row.previewUrl, link: row.trackViewUrl ?? "",
    cover: /^https:\/\/[a-z0-9.-]+\.mzstatic\.com\//.test(row.artworkUrl100 ?? "") ? row.artworkUrl100.replace("100x100", "300x300") : ""
  } : null;
  // The same words give the same songs, so typing back and forth asks Apple only once. Apple answers about 20 searches a minute
  // from one phone, and a search it was sent counts even if nobody waits for it any more. So searches go one at a time, a search
  // that newer words overtook before its turn is skipped, and never more than 18 go in a minute.
  const searched = new Map(), asked = [], pool = new Map();
  let line = Promise.resolve(), newest = "";
  const termOf = (words) => words.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 120);
  function search(words, now = Date.now) {
    const term = termOf(words);
    newest = term;
    if (searched.has(term)) return searched.get(term);
    const run = line.then(async () => {
      if (newest !== term) throw new Error("skipped");
      while (asked.length && asked[0] <= now() - 60000) asked.shift();
      if (asked.length >= 18) await new Promise((done) => setTimeout(done, asked[0] + 60000 - now()));
      if (newest !== term) throw new Error("skipped");
      asked.push(now());
      const { results } = await get("https://itunes.apple.com/search?media=music&entity=song&limit=8&term=" + encodeURIComponent(term));
      const seen = new Set();
      const songs = results.map(read).filter((song) => { const key = song && (song.title + song.artist).toLowerCase(); return song && !seen.has(key) && seen.add(key); }).slice(0, 4);
      for (const song of results.map(read).filter(Boolean)) { pool.delete(song.clip); pool.set(song.clip, song); }
      while (pool.size > 200) pool.delete(pool.keys().next().value);
      return songs;
    });
    line = run.catch(() => {});
    searched.set(term, run);
    run.catch(() => searched.delete(term));
    if (searched.size > 40) searched.delete(searched.keys().next().value);
    return run;
  }
  // Songs already found that fit every typed word, so the list answers each letter at once while Apple is asked.
  const plain = (text) => text.toLowerCase().replace(/&/g, " and ").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  function near(words) {
    const want = plain(words).split(" ").filter(Boolean);
    if (!want.length) return [];
    const fits = [...pool.values()].reverse().filter((song) => { const has = plain(song.title + " " + song.artist).split(" "); return want.every((part) => has.some((word) => word.startsWith(part))); });
    const seen = new Set();
    return fits.filter((song) => { const key = (song.title + song.artist).toLowerCase(); return !seen.has(key) && seen.add(key); }).slice(0, 4);
  }
  // Opening the song tray starts the handshake with Apple's catalog and its clips, so the first search and the first clip don't wait for it.
  let warmed = 0;
  function warm() {
    if (Date.now() - warmed < 30000) return;
    warmed = Date.now();
    for (const [href, cross] of [["https://itunes.apple.com", "anonymous"], ["https://audio-ssl.itunes.apple.com", null]]) {
      document.head.querySelector('link[href="' + href + '"]')?.remove();
      const hint = Object.assign(document.createElement("link"), { rel: "preconnect", href });
      if (cross) hint.crossOrigin = cross;
      document.head.append(hint);
    }
  }
  async function lookup(id) {
    const { results } = await get("https://itunes.apple.com/lookup?entity=song&limit=2&id=" + id);
    return results.map(read).find(Boolean) ?? null;
  }
  const appleId = (link) => { const url = new URL(link); return url.searchParams.get("i") ?? url.pathname.match(/\/(\d+)\/?$/)?.[1]; };
  // What a pasted link could be. Apple says so itself. The other two only give a title, so the sender picks the right one.
  async function match(music) {
    if (music.service === "Apple Music") { const id = appleId(music.url), song = id && await lookup(id); return song ? [song] : []; }
    if (music.kind !== "track") return [];
    const from = music.service === "Spotify" ? "https://open.spotify.com/oembed?url=" + encodeURIComponent(music.url)
      : "https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + new URL(music.url).searchParams.get("v"));
    const { title, author_name } = await get(from);
    return title ? search(title.replace(/\s*[([].*$/, "") + (author_name ? " " + author_name.replace(/ - Topic$/, "") : "")) : [];
  }
  async function find(share) {
    if (known.has(share.id)) return known.get(share.id);
    const music = readMusicLink(share.link), id = share.clip ?? (music?.service === "Apple Music" ? appleId(music.url) : null);
    const song = id ? await lookup(id) : null;
    known.set(share.id, song);
    return song;
  }

  /* Turning. A record gets up to speed and slows down again instead of starting and stopping dead. */
  function turn(node, on) {
    if (!node || calmMotion.matches) return;
    if (!node.turning) {
      if (!on) return;
      node.turning = node.animate([{ transform: "rotate(0)" }, { transform: "rotate(360deg)" }], { duration: 2600, iterations: Infinity });
      node.turning.playbackRate = .01;
    }
    const spin = node.turning, from = spin.playbackRate, to = on ? 1 : 0, start = performance.now(), run = (node.run = (node.run ?? 0) + 1);
    if (on) spin.play();
    const tick = (now) => {
      if (node.run !== run) return;
      const part = Math.min(1, (now - start) / (on ? 700 : 900));
      spin.playbackRate = from + (to - from) * part;
      if (part < 1 && node.isConnected) requestAnimationFrame(tick); else if (!on) spin.pause();
    };
    requestAnimationFrame(tick);
  }
  function tell(next) { state = { ...state, ...next }; changed(state); }
  function stop() {
    request += 1;
    audio.pause();
    try { if (navigator.audioSession) navigator.audioSession.type = "ambient"; } catch {}
    if (state.playing || state.loading) tell({ playing: false, loading: false });
  }
  async function play(share, ready) {
    const mine = ++request;
    audio.pause();
    // Loud enough to be heard with the silent switch on, because someone just asked for it.
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
    hush ??= silence();
    audio.src = hush;
    void audio.play().catch(() => {});
    tell({ id: share.id, playing: false, loading: true, problem: "" });
    try {
      const song = ready ?? await find(share);
      if (mine !== request) return;
      if (!song) { stop(); return tell({ problem: "No clip for this one. It still opens in its app." }); }
      if (ready) known.set(share.id, ready);
      audio.src = song.sound;
      await audio.play();
      if (mine !== request) return;
      tell({ playing: true, loading: false });
    } catch (error) {
      if (mine !== request) return;
      stop();
      // The phone refused to start it without a fresh tap. Nobody asked for an error, so the play button just waits.
      if (error?.name === "NotAllowedError") return;
      tell({ problem: navigator.onLine ? "Couldn’t play it. Tap again." : "No connection, so no music." });
    }
  }
  audio.onended = () => { if (audio.src !== hush) stop(); };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState !== "visible") stop(); });
  addEventListener("pagehide", stop);
  return {
    match, search, near, find, play, stop, turn, warm,
    get state() { return state; },
    song: (id) => known.get(id) ?? null,
    part: () => state.playing && audio.duration ? audio.currentTime / audio.duration : 0,
    toggle(share, ready) { if (state.id === share.id && (state.playing || state.loading)) stop(); else void play(share, ready); },
    clear() { stop(); known.clear(); audio.removeAttribute("src"); state = { id: null, playing: false, loading: false, problem: "" }; }
  };
}
