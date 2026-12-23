"use strict";
// What the app feels and sounds like. The sounds are short recordings in sounds/, pitched and timed here.
// Both can be turned off in Us, per phone. Nothing plays before the first touch.
const feel = (() => {
  const read = (key) => { try { return localStorage.getItem("us-here-" + key) !== "off"; } catch { return true; } };
  const on = { touch: read("touch"), sound: read("sound") };
  let filming = null, limiter = null;
  let audio = null, out = null, click = null, last = 0, lastRank = 0;

  /* Touch. Android has a vibration motor to talk to. On iPhone, switching a hidden system switch gives its small tick. */
  const buzz = {
    tap: [8], tab: [8], pick: [12], wear: [12], pop: [14], success: [14, 50, 22], send: [10, 40, 30], shutter: [22], coin: [10, 30, 18], error: [30, 60, 30], bloom: [26, 90, 10, 40, 14], reveal: [12, 40, 12, 40, 26],
    swish: [10], wink: [6, 60, 6], honk: [24], giggle: [8, 30, 8, 30, 8], clap: [26], boing: [16], steps: [14, 80, 14], dance: [12, 90, 12, 90, 12, 90, 20],
    thud: [34], land: [18], card: [12], flip: [8], fly: [10], ask: [14, 60, 14], heart: [18, 90, 26], note: [10], drop: [16], arrive: [12, 70, 18]
  };
  function touch(kind) {
    if (!on.touch || !buzz[kind]) return;
    if (navigator.vibrate) return void navigator.vibrate(buzz[kind]);
    if (!/iPhone|iPad/.test(navigator.userAgent)) return;
    if (!click) {
      click = document.createElement("label");
      click.setAttribute("aria-hidden", "true");
      click.style.cssText = "position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
      const box = document.createElement("input");
      box.type = "checkbox";
      box.tabIndex = -1;
      box.setAttribute("switch", "");
      click.append(box);
      document.body.append(click);
    }
    click.click();
  }

  /* Sound. Seven short recordings in sounds/, each under its own name, so any of them can be swapped for another file.
     Where a clip starts and how loud it is are both read from the clip itself. Who made them is in sounds/README.md. */
  const names = ["tap", "key", "pop", "wood", "swoosh", "ping", "thud"], clips = {};
  let loading = null, room = null;
  function load() {
    const Offline = window.OfflineAudioContext;
    if (!Offline) return Promise.resolve();
    // Decoding here needs no touch first, so the very first tap already has its sound.
    return loading ??= Promise.all(names.map(async (name) => {
      try {
        const reply = await fetch("./sounds/" + name + ".mp3");
        if (!reply.ok) return;
        const buffer = await new Offline(1, 1, 44100).decodeAudioData(await reply.arrayBuffer()), wave = buffer.getChannelData(0), window50 = Math.floor(buffer.sampleRate * .05);
        let peak = 0, start = 0, sum = 0, most = 0;
        for (const value of wave) peak = Math.max(peak, Math.abs(value));
        while (start < wave.length && Math.abs(wave[start]) < peak * .06) start += 1;
        for (let n = 0; n < wave.length; n += 1) {
          sum += wave[n] ** 2 - (n >= window50 ? wave[n - window50] ** 2 : 0);
          most = Math.max(most, sum);
        }
        clips[name] = { buffer, start: Math.max(0, start / buffer.sampleRate - .002), level: Math.min(4, .2 / Math.sqrt(most / window50 || 1)) };
      } catch {}
    })).then(() => { if (!clips.pop) loading = null; });
  }
  function ready(then) {
    if (audio?.state === "running") return then();
    if (audio) {
      // Coming back to the app, the sound system needs a moment to wake. A sound that would be late stays out.
      const asked = performance.now();
      return void audio.resume().then(() => { if (performance.now() - asked < 260) then(); }, () => {});
    }
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (!Context) return;
    // Ambient sound mixes with whatever is playing and obeys the silent switch on iPhone.
    try { if (navigator.audioSession) navigator.audioSession.type = "ambient"; } catch {}
    audio = new Context();
    // Everything goes through one gentle limiter, so two sounds together never crackle on a small speaker.
    limiter = audio.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 6;
    limiter.attack.value = .002;
    limiter.release.value = .14;
    limiter.connect(audio.destination);
    out = audio.createGain();
    out.gain.value = .8;
    // Small speakers are loudest where the ear is most sensitive. This rounds off everything above that.
    const soft = audio.createBiquadFilter();
    soft.type = "lowpass";
    soft.frequency.value = 3600;
    soft.Q.value = .5;
    out.connect(soft).connect(limiter);
    // One small room for everything, so that short notes sit next to each other in the same place and don't stop dead.
    const echo = audio.createBuffer(2, Math.floor(audio.sampleRate * .5), audio.sampleRate), wet = audio.createGain();
    for (let side = 0; side < 2; side += 1) {
      const wall = echo.getChannelData(side);
      let dull = 0;
      for (let n = 0; n < wall.length; n += 1) {
        const far = n / wall.length;
        dull += (Math.random() * 2 - 1 - dull) * (.5 - .42 * far);
        wall[n] = dull * (1 - far) ** 3.4;
      }
    }
    room = audio.createConvolver();
    room.buffer = echo;
    wet.gain.value = .5;
    room.connect(wet).connect(out);
    then();
  }
  // The limiter needs a moment after it is made. Without it the very first sound comes out muffled.
  const begin = () => Math.max(audio.currentTime, .06);
  // Which note each clip plays by itself, in piano steps above the D in the middle of a phone's range. Measured, so clips from different makers agree.
  const own = { pop: 14.1, ping: 32.4, wood: 33 };
  // One clip. With "step" it goes higher or lower by piano steps, with "note" it lands on that note of the app's scale. With "to" it slides there, with "long" it is cut short.
  function hit(name, { at = 0, note, step = note === undefined ? 0 : note - own[name], to, loud = .5, side = 0, long = 0, wet = 0 } = {}) {
    const clip = clips[name];
    if (!clip) return;
    const start = begin() + at, source = audio.createBufferSource(), level = audio.createGain(), rate = 2 ** (step / 12), most = (clip.buffer.duration - clip.start) / rate;
    // No two hits are quite the same, like a real hand.
    const force = loud * clip.level * (1 + (Math.random() - .5) * .12);
    source.buffer = clip.buffer;
    source.playbackRate.setValueAtTime(rate, start);
    if (to !== undefined) source.playbackRate.exponentialRampToValueAtTime(2 ** ((to - own[name]) / 12), start + (long || .16) * .8);
    // Nothing starts with a hard edge. A few thousandths of a second are enough, and too short to feel late.
    level.gain.setValueAtTime(.0001, start);
    level.gain.linearRampToValueAtTime(force, start + (name === "ping" ? .006 : .002));
    if (long && long < most) {
      level.gain.setValueAtTime(force, start + long * .5);
      level.gain.exponentialRampToValueAtTime(.0001, start + long);
    }
    source.connect(level);
    const pan = side ? audio.createStereoPanner?.() : null;
    const end = pan ? level.connect(pan) : level;
    if (pan) pan.pan.value = side;
    end.connect(out);
    if (wet) {
      const send = audio.createGain();
      send.gain.value = wet;
      end.connect(send).connect(room);
    }
    source.start(start, clip.start);
    if (long) source.stop(start + long + .02);
  }
  // Every pitch in the app belongs to one scale, D E F# A B, so whatever plays next fits what played before. The tunes live between 12 and 24. Higher up a phone's speaker stings.
  const scale = [0, 2, 4, 7, 9, 12, 14, 16], climb = [12, 14, 16, 19, 21, 24, 21, 19, 16, 14];
  let walk = 0;
  const next = () => climb[walk = (walk + 1) % climb.length];
  // Two people, two voices. Mine is a small wooden bar with a round note an octave below, theirs is a small glass bell.
  const mine = (note, { at = 0, loud = .3, side = 0, long = 0, wet = .5 } = {}) => {
    hit("wood", { at, note, loud, side, long, wet });
    hit("tap", { at, step: note - 21, loud: loud * .16, side });
    hit("pop", { at, note: note - 12, loud: loud * .5, side });
  };
  const theirs = (note, { at = 0, loud = .26, side = 0, long = 0, wet = .8 } = {}) => hit("ping", { at, note, loud, side, long, wet });
  // Quick steps, one after another, from left to right: the little tunes of an old handheld game.
  const run = (voice, notes, gap, { at = 0, ...rest } = {}) => notes.forEach((note, n) => voice(note, { ...rest, at: at + n * gap, side: (n / (notes.length - 1) - .5) * .5 }));
  // Something with weight comes down. The drum alone is lost on a phone's small speaker, the knock on top of it is not.
  const bump = (at = 0, loud = .5, step = 0) => { hit("thud", { at, loud: loud * .9, step: 12 + step }); hit("tap", { at, loud: loud * .4, step: step - 9 }); };
  // A bubble that bends, for anything that jumps, falls or laughs.
  const bend = (from, to, long, loud, at = 0, side = 0) => { hit("pop", { at, note: from, to, long, loud, side, wet: .3 }); hit("ping", { at, note: from, to, long, loud: loud * .5, side }); };
  const sounds = {
    // Moving around happens a hundred times a day: a fingertip on wood, a little higher from left to right, and quiet enough to forget. Closing something is silent.
    tap: () => mine(24, { loud: .07, long: .09, wet: .2 }),
    tab: (at) => mine(climb[at] ?? 12, { loud: .07, long: .1, side: (at - 2) * .12, wet: .2 }),
    open: () => hit("tap", { step: -8, loud: .12 }),
    pop: () => bend(4, 16, .15, .3),
    // Picks walk up and down the scale, so trying things on turns into a small tune.
    pick: () => mine(next(), { loud: .22 }),
    // The same with a brush of cloth.
    wear: () => { hit("swoosh", { step: 9, loud: .13, long: .12 }); mine(next(), { at: .03, loud: .21 }); },
    // Saved: two steps up, and a small light at the end.
    success: () => { run(mine, [12, 19], .085, { loud: .26 }); theirs(24, { at: .17, loud: .17 }); },
    // Paper leaves the hand, then three quick steps, and the last one lands with the other person.
    send: () => { hit("swoosh", { step: 1, loud: .24, side: .2 }); run(mine, [7, 12, 16], .065, { at: .08, loud: .24 }); theirs(19, { at: .28, loud: .18, side: .3 }); },
    shutter: () => { hit("key", { step: -1, loud: .3 }); hit("tap", { at: .08, step: -6, loud: .36 }); },
    // Two low notes, a step down. It says no without scolding.
    error: () => { mine(8, { loud: .28, wet: .2 }); mine(4, { at: .14, loud: .28, wet: .2 }); },
    // One more day kept.
    coin: () => run(theirs, [16, 19, 24], .07, { loud: .25 }),
    // A seed drops into soft ground, climbs, and opens.
    bloom: () => { bump(0, .46); run(mine, [12, 16, 19], .08, { at: .18, loud: .25 }); theirs(24, { at: .44, loud: .26 }); theirs(16, { at: .46, loud: .14 }); },
    // The promise folds up and leaves the page.
    fold: () => hit("swoosh", { step: 1, loud: .24, wet: .2 }),
    // Their photo opens: a held breath, four steps up, then the chord they share.
    reveal: () => { hit("swoosh", { step: -3, loud: .22 }); run(mine, [12, 16, 19, 21], .075, { at: .14, loud: .27 }); [12, 19, 16, 24].forEach((note, n) => theirs(note, { at: .48 + n * .025, loud: .2, side: (n - 1.5) * .3 })); },
    // Their photo came in while the app was open: a doorbell for a very small door.
    arrive: () => { theirs(24, { loud: .3, side: -.2 }); theirs(19, { at: .15, loud: .3, side: .2 }); },
    // Two strokes of a pen, and it is there.
    note: () => { hit("key", { step: -2, loud: .22 }); hit("key", { at: .1, step: 1, loud: .2 }); mine(19, { at: .2, loud: .22 }); },
    drop: () => { bend(12, -2, .2, .32); bump(.17, .36); },
    swish: () => { hit("swoosh", { step: 1, loud: .24, side: -.4 }); hit("swoosh", { at: .15, step: 5, loud: .2, side: .4 }); },
    wink: () => theirs(24, { loud: .14, long: .4 }),
    honk: () => { bend(4, 7, .1, .3); bend(2, -3, .2, .32, .13); },
    giggle: () => [16, 21, 19, 24].forEach((note, n) => bend(note - 6, note - 4, .1, .34, n * .075, n % 2 ? .2 : -.2)),
    clap: () => { hit("key", { step: -1, loud: .22, wet: .4 }); hit("tap", { at: .012, step: -2, loud: .36, wet: .4 }); },
    // A jump, going up, with a wobble at the top.
    boing: () => { bend(-3, 12, .22, .34); bend(12, 9, .14, .14, .17); },
    steps: () => { bump(0, .4, 2); bump(.15, .36, 5); },
    dance: () => { [12, 16, 19, 16, 21, 19, 24].forEach((note, n) => (n % 2 ? theirs : mine)(note, { at: n * .14, loud: n % 2 ? .17 : .23, side: n % 2 ? .2 : -.2 })); [0, .28, .56, .84].forEach((at) => bump(at, .3)); },
    // The map: a print lands, a card turns over, the view travels.
    thud: () => { bump(0, .46); mine(next(), { at: .015, loud: .12 }); },
    flip: () => { hit("swoosh", { step: 9, loud: .12, long: .08 }); mine(next(), { at: .045, loud: .17 }); },
    fly: () => { hit("swoosh", { step: -2, loud: .28, side: -.2 }); hit("pop", { note: 0, to: 7, long: .3, loud: .08 }); },
    // Our story. A small tune runs underneath: a low beat, a plucked bell between, and the photos play the melody.
    tune: (n) => {
      const bar = Math.floor(n / 8) % 4, roots = [0, 9, 5, 7], chords = [[12, 16, 19], [9, 12, 16], [9, 12, 17], [7, 11, 14]];
      if (n % 4 === 0) { hit("pop", { note: roots[bar] + (n % 8 ? 7 : 0), loud: .32 }); if (n % 8 === 0) bump(0, .26, -2); }
      if (n % 2) theirs(chords[bar][(n >> 1) % 3], { loud: .1, long: .34, side: n % 4 === 1 ? -.3 : .3, wet: .3 });
      if (n % 4 === 2) hit("tap", { step: 2, loud: .08 });
    },
    land: () => { bump(0, .52); mine(12, { at: .01, loud: .13 }); },
    hop: (n) => { bend(scale[n % 4], scale[n % 4 + 3], .17, .34); bump(0, .22, 5); },
    card: (n) => { const note = 12 + scale[[0, 1, 2, 3, 2, 4, 3, 5][n % 8]]; hit("swoosh", { step: 7, loud: .12, long: .12 }); mine(note, { at: .03, loud: .24 }); theirs(note, { at: .03, loud: .13, long: .5, wet: .4 }); },
    pin: () => { mine(21, { loud: .17 }); bump(0, .24, 7); },
    iris: () => { hit("swoosh", { step: -4, loud: .3 }); hit("swoosh", { at: .06, step: 3, loud: .22 }); },
    // Two knocks and a question.
    ask: () => { run(mine, [19, 19], .13, { loud: .24 }); theirs(24, { at: .3, loud: .27 }); },
    // Two beats of a heart, then the two of them.
    heart: () => { bump(0, .56, -2); bump(.17, .42, -4); mine(19, { at: .38, loud: .26, side: -.2 }); theirs(24, { at: .48, loud: .33, side: .2 }); }
  };
  function sound(kind, detail) {
    if (!on.sound && !filming || document.visibilityState !== "visible" || !navigator.userActivation?.hasBeenActive && !audio) return;
    try { void load(); ready(() => sounds[kind](detail)); } catch {}
  }

  // Two things in the same moment count as one, and the one that means more is heard.
  const rank = { open: 0, tap: 1, tab: 1, pick: 2, wear: 2, flip: 2, pop: 2 };
  function play(kind, detail) {
    const now = performance.now(), weight = rank[kind] ?? 3;
    if (now - last < 40 && weight <= lastRank) return;
    last = now;
    lastRank = weight;
    touch(kind);
    sound(kind, detail);
  }
  // Moving around the app gets the lightest touch. Everything louder is asked for by name.
  document.addEventListener("click", (event) => {
    if (!event.isTrusted) return;
    const tab = event.target.closest?.("nav button");
    if (tab) return play("tab", [...tab.parentNode.querySelectorAll("button")].indexOf(tab));
    if (event.target.closest?.(".switch button, .switch label, .check")) { last = performance.now(); lastRank = 1; touch("tap"); }
  });

  // Fetched once the app has settled, and never on a phone that is set to stay quiet.
  const settle = window.requestIdleCallback ?? ((run) => setTimeout(run, 1200));
  if (on.sound) window.addEventListener("load", () => settle(() => void load(), { timeout: 4000 }), { once: true });

  return {
    play, on,
    // Lines up with a picture, so nothing is skipped because something else just played.
    cue(kind, detail) { touch(kind); sound(kind, detail); },
    // A video gets the sound even when this phone is set to stay quiet. Then only the video hears it.
    async film() {
      await load();
      return new Promise((resolve) => {
        const giveUp = setTimeout(() => resolve(null), 1200);
        try {
          filming = {};
          ready(() => {
            clearTimeout(giveUp);
            if (!filming) return resolve(null);
            filming.end = audio.createMediaStreamDestination();
            const louder = audio.createGain();
            louder.gain.value = 1.5;
            limiter.connect(louder).connect(filming.end);
            // A silent track isn't recorded, and the first note would then sit at the very start of the video, ahead of its picture. This keeps the track awake, far too quiet to hear.
            filming.awake = audio.createConstantSource?.();
            if (filming.awake) {
              filming.awake.offset.value = .0001;
              filming.awake.connect(filming.end);
              filming.awake.start();
            }
            if (!on.sound) limiter.disconnect(audio.destination);
            resolve(filming.end.stream);
          });
        } catch { clearTimeout(giveUp); resolve(null); }
      });
    },
    cut() {
      if (filming?.end) { filming.awake?.stop(); limiter.disconnect(); limiter.connect(audio.destination); }
      filming = null;
    },
    set(kind, value, keep = true) {
      on[kind] = value;
      if (keep) try { localStorage.setItem("us-here-" + kind, value ? "on" : "off"); } catch {}
      if (value) void load().then(() => { last = 0; play("success"); });
    }
  };
})();
