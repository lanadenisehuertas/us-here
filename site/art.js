"use strict";
// Shared vector parts and color rules. Only static paths and checked hex colors go into this markup.
const INK = "#2a1140";
const CREAM = "#ffeadd";
const starterColors = ["#8636ce", "#f78b64"];
const swatches = ["#8636ce", "#f78b64", "#ff6f91", "#fbcb55", "#3f9c86", "#3f7be8", "#d8443c", "#7b5a44"];

const paths = {
  camera:'<path d="M4 7h3.2l1.5-2.4h6.6L16.8 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13.2" r="3.7"/>',
  image:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="m4 17 5-5 4 4 3-3 4.5 4.5"/><circle cx="15.5" cy="8.7" r=".6"/>',
  music:'<path d="M9 17.5V5.5l11-2v12"/><circle cx="6.2" cy="17.5" r="2.8"/><circle cx="17.2" cy="15.5" r="2.8"/>',
  search:'<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5"/>',
  answer:'<path d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><path d="M9.600 8.600a2.400 2.400 0 1 1 3.300 2.200q-.900.400-.900 1.200M12 14h.010"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  back:'<path d="m15 5-7 7 7 7"/>',
  next:'<path d="m9 5 7 7-7 7"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  minus:'<path d="M5 12h14"/>',
  play:'<path d="M8 5.500v13l10.500-6.500Z" fill="currentColor"/>',
  pin:'<path d="M12 14v7"/><circle cx="12" cy="8.500" r="5.500"/><path d="M10 7.500q.700-1.600 2.400-1.700"/>',
  undo:'<path d="M8 5 4 9l4 4"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  shuffle:'<path d="M3 7h3c5 0 6 10 11 10h4M3 17h3c2 0 3-1.500 4-3.200M14 9.500C15 8 16 7 18 7h3"/><path d="m18 4 3 3-3 3M18 14l3 3-3 3"/>',
  redo:'<path d="m16 5 4 4-4 4"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  dice:'<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.700 8.700h.01M15.300 8.700h.01M12 12h.01M8.700 15.300h.01M15.300 15.300h.01" stroke-width="2.800"/>',
  grow:'<path d="M14 4h6v6M10 20H4v-6M20 4l-6.500 6.500M4 20l6.500-6.500"/>',
  shrink:'<path d="M20 10h-6V4M4 14h6v6M14 10l6-6M10 14l-6 6"/>',
  smile:'<circle cx="12" cy="12" r="9"/><path d="M8.500 14.500q3.500 3.500 7 0M9 9.500h.01M15 9.500h.01"/>',
  gallery:'<rect x="3" y="3" width="5" height="5" rx="1.200"/><rect x="9.500" y="3" width="5" height="5" rx="1.200"/><rect x="16" y="3" width="5" height="5" rx="1.200"/><rect x="3" y="9.500" width="5" height="5" rx="1.200"/><rect x="9.500" y="9.500" width="5" height="5" rx="1.200"/><rect x="16" y="9.500" width="5" height="5" rx="1.200"/><rect x="3" y="16" width="5" height="5" rx="1.200"/><rect x="9.500" y="16" width="5" height="5" rx="1.200"/><rect x="16" y="16" width="5" height="5" rx="1.200"/>',
  video:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.200v5.600l4.800-2.800Z"/>',
  addPhoto:'<path d="M13 4H6a3 3 0 0 0-3 3v11a3 3 0 0 0 3 3h11a3 3 0 0 0 3-3v-7"/><path d="m3.500 17.500 4.500-4.500 3.500 3.500 2.500-2.500 4.500 4.500"/><path d="M18.500 2.500v7M15 6h7"/>',
  grid:'<rect x="3.500" y="3.500" width="7" height="7" rx="2"/><rect x="13.500" y="3.500" width="7" height="7" rx="2"/><rect x="3.500" y="13.500" width="17" height="7" rx="2"/>',
  person:'<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500a7.500 7.500 0 0 1 15 0"/>',
  note:'<path d="M5 3.500h14a2 2 0 0 1 2 2V14l-6.500 6.500H5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z"/><path d="M21 14h-4.500a2 2 0 0 0-2 2v4.500M7.500 8.500h9M7.500 12.500h5"/>',
  pause:'<path d="M8.500 5.500v13M15.500 5.500v13" stroke-width="3.500"/>',
  phone:'<rect x="6" y="2.500" width="12" height="19" rx="3"/><path d="M12 8v6M9 11h6"/>',
  sound:'<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500Z"/><path d="M15.500 9q2 3 0 6M18.500 6.500q4 5.500 0 11"/>',
  touch:'<path d="M9 12V6.500a2 2 0 0 1 4 0V11l4.500 1a2.500 2.500 0 0 1 2 2.900l-.700 3.600a3 3 0 0 1-3 2.500H12a4 4 0 0 1-3.200-1.600L5.500 15a1.600 1.600 0 0 1 2.400-2.100L9 14"/><path d="M5.500 8.500a5.700 5.700 0 0 1 11 0"/>',
  download:'<path d="M12 4v11M7.500 11l4.500 4.500 4.500-4.500M4 20h16"/>',
  eye:'<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff:'<path d="M9.900 5.700A9.600 9.600 0 0 1 12 5.500c6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-2.900 3.600M6.300 7.400A16.600 16.600 0 0 0 2.500 12S6 18.500 12 18.500a9.800 9.800 0 0 0 5-1.400M10 9.900a3 3 0 0 0 4.200 4.200M4 4l16 16"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7.500 8 6 8-6"/>',
  link:'<path d="M10 14a4.300 4.300 0 0 0 6.100 0l3.200-3.200a4.300 4.300 0 0 0-6.100-6.100l-1.400 1.400M14 10a4.300 4.300 0 0 0-6.100 0l-3.200 3.200a4.300 4.300 0 0 0 6.100 6.100l1.400-1.400"/>',
  share:'<path d="M12 15V3.500M8 7l4-4 4 4M8 10.500H6.500a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2H16"/>',
  addTo:'<rect x="3.500" y="3.500" width="17" height="17" rx="5"/><path d="M12 8v8M8 12h8"/>',
  letters:'<path d="m2.500 19 5.800-14h.4l5.800 14M4.700 14h7.600M15 19l3.400-8h.2l3.400 8M16.300 16.300h4.500"/>',
  hill:'<path d="M2.500 18.500q5-9 9.500-3 3.500-5 9.500 3Z"/><circle cx="17" cy="6.500" r="2.800"/>',
  trash:'<path d="M4 7h16M9.500 7V4.500h5V7M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  key:'<circle cx="8" cy="15" r="4.500"/><path d="m11.300 11.700 8.200-8.200M16 7l3 3"/>',
  leave:'<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9"/>',
  lock:'<rect x="5" y="11" width="14" height="9.500" rx="3"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  bell:'<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 2h-15Z"/><path d="M10 21.500h4"/>',
  map:'<path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
  send:'<path d="M20.500 3.500 3.500 10l6.500 4 4 6.500ZM20.500 3.500 10 14"/>',
  more:'<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2.200"/><circle cx="12" cy="12" r="2.200"/><circle cx="19" cy="12" r="2.200"/></g>',
  calendar:'<rect x="3.500" y="5" width="17" height="15.500" rx="3.500"/><path d="M8 3v4M16 3v4M3.500 10.500h17"/>',
  half:'<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor"/>'
};
// Navigation glyphs are filled shapes built from the same circles as the characters.
const navGlyphs = {
  today:'<rect x="1.500" y="5" width="11" height="14.500" rx="3.500" transform="rotate(-8 7 12)" opacity=".55"/><path fill-rule="evenodd" d="M13.500 4.500h6a3 3 0 0 1 3 3v9.500a3 3 0 0 1-3 3h-6a3 3 0 0 1-3-3V7.500a3 3 0 0 1 3-3Zm3 5a2.700 2.700 0 1 0 0 5.400 2.700 2.700 0 0 0 0-5.400Z"/>',
  gallery:'<path d="M7 1.800a1.500 1.500 0 0 1 1.500 1.500V4h7v-.700a1.500 1.500 0 0 1 3 0V4A3.500 3.500 0 0 1 22 7.500V9H2V7.500A3.500 3.500 0 0 1 5.500 4v-.700A1.500 1.500 0 0 1 7 1.800Z"/><path fill-rule="evenodd" d="M2 10.500h20V18a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4Zm10 8.800c3.300-2.200 4.200-3.500 4.200-4.900 0-2-2.900-2.700-4.200-.700-1.300-2-4.200-1.300-4.200.700 0 1.400.900 2.700 4.200 4.900Z" opacity=".62"/>',
  map:'<path d="M12 1.500a8 8 0 0 1 8 8c0 4.500-4 8-8 12.500-4-4.500-8-8-8-12.500a8 8 0 0 1 8-8Z" opacity=".62"/><circle cx="12" cy="9.500" r="4.200"/>',
  promises:'<path d="M12 21C4 15.5 2 12 2 8.5 2 3.5 9 1.5 12 6.5c3-5 10-3 10 2 0 3.5-2 7-10 12.5Z"/>',
  style:'<circle cx="8" cy="7.500" r="4.300"/><path d="M1 20.500a7 7 0 0 1 14 0Z"/><path d="M13.700 11.200a4 4 0 1 0-.200-7.200 6 6 0 0 1 .200 7.200ZM16.700 20.500H23a6.300 6.300 0 0 0-8.700-5.800 8.600 8.600 0 0 1 2.400 5.800Z" opacity=".62"/>'
};
function icon(key) {
  return '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' + paths[key] + '</svg>';
}

function safeColor(value, fallback = starterColors[0]) {
  return /^#[0-9a-f]{6}$/i.test(value ?? "") ? value.toLowerCase() : fallback;
}
function channels(hex) { return hex.slice(1).match(/../g).map((part) => parseInt(part, 16)); }
function luminance(hex) {
  return channels(hex).reduce((sum, raw, index) => {
    const value = raw / 255;
    return sum + [.2126, .7152, .0722][index] * (value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  }, 0);
}
function contrast(first, second) {
  const [low, high] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (high + .05) / (low + .05);
}
// Text on a person's color takes whichever of the two neutrals reads better.
function onColor(hex) { return contrast(hex, INK) >= contrast(hex, "#ffffff") ? INK : "#ffffff"; }
// Limbs stay dark unless the body itself is too dark to show them.
function limbColor(hex) { return contrast(hex, INK) >= 1.7 ? INK : CREAM; }
function tooClose(first, second) {
  const a = channels(first), b = channels(second), mean = (a[0] + b[0]) / 2;
  const [r, g, u] = a.map((value, index) => value - b[index]);
  return Math.sqrt((2 + mean / 256) * r * r + 4 * g * g + (2 + (255 - mean) / 256) * u * u) < 120;
}

// Shades. Mixing in black or purple turns orange into brown, so a shade keeps its strength and only gets deeper.
// Real shadows also lean: warm colors toward red, cool ones toward violet. The numbers are OKLCH, where equal steps look equal.
function toLch(hex) {
  const [r, g, b] = channels(hex).map((raw) => { const v = raw / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, u = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, Math.hypot(a, u), (Math.atan2(u, a) * 180 / Math.PI + 360) % 360];
}
function fromLch(light, strength, hue) {
  // A color no screen can show loses strength until one can.
  for (let c = strength; ; c = Math.max(0, c - .004)) {
    const a = c * Math.cos(hue * Math.PI / 180), u = c * Math.sin(hue * Math.PI / 180);
    const l = (light + .3963377774 * a + .2158037573 * u) ** 3, m = (light - .1055613458 * a - .0638541728 * u) ** 3, s = (light - .0894841775 * a - 1.291485548 * u) ** 3;
    const rgb = [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
    if (c && rgb.some((v) => v < -.0005 || v > 1.0005)) continue;
    return "#" + rgb.map((v) => Math.round(255 * Math.min(1, Math.max(0, v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055))).toString(16).padStart(2, "0")).join("");
  }
}
const lean = (hue, by) => hue > 110 && hue < 285 ? Math.min(285, hue + by) : hue > 285 ? hue - by * .3 : hue - by;
function shades(color) {
  const [light, strength, hue] = toLch(color), full = strength * 1.03, words = onColor(color);
  // Words sit on the deep shade too, so it stops where they would stop being easy to read.
  let deep = color;
  for (let by = .08; by > 0; by -= .01) {
    const shade = fromLch(Math.max(.16, light - by), full, lean(hue, by * 112));
    if (contrast(shade, words) >= Math.min(4.6, contrast(color, words))) { deep = shade; break; }
  }
  // In the dark white words stand on the dark end of a body, so it goes darker until they read.
  const under = (shade) => { for (let left = 24; left && contrast(shade, "#ffffff") < 4.8; left -= 1) shade = mixColor(shade, "#000000", .04); return shade; };
  const ember = fromLch(Math.min(.52, Math.max(.2, light * .7)), Math.min(.2, full), lean(hue, 13)), dusk = under(fromLch(Math.min(.4, Math.max(.13, light * .5)), Math.min(.16, full), lean(hue, 16)));
  return {
    lit: fromLch(Math.min(.97, light + .055), strength * .86, lean(hue, -7)),
    deep,
    // In the dark the bodies glow like embers instead of going brown.
    ember, dusk,
    low: under(mixColor(dusk, ember, .45))
  };
}

// A few colors sit right between the two neutrals, where neither can be read. Those move by a hair, too little to notice.
function readable(color) {
  const words = onColor(color);
  for (let left = 20; left && contrast(color, words) < 4.6; left -= 1) color = mixColor(color, words === INK ? "#ffffff" : "#000000", .02);
  return color;
}

/* The world takes the pair's own colors: theirs is the sky, yours is the ground you stand on. So it looks different on the two phones.
   The hour says how light and how strong each part is, and which way everything leans. */
const hours = {
  day: { page: [.948, .03], sky: [.862, .075], far: [.885, .055], mid: [.775, .1], low: [.965, .045], land: [.885, .068], deep: [.815, .092], tree: [.6, .105], sunlight: "#ffe08a", toward: 230, by: 10 },
  dawn: { page: [.938, .034], sky: [.86, .072], far: [.89, .052], mid: [.79, .09], low: [.965, .055], land: [.895, .058], deep: [.83, .08], tree: [.62, .11], sunlight: "#ffe59a", toward: 20, by: 26 },
  dusk: { page: [.89, .062], sky: [.77, .115], far: [.8, .1], mid: [.695, .13], low: [.915, .085], land: [.845, .085], deep: [.77, .11], tree: [.5, .13], sunlight: "#ffd86f", toward: 350, by: 24 },
  night: { page: [.83, .088], sky: [.72, .122], far: [.765, .108], mid: [.65, .135], low: [.9, .055], land: [.775, .1], deep: [.695, .125], tree: [.46, .15], sunlight: "#fff5d6", toward: 280, by: 34 }
};
const arc = (from, to) => ((to - from) % 360 + 540) % 360 - 180;
const turn = (hue, toward, by) => hue + Math.max(-by, Math.min(by, arc(hue, toward)));
// What someone holds up is on their own paper: the sheet, the buttons on it, and a stronger ground for pictures and words of theirs.
// How light each one is stays the same for every color, so quiet words and the red of a warning can be read on all of them.
// A dark orange is brown and a dark yellow is mud. In the dark warm colors lean to wine instead, and green and everything after it stays.
const byNight = (hue) => hue < 112 ? hue * 24 / 112 : hue < 145 ? 24 + (hue - 112) * 121 / 33 : hue;
// In the dark the paper is a deep shade of the same person, and what they press stands a step above it.
function tones(color, dark = false) {
  const [light, strength, hue] = toLch(color), part = (at, share, most, toward = hue) => fromLch(at, Math.min(most, strength * share), toward);
  // A light color would drown on a tile like that. It gets a paler one, and yellow gets amber, because dark yellow is mud.
  const amber = hue > 70 && hue < 115 ? hue - 20 : hue;
  const tile = light > .82 ? fromLch(.75, Math.min(.14, strength), amber) : light > .76 ? part(.91, .6, .08) : part(.84, .7, .105);
  return dark ? { sheet: part(.25, .3, .04, byNight(hue)), key: part(.36, .4, .06, byNight(hue)), tile } : { sheet: part(.95, .3, .036), key: part(.89, .55, .075), tile };
}
/* With the lights out it is the same place: every part keeps its hue and its order, only far down, so the two people are what glows.
   The hour still shows. It leans the hues the same way and lets the evening sky hold a little more light. */
const nights = { page: [.165, .032], sky: [.205, .05], far: [.34, .08], mid: [.275, .068], low: [.235, .042], land: [.215, .034], deep: [.165, .028], tree: [.52, .06], lane: [.4, .045], "lane-edge": [.27, .035], floor: [.235, .034] };
const glow = { day: .02, dawn: .014, dusk: .01, night: 0 };
function scenery(them, me, hour, dark = false) {
  const plan = hours[hour], a = toLch(them), b = toLch(me);
  // Black, white and gray have no hue of their own, so they borrow the hour's. A faint color gives a faint sky, and yellow only looks clean when it is light and strong.
  const part = ([light, strength], [, own, hue], by = 0) => {
    const at = own < .03 ? plan.toward : turn(hue, plan.toward, plan.by) + by, sunny = own < .03 ? 0 : Math.max(0, 1 - Math.abs(arc(at, 96)) / 42);
    return fromLch(Math.min(.975, light + (1 - light) * .34 * sunny), (strength + .03 * sunny) * Math.min(1, .3 + own * 8), at);
  };
  // Two colors close together still need a sky that isn't the ground.
  const near = arc(a[2], b[2]), close = a[1] >= .03 && b[1] >= .03 && Math.abs(near) < 40 ? (40 - Math.abs(near)) / 2 * (near < 0 ? -1 : 1) : 0;
  const tint = a[1] < .03 ? 300 : a[2], tinge = Math.min(1, .3 + a[1] * 8);
  if (dark) {
    const world = {}, paper = (light, strength) => fromLch(light, strength * tinge, byNight(tint));
    for (const name in nights) {
      const theirs = ["page", "sky", "far", "mid"].includes(name), [, own, hue] = theirs ? a : b, at = own < .03 ? plan.toward : turn(hue, plan.toward, plan.by) + (theirs ? -close : close), [light, strength] = nights[name];
      world[name] = fromLch(light + (theirs ? glow[hour] : 0), strength * Math.min(1, .3 + own * 8), byNight((at + 360) % 360));
    }
    return { ...world, ink: paper(.965, .012), muted: paper(.83, .028), sunlight: paper(.9, .03), card: paper(.25, .03), field: paper(.31, .032), bar: paper(.31, .032), key: paper(.36, .04), dock: paper(.25, .03), wall: paper(.285, .035), line: paper(.48, .035), dark: "#000000" };
  }
  const world = { ink: fromLch(.245, .085 * tinge, tint), muted: fromLch(hour === "day" || hour === "dawn" ? .415 : .365, .062 * tinge, tint) };
  for (const name of ["page", "sky", "far", "mid"]) world[name] = part(plan[name], a, -close);
  for (const name of ["low", "land", "deep", "tree"]) world[name] = part(plan[name], b, close);
  // Words stand on these, so they get lighter until the quiet gray reads on them.
  for (const name of ["page", "sky", "low", "land"]) for (let left = 20; left && contrast(world[name], world.muted) < 4.8; left -= 1) world[name] = mixColor(world[name], "#ffffff", .06);
  return { ...world, sunlight: plan.sunlight, field: fromLch(.966, .011 * tinge, tint), line: fromLch(.885, .024 * tinge, tint), dark: fromLch(.22, .1 * tinge, tint) };
}
// Dots has a ground of its own, black or white, so these are for the two plain looks.
const sceneryRules = (them, me) => [false, true].map((dark) => {
  const look = ":root" + (dark ? "[data-dark]" : ":not([data-dark])"), list = (colors) => "{" + Object.entries(colors).map(([name, color]) => "--" + name + ":" + color).join(";") + "}";
  const papers = Object.fromEntries([["them", them], ["me", me]].flatMap(([who, color]) => { const { sheet, key } = tones(color, dark); return [[who + "-sheet", sheet], [who + "-key", key]]; }));
  return Object.keys(hours).map((hour) => look + ":not([data-dots])[data-hour=" + hour + "]" + list(scenery(them, me, hour, dark))).join("\n") + "\n" + look + list(papers);
}).join("\n") + "\n:root" + "{--them-tile:" + tones(them).tile + ";--me-tile:" + tones(me).tile + "}";

// Both may pick the same color. One of the two is then drawn a shade away from it, so faces, days and buttons still say who is who.
// The ids decide which one, so both phones agree.
function apart(color, other, dark) {
  const toward = luminance(color) > (dark ? .45 : .3) ? INK : "#fffaf4";
  let shade;
  for (let by = .3; by < .9; by += .08) {
    shade = fit(mixColor(color, toward, by), dark);
    if (!tooClose(shade, other)) break;
  }
  return shade;
}
// A color also has to show against the cards it sits on. White on white and black on black would simply be gone.
function shown(color, dark) {
  let [light, strength, hue] = toLch(color);
  for (let left = 60; left && contrast(color, dark ? "#1e1b20" : "#ffffff") < (dark ? 3 : 1.3); left -= 1) color = fromLch(light += dark ? .01 : -.01, strength, hue);
  return color;
}
// The color as it is really drawn: it shows against the cards and words read on it.
const fit = (color, dark) => readable(shown(color, dark));
// The look of the page is two switches on it: data-dark for the lights, data-dots for the dot matrix.
const isDark = () => "dark" in document.documentElement.dataset;
function pairColors(them, me, dark = isDark()) {
  const colors = { them: fit(them.chosen ?? them.color, dark), me: fit(me.chosen ?? me.color, dark) };
  if (tooClose(colors.them, colors.me)) {
    const moved = String(them.id ?? "") > String(me.id ?? "") ? "them" : "me";
    colors[moved] = apart(colors[moved], colors[moved === "me" ? "them" : "me"], dark);
  }
  return colors;
}

const hairShapes = {
  none: "",
  tuft: '<path d="M0 8C-2-8-14-9-17-21c-1-8 9-10 13-2 2 4 3 8 4 12 2-6 5-14 11-18 8-5 14 4 7 10C10-13 4-8 3 8Z"/>',
  curl: '<path d="M0 8C-3-10-2-22 9-25c10-2 14 9 6 13-5 2-9-2-7-6" fill="none" stroke-width="8" stroke-linecap="round"/>'
};
function hairMarkup(hair, color) {
  return '<g fill="' + color + '" stroke="' + color + '" stroke-width="0">' + (hairShapes[hair] ?? "") + '</g>';
}

// A still face: x and y aim the pupils, mood sets the mouth.
function stillFace(x, y, mood, color) {
  const mouth = {
    happy: '<path d="M-15 44q15 17 30 0" fill="none"/>',
    calm: '<path d="M-10 47h20" fill="none"/>',
    worried: '<path d="M-13 51q13-14 26 0M-42-33l22-9M42-33l-22-9" fill="none"/>'
  }[mood] ?? "";
  const pupil = (side) => '<ellipse cx="' + (side * 25 + x * 9) + '" cy="' + y * 10 + '" rx="9.5" ry="12"/>';
  return '<g fill="' + CREAM + '"><ellipse cx="-25" rx="25" ry="28"/><ellipse cx="25" rx="25" ry="28"/></g>' +
    '<g fill="' + INK + '">' + pupil(-1) + pupil(1) + '</g>' +
    '<g stroke="' + limbColor(color) + '" stroke-width="6" stroke-linecap="round">' + mouth + '</g>';
}
const fingers = '<path d="M-12 0v17M0 0v22M12 0v17" stroke-width="10" stroke-linecap="round" fill="none"/>';

// The character that holds a tray up from behind its top edge.
// The other one, huge, looking over the hill behind whoever is on stage. The same face as the app's icon.
function watcherMarkup(hair) {
  const eye = (side) => '<g transform="translate(' + side * 27 + ' 40)"><ellipse rx="23" ry="26" fill="' + CREAM + '"/><ellipse class="look" cy="6" rx="9.5" ry="12" fill="' + INK + '"/><path class="shut" d="M-23 0A23 26 0 0 1 23 0 23 26 0 0 1-23 0Z"/><path class="lash" d="M-15 6q15 13 30 0" fill="none" stroke="' + INK + '" stroke-width="5" stroke-linecap="round"/></g>';
  return '<g class="tuft" transform="translate(0 4) scale(1.7)">' + hairMarkup(hair, "currentColor") + '</g><circle cy="200" r="200" fill="currentColor"/><path d="M-160 80A200 200 0 0 1 160 80 206 206 0 0 0-160 80Z" fill="#fff" opacity=".28"/>' + eye(-1) + eye(1);
}
function holderMarkup(person, mood = "happy", whole = false) {
  const color = person.color;
  if (person.look) return '<svg viewBox="0 0 240 110" style="--c:' + color + '" aria-hidden="true"><g transform="translate(120 ' + (whole ? 16 : 58) + ') scale(' + (whole ? .98 : .82) + ')">' +
    avatarMarkup(person.look, color, { y: whole ? .15 : .8, mood, body: "bust" }) + '</g><g stroke="' + INK + '"><g transform="translate(42 90)">' + fingers + '</g><g transform="translate(198 90)">' + fingers + '</g></g></svg>';
  return '<svg viewBox="0 0 240 110" style="--c:' + color + '" aria-hidden="true"><g transform="translate(120 28)">' + hairMarkup(person.hair, color) + '</g>' +
    '<circle cx="120" cy="106" r="80" fill="' + color + '"/><g transform="translate(120 66) scale(.72)">' + stillFace(0, .8, mood, color) + '</g>' +
    '<g stroke="' + limbColor(color) + '"><g transform="translate(34 90)">' + fingers + '</g><g transform="translate(206 90)">' + fingers + '</g></g></svg>';
}

// One day of the calendar. It is the app icon in miniature: they are the sky, you are the hill. A ring means the day is kept.
function dayMark(them, me, kept) {
  return '<svg viewBox="0 0 40 40" aria-hidden="true"><ellipse class="under" cx="20" cy="38" rx="15" ry="4"/><circle class="day-base" cx="20" cy="20" r="18"/>' +
    (them && me ? '<circle cx="20" cy="20" r="19" fill="' + them + '"/>' : them ? '<path d="M1 21a19 19 0 0 1 38 0Q20 9 1 21Z" fill="' + them + '"/>' : "") +
    (me ? '<path d="M1.5 24Q20 9 38.5 24A19 19 0 0 1 1.5 24Z" fill="' + me + '"/>' : "") +
    (them || me ? '<path d="M37 12A19 19 0 0 1 4 30 21 21 0 0 0 37 12Z" fill="#2a1140" opacity=".16"/>' : "") +
    (kept ? '<circle cx="20" cy="20" r="14.500" fill="none" stroke="#fffaf4" stroke-width="2"/>' : "") + '</svg>';
}

// Flat sample pictures for the preview workspace.
function samplePhoto(kind) {
  const art = {
    beach: '<path fill="#fbcb55" d="M0 0h320v400H0z"/><circle cx="222" cy="128" r="56" fill="#ff6b5c"/><path fill="#2f8286" d="M0 236q80-62 160-18t160-28v210H0z"/><path fill="#1e5b67" d="M0 306q90-34 170-10t150 4v100H0z"/>',
    coffee: '<path fill="#bfe3fb" d="M0 0h320v250H0z"/><path fill="#8c5b3e" d="M0 250h320v150H0z"/><path d="M212 206c58-16 58 74 0 62" fill="none" stroke="#fff" stroke-width="20"/><path fill="#fff" d="M84 160h140v88c0 74-140 74-140 0z"/><ellipse cx="154" cy="160" rx="70" ry="17" fill="#54301f"/>',
    noodles: '<path fill="#ff8f8f" d="M0 0h320v400H0z"/><circle cx="160" cy="210" r="122" fill="#fff"/><circle cx="160" cy="210" r="94" fill="#fbcb55"/><path d="M92 196q34-40 68 0t68 0M92 226q34-40 68 0t68 0" fill="none" stroke="#f2a62f" stroke-width="13"/><circle cx="198" cy="172" r="24" fill="#fff"/><circle cx="198" cy="172" r="11" fill="#ff9a3c"/><path d="M196 24 150 236M228 32l-60 206" stroke="#7a3d2b" stroke-width="9"/>',
    night: '<path fill="#2b2160" d="M0 0h320v400H0z"/><circle cx="100" cy="110" r="44" fill="#ffeadd"/><circle cx="120" cy="98" r="40" fill="#2b2160"/><path fill="#16113a" d="M0 260h54v-60h52v90h40V160h62v140h34v-70h78v170H0z"/><path fill="#fbcb55" d="M166 184h14v18h-14zM166 224h14v18h-14zM70 222h14v18H70zM264 252h14v18h-14z"/>',
    flowers: '<path fill="#add5d5" d="M0 0h320v400H0z"/><path d="M160 400V210M160 330l-60-44M160 300l64-50" stroke="#2f7d5c" stroke-width="13"/><g fill="#ff6f91"><circle cx="160" cy="140" r="40"/><circle cx="118" cy="172" r="40"/><circle cx="202" cy="172" r="40"/><circle cx="134" cy="220" r="40"/><circle cx="186" cy="220" r="40"/></g><circle cx="160" cy="184" r="28" fill="#fbcb55"/>'
  }[kind];
  return new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="640" height="800" viewBox="0 0 320 400">' + art + '</svg>'], { type: "image/svg+xml" });
}

for (const node of document.querySelectorAll("[data-icon]")) node.insertAdjacentHTML("afterbegin", icon(node.dataset.icon));
for (const node of document.querySelectorAll("nav [data-view]")) {
  node.insertAdjacentHTML("afterbegin", '<svg class="glyph" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">' + navGlyphs[node.dataset.view] + '</svg>');
}
