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

  /* Sound. Two short recordings in sounds/, each under its own name, so either of them can be swapped for another file.
     Where a clip starts and how loud it is are both read from the clip itself. Who made them is in sounds/README.md. */
  // The sounds lie beside this file, wherever the page that loads it is.
  const names = ["boop", "ping"], clips = {}, here = document.currentScript?.src || location.href;
  let loading = null, room = null;
  function load() {
    const Offline = window.OfflineAudioContext;
    if (!Offline) return Promise.resolve();
    // Decoding here needs no touch first, so the very first tap already has its sound.
    return loading ??= Promise.all(names.map(async (name) => {
      try {
        const reply = await fetch(new URL("sounds/" + name + ".mp3", here));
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
    })).then(() => { if (!clips.boop) loading = null; });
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
    ({ limiter, out, room } = desk(audio));
    then();
  }
  // The way from a clip to the speaker. A video gets one of its own.
  function desk(context) {
    // Everything goes through one gentle limiter, so two sounds together never crackle on a small speaker.
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 6;
    limiter.attack.value = .002;
    limiter.release.value = .14;
    limiter.connect(context.destination);
    const out = context.createGain();
    out.gain.value = 1.25;
    // Small speakers are loudest where the ear is most sensitive. This rounds off everything above that.
    const soft = context.createBiquadFilter();
    soft.type = "lowpass";
    soft.frequency.value = 3600;
    soft.Q.value = .5;
    out.connect(soft).connect(limiter);
    // One quiet answer from across the room, for the bell only. It repeats the note itself: an echo made of noise sounds gritty.
    const back = context.createGain(), wet = context.createGain(), room = context.createDelay(.5);
    room.delayTime.value = .13;
    back.gain.value = .26;
    wet.gain.value = .3;
    room.connect(back).connect(room);
    room.connect(wet).connect(out);
    return { limiter, out, room };
  }
  // The limiter needs a moment after it is made. Without it the very first sound comes out muffled.
  // A video says itself when a sound begins.
  let moment = null;
  const begin = () => moment ?? Math.max(audio.currentTime, .06);
  // Which note each clip plays by itself, in piano steps above the D in the middle of a phone's range. Measured, so clips from different makers agree.
  const own = { boop: 9, ping: 32.4 };
  // One clip. With "step" it goes higher or lower by piano steps, with "note" it lands on that note of the app's scale. With "to" it slides there within "glide", with "long" it is cut short.
  function hit(name, { at = 0, note, step = note === undefined ? 0 : note - own[name], to, loud = .5, side = 0, long = 0, glide = (long || .16) * .8, wet = 0 } = {}) {
    const clip = clips[name];
    if (!clip) return;
    const start = begin() + at, source = audio.createBufferSource(), level = audio.createGain(), rate = 2 ** (step / 12), most = (clip.buffer.duration - clip.start) / rate;
    // No two hits are quite the same, like a real hand.
    const force = loud * clip.level * (1 + (Math.random() - .5) * .12);
    source.buffer = clip.buffer;
    source.playbackRate.setValueAtTime(rate, start);
    if (to !== undefined) source.playbackRate.exponentialRampToValueAtTime(2 ** ((to - own[name]) / 12), start + glide);
    // Nothing starts with a hard edge. A few thousandths of a second are enough, and too short to feel late.
    level.gain.setValueAtTime(.0001, start);
    level.gain.linearRampToValueAtTime(force, start + .006);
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
  // Every pitch in the app belongs to one scale, D E F# A B, so whatever plays next fits what played before.
  const scale = [0, 2, 4, 7, 9, 12, 14, 16], climb = [12, 14, 16, 19, 21, 24, 21, 19, 16, 14];
  let walk = 0;
  const next = () => climb[walk = (walk + 1) % climb.length];
  // Two people, two voices, and never more than one clip for a note. Mine is a round boop that hops up into its note, theirs is a tiny bell.
  const mine = (note, { at = 0, loud = .2, side = 0, long = 0 } = {}) => hit("boop", { at, note: note - 3, to: note, glide: .04, loud, side, long });
  const theirs = (note, { at = 0, loud = .13, side = 0, long = 0 } = {}) => hit("ping", { at, note, loud, side, long, wet: 1 });
  // A boop that slides, for anything that jumps, leaves or falls.
  const slide = (from, to, long, loud = .2, at = 0, side = 0) => hit("boop", { at, note: from, to, long, loud, side });
  // Something soft comes down.
  const bump = (at = 0, loud = .3, step = 0) => slide(3 + step, -4 + step, .13, loud, at);
  const sounds = {
    // Moving around happens a hundred times a day: one tiny boop, a little higher from left to right. Closing something is silent.
    tap: () => mine(24, { loud: .08, long: .08 }),
    tab: (at) => mine(climb[at] ?? 12, { loud: .08, long: .1, side: (at - 2) * .12 }),
    open: () => mine(9, { loud: .07, long: .1 }),
    pop: () => slide(7, 19, .11, .16),
    // Picks walk up and down the scale, so trying things on turns into a small tune.
    pick: () => mine(next(), { loud: .15 }),
    wear: () => mine(next(), { loud: .15 }),
    // Saved: a hop up, and a small light on top.
    success: () => { mine(19, { loud: .18, side: -.1 }); mine(24, { at: .09, loud: .18 }); theirs(28, { at: .19, loud: .09, side: .15 }); },
    // It floats up out of the hand and lands with the other person.
    send: () => { slide(7, 21, .18, .24, 0, -.1); theirs(28, { at: .2, loud: .13, side: .3 }); },
    shutter: () => { mine(16, { loud: .15, long: .07 }); mine(21, { at: .075, loud: .15, long: .09 }); },
    // Two low ones, a step down. It says no without scolding.
    error: () => { mine(9, { loud: .26, long: .13 }); mine(4, { at: .14, loud: .28, long: .18 }); },
    // One more day kept.
    coin: () => { theirs(24, { side: -.1 }); theirs(31, { at: .08, side: .1 }); },
    // A seed drops into soft ground, climbs, and opens.
    bloom: () => { bump(0, .24); [12, 16, 19].forEach((note, n) => mine(note, { at: .2 + n * .08, loud: .17 })); theirs(28, { at: .46 }); },
    fold: () => slide(19, 9, .16, .14),
    // Their photo opens: three small steps up, then the two of them together.
    reveal: () => { [12, 16, 19].forEach((note, n) => mine(note, { at: n * .09, loud: .19, side: (n - 1) * .15 })); mine(24, { at: .28, loud: .17, side: -.2 }); theirs(28, { at: .31, loud: .15, side: .2 }); },
    // Their photo came in while the app was open: a doorbell for a very small door.
    arrive: () => { theirs(28, { loud: .15, side: -.15 }); theirs(24, { at: .15, loud: .15, side: .15 }); },
    note: () => { mine(16, { loud: .14, long: .09 }); mine(19, { at: .09, loud: .16 }); },
    drop: () => { slide(19, 7, .16, .16); bump(.17, .2); },
    swish: () => { slide(9, 16, .12, .13, 0, -.3); slide(16, 9, .13, .12, .13, .3); },
    wink: () => theirs(28, { loud: .09 }),
    honk: () => { slide(7, 5, .1, .2); slide(5, 1, .15, .2, .12); },
    giggle: () => [16, 19, 17, 21].forEach((note, n) => slide(note - 2, note + 1, .07, .17, n * .08, n % 2 ? .15 : -.15)),
    clap: () => mine(19, { loud: .19, long: .06 }),
    // A jump, going up, with a wobble at the top.
    boing: () => { slide(2, 16, .18, .19); slide(16, 13, .11, .1, .17); },
    steps: () => { bump(0, .24, 2); bump(.15, .22, 5); },
    dance: () => [12, 16, 19, 16, 21, 19, 24].forEach((note, n) => { mine(note, { at: n * .14, loud: .16, side: n % 2 ? .2 : -.2 }); if (n % 3 === 0) theirs(note + 12, { at: n * .14, loud: .06 }); }),
    // The map: a print lands, a card turns over, the view travels.
    thud: () => { bump(0, .24); mine(next(), { at: .05, loud: .1, long: .1 }); },
    flip: () => mine(next(), { loud: .13, long: .11 }),
    fly: () => slide(4, 14, .26, .13, 0, -.1),
    // Our story. A small tune runs underneath: a low beat, a tiny bell between, and the photos play the melody.
    tune: (n) => {
      const bar = Math.floor(n / 8) % 4, roots = [0, 9, 5, 7], chords = [[12, 16, 19], [9, 12, 16], [9, 12, 17], [7, 11, 14]];
      if (n % 4 === 0) hit("boop", { note: roots[bar] + (n % 8 ? 7 : 0), loud: .2, long: .24 });
      if (n % 2) theirs(chords[bar][(n >> 1) % 3] + 12, { loud: .05, side: n % 4 === 1 ? -.3 : .3 });
    },
    land: () => bump(0, .28),
    hop: (n) => slide(scale[n % 4] + 5, scale[n % 4 + 3] + 5, .15, .18),
    card: (n) => { const note = 12 + scale[[0, 1, 2, 3, 2, 4, 3, 5][n % 8]]; mine(note, { loud: .2 }); theirs(note + 12, { at: .01, loud: .05 }); },
    pin: () => mine(21, { loud: .15 }),
    iris: () => slide(0, 14, .3, .16),
    // Two soft knocks and a question.
    ask: () => { mine(16, { loud: .17, long: .1 }); mine(16, { at: .12, loud: .17, long: .1 }); theirs(28, { at: .27, loud: .14 }); },
    // Two beats of a heart, then the two of them.
    heart: () => { bump(0, .3); bump(.17, .24, -2); mine(19, { at: .38, loud: .17, side: -.15 }); theirs(28, { at: .46, loud: .13, side: .15 }); }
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
    // Only the touch, for sliding across something: moving around stays quieter than doing something.
    tick() { touch("tab"); },
    // Lines up with a picture, so nothing is skipped because something else just played.
    cue(kind, detail) { touch(kind); sound(kind, detail); },
    // The sound of a whole film in one go: the same cues through the same desk, only much faster than they play. Nobody hears it being made.
    async track(cues, length, hertz = 48000) {
      await load();
      if (!clips.boop) return null;
      const context = new OfflineAudioContext(2, Math.ceil(length * hertz), hertz), made = desk(context), louder = context.createGain(), live = { audio, out, room, walk };
      louder.gain.value = 1.5;
      made.limiter.disconnect();
      made.limiter.connect(louder).connect(context.destination);
      ({ out, room } = made);
      audio = context;
      try { for (const [at, kind, detail] of cues) { moment = at; sounds[kind](detail); } } finally { ({ audio, out, room, walk } = live); moment = null; }
      return context.startRendering();
    },
    // The slow way to a video films the canvas while it plays, and listens. It gets the sound even when this phone is set to stay quiet. Then only the video hears it.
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
