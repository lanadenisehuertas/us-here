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

  /* Sound. Six short recordings in sounds/, each under its own name, so any of them can be swapped for another file.
     Where a clip starts and how loud it is are both read from the clip itself. Who made them is in sounds/README.md. */
  const names = ["tap", "key", "pop", "swoosh", "ping", "thud"], clips = {};
  let loading = null;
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
    then();
  }
  // The limiter needs a moment after it is made. Without it the very first sound comes out muffled.
  const begin = () => Math.max(audio.currentTime, .06);
  // Which note each clip plays by itself, in piano steps above the E in the middle of a phone's range. Measured, so clips from different makers agree.
  const own = { pop: 12.1, ping: 30.38 };
  // One clip. With "step" it goes higher or lower by piano steps, with "note" it lands on that note of the app's scale. With "to" it slides there, with "long" it is cut short.
  function hit(name, { at = 0, note, step = note === undefined ? 0 : note - own[name], to, loud = .5, side = 0, long = 0 } = {}) {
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
    level.gain.linearRampToValueAtTime(force, start + (name === "ping" ? .006 : .003));
    if (long && long < most) {
      level.gain.setValueAtTime(force, start + long * .5);
      level.gain.exponentialRampToValueAtTime(.0001, start + long);
    }
    source.connect(level);
    const pan = side ? audio.createStereoPanner?.() : null;
    if (pan) { pan.pan.value = side; level.connect(pan).connect(out); } else level.connect(out);
    source.start(start, clip.start);
    if (long) source.stop(start + long + .02);
  }
  // Every pitch in the app belongs to one scale, E F# G# B C#, so whatever plays next fits what played before. It stays in the warm middle. Higher up a phone's speaker stings.
  const scale = [0, 2, 4, 7, 9, 12, 14, 16], climb = [0, 2, 4, 5, 4, 2, 3, 1];
  let walk = 0;
  const next = () => scale[climb[walk = (walk + 1) % climb.length]];
  // Two people, two voices. Mine is round and short, theirs rings. The glass under mine is only its tail, so that nothing ends like a click.
  const mine = (note, { at = 0, loud = .36, side = 0 } = {}) => { hit("pop", { at, note, loud, side }); hit("ping", { at: at + .004, note, loud: loud * .3, side, long: .3 }); };
  const theirs = (note, { at = 0, loud = .3, side = 0, long = .8 } = {}) => hit("ping", { at, note, loud, side, long });
  // Something with weight comes down. The drum alone is lost on a phone's small speaker, the knock on top of it is not.
  const bump = (at = 0, loud = .5, step = 0) => { hit("thud", { at, loud: loud * .9, step: 12 + step }); hit("tap", { at, loud: loud * .4, step: step - 9 }); };
  // A tone that bends, for anything that jumps or falls. Only the small bell rings long enough to bend.
  const bend = (from, to, long, loud, at = 0) => { hit("pop", { at, note: from, loud: loud * .5 }); hit("ping", { at, note: from, to, long, loud }); };
  // The theme is two notes, E and B, because there are two of them. Mine asks it, theirs answers it, and only when both are in does it come home.
  const sounds = {
    // Moving around happens a hundred times a day: a fingertip on wood, a little higher from left to right, and quiet enough to forget. Closing something is silent.
    tap: () => hit("tap", { step: -3, loud: .18 }),
    tab: (at) => hit("tap", { step: (scale[at] ?? 0) - 6, loud: .16, side: (at - 2) * .12 }),
    open: () => hit("tap", { step: -8, loud: .12 }),
    pop: () => mine(4, { loud: .3 }),
    // Picks walk up and down the scale, so trying things on turns into a small tune.
    pick: () => mine(next(), { loud: .27 }),
    // The same with a brush of cloth.
    wear: () => { hit("swoosh", { step: 9, loud: .13, long: .12 }); mine(next(), { at: .03, loud: .25 }); },
    // Saved. Short, because it happens often.
    success: () => { mine(7, { loud: .26 }); mine(12, { at: .1, loud: .3 }); },
    send: () => { hit("swoosh", { step: 1, loud: .24, side: .2 }); mine(0, { at: .08, loud: .52 }); mine(7, { at: .19, loud: .48, side: .2 }); },
    shutter: () => { hit("key", { step: -1, loud: .3 }); hit("tap", { at: .08, step: -6, loud: .36 }); },
    // Two dull knocks, like a head that shakes. No tune: nobody wants a melody about what went wrong.
    error: () => { bump(0, .9, 0); bump(.14, .76, -2); },
    // One more day kept: both at once, then home.
    coin: () => { mine(0, { loud: .3 }); theirs(7, { at: .01, loud: .24, long: .5 }); theirs(12, { at: .16, loud: .34, long: 1.1 }); },
    // A seed drops into soft ground, then opens, the two of them in turn.
    bloom: () => { bump(0, .46); mine(0, { at: .16, loud: .28 }); theirs(4, { at: .26, loud: .24 }); mine(7, { at: .36, loud: .28 }); theirs(9, { at: .46, loud: .24 }); mine(12, { at: .58, loud: .2 }); theirs(12, { at: .59, loud: .26, long: 1.2 }); },
    // The promise folds up and leaves the page.
    fold: () => hit("swoosh", { step: 1, loud: .24 }),
    // Their photo opens: a held breath, mine, theirs, and then both.
    reveal: () => { hit("swoosh", { step: -3, loud: .22 }); mine(0, { at: .16, loud: .3 }); theirs(7, { at: .3, loud: .28 }); mine(12, { at: .46, loud: .2 }); theirs(12, { at: .47, loud: .28, long: 1.2 }); theirs(4, { at: .48, loud: .12, long: 1.2 }); },
    // Their photo came in while the app was open.
    arrive: () => { theirs(7, { loud: .36, side: -.2 }); theirs(12, { at: .16, loud: .42, side: .1, long: 1 }); },
    // Two strokes of a pen, and it is there.
    note: () => { hit("key", { step: -2, loud: .22 }); hit("key", { at: .1, step: 1, loud: .2 }); mine(7, { at: .22, loud: .3 }); },
    drop: () => { bend(12, 0, .2, .24); bump(.18, .36); },
    swish: () => { hit("swoosh", { step: 1, loud: .24, side: -.4 }); hit("swoosh", { at: .15, step: 5, loud: .2, side: .4 }); },
    wink: () => theirs(12, { loud: .16, long: .3 }),
    honk: () => { bend(4, 7, .1, .26); bend(2, -3, .2, .28, .13); },
    giggle: () => [7, 12, 9, 14].forEach((note, n) => mine(note, { at: n * .085, loud: .28, side: n % 2 ? .15 : -.15 })),
    clap: () => { hit("key", { step: -1, loud: .22 }); hit("tap", { at: .012, step: -2, loud: .36 }); },
    // A jump, going up.
    boing: () => bend(0, 12, .26, .28),
    steps: () => { bump(0, .4, 2); bump(.15, .36, 5); },
    dance: () => { [0, 4, 7, 4, 9, 7, 12].forEach((note, n) => (n % 2 ? theirs : mine)(note, { at: n * .14, loud: n % 2 ? .24 : .3, side: n % 2 ? .2 : -.2, long: .4 })); [0, .28, .56, .84].forEach((at) => bump(at, .32)); },
    // The map: a print lands, a card turns over, the view travels.
    thud: () => { bump(0, .46); mine(next(), { at: .015, loud: .14 }); },
    flip: () => { hit("tap", { step: -2, loud: .22 }); mine(next(), { at: .04, loud: .22 }); },
    fly: () => hit("swoosh", { step: -2, loud: .28, side: -.2 }),
    // Our story. A small tune runs underneath: a low beat, a plucked bell between, and the photos play the melody.
    tune: (n) => {
      const bar = Math.floor(n / 8) % 4, roots = [0, 9, 5, 7], chords = [[12, 16, 19], [9, 12, 16], [9, 12, 17], [7, 11, 14]];
      if (n % 4 === 0) { hit("pop", { note: roots[bar] + (n % 8 ? 7 : 0), loud: .32 }); if (n % 8 === 0) bump(0, .26, -2); }
      if (n % 2) theirs(chords[bar][(n >> 1) % 3], { loud: .1, long: .34, side: n % 4 === 1 ? -.3 : .3 });
      if (n % 4 === 2) hit("tap", { step: 2, loud: .08 });
    },
    land: () => { bump(0, .52); mine(0, { at: .01, loud: .16 }); },
    hop: (n) => { bend(scale[n % 4], scale[n % 4 + 3], .17, .2); bump(0, .22, 5); },
    card: (n) => { const note = scale[[2, 3, 4, 5, 4, 6, 5, 7][n % 8]]; hit("swoosh", { step: 7, loud: .12, long: .12 }); hit("pop", { at: .03, note, loud: .32 }); theirs(note, { at: .03, loud: .24, long: .5 }); },
    pin: () => { mine(9, { loud: .2 }); bump(0, .24, 7); },
    iris: () => { hit("swoosh", { step: -4, loud: .3 }); hit("swoosh", { at: .06, step: 3, loud: .22 }); },
    // It ends on the note that wants an answer.
    ask: () => { mine(0, { loud: .32 }); mine(4, { at: .13, loud: .3 }); theirs(9, { at: .3, loud: .3, long: .9 }); },
    // Two beats of a heart, then the two of them at once.
    heart: () => { bump(0, .56, -2); bump(.17, .42, -4); mine(0, { at: .42, loud: .28 }); theirs(7, { at: .43, loud: .3, long: 1.2 }); }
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
    set(kind, value) {
      on[kind] = value;
      try { localStorage.setItem("us-here-" + kind, value ? "on" : "off"); } catch {}
      if (value) void load().then(() => { last = 0; play("success"); });
    }
  };
})();
