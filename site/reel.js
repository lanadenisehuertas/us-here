"use strict";
// Turns a film into a video as fast as this phone can, instead of filming it while it plays.
// A film is a function of time: draw(context, width, height, seconds). The phone's own encoders make H.264 and AAC, and the MP4 around them is written here.
// Where a browser has no such encoders, atlas.js films the canvas the slow way with journey.record().
const reel = (() => {
  const rate = 30, hertz = 48000, packet = 1024, tick = 512;
  const has = () => Boolean(window.VideoEncoder && window.AudioEncoder && window.VideoFrame && window.AudioData && window.OfflineAudioContext);
  const large = [1080, 1920], small = [720, 1280];
  const sound = { codec: "mp4a.40.2", sampleRate: hertz, numberOfChannels: 2, bitrate: 128000 };

  const asked = new Map();
  // The finest H.264 this phone can write at that size, or null.
  function able(size) {
    if (!has()) return Promise.resolve(null);
    if (!asked.has(size)) asked.set(size, (async () => {
      try {
        if (!(await window.AudioEncoder.isConfigSupported(sound)).supported) return null;
        for (const codec of ["avc1.640028", "avc1.4d0028", "avc1.42e028", "avc1.42001f"]) {
          const wanted = { codec, width: size[0], height: size[1], framerate: rate, bitrate: size === large ? 7e6 : 4e6, latencyMode: "quality", avc: { format: "avc" } };
          if ((await window.VideoEncoder.isConfigSupported(wanted).catch(() => null))?.supported) return wanted;
        }
      } catch {}
      return null;
    })());
    return asked.get(size);
  }

  /* The MP4 file: boxes in boxes, every number with its big end first. */
  const join = (parts) => {
    const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) { all.set(part, at); at += part.length; }
    return all;
  };
  const number = (size) => (...values) => {
    const all = new Uint8Array(values.length * size), view = new DataView(all.buffer);
    values.forEach((value, n) => size === 4 ? view.setUint32(n * 4, value) : size === 2 ? view.setUint16(n * 2, value) : view.setUint8(n, value));
    return all;
  };
  const u8 = number(1), u16 = number(2), u32 = number(4), word = (text) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
  const box = (name, ...parts) => { const inside = join(parts); return join([u32(inside.length + 8), word(name), inside]); };
  // A box with a version and flags in front.
  const full = (name, flags, ...parts) => box(name, u32(flags), ...parts);
  const same = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000];
  // Runs of equal numbers are written as "how many, which".
  const runs = (list) => { const found = []; for (const one of list) { const last = found.at(-1); if (last?.[1] === one) last[0] += 1; else found.push([1, one]); } return found; };
  const words = { bt709: 1, bt470bg: 5, smpte170m: 6, "iec61966-2-1": 13 };
  function colors({ primaries, transfer, matrix, fullRange } = {}) {
    return matrix ? [box("colr", word("nclx"), u16(words[primaries] ?? 1, words[transfer] ?? 1, words[matrix] ?? 1), u8(fullRange ? 128 : 0))] : [];
  }
  const tag = (kind, ...parts) => { const inside = join(parts); return join([u8(kind, inside.length), inside]); };

  // track: { samples: [{ data, key, late }], each, scale, media, head, kind }
  function file(tracks, seconds) {
    const now = Math.floor(Date.now() / 1000) + 2082844800, long = Math.round(seconds * 1000);
    // A second of picture, then the same second of sound, so a player never has to look far.
    const order = [], groups = tracks.map(() => []);
    for (let second = 0; second < Math.ceil(seconds) + 1; second += 1) tracks.forEach((track, t) => {
      const some = track.samples.filter((_, n) => Math.floor(n * track.each / track.scale) === second);
      if (some.length) { groups[t].push({ count: some.length, order: order.length }); order.push(some); }
    });
    const sizes = order.map((some) => some.reduce((sum, { data }) => sum + data.length, 0));
    const movie = (start) => {
      const places = [];
      sizes.reduce((at, size, n) => { places[n] = at; return at + size; }, start);
      return box("moov", full("mvhd", 0, u32(now, now, 1000, long, 0x10000), u16(0x100, 0), u32(0, 0, ...same, 0, 0, 0, 0, 0, 0, tracks.length + 1)), ...tracks.map((track, t) => {
        const { samples, each, scale } = track, chunks = groups[t], late = track.late ?? 0, moved = samples.some((one) => one.shift);
        const counts = chunks.map(({ count }, n) => [n + 1, count, 1]).filter(([, count], n, all) => !n || all[n - 1][1] !== count);
        return box("trak",
          full("tkhd", 3, u32(now, now, t + 1, 0, long, 0, 0), u16(0, 0, track.width ? 0 : 0x100, 0), u32(...same, (track.width ?? 0) * 65536, (track.height ?? 0) * 65536)),
          box("edts", full("elst", 0, u32(1, long, late), u16(1, 0))),
          box("mdia",
            full("mdhd", 0, u32(now, now, scale, samples.length * each), u16(0x55c4, 0)),
            full("hdlr", 0, u32(0), word(track.width ? "vide" : "soun"), u32(0, 0, 0), u8(0)),
            box("minf", track.width ? full("vmhd", 1, u16(0, 0, 0, 0)) : full("smhd", 0, u16(0, 0)), box("dinf", full("dref", 0, u32(1), full("url ", 1))),
              box("stbl", full("stsd", 0, u32(1), track.entry),
                full("stts", 0, u32(1, samples.length, each)),
                ...(moved ? [full("ctts", 0, u32(runs(samples.map(({ shift }) => shift + late)).length, ...runs(samples.map(({ shift }) => shift + late)).flat()))] : []),
                ...(track.width ? [full("stss", 0, u32(samples.filter(({ key }) => key).length, ...samples.flatMap(({ key }, n) => key ? [n + 1] : [])))] : []),
                full("stsc", 0, u32(counts.length, ...counts.flat())),
                full("stsz", 0, u32(0, samples.length, ...samples.map(({ data }) => data.length))),
                full("stco", 0, u32(chunks.length, ...chunks.map((chunk) => places[chunk.order])))))));
      }));
    };
    const kind = box("ftyp", word("isom"), u32(512), word("isomiso2avc1mp41")), size = movie(0).length;
    return new Blob([kind, movie(kind.length + size + 8), u32(sizes.reduce((sum, one) => sum + one, 8)), word("mdat"), ...order.flatMap((some) => some.map(({ data }) => data))], { type: "video/mp4" });
  }
  function picture({ width, height, description, colorSpace }) {
    return box("avc1", u8(0, 0, 0, 0, 0, 0), u16(1), u32(0, 0, 0, 0), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), box("avcC", new Uint8Array(description.buffer ?? description, description.byteOffset ?? 0, description.byteLength)), ...colors(colorSpace ?? undefined));
  }
  function speaker(description) {
    // Without a word from the encoder: AAC, 48000 a second, two channels.
    const how = description ? new Uint8Array(description.buffer ?? description, description.byteOffset ?? 0, description.byteLength) : u8(0x11, 0x90);
    return box("mp4a", u8(0, 0, 0, 0, 0, 0), u16(1), u32(0, 0), u16(2, 16, 0, 0), u32(hertz * 65536), full("esds", 0, tag(3, u16(0), u8(0), tag(4, u8(0x40, 0x15, 0, 0x18, 0), u32(sound.bitrate, sound.bitrate), tag(5, how)), tag(6, u8(2)))));
  }

  const copy = (chunk) => { const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); return data; };
  async function heard(buffer) {
    const samples = [];
    let how = null, wrong = null;
    const encoder = new window.AudioEncoder({ output(chunk, more) { how ??= more?.decoderConfig?.description; samples.push({ data: copy(chunk), key: true }); }, error(problem) { wrong = problem; } });
    encoder.configure(sound);
    const left = buffer.getChannelData(0), right = buffer.getChannelData(buffer.numberOfChannels > 1 ? 1 : 0), step = packet * 20;
    for (let at = 0; at < buffer.length && !wrong; at += step) {
      const frames = Math.min(step, buffer.length - at), data = new Float32Array(frames * 2);
      data.set(left.subarray(at, at + frames));
      data.set(right.subarray(at, at + frames), frames);
      const part = new window.AudioData({ format: "f32-planar", sampleRate: hertz, numberOfFrames: frames, numberOfChannels: 2, timestamp: Math.round(at / hertz * 1e6), data });
      encoder.encode(part);
      part.close();
    }
    await encoder.flush();
    encoder.close();
    if (wrong || !samples.length) throw wrong ?? new Error("sound");
    return { samples, each: packet, scale: hertz, entry: speaker(how) };
  }

  /* One video in the making. feed() makes one picture, for the moments nothing else needs the phone. rush() makes the rest as fast as it goes.
     An encoder works on one core, so the film is cut into parts and each gets its own. Every part begins with a whole picture, so they join without a seam. */
  async function make({ length, draw, track, wait, modest = false }) {
    const fine = modest ? null : await able(large), plain = await able(small);
    if (!fine && !plain) return null;
    const total = Math.round(length * rate), canvas = document.createElement("canvas"), context = canvas.getContext("2d", { alpha: false });
    let size = null, lanes = [], wrong = null, closed = false, loaded = false, rushing = null, tell = () => {};
    const shut = () => { for (const { encoder } of lanes) if (encoder.state !== "closed") encoder.close(); };
    function open(config, count) {
      shut();
      wrong = null;
      size = config;
      canvas.width = config.width;
      canvas.height = config.height;
      const mine = lanes = [];
      for (let n = 0; n < count; n += 1) {
        const lane = { at: Math.round(total * n / count), end: Math.round(total * (n + 1) / count), samples: [], how: null };
        lane.from = lane.at;
        lane.encoder = new window.VideoEncoder({
          output(chunk, more) { if (more?.decoderConfig?.description) lane.how ??= { ...more.decoderConfig, width: config.width, height: config.height }; lane.samples.push({ data: copy(chunk), key: chunk.type === "key", time: Math.round(chunk.timestamp * rate / 1e6) }); },
          error(problem) { if (lanes === mine) wrong = problem; }
        });
        lane.encoder.configure(config);
        mine.push(lane);
      }
    }
    const several = navigator.hardwareConcurrency >= 8 ? 4 : navigator.hardwareConcurrency >= 4 ? 3 : 1;
    try { open(fine ?? plain, several); } catch { open(fine ?? plain, 1); }
    // The sound takes a few seconds of its own, on another core. So it starts right away.
    const sounds = Promise.resolve(track()).then((buffer) => buffer && !closed ? heard(buffer) : null);
    sounds.catch(() => {});
    void Promise.resolve(wait).then(() => { loaded = true; });
    const made = () => lanes.reduce((sum, lane) => sum + lane.at - lane.from, 0);
    function feed() {
      if (closed || wrong || !loaded) return false;
      // The part that is furthest behind goes first, if its encoder has room.
      const lane = lanes.filter(({ at, end, encoder }) => at < end && encoder.encodeQueueSize < 3).sort((a, b) => a.at - a.from - b.at + b.from)[0];
      if (!lane) return false;
      draw(context, canvas.width, canvas.height, Math.min(length, lane.at / rate));
      const frame = new window.VideoFrame(canvas, { timestamp: Math.round(lane.at * 1e6 / rate), duration: Math.round(1e6 / rate) });
      lane.encoder.encode(frame, { keyFrame: (lane.at - lane.from) % (rate * 2) === 0 });
      frame.close();
      lane.at += 1;
      return true;
    }
    // A pause short enough not to count, long enough for a tap to get through. Timers would wait four times as long.
    const channel = new MessageChannel(), breath = () => new Promise((resolve) => { channel.port1.onmessage = resolve; channel.port2.postMessage(0); });
    const later = () => new Promise((resolve) => { const timer = setTimeout(resolve, 12); for (const { encoder } of lanes) encoder.addEventListener?.("dequeue", () => { clearTimeout(timer); resolve(); }, { once: true }); });
    async function pictures(choosing) {
      let since = performance.now(), began = since;
      const from = made();
      while (made() < total) {
        if (closed) throw new Error("closed");
        if (wrong) throw wrong;
        if (feed()) tell(made() / total * .95); else await later();
        const now = performance.now();
        // More than a few seconds to go: a smaller picture takes less than half the work.
        if (choosing && made() - from >= 40) {
          choosing = false;
          if ((now - began) / (made() - from) * (total - made()) > 6000 && made() < total * .5) { open(plain, lanes.length); began = now; }
        }
        if (now - since > 10) { await breath(); since = performance.now(); }
      }
      await Promise.all(lanes.map(({ encoder }) => encoder.flush()));
      if (wrong) throw wrong;
      const [{ how }] = lanes, head = how && String(new Uint8Array(how.description.buffer ?? how.description, how.description.byteOffset ?? 0, how.description.byteLength));
      const samples = lanes.flatMap((lane) => lane.samples);
      if (!head || samples.length !== total) throw new Error("pictures");
      if (lanes.some((lane) => String(new Uint8Array(lane.how.description.buffer ?? lane.how.description, lane.how.description.byteOffset ?? 0, lane.how.description.byteLength)) !== head)) throw new Error("parts");
      return { samples, how };
    }
    async function finish() {
      await wait;
      loaded = true;
      let film;
      try { film = await pictures(size === fine && Boolean(plain)); } catch (problem) {
        if (closed || lanes.length < 2) throw problem;
        // A phone that won't run several encoders at once, or whose parts don't match, does it with one.
        open(size, 1);
        film = await pictures(size === fine && Boolean(plain));
      }
      const spoken = await sounds;
      if (closed) throw new Error("closed");
      // Pictures can come out in another order than they are shown in. "shift" says by how much.
      film.samples.forEach((one, n) => { one.shift = (one.time - n) * tick; });
      const late = film.samples.reduce((most, { shift }) => Math.max(most, -shift), 0);
      const blob = file([{ samples: film.samples, each: tick, scale: rate * tick, late, width: size.width, height: size.height, entry: picture(film.how) }, ...(spoken ? [spoken] : [])], length);
      tell(1);
      free();
      return blob;
    }
    function free() { closed = true; shut(); lanes = []; canvas.width = canvas.height = 1; }
    return {
      feed() { if (!rushing) feed(); },
      rush(progress) { if (progress) tell = progress; return rushing ??= finish(); },
      stop() { if (!closed) free(); }
    };
  }
  // Asking what the phone can write takes a second the first time.
  const warm = () => { if (has()) void able(large).then(() => able(small)); };
  return { has, make, warm };
})();
