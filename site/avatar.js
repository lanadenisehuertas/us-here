"use strict";
// Dress-up heads. wardrobe.js adds the body and the clothes. A look is a short list of part names, never markup: { skin: "s4", hair: "bob", ... }.
// Unknown names fall back to the first choice, so an older app version still draws a newer look.
// Coordinates: 0,0 sits between the eyes, the head is about 124 wide, y grows downward.

const skinTones = {
  s1: "#fde3d3", s2: "#f8d3b5", s3: "#f0bd97", s4: "#e3a377", s5: "#cf8a5c", s6: "#b06f45",
  s7: "#8f5533", s8: "#6f4029", s9: "#523023", s10: "#3b2119", s11: "#ffe9dc", s12: "#efc7a0", s13: "#d9a06a", s14: "#a8673b", s15: "#7a4a2c", s16: "#2c1812",
  own: "own", sky: "#a9c8ff", pink: "#ffa9cf", mint: "#a6dcc0", lilac: "#cdb5f7", butter: "#f9dd86", ghost: "#eef0f6", zombie: "#a9c79a", stone: "#9aa0b0"
};
const hairTones = {
  black: "#1c1420", espresso: "#3a221b", brown: "#5f3822", chestnut: "#8a4526", auburn: "#a63c22", copper: "#b9532f", burgundy: "#6d1f3b", plum: "#4b1d3f", ginger: "#d9691f", honey: "#c98a35",
  ash: "#8c7a66", sandy: "#c9a46a", blonde: "#ecc765", platinum: "#f3e6c8", silver: "#b9b7c4", grey: "#6e6a78", pink: "#f56fa6", pastel: "#ffc1dc", purple: "#7a3fd0", lavender: "#b89cf0",
  blue: "#2558b8", navy: "#1d2a5c", sky: "#7cc0f0", teal: "#1f8f8c", mint: "#8fdcc2", hotPink: "#f0308f", red: "#d3273a", cherry: "#9e1430", orange: "#f2711c", green: "#4fbf4a", slime: "#b5e04a", white: "#fbf7f2", own: "own"
};
const eyeTones = { ink: "#2a1140", brown: "#5b3219", amber: "#c96a10", hazel: "#8a6420", green: "#2f7f58", olive: "#6b7a2e", blue: "#1f6fb4", ice: "#7fb4e0", grey: "#5d6c7d", violet: "#7a3fd0", pink: "#e2589a", red: "#c0263a", gold: "#d9a51c", white: "#e9e6f0" };
const clothTones = {
  own: "own", ink: "#2a1140", white: "#fff8f0", red: "#d8443c", cherry: "#a3182f", coral: "#ff7a66", peach: "#ffb38f", pink: "#ff9ecb", babyPink: "#ffd3e4", hotPink: "#f0308f", mauve: "#b9839b",
  yellow: "#fbcb55", butter: "#fbe7a1", mustard: "#d69e1e", gold: "#eaa62e", orange: "#f2711c", rust: "#b5532a", tan: "#c99a6b", brown: "#6e4428", khaki: "#b7ac7f", cream: "#eadfb8",
  lime: "#a6dd3c", mint: "#a8e2c8", green: "#3f9c86", olive: "#8b9a5b", forest: "#2b5a4b", teal: "#1f8f8c", sky: "#6fa5e8", denim: "#4a6fa5", blue: "#2f5fc4", navy: "#26304f",
  lavender: "#c3b1f2", purple: "#7b4fc9", plum: "#4b1d3f", burgundy: "#6d1f3b", grey: "#8d8896", silver: "#c7c9d3", charcoal: "#4b484f", black: "#17131c"
};
const trimTones = { auto: "auto", ...clothTones };
const metalTones = { silver: "#b3bccd", gold: "#e9b43c", rose: "#e79a86", black: "#1a1620", own: "own" };
const makeupTones = { black: "#1a1620", brown: "#6b3b24", plum: "#6b2358", red: "#c9263a", pink: "#ff7fb6", peach: "#ff9f7a", purple: "#8b5cd6", blue: "#3f6fe0", teal: "#1f8f8c", green: "#3f9c86", gold: "#eaa62e", silver: "#c7c9d3", white: "#fffaf4" };
const lipTones = { none: "none", natural: "natural", nude: "#c98b7a", pink: "#f0608f", coral: "#f0604f", red: "#c81e35", berry: "#93264f", plum: "#5a1f46", purple: "#6a3fb0", blue: "#2f4fa8", black: "#1f1622" };

// A color someone mixes themselves is stored as "x" and six hex digits, so a look stays plain letters and numbers.
const isCustom = (id) => typeof id === "string" && /^x[0-9a-f]{6}$/i.test(id);
const customHex = (id) => "#" + id.slice(1).toLowerCase();
const toCustom = (hex) => "x" + String(hex).replace("#", "").toLowerCase();

function mixColor(hex, other, amount) {
  const a = channels(hex), b = channels(other);
  return "#" + a.map((value, index) => Math.round(value + (b[index] - value) * amount).toString(16).padStart(2, "0")).join("");
}
const darker = (hex, amount = .18) => mixColor(hex, "#2a0a10", amount);

const heads = {
  square: { w: 62, t: -60, b: 57, r: 27, c: 27 }, soft: { w: 61, t: -60, b: 57, r: 44, c: 44 }, tall: { w: 55, t: -66, b: 64, r: 26, c: 28 },
  wide: { w: 69, t: -54, b: 52, r: 26, c: 26 }, round: { w: 63, t: -62, b: 58, r: 60, c: 57 }, jaw: { w: 62, t: -60, b: 60, r: 26, c: 48 },
  block: { w: 62, t: -58, b: 56, r: 14, c: 14 }, heart: { w: 64, t: -60, b: 60, r: 34, c: 62 }, oval: { w: 58, t: -64, b: 62, r: 52, c: 50 },
  long: { w: 55, t: -70, b: 66, r: 30, c: 34 }, chubby: { w: 70, t: -58, b: 60, r: 42, c: 54 }, bean: { w: 60, t: -64, b: 58, r: 58, c: 30 }
};
const box = (x, y, w, h, r, fill, more = "") => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '" fill="' + fill + '" ' + more + '/>';
const round = (x, y, r, fill, more = "") => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '" ' + more + '/>';
const oval = (x, y, rx, ry, fill, more = "") => '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + fill + '" ' + more + '/>';
const shape = (d, fill, more = "") => '<path d="' + d + '" fill="' + fill + '" ' + more + '/>';
const line = (d, color, width, more = "") => '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + width + '" stroke-linecap="round" stroke-linejoin="round" ' + more + '/>';
const both = (draw) => draw(-1) + draw(1);
const flower = (x, y, r, petal, middle) => [0, 1, 2, 3, 4].map((n) => {
  const turn = n * 1.2566 - 1.57;
  return round((x + Math.cos(turn) * r * .8).toFixed(1), (y + Math.sin(turn) * r * .8).toFixed(1), (r * .62).toFixed(1), petal);
}).join("") + round(x, y, (r * .5).toFixed(1), middle);
const star = (x, y, r, fill) => shape("M" + Array.from({ length: 10 }, (_, n) => {
  const turn = n * .6283 - 1.57, far = n % 2 ? r * .5 : r;
  return (x + Math.cos(turn) * far).toFixed(1) + " " + (y + Math.sin(turn) * far).toFixed(1);
}).join("L") + "Z", fill, 'stroke="' + fill + '" stroke-width="3" stroke-linejoin="round"');
const heart = (x, y, s, fill) => shape("M" + x + " " + (y + 9 * s) + "C" + (x - 16 * s) + " " + (y - 1 * s) + " " + (x - 9 * s) + " " + (y - 13 * s) + " " + x + " " + (y - 5 * s) +
  "C" + (x + 9 * s) + " " + (y - 13 * s) + " " + (x + 16 * s) + " " + (y - 1 * s) + " " + x + " " + (y + 9 * s) + "Z", fill);

// The hair that lies on the skull. "side" is how low it runs at the temples, "edge" draws the hairline from right to left.
function cap(h, side, edge) {
  const w = h.w + 2, t = h.t - 5, r = Math.min(h.r + 2, 46);
  return "M" + -w + " " + side + "V" + (t + r) + "Q" + -w + " " + t + " " + (-w + r) + " " + t + "H" + (w - r) + "Q" + w + " " + t + " " + w + " " + (t + r) + "V" + side + edge + "Z";
}
// The same head without the extra room hair takes, for shaved styles.
const skull = (h) => ({ ...h, w: h.w - 2, t: h.t + 5, r: h.r - 2 });
const scallops = (from, to, y, count) => {
  const r = (from - to) / count / 2;
  return "V" + y + ("a" + r + " " + r + " 0 0 1 " + -2 * r + " 0").repeat(count);
};
const middlePart = (h) => cap(h, -4, "H" + (h.w - 7) + "V-14Q" + (h.w - 14) + " -40 0 " + (h.t + 6) + "Q" + (-h.w + 14) + " -40 " + (-h.w + 7) + " -14V-4");
const slick = (h) => cap(h, -16, "Q" + (h.w - 8) + " -38 0 -39Q" + (-h.w + 8) + " -38 " + (-h.w - 2) + " -16");
const longBack = (h, low, r = 40) => shape("M" + (-h.w - 13) + " " + low + "V" + (h.t + r - 8) + "Q" + (-h.w - 13) + " " + (h.t - 8) + " " + (-h.w - 13 + r) + " " + (h.t - 8) +
  "H" + (h.w + 13 - r) + "Q" + (h.w + 13) + " " + (h.t - 8) + " " + (h.w + 13) + " " + (h.t + r - 8) + "V" + low + "Z", "C");

// Each style returns the hair behind the head, on the skull, and standing above it. Hats hide the last part.
// "C" becomes the hair color and "D" a darker one.
const hairStyles = {
  none: () => ({}),
  buzz: (h) => ({ on: shape(cap(skull(h), -20, "H" + (h.w - 6) + "V-36H" + (-h.w + 6) + "V-20"), "C", 'opacity=".62"') }),
  crop: (h) => ({ on: shape(cap(h, -4, "H" + (h.w - 7) + "V-32H" + (-h.w + 7) + "V-4"), "C") }),
  scallop: (h) => ({ on: shape(cap(h, 0, "H" + (h.w - 8) + scallops(h.w - 8, -h.w + 8, -34, 5) + "V0"), "C") }),
  sidepart: (h) => ({ on: shape(cap(h, -2, "H" + (h.w - 7) + "V-28Q18 -29 -22 " + (h.t + 12) + "Q" + (-h.w + 12) + " -42 " + (-h.w + 7) + " -24V-2"), "C") }),
  middle: (h) => ({ on: shape(middlePart(h), "C") }),
  quiff: (h) => ({
    on: shape(cap(h, -6, "H" + (h.w - 7) + "V-34H" + (-h.w + 7) + "V-6"), "C"),
    top: shape("M" + (-h.w - 2) + " " + (h.t + 24) + "Q" + (-h.w - 4) + " " + (h.t - 14) + " -14 " + (h.t - 14) + "Q-2 " + (h.t - 34) + " 18 " + (h.t - 27) + "Q" + (h.w + 22) + " " + (h.t - 34) + " " + (h.w + 2) + " " + (h.t + 24) + "Z", "C")
  }),
  swoop: (h) => ({
    on: shape(cap(h, -14, "L" + (h.w - 9) + " -37H" + (-h.w + 9) + "L" + (-h.w - 2) + " -14"), "C"),
    top: shape("M" + (-h.w - 2) + " " + (h.t + 26) + "Q" + (-h.w - 2) + " " + (h.t - 16) + " -20 " + (h.t - 16) + "H" + (h.w - 18) + "Q" + (h.w + 4) + " " + (h.t - 16) + " " + (h.w + 13) + " " + (h.t - 30) + "Q" + (h.w + 18) + " " + (h.t + 4) + " " + (h.w + 2) + " " + (h.t + 26) + "Z", "C")
  }),
  shag: (h) => ({
    back: longBack(h, 46, 44),
    on: shape(cap(h, 8, "L" + (h.w - 10) + " -26L" + (h.w - 20) + " -35L28 -21L16 -36L2 -22L-12 -37L-26 -22L" + (-h.w + 20) + " -36L" + (-h.w + 10) + " -24L" + (-h.w - 2) + " 8"), "C")
  }),
  curls: (h) => ({
    on: shape(cap(h, -10, "H" + (h.w - 5) + scallops(h.w - 5, -h.w + 5, -36, 4) + "V-10"), "C"),
    top: [-1, -.6, -.2, .2, .6, 1].map((x, n) => round(x * (h.w - 4), h.t + (n % 5 ? -6 : 10), 19, "C")).join("") + [-.8, -.25, .35].map((x) => line("M" + (x * h.w + 6) + " " + (h.t + 1) + "a11 11 0 0 0 18 -4", "D", 3)).join("")
  }),
  afro: (h) => ({
    back: oval(0, h.t + 34, h.w + 31, 73, "C"),
    on: shape(cap(h, -14, "H" + (h.w - 4) + scallops(h.w - 4, -h.w + 4, -36, 7) + "V-14"), "C")
  }),
  spikes: (h) => ({
    on: shape(cap(h, -8, "H" + (h.w - 7) + "V-34H" + (-h.w + 7) + "V-8"), "C"),
    top: shape("M" + (-h.w - 2) + " " + (h.t + 26) + "L" + (-h.w - 5) + " " + (h.t - 14) + "L-38 " + (h.t - 6) + "L-28 " + (h.t - 28) + "L-10 " + (h.t - 8) + "L2 " + (h.t - 33) + "L16 " + (h.t - 8) + "L34 " + (h.t - 28) + "L40 " + (h.t - 6) + "L" + (h.w + 6) + " " + (h.t - 14) + "L" + (h.w + 2) + " " + (h.t + 26) + "Z", "C", 'stroke="C" stroke-width="5" stroke-linejoin="round"')
  }),
  mohawk: (h) => ({ on: shape("M-15 -34V" + h.t + "H15V-34Q0 -27 -15 -34Z", "C"), top: shape("M-15 " + (h.t + 4) + "Q-22 " + (h.t - 34) + " 0 " + (h.t - 36) + "Q22 " + (h.t - 34) + " 15 " + (h.t + 4) + "Z", "C") }),
  sides: (h) => ({ on: both((s) => shape("M" + s * (h.w + 5) + " 6V-30Q" + s * (h.w + 5) + " -42 " + s * (h.w - 9) + " -38Q" + s * (h.w - 5) + " -14 " + s * (h.w - 8) + " 6Z", "C")) }),
  bob: (h) => ({ back: longBack(h, 40), on: shape(cap(h, 6, "H" + (h.w - 7) + "V-30H" + (-h.w + 7) + "V6"), "C") }),
  wedge: (h) => ({ back: shape("M" + (-h.w - 3) + " -30L" + (-h.w - 21) + " 58H" + (h.w + 21) + "L" + (h.w + 3) + " -30Z", "C"), on: shape(middlePart(h), "C") }),
  long: (h) => ({ back: longBack(h, 104), on: shape(middlePart(h), "C") }),
  bangs: (h) => ({ back: longBack(h, 104, 34), on: shape(cap(h, 14, "H" + (h.w - 6) + "V-27H" + (-h.w + 6) + "V14"), "C") + line("M-24 " + (h.t + 6) + "V-32M24 " + (h.t + 6) + "V-32", "D", 2.5) }),
  waves: (h) => ({ back: longBack(h, 70) + both((s) => [-18, 12, 42, 72].map((y) => round(s * (h.w + 3), y, 21, "C")).join("")), on: shape(cap(h, 2, "H" + (h.w - 7) + "V-26Q20 -28 -20 " + (h.t + 10) + "Q" + (-h.w + 12) + " -40 " + (-h.w + 7) + " -20V2"), "C") }),
  pigtails: (h) => ({ back: both((s) => oval(s * (h.w + 19), 20, 19, 35, "C")), on: shape(middlePart(h), "C"), ties: both((s) => round(s * (h.w + 9), -16, 8, "A")) }),
  ponytail: (h) => ({ back: shape("M16 " + (h.t + 4) + "Q30 " + (h.t - 32) + " " + (h.w + 12) + " " + (h.t - 12) + "Q" + (h.w + 44) + " " + (h.t + 24) + " " + (h.w + 24) + " 46Q" + (h.w + 8) + " 20 " + (h.w + 6) + " -10Q" + (h.w - 2) + " " + (h.t + 4) + " 16 " + (h.t + 4) + "Z", "C"), on: shape(slick(h), "C"), ties: round(27, h.t - 7, 8, "A") }),
  bun: (h) => ({ on: shape(slick(h), "C"), top: round(0, h.t - 21, 23, "C") + line("M-9 " + (h.t - 25) + "a11 11 0 0 1 19 0", "D", 3.5), ties: box(-13, h.t - 8, 26, 8, 4, "A") }),
  spacebuns: (h) => ({ on: shape(middlePart(h), "C"), top: both((s) => round(s * 39, h.t - 14, 20, "C") + line("M" + (s * 39 - 7) + " " + (h.t - 17) + "a9 9 0 0 1 14 0", "D", 3.5)) }),
  braids: (h) => ({ back: both((s) => [0, 21, 42, 63].map((y, n) => oval(s * (h.w + 6 + n), y, 12, 14, n % 2 ? "D" : "C")).join("")), on: shape(middlePart(h), "C"), ties: both((s) => round(s * (h.w + 9), 80, 7, "A")) }),
  rows: (h) => ({ back: both((s) => round(s * (h.w - 1), 48, 17, "C")), on: shape(middlePart(h), "C") + both((s) => line("M" + s * 7 + " " + (h.t + 2) + "Q" + s * (h.w - 14) + " " + (h.t + 6) + " " + s * (h.w - 5) + " -22M" + s * 22 + " " + (h.t - 1) + "Q" + s * (h.w - 9) + " " + (h.t + 6) + " " + s * (h.w - 1) + " -36", "D", 3.5)) }),
  locs: (h) => ({
    back: both((s) => [0, 1, 2].map((n) => box(s * (h.w - 4 + n * 9) - 6, -30 + n * 6, 12, 98 - n * 14, 6, n % 2 ? "D" : "C")).join("")),
    on: shape(cap(h, -8, "H" + (h.w - 7) + scallops(h.w - 7, -h.w + 7, -36, 6) + "V-8"), "C") + [-34, -12, 12, 34].map((x) => line("M" + x * .7 + " " + (h.t + 2) + "L" + x + " -38", "D", 3)).join("")
  }),
  wispy: (h) => ({
    back: shape("M" + (-h.w - 4) + " " + (h.t + 24) + "Q" + (-h.w - 20) + " -6 " + (-h.w - 17) + " 26Q" + (-h.w - 13) + " 60 " + (-h.w + 12) + " 64H" + (h.w - 12) + "Q" + (h.w + 13) + " 60 " + (h.w + 17) + " 26Q" + (h.w + 20) + " -6 " + (h.w + 4) + " " + (h.t + 24) + "Z", "C"),
    on: shape(cap(h, 26, "Q" + (h.w - 9) + " 10 " + (h.w - 9) + " -16L" + (h.w - 14) + " -34Q42 -26 35 -15Q36 -30 31 -37Q25 -27 17 -17Q20 -30 16 -38Q9 -28 1 -18Q5 -30 1 -38Q-8 -28 -15 -17Q-11 -31 -15 -37Q-25 -27 -33 -15Q-28 -30 " + (-h.w + 14) + " -34L" + (-h.w + 9) + " -16Q" + (-h.w + 9) + " 10 " + (-h.w - 2) + " 26"), "C") + line("M2 " + (h.t + 2) + "Q-16 " + (h.t + 6) + " -26 -40M4 " + (h.t + 2) + "Q20 " + (h.t + 6) + " 28 -40", "D", 2.5),
    top: shape("M" + (-h.w - 4) + " " + (h.t + 28) + "Q" + (-h.w - 4) + " " + (h.t - 15) + " 0 " + (h.t - 15) + "Q" + (h.w + 4) + " " + (h.t - 15) + " " + (h.w + 4) + " " + (h.t + 28) + "Q0 " + (h.t - 8) + " " + (-h.w - 4) + " " + (h.t + 28) + "Z", "C")
  }),
  wolf: (h) => ({
    back: both((s) => shape("M" + s * (h.w - 10) + " " + (h.t + 20) + "L" + s * (h.w + 9) + " -24L" + s * (h.w + 19) + " 14L" + s * (h.w + 10) + " 12L" + s * (h.w + 25) + " 48L" + s * (h.w + 12) + " 45L" + s * (h.w + 20) + " 82L" + s * (h.w - 4) + " 68L" + s * (h.w - 14) + " 92L" + s * (h.w - 30) + " 70Z", "C", 'stroke="C" stroke-width="5" stroke-linejoin="round"')),
    on: shape(cap(h, 28, "L" + (h.w - 8) + " 4L" + (h.w - 9) + " -30L46 -17L38 -35L28 -14L19 -36L8 -17L0 -37L-10 -15L-19 -36L-29 -17L-38 -35L-46 -14L" + (-h.w + 9) + " -30L" + (-h.w + 8) + " 4L" + (-h.w - 2) + " 28"), "C", 'stroke="C" stroke-width="2" stroke-linejoin="round"') + line("M-19 " + (h.t + 3) + "L-24 -42M19 " + (h.t + 3) + "L24 -42", "D", 2.5),
    top: shape("M" + (-h.w - 5) + " " + (h.t + 26) + "Q" + (-h.w - 8) + " " + (h.t - 3) + " " + (-h.w + 14) + " " + (h.t - 11) + "Q-28 " + (h.t - 23) + " 0 " + (h.t - 17) + "Q28 " + (h.t - 23) + " " + (h.w - 14) + " " + (h.t - 11) + "Q" + (h.w + 8) + " " + (h.t - 3) + " " + (h.w + 5) + " " + (h.t + 26) + "Q" + (h.w - 12) + " " + (h.t + 1) + " 0 " + h.t + "Q" + (-h.w + 12) + " " + (h.t + 1) + " " + (-h.w - 5) + " " + (h.t + 26) + "Z", "C")
  }),
  tousled: (h) => ({
    back: both((s) => shape("M" + s * (h.w - 12) + " 10L" + s * (h.w + 9) + " 4Q" + s * (h.w + 16) + " 28 " + s * (h.w + 8) + " 44Q" + s * (h.w - 2) + " 38 " + s * (h.w - 8) + " 48Z", "C", 'stroke="C" stroke-width="5" stroke-linejoin="round"')),
    on: shape(cap(h, 4, "Q" + (h.w - 5) + " -8 " + (h.w - 8) + " -30Q50 -16 38 -14Q44 -26 34 -36Q28 -18 10 -13Q18 -26 8 -37Q-4 -20 -20 -16Q-12 -28 -20 -37Q-30 -18 -48 -14Q-42 -24 " + (-h.w + 8) + " -30Q" + (-h.w + 5) + " -8 " + (-h.w - 2) + " 4"), "C") + line("M10 " + (h.t + 2) + "Q26 " + (h.t + 8) + " 33 -42M-6 " + (h.t + 2) + "Q-22 " + (h.t + 8) + " -24 -42", "D", 3),
    top: shape("M" + (-h.w - 4) + " " + (h.t + 32) + "Q" + (-h.w - 18) + " " + (h.t + 12) + " " + (-h.w + 1) + " " + (h.t + 1) + "Q" + (-h.w - 5) + " " + (h.t - 16) + " -37 " + (h.t - 14) + "Q-32 " + (h.t - 33) + " -8 " + (h.t - 22) + "Q8 " + (h.t - 38) + " 27 " + (h.t - 20) + "Q46 " + (h.t - 27) + " 50 " + (h.t - 8) + "Q" + (h.w + 17) + " " + (h.t - 4) + " " + (h.w + 4) + " " + (h.t + 32) + "Q" + (h.w - 14) + " " + (h.t + 4) + " 0 " + (h.t + 2) + "Q" + (-h.w + 14) + " " + (h.t + 4) + " " + (-h.w - 4) + " " + (h.t + 32) + "Z", "C") + line("M-37 " + (h.t - 13) + "Q-24 " + (h.t - 14) + " -17 " + (h.t - 3) + "M-7 " + (h.t - 21) + "Q9 " + (h.t - 19) + " 13 " + (h.t - 5) + "M28 " + (h.t - 19) + "Q41 " + (h.t - 13) + " 43 " + h.t, "D", 3)
  }),
  curtain: (h) => ({
    back: longBack(h, 26, 44) + both((s) => shape("M" + s * (h.w - 6) + " 16H" + s * (h.w + 13) + "Q" + s * (h.w + 13) + " 34 " + s * (h.w + 18) + " 42Q" + s * (h.w + 2) + " 50 " + s * (h.w - 6) + " 38Z", "C")),
    on: shape(cap(h, 10, "Q" + (h.w - 6) + " -2 " + (h.w - 9) + " -22Q" + (h.w - 14) + " -12 " + (h.w - 24) + " -11Q" + (h.w - 14) + " -22 " + (h.w - 25) + " -31Q18 -40 5 " + (h.t + 9) + "Q-14 -38 " + (-h.w + 25) + " -31Q" + (-h.w + 14) + " -22 " + (-h.w + 24) + " -11Q" + (-h.w + 14) + " -12 " + (-h.w + 9) + " -22Q" + (-h.w + 6) + " -2 " + (-h.w - 2) + " 10"), "C") + both((s) => line("M" + s * 14 + " " + (h.t + 3) + "Q" + s * 40 + " " + (h.t + 6) + " " + s * (h.w - 14) + " -30", "D", 3)),
    top: both((s) => shape("M0 " + (h.t + 10) + "Q" + s * 4 + " " + (h.t - 18) + " " + s * 34 + " " + (h.t - 15) + "Q" + s * (h.w + 8) + " " + (h.t - 10) + " " + s * (h.w + 5) + " " + (h.t + 30) + "Z", "C"))
  }),
  emo: (h) => ({
    back: both((s) => shape("M" + s * (h.w - 10) + " -20L" + s * (h.w + 9) + " -18L" + s * (h.w + 15) + " 40L" + s * (h.w + 5) + " 34L" + s * (h.w + 6) + " 58L" + s * (h.w - 14) + " 46Z", "C", 'stroke="C" stroke-width="4" stroke-linejoin="round"')),
    on: shape(cap(h, 14, "L" + (h.w - 7) + " -8L" + (h.w - 8) + " -26L33 " + (h.t + 12) + "Q22 -26 -2 -13L-5 -20Q-14 -2 -28 6L-29 -1Q-40 14 -50 16L" + (-h.w - 2) + " 30"), "C", 'stroke="C" stroke-width="2" stroke-linejoin="round"') + line("M30 " + (h.t + 8) + "Q12 -36 -18 -20M24 " + (h.t + 5) + "Q-10 -46 -46 -12", "D", 2.5),
    top: shape("M" + (-h.w - 4) + " " + (h.t + 26) + "Q" + (-h.w - 8) + " " + (h.t - 2) + " " + (-h.w + 14) + " " + (h.t - 11) + "L-36 " + (h.t - 20) + "L-26 " + (h.t - 15) + "Q-6 " + (h.t - 24) + " 14 " + (h.t - 17) + "L30 " + (h.t - 22) + "L33 " + (h.t - 14) + "Q" + (h.w + 8) + " " + (h.t - 8) + " " + (h.w + 4) + " " + (h.t + 26) + "Q" + (h.w - 12) + " " + (h.t + 2) + " 0 " + h.t + "Q" + (-h.w + 12) + " " + (h.t + 2) + " " + (-h.w - 4) + " " + (h.t + 26) + "Z", "C", 'stroke="C" stroke-width="2" stroke-linejoin="round"')
  }),
  scene: (h) => ({
    back: shape("M" + (-h.w - 4) + " " + (h.t + 20) + "L" + (-h.w - 20) + " -8L" + (-h.w - 10) + " -6L" + (-h.w - 24) + " 30L" + (-h.w - 12) + " 30L" + (-h.w - 16) + " 104H" + (-h.w + 20) + "V40H" + (h.w - 20) + "V104H" + (h.w + 16) + "L" + (h.w + 12) + " 30L" + (h.w + 24) + " 30L" + (h.w + 10) + " -6L" + (h.w + 20) + " -8L" + (h.w + 4) + " " + (h.t + 20) + "Z", "C", 'stroke="C" stroke-width="4" stroke-linejoin="round"'),
    on: shape(cap(h, 22, "L" + (h.w - 8) + " 6L" + (h.w - 8) + " -22L40 -31L36 " + (h.t + 14) + "Q26 -22 2 -12L0 -19Q-10 -6 -24 0L-25 -8Q-38 6 -48 8L" + (-h.w + 6) + " 34L" + (-h.w - 2) + " 40"), "C", 'stroke="C" stroke-width="2" stroke-linejoin="round"') + line("M33 " + (h.t + 8) + "Q14 -34 -16 -21M26 " + (h.t + 5) + "Q-8 -44 -44 -14", "D", 2.5),
    top: shape("M" + (-h.w - 5) + " " + (h.t + 30) + "L" + (-h.w - 20) + " " + (h.t + 12) + "L" + (-h.w - 5) + " " + (h.t + 6) + "L" + (-h.w - 9) + " " + (h.t - 15) + "L-40 " + (h.t - 10) + "L-32 " + (h.t - 31) + "L-14 " + (h.t - 17) + "L2 " + (h.t - 36) + "L14 " + (h.t - 17) + "L36 " + (h.t - 30) + "L42 " + (h.t - 9) + "L" + (h.w + 10) + " " + (h.t - 13) + "L" + (h.w + 5) + " " + (h.t + 7) + "L" + (h.w + 19) + " " + (h.t + 14) + "L" + (h.w + 5) + " " + (h.t + 30) + "Q" + (h.w - 12) + " " + (h.t + 3) + " 0 " + (h.t + 1) + "Q" + (-h.w + 12) + " " + (h.t + 3) + " " + (-h.w - 5) + " " + (h.t + 30) + "Z", "C", 'stroke="C" stroke-width="4" stroke-linejoin="round"')
  }),
  liberty: (h) => ({
    on: shape(cap(skull(h), -20, "H" + (h.w - 6) + "V-34H" + (-h.w + 6) + "V-20"), "C", 'opacity=".4"'),
    top: [[-50, -28, 14], [-27, -11, 5], [0, 0, 0], [27, 11, 5], [50, 28, 14]].map(([x, lean, drop]) => shape("M" + (x * .8 - 12) + " " + (h.t + 6 + drop * .7) + "L" + (x + lean) + " " + (h.t - 40 + drop) + "L" + (x * .8 + 12) + " " + (h.t + 6 + drop * .7) + "Z", "C", 'stroke="C" stroke-width="5" stroke-linejoin="round"')).join("")
  }),
  undercut: (h) => ({
    back: shape("M10 " + (h.t + 6) + "H" + (h.w - 10) + "Q" + (h.w + 18) + " " + (h.t + 6) + " " + (h.w + 17) + " 0L" + (h.w + 20) + " 76L" + (h.w + 4) + " 68L" + (h.w - 6) + " 82L" + (h.w - 26) + " 66Z", "C", 'stroke="C" stroke-width="4" stroke-linejoin="round"'),
    on: shape(cap(skull(h), -8, "H" + (h.w - 6) + "V-30H" + (-h.w + 7) + "V-8"), "C", 'opacity=".45"') + shape("M-26 " + (h.t - 5) + "H" + (h.w - 26) + "Q" + (h.w + 4) + " " + (h.t - 5) + " " + (h.w + 4) + " " + (h.t + 26) + "V30Q" + (h.w - 10) + " 12 " + (h.w - 10) + " -14Q24 -20 -26 " + (h.t - 5) + "Z", "C"),
    top: shape("M-34 " + (h.t + 2) + "Q-20 " + (h.t - 20) + " 20 " + (h.t - 17) + "Q" + (h.w + 8) + " " + (h.t - 14) + " " + (h.w + 6) + " " + (h.t + 34) + "Q20 " + (h.t + 2) + " -34 " + (h.t + 2) + "Z", "C")
  }),
  mullet: (h) => ({ back: shape("M" + (-h.w - 4) + " -10L" + (-h.w - 11) + " 82Q-46 70 -36 84Q0 74 36 84Q46 70 " + (h.w + 11) + " 82L" + (h.w + 4) + " -10Z", "C"), on: shape(cap(h, 4, "H" + (h.w - 8) + scallops(h.w - 8, -h.w + 8, -34, 4) + "V4"), "C") })
};
// More fronts. A front is what sits on the skull and above it; the back is chosen on its own.
Object.assign(hairStyles, {
  bowl: (h) => ({ on: shape(cap(h, -2, "H" + (h.w - 5) + "V-24H" + (-h.w + 5) + "V-2"), "C") + line("M-30 -26V" + (h.t + 6) + "M0 -26V" + (h.t + 2) + "M30 -26V" + (h.t + 6), "D", 2.5) }),
  blunt: (h) => ({ on: shape(cap(h, 10, "H" + (h.w - 5) + "V-22H" + (-h.w + 5) + "V10"), "C") }),
  sidebang: (h) => ({ on: shape(cap(h, 4, "H" + (h.w - 7) + "V-38L" + (-h.w + 10) + " -14V4"), "C") + line("M" + (h.w - 16) + " " + (h.t + 4) + "L-20 -20", "D", 2.5) }),
  fringe: (h) => ({ on: shape(cap(h, -6, "H" + (h.w - 6) + "V-30L36 -24L26 -32L14 -23L2 -33L-10 -24L-22 -33L-34 -24L" + (-h.w + 6) + " -30V-6"), "C", 'stroke="C" stroke-width="2" stroke-linejoin="round"') }),
  hime: (h) => ({ on: shape(cap(h, 10, "H" + (h.w - 5) + "V-24H" + (-h.w + 5) + "V10"), "C") + both((s) => box(s > 0 ? h.w - 16 : -h.w - 2, -24, 18, 70, 3, "C")) }),
  slickback: (h) => ({ on: shape(cap(h, -20, "Q" + (h.w - 6) + " -46 0 -48Q" + (-h.w + 6) + " -46 " + (-h.w - 2) + " -20"), "C") + line("M-24 " + (h.t + 2) + "Q-26 -40 -36 -34M0 " + (h.t - 2) + "V-44M24 " + (h.t + 2) + "Q26 -40 36 -34", "D", 2.5) }),
  pompadour: (h) => ({
    on: shape(cap(h, -16, "Q" + (h.w - 6) + " -40 0 -42Q" + (-h.w + 6) + " -40 " + (-h.w - 2) + " -16"), "C"),
    top: shape("M" + (-h.w + 2) + " " + (h.t + 18) + "Q" + (-h.w + 4) + " " + (h.t - 30) + " 4 " + (h.t - 30) + "Q" + (h.w + 6) + " " + (h.t - 30) + " " + (h.w - 2) + " " + (h.t + 18) + "Z", "C") + line("M-20 " + (h.t - 16) + "Q2 " + (h.t - 26) + " 26 " + (h.t - 14), "D", 3)
  }),
  messy: (h) => ({
    on: shape(cap(h, 0, "L" + (h.w - 4) + " -22L" + (h.w - 14) + " -30L44 -22L34 -38L22 -24L12 -40L0 -26L-12 -40L-22 -24L-34 -38L-44 -22L" + (-h.w + 14) + " -30L" + (-h.w + 4) + " -22L" + (-h.w - 2) + " 0"), "C", 'stroke="C" stroke-width="3" stroke-linejoin="round"'),
    top: shape("M" + (-h.w) + " " + (h.t + 20) + "L" + (-h.w - 8) + " " + (h.t - 4) + "L-36 " + (h.t - 6) + "L-30 " + (h.t - 22) + "L-12 " + (h.t - 10) + "L0 " + (h.t - 26) + "L12 " + (h.t - 10) + "L30 " + (h.t - 22) + "L36 " + (h.t - 6) + "L" + (h.w + 8) + " " + (h.t - 4) + "L" + h.w + " " + (h.t + 20) + "Z", "C", 'stroke="C" stroke-width="4" stroke-linejoin="round"')
  }),
  shaved: (h) => ({ on: shape(cap(skull(h), -24, "H" + (h.w - 5) + "V-40H" + (-h.w + 5) + "V-24"), "C", 'opacity=".32"') })
});
// Short cuts. The sides are shaved down to a shadow and only the top carries the shape.
const faded = (h, low = -8, strong = .36) => shape(cap(skull(h), low, "H" + (h.w - 6) + "V-34H" + (-h.w + 6) + "V" + low), "C", 'opacity="' + strong + '"');
// The top on its own, from temple to temple. "rise" is how far it stands above the head, "edge" its hairline from right to left.
const crown = (h, rise, edge, inset = 4) => {
  const w = h.w - inset, t = h.t - rise, r = Math.min(h.r, 30);
  return "M" + -w + " " + (h.t + 27) + "V" + (t + r) + "Q" + -w + " " + t + " " + (-w + r) + " " + t + "H" + (w - r) + "Q" + w + " " + t + " " + w + " " + (t + r) + "V" + (h.t + 27) + edge + "Z";
};
const strands = (list) => line(list.map(([x, y, dx, dy]) => "M" + x + " " + y + "l" + dx + " " + dy).join(""), "D", 3);
const soften = (wide) => 'stroke="C" stroke-width="' + wide + '" stroke-linejoin="round"';
const shortCuts = {
  fade: (h) => ({ on: faded(h) + shape(crown(h, 4, "Q0 -39 " + (-h.w + 4) + " " + (h.t + 27)), "C") }),
  caesar: (h) => ({ on: faded(h, -4, .55) + shape(crown(h, 3, "V-29H" + (-h.w + 4) + "V" + (h.t + 27)), "C") + strands([[-36, -29, 0, -9], [-18, -29, 0, -12], [0, -29, 0, -9], [18, -29, 0, -12], [36, -29, 0, -9]]) }),
  edgar: (h) => ({ on: faded(h, -14, .28) + shape(crown(h, 7, "V-23H" + (-h.w + 2) + "V" + (h.t + 27), 2), "C") }),
  textured: (h) => ({
    on: faded(h) + shape(crown(h, 4, "L" + (h.w - 6) + " -30L40 -24L33 -33L22 -21L12 -32L1 -20L-10 -32L-21 -22L-31 -33L-40 -25L" + (-h.w + 6) + " -31"), "C", soften(3)),
    top: shape("M" + (-h.w + 6) + " " + (h.t + 12) + "L" + (-h.w + 8) + " " + (h.t - 8) + "L-34 " + (h.t - 7) + "L-24 " + (h.t - 17) + "L-8 " + (h.t - 9) + "L6 " + (h.t - 19) + "L18 " + (h.t - 9) + "L34 " + (h.t - 15) + "L" + (h.w - 8) + " " + (h.t - 5) + "L" + (h.w - 6) + " " + (h.t + 12) + "Z", "C", soften(4)) + strands([[-26, h.t - 2, 7, 12], [-2, h.t - 4, 6, 13], [22, h.t - 1, 6, 11]])
  }),
  brushUp: (h) => ({
    on: faded(h, -10) + shape(crown(h, 2, "Q" + (h.w - 14) + " -36 0 -37Q" + (-h.w + 14) + " -36 " + (-h.w + 4) + " " + (h.t + 27)), "C"),
    top: shape("M" + (-h.w + 4) + " " + (h.t + 22) + "Q" + (-h.w - 4) + " " + (h.t - 8) + " -38 " + (h.t - 16) + "Q-30 " + (h.t - 25) + " -18 " + (h.t - 19) + "Q-6 " + (h.t - 32) + " 6 " + (h.t - 21) + "Q20 " + (h.t - 32) + " 30 " + (h.t - 18) + "Q" + (h.w + 6) + " " + (h.t - 14) + " " + (h.w - 4) + " " + (h.t + 22) + "Z", "C") + strands([[-30, h.t + 14, -4, -20], [-10, h.t + 13, -1, -24], [10, h.t + 13, 2, -24], [30, h.t + 14, 5, -20]])
  }),
  sideSwept: (h) => ({
    on: faded(h, -8, .5) + shape(crown(h, 3, "Q" + (h.w - 6) + " -28 " + (h.w - 14) + " -27Q8 -29 -26 " + (h.t + 16) + "Q" + (-h.w + 12) + " -40 " + (-h.w + 4) + " " + (h.t + 27)), "C"),
    top: shape("M-32 " + (h.t + 12) + "Q-34 " + (h.t - 14) + " -4 " + (h.t - 19) + "Q" + (h.w - 6) + " " + (h.t - 22) + " " + (h.w + 1) + " " + (h.t + 6) + "Q" + (h.w + 3) + " " + (h.t + 20) + " " + (h.w - 3) + " " + (h.t + 30) + "Q10 " + (h.t + 2) + " -32 " + (h.t + 12) + "Z", "C") + line("M-27 " + (h.t + 14) + "Q-22 " + (h.t - 4) + " 8 " + (h.t - 5) + "M-14 " + (h.t + 13) + "Q4 " + (h.t + 4) + " 32 " + (h.t + 10), "D", 3)
  }),
  twoBlock: (h) => ({
    on: faded(h, 2, .5) + shape(crown(h, 6, "Q" + (h.w - 2) + " -24 " + (h.w - 12) + " -17Q42 -22 33 -32Q26 -18 8 -14Q14 -24 6 -36Q-6 -18 -26 -14Q-20 -22 -25 -33Q-34 -20 " + (-h.w + 10) + " -16Q" + (-h.w + 1) + " -26 " + (-h.w + 1) + " " + (h.t + 27), 1), "C") + line("M4 " + (h.t + 3) + "Q-14 " + (h.t + 8) + " -26 -34M10 " + (h.t + 3) + "Q26 " + (h.t + 8) + " 33 -34", "D", 3)
  }),
  wavyFringe: (h) => ({
    on: faded(h, -2, .55) + shape(crown(h, 5, "Q" + (h.w + 2) + " -28 " + (h.w - 10) + " -21" + "q-9 5 -15 -5q-6 12 -19 6q-8 10 -20 2q-10 8 -19 -1q-9 7 -17 -2q-8 5 " + (-h.w + 38) + " -4Q" + (-h.w - 2) + " -30 " + (-h.w + 2) + " " + (h.t + 27), 2), "C") + line("M-32 " + (h.t + 8) + "q8 8 2 17M-6 " + (h.t + 4) + "q9 9 2 19M22 " + (h.t + 6) + "q9 8 3 18", "D", 3)
  }),
  curlTop: (h) => ({
    on: faded(h, -10) + shape(crown(h, 0, "V-34" + ("a" + (h.w - 6) / 5 + " 9 0 0 1 " + -2 * (h.w - 6) / 5 + " 0").repeat(5) + "V" + (h.t + 27), 6), "C"),
    top: [[-46, 6, 15], [-28, -8, 16], [-8, -13, 16], [13, -12, 16], [32, -6, 16], [47, 7, 14]].map(([x, y, r]) => round(x * h.w / 62, h.t + y, r, "C")).join("") + [[-34, -6], [-10, -12], [14, -11], [36, -2]].map(([x, y]) => line("M" + x + " " + (h.t + y) + "a7 7 0 1 1 8 7", "D", 3)).join("")
  }),
  twists: (h) => ({
    on: faded(h, -10) + shape(crown(h, 0, "V-37H" + (-h.w + 6) + "V" + (h.t + 27), 6), "C"),
    top: [-50, -38, -25, -13, 0, 13, 25, 38, 50].map((x, n) => { const at = x * h.w / 62, y = h.t - 16 + Math.abs(x) * .22 + n % 2 * 5, turn = 'transform="rotate(' + x * .3 + " " + at + " " + h.t + ')"'; return box(at - 6.5, y, 13, 32, 6.5, "C", turn) + line("M" + (at - 3) + " " + (y + 9) + "l6 -3M" + (at - 3) + " " + (y + 17) + "l6 -3", "D", 2.2, turn); }).join("")
  }),
  flatTop: (h) => ({
    on: faded(h, -10) + shape(crown(h, 0, "V-38H" + (-h.w + 5) + "V" + (h.t + 27), 5), "C"),
    top: shape("M" + (-h.w + 6) + " " + (h.t + 24) + "L" + (-h.w + 1) + " " + (h.t - 24) + "H" + (h.w - 1) + "L" + (h.w - 6) + " " + (h.t + 24) + "Z", "C", soften(6))
  }),
  fauxHawk: (h) => ({
    on: faded(h, -10, .46) + shape("M-30 -36L-34 " + (h.t + 3) + "H34L30 -36Q0 -44 -30 -36Z", "C"),
    top: shape("M-34 " + (h.t + 8) + "L-33 " + (h.t - 8) + "L-22 " + (h.t - 12) + "L-17 " + (h.t - 24) + "L-6 " + (h.t - 19) + "L1 " + (h.t - 33) + "L9 " + (h.t - 19) + "L19 " + (h.t - 23) + "L23 " + (h.t - 11) + "L33 " + (h.t - 7) + "L34 " + (h.t + 8) + "Z", "C", soften(5)) + strands([[-12, h.t + 12, 3, -22], [10, h.t + 12, -2, -22]])
  }),
  waves360: (h) => ({ on: shape(cap(skull(h), -20, "Q" + (h.w - 6) + " -38 " + (h.w - 14) + " -38H" + (-h.w + 14) + "Q" + (-h.w + 6) + " -38 " + (-h.w) + " -20"), "C", 'opacity=".78"') + [0, 8].map((down) => line("M" + (-h.w + 15) + " " + (h.t + 10 + down) + ("q" + (h.w - 15) / 6 + " -7 " + (h.w - 15) / 3 + " 0").repeat(6), "D", 2.6)).join("") }),
  topKnot: (h) => ({
    on: faded(h, -6, .4) + shape(crown(h, 2, "Q" + (h.w - 16) + " -42 0 -43Q" + (-h.w + 16) + " -42 " + (-h.w + 4) + " " + (h.t + 27)), "C") + line("M-30 -41Q-20 " + (h.t + 8) + " -6 " + (h.t + 1) + "M30 -41Q20 " + (h.t + 8) + " 6 " + (h.t + 1), "D", 3),
    top: round(0, h.t - 15, 17, "C") + line("M-7 " + (h.t - 18) + "a9 9 0 0 1 14 0", "D", 3.5), ties: box(-10, h.t - 5, 20, 7, 3.5, "A")
  }),
  flow: (h) => ({
    back: shape("M" + (-h.w - 3) + " -34Q" + (-h.w - 13) + " 0 " + (-h.w - 8) + " 20Q" + (-h.w - 11) + " 31 " + (-h.w - 18) + " 36Q" + (-h.w - 4) + " 44 " + (-h.w + 14) + " 36H" + (h.w - 14) + "Q" + (h.w + 4) + " 44 " + (h.w + 18) + " 36Q" + (h.w + 11) + " 31 " + (h.w + 8) + " 20Q" + (h.w + 13) + " 0 " + (h.w + 3) + " -34Z", "C"),
    on: shape(cap(h, -8, "Q" + (h.w - 6) + " -34 " + (h.w - 22) + " -40Q0 -47 " + (-h.w + 22) + " -40Q" + (-h.w + 6) + " -34 " + (-h.w - 2) + " -8"), "C"),
    top: shape("M" + (-h.w - 2) + " " + (h.t + 26) + "Q" + (-h.w - 6) + " " + (h.t - 14) + " -22 " + (h.t - 17) + "Q-4 " + (h.t - 28) + " 16 " + (h.t - 19) + "Q" + (h.w + 8) + " " + (h.t - 18) + " " + (h.w + 2) + " " + (h.t + 26) + "Z", "C") + line("M-24 -42Q-26 " + (h.t + 6) + " -34 " + (h.t - 5) + "M-6 -45Q-8 " + (h.t + 4) + " -10 " + (h.t - 12) + "M14 -45Q16 " + (h.t + 4) + " 20 " + (h.t - 9) + "M31 -40Q36 " + (h.t + 8) + " 42 " + (h.t - 1), "D", 3)
  })
};
Object.assign(hairStyles, shortCuts);
// Backs, from none to past the hips. "same" keeps whatever back the front style came with.
const hairBacks = {
  same: null, none: () => ({}),
  nape: (h) => ({ back: longBack(h, 22, 44) }), shoulder: (h) => ({ back: longBack(h, 56, 42) }), mid: (h) => ({ back: longBack(h, 92) }),
  long: (h) => ({ back: longBack(h, 128) }), hip: (h) => ({ back: longBack(h, 170, 38) }),
  flipped: (h) => ({ back: longBack(h, 46, 42) + both((s) => shape("M" + s * (h.w + 13) + " 30Q" + s * (h.w + 30) + " 48 " + s * (h.w + 26) + " 62Q" + s * (h.w + 8) + " 60 " + s * (h.w - 2) + " 46Z", "C")) }),
  wavy: (h) => ({ back: longBack(h, 110) + both((s) => [-14, 18, 50, 82, 112].map((y) => round(s * (h.w + 6), y, 20, "C")).join("")) }),
  curly: (h) => ({ back: both((s) => [[10, -30, 26], [16, 0, 28], [12, 32, 27], [6, 62, 25], [-6, 88, 22]].map(([dx, y, r]) => round(s * (h.w + dx), y, r, "C")).join("")) + oval(0, h.t + 30, h.w + 20, 50, "C") }),
  cloud: (h) => ({ back: oval(0, h.t + 46, h.w + 44, 92, "C") + both((s) => [[30, -40], [40, 0], [34, 40], [18, 74]].map(([dx, y]) => round(s * (h.w + dx), y, 24, "C")).join("")) }),
  ponytail: (h) => hairStyles.ponytail(h), sidepony: (h) => ({ back: shape("M" + (h.w - 4) + " -6Q" + (h.w + 34) + " 4 " + (h.w + 26) + " 60Q" + (h.w + 20) + " 98 " + (h.w + 34) + " 118Q" + (h.w - 2) + " 104 " + (h.w + 2) + " 60Q" + (h.w + 4) + " 26 " + (h.w - 10) + " 8Z", "C"), ties: round(h.w + 8, 0, 8, "A") }),
  pigtails: (h) => hairStyles.pigtails(h), twintails: (h) => ({ back: both((s) => shape("M" + s * (h.w + 4) + " " + (h.t + 30) + "Q" + s * (h.w + 44) + " " + (h.t + 40) + " " + s * (h.w + 30) + " 70Q" + s * (h.w + 24) + " 110 " + s * (h.w + 36) + " 136Q" + s * (h.w + 6) + " 120 " + s * (h.w + 8) + " 70Q" + s * (h.w + 10) + " 20 " + s * (h.w - 4) + " " + (h.t + 34) + "Z", "C")), ties: both((s) => round(s * (h.w + 6), h.t + 30, 8, "A")) }),
  braids: (h) => hairStyles.braids(h), braid: (h) => ({ back: [0, 22, 44, 66, 88].map((y, n) => oval(h.w + 4 + (n % 2) * 3, y - 10, 13, 15, n % 2 ? "D" : "C")).join(""), ties: round(h.w + 6, 90, 7, "A") }),
  lowbun: (h) => ({ back: both((s) => round(s * (h.w - 2), 34, 20, "C")) }), afro: (h) => hairStyles.afro(h), locs: (h) => hairStyles.locs(h),
  wolf: (h) => hairStyles.wolf(h), mullet: (h) => hairStyles.mullet(h), shag: (h) => hairStyles.shag(h), wedge: (h) => hairStyles.wedge(h), scene: (h) => hairStyles.scene(h)
};
const hairShines = {
  none: () => "", shine: (h) => line("M" + (-h.w + 18) + " " + (h.t + 8) + "Q-12 " + (h.t - 4) + " 8 " + (h.t - 2), "#ffffff", 5, 'opacity=".45"'),
  ring: (h) => line("M" + (-h.w + 14) + " " + (h.t + 14) + "Q0 " + (h.t - 6) + " " + (h.w - 14) + " " + (h.t + 14), "#ffffff", 5, 'opacity=".38" stroke-dasharray="10 7"')
};

// A second hair color in hard-edged blocks, so it stays as flat as everything else.
// Each one lists where the second color runs, across (x) or down (y), and which layers it touches.
const hairMixes = {
  none: null,
  roots: (h) => ({ axis: "r", top: h.t - 16, bands: [[0, 31]] }), tips: (h, hair) => ({ axis: "y", bands: hair.back ? [[30, 140]] : [[-140, h.t - 12]] }),
  fringe: (h) => ({ axis: "x", bands: [[-h.w + 13, h.w - 13]], only: "on" }), streaks: (h) => ({ axis: "x", bands: [[-h.w - 12, -h.w + 3], [-32, -21], [17, 28], [h.w - 3, h.w + 12]] }),
  split: () => ({ axis: "x", bands: [[0, 140]] }), under: () => ({ axis: "y", bands: [[-140, 140]], only: "back" }),
  stripes: () => ({ axis: "y", bands: [[-4, 10], [24, 38], [52, 66], [80, 94]], only: "back" }), lock: () => ({ axis: "x", bands: [[14, 40]] })
};
function hairFill(id, mix, first, second) {
  const crown = mix.axis === "r", at = (value) => (crown ? value / 140 : (value + 140) / 280).toFixed(4), stop = (value, color) => '<stop offset="' + at(value) + '" stop-color="' + color + '"/>';
  const kind = crown ? "radialGradient" : "linearGradient";
  return "<" + kind + ' id="' + id + '" gradientUnits="userSpaceOnUse" ' + (crown ? 'cx="0" cy="0" r="140" gradientTransform="translate(0 ' + mix.top + ') scale(1.9 .95)"' : mix.axis === "x" ? 'x1="-140" x2="140" y1="0" y2="0"' : 'x1="0" x2="0" y1="-140" y2="140"') + ">" +
    mix.bands.map(([from, to]) => stop(from, first) + stop(from, second) + stop(to, second) + stop(to, first)).join("") + "</" + kind + ">";
}

const hats = {
  none: () => "",
  beanie: (h, c, d) => shape("M" + (-h.w - 5) + " -36V" + (h.t + 22) + "Q" + (-h.w - 5) + " " + (h.t - 25) + " 0 " + (h.t - 25) + "Q" + (h.w + 5) + " " + (h.t - 25) + " " + (h.w + 5) + " " + (h.t + 22) + "V-36Z", c) + box(-h.w - 9, -49, h.w * 2 + 18, 20, 10, d) + round(0, h.t - 29, 12, d),
  cap: (h, c, d) => shape("M" + (-h.w - 4) + " -34V" + (h.t + 24) + "Q" + (-h.w - 4) + " " + (h.t - 17) + " 0 " + (h.t - 17) + "Q" + (h.w + 4) + " " + (h.t - 17) + " " + (h.w + 4) + " " + (h.t + 24) + "V-34Z", c) + box(-12, -43, h.w + 46, 13, 6.5, d) + round(0, h.t - 17, 5, d),
  bucket: (h, c, d) => shape("M" + (-h.w + 1) + " -42L" + (-h.w + 10) + " " + (h.t - 13) + "Q0 " + (h.t - 23) + " " + (h.w - 10) + " " + (h.t - 13) + "L" + (h.w - 1) + " -42Z", c, 'stroke="' + c + '" stroke-width="10" stroke-linejoin="round"') + shape("M" + (-h.w - 1) + " -46H" + (h.w + 1) + "L" + (h.w + 21) + " -27H" + (-h.w - 21) + "Z", d, 'stroke="' + d + '" stroke-width="7" stroke-linejoin="round"'),
  beret: (h, c, d) => oval(8, h.t - 1, h.w + 13, 25, c, 'transform="rotate(-7 8 ' + h.t + ')"') + box(-h.w + 2, h.t + 7, h.w * 2 - 4, 10, 5, d) + line("M8 " + (h.t - 25) + "l4 -9", d, 6),
  santa: (h, c) => shape("M" + (-h.w - 2) + " " + (h.t + 14) + "Q-20 " + (h.t - 48) + " 48 " + (h.t - 32) + "Q" + (h.w + 30) + " " + (h.t - 24) + " " + (h.w + 20) + " -8L" + (h.w + 2) + " " + (h.t + 14) + "Z", c) + box(-h.w - 9, h.t + 3, h.w * 2 + 18, 21, 10.5, "#fff8f0") + round(h.w + 20, -4, 13, "#fff8f0"),
  party: (h, c, d) => shape("M-27 " + (h.t + 3) + "L0 " + (h.t - 60) + "L27 " + (h.t + 3) + "Z", c, 'stroke="' + c + '" stroke-width="5" stroke-linejoin="round"') + line("M-16 " + (h.t - 17) + "L15 " + (h.t - 25) + "M-22 " + (h.t - 2) + "L23 " + (h.t - 11), d, 5) + round(0, h.t - 61, 9, "#fff8f0"),
  crown: (h, c, d) => shape("M-36 " + (h.t + 3) + "V" + (h.t - 28) + "L-18 " + (h.t - 13) + "L0 " + (h.t - 36) + "L18 " + (h.t - 13) + "L36 " + (h.t - 28) + "V" + (h.t + 3) + "Z", c, 'stroke="' + c + '" stroke-width="6" stroke-linejoin="round"') + both((s) => round(s * 20, h.t - 3, 4, d)) + round(0, h.t - 4, 5, d),
  band: (h, c, d) => box(-h.w - 3, -51, h.w * 2 + 6, 15, 4, c) + line("M" + (-h.w + 4) + " -43H" + (h.w - 4), d, 2.5),
  circlet: (h, c, d) => box(-h.w - 3, -45, h.w * 2 + 6, 9, 4.5, c) + shape("M-13 -49H13L7 -27H-7Z", c, 'stroke="' + c + '" stroke-width="4" stroke-linejoin="round"') + round(0, -39, 5, d),
  scarf: (h, c, d) => shape(cap(h, -16, "Q" + (h.w - 14) + " -39 0 -39Q" + (-h.w + 14) + " -39 " + (-h.w - 2) + " -16"), c) + shape("M" + (-h.w + 6) + " " + (h.t + 6) + "Q0 " + (h.t - 24) + " " + (h.w - 6) + " " + (h.t + 6) + "Q0 " + (h.t - 7) + " " + (-h.w + 6) + " " + (h.t + 6) + "Z", d) + shape("M" + (h.w - 1) + " -22L" + (h.w + 19) + " -34L" + (h.w + 17) + " -8Z", c, 'stroke="' + c + '" stroke-width="5" stroke-linejoin="round"'),
  phones: (h, c, d) => line("M" + (-h.w - 5) + " 4V" + (h.t + 30) + "Q" + (-h.w - 5) + " " + (h.t - 13) + " 0 " + (h.t - 13) + "Q" + (h.w + 5) + " " + (h.t - 13) + " " + (h.w + 5) + " " + (h.t + 30) + "V4", c, 9) + both((s) => box(s * (h.w + 7) - 10, -13, 20, 38, 10, d)),
  bunny: (h, c, d) => both((s) => oval(s * 26, h.t - 27, 13, 35, c, 'transform="rotate(' + s * 9 + ' ' + s * 26 + ' ' + h.t + ')"') + oval(s * 26, h.t - 25, 6, 23, d, 'transform="rotate(' + s * 9 + ' ' + s * 26 + ' ' + h.t + ')"')),
  cat: (h, c, d) => both((s) => shape("M" + s * 17 + " " + (h.t + 3) + "L" + s * 46 + " " + (h.t - 31) + "L" + s * (h.w - 1) + " " + (h.t + 15) + "Z", c, 'stroke="' + c + '" stroke-width="8" stroke-linejoin="round"') + shape("M" + s * 32 + " " + (h.t - 1) + "L" + s * 45 + " " + (h.t - 17) + "L" + s * 52 + " " + (h.t + 5) + "Z", d, 'stroke="' + d + '" stroke-width="3" stroke-linejoin="round"')),
  horns: (h, c, d) => both((s) => shape("M" + s * 20 + " " + (h.t + 3) + "Q" + s * 24 + " " + (h.t - 18) + " " + s * 46 + " " + (h.t - 33) + "Q" + s * 52 + " " + (h.t - 8) + " " + s * 42 + " " + (h.t + 6) + "Z", c, 'stroke="' + c + '" stroke-width="5" stroke-linejoin="round"') + line("M" + s * 28 + " " + (h.t - 8) + "l" + s * 15 + " 5", d, 3)),
  bandana: (h, c, d) => shape("M" + (-h.w - 3) + " -34V" + (h.t + 24) + "Q" + (-h.w - 3) + " " + (h.t - 9) + " 0 " + (h.t - 9) + "Q" + (h.w + 3) + " " + (h.t - 9) + " " + (h.w + 3) + " " + (h.t + 24) + "V-34Q0 -46 " + (-h.w - 3) + " -34Z", c) + [-44, -22, 0, 22, 44].map((x, n) => round(x, h.t + (n % 2 ? 4 : 13), 3, d)).join("") + shape("M" + (h.w - 2) + " -38L" + (h.w + 20) + " -48L" + (h.w + 15) + " -31L" + (h.w + 19) + " -16Z", c, 'stroke="' + c + '" stroke-width="5" stroke-linejoin="round"'),
  halo: (h, c) => oval(0, h.t - 27, 36, 9, "none", 'stroke="' + c + '" stroke-width="7"'),
  bigbow: (h, c, d) => both((s) => shape("M0 " + (h.t - 12) + "Q" + s * 20 + " " + (h.t - 44) + " " + s * 46 + " " + (h.t - 36) + "Q" + s * 52 + " " + (h.t - 12) + " " + s * 44 + " " + (h.t + 6) + "Q" + s * 20 + " " + (h.t + 8) + " 0 " + (h.t - 12) + "Z", c, 'stroke="' + c + '" stroke-width="5" stroke-linejoin="round"') + line("M" + s * 14 + " " + (h.t - 14) + "l" + s * 18 + " -7", d, 3.5)) + box(-9, h.t - 23, 18, 22, 7, d),
  spiked: (h, c, d, m) => box(-h.w - 3, -50, h.w * 2 + 6, 14, 4, c) + [-48, -24, 0, 24, 48].map((x) => shape("M" + (x - 6) + " -49L" + x + " -64L" + (x + 6) + " -49Z", m, 'stroke="' + m + '" stroke-width="2" stroke-linejoin="round"')).join(""),
  flowers: (h, c, d) => line("M" + (-h.w + 1) + " " + (h.t + 24) + "Q0 " + (h.t - 6) + " " + (h.w - 1) + " " + (h.t + 24), "#3f9c86", 6) + [-50, -26, 0, 26, 50].map((x, n) => flower(x, h.t + 8 + Math.abs(x) * .22, n % 2 ? 10 : 13, n % 2 ? d : c, "#fbcb55")).join("")
};
// These sit on the skull, so tall hair tucks in underneath.
const coveringHats = new Set(["beanie", "cap", "bucket", "beret", "santa", "scarf"]);

const clips = {
  none: () => "",
  bow: (c, d) => '<g transform="rotate(-18)">' + shape("M0 0L-21 -13V13ZM0 0L21 -13V13Z", c, 'stroke="' + c + '" stroke-width="7" stroke-linejoin="round"') + box(-7, -8, 14, 16, 5, d) + "</g>",
  bars: (c) => '<g transform="rotate(-22)">' + box(-13, -13, 9, 27, 3, c) + box(4, -13, 9, 27, 3, c) + "</g>",
  flower: (c) => flower(0, 0, 13, c, "#fbcb55"), star: (c) => star(0, 0, 15, c), heart: (c) => heart(0, 2, 1.3, c),
  pins: (c, d) => line("M-13 -8L9 4M-9 -15L13 -3", c, 5) + round(9, 4, 4, d),
  snaps: (c, d) => '<g transform="rotate(-24)">' + [[-17, c], [-5, d], [7, "#fbcb55"]].map(([x, fill]) => box(x, -13, 9, 25, 4.5, fill)).join("") + "</g>",
  skullBow: (c) => '<g transform="rotate(-14)">' + shape("M0 0L-23 -14V14ZM0 0L23 -14V14Z", c, 'stroke="' + c + '" stroke-width="7" stroke-linejoin="round"') + '<g transform="scale(.62)">' + emblems.skull() + "</g></g>",
  bolt: (c) => '<g transform="scale(.95)">' + emblems.bolt(c) + "</g>", safety: (c, d, m) => '<g transform="rotate(-30) scale(1.25)">' + safetyPin(m) + "</g>"
};

const glassesStyles = {
  none: () => "",
  round: (h, c) => both((s) => round(s * 25, 0, 23, "none", 'stroke="' + c + '" stroke-width="5"')) + line("M" + (-h.w) + " -4H-48M48 -4H" + h.w, c, 5),
  square: (h, c) => both((s) => box(s * 25 - 22, -19, 44, 39, 9, "none", 'stroke="' + c + '" stroke-width="5.5"')) + line("M" + (-h.w) + " -7H-48M48 -7H" + h.w, c, 5.5),
  cateye: (h, c) => both((s) => line("M" + s * 3 + " -9Q" + s * 4 + " 21 " + s * 25 + " 21Q" + s * 45 + " 21 " + s * 53 + " -22Q" + s * 26 + " -23 " + s * 3 + " -9Z", c, 5.5)),
  half: (h, c) => both((s) => line("M" + s * 4 + " 4Q" + s * 4 + " 24 " + s * 25 + " 24Q" + s * 46 + " 24 " + s * 46 + " 4", c, 5)) + line("M" + (-h.w) + " 2H-46M-4 5Q0 0 4 5M46 2H" + h.w, c, 5),
  shades: (h, c, d) => both((s) => shape("M" + s * 3 + " -17H" + s * 49 + "V2Q" + s * 47 + " 22 " + s * 27 + " 22Q" + s * 5 + " 22 " + s * 3 + " 0Z", c)) + line("M" + (-h.w) + " -14H" + h.w, c, 6) + both((s) => line("M" + (s * 25 - 9) + " 2l9 -11", d, 4)),
  hearts: (h, c) => both((s) => heart(s * 25, 3, 1.95, c)) + line("M" + (-h.w) + " -9H-44M-7 -6H7M44 -9H" + h.w, c, 5),
  slim: (h, c) => both((s) => box(s * 25 - 22, 1, 44, 19, 6, "none", 'stroke="' + c + '" stroke-width="5"')) + line("M" + (-h.w) + " 4H-47M-3 7H3M47 4H" + h.w, c, 5),
  patch: (h, c, d) => line("M" + (-h.w) + " -26L" + (h.w - 2) + " 10", c, 5) + heart(-25, 5, 2.05, c) + line("M-32 -3l5 -4", d, 4),
  stars: (h, c) => both((s) => star(s * 25, 1, 25, c)) + line("M" + (-h.w) + " -6H-42M42 -6H" + h.w, c, 5),
  above: (h, c, d) => both((s) => box(s * 27 - 24, h.t - 7, 48, 32, 14, c) + line("M" + (s * 27 - 11) + " " + (h.t + 13) + "l9 -10", d, 4)) + line("M-6 " + (h.t + 7) + "H6", c, 6)
};

const earringStyles = {
  none: () => "", stud: (c, d, m) => round(0, 0, 4.5, m), pearl: () => round(0, 2, 6.5, "#fff8f0"), hoop: (c, d, m) => round(0, 9, 9, "none", 'stroke="' + m + '" stroke-width="4"'),
  beads: (c, d, m) => round(0, 13, 12, "none", 'stroke="' + m + '" stroke-width="2"') + Array.from({ length: 9 }, (_, n) => round((Math.cos(n * .698) * 12).toFixed(1), (13 + Math.sin(n * .698) * 12).toFixed(1), 3.2, "#fff8f0")).join(""),
  stack: (c, d, m) => round(0, 8, 8, "none", 'stroke="' + m + '" stroke-width="3.5"') + round(3, -8, 3, m) + round(4, -16, 3, m),
  cross: (c, d, m) => round(0, 0, 3, m) + line("M0 4V21M-5 10H5", m, 4), bolt: (c) => '<g transform="translate(0 12) scale(.62)">' + emblems.bolt(c) + "</g>",
  safety: (c, d, m) => '<g transform="translate(0 12) rotate(90)">' + safetyPin(m) + "</g>", spike: (c, d, m) => shape("M-5 -1H5L0 21Z", m, 'stroke="' + m + '" stroke-width="3" stroke-linejoin="round"'),
  plug: (c, d, m) => round(0, -2, 8.5, m) + round(0, -2, 5.5, "#1a1620"),
  drop: (c, d) => round(0, 0, 3.5, d) + shape("M0 3L7 17A7.4 7.4 0 0 1 -7 17Z", c), star: (c) => star(0, 7, 8, c), heart: (c) => heart(0, 8, .7, c)
};

const safetyPin = (m) => line("M-11 4H10A4 4 0 0 0 10 -4H-7", m, 3) + round(-11, 0, 4.5, "none", 'stroke="' + m + '" stroke-width="3"');
// Piercings. "y" is the bottom of the nose.
const noseBottom = { oval: 23, dot: 20, long: 27, wide: 23, point: 22, hook: 19, big: 26, button: 20, triangle: 22, curve: 21, nostrils: 20, button2: 22, bridge: 20, pig: 23, none: 15 };
const noseRings = {
  none: () => "", septum: (y, m) => line("M-4 " + (y - 1) + "C-9 " + (y + 9) + " 9 " + (y + 9) + " 4 " + (y - 1), m, 2.8) + round(-4, y - 1, 2.4, m) + round(4, y - 1, 2.4, m),
  ring: (y, m) => round(7, y - 3, 4.5, "none", 'stroke="' + m + '" stroke-width="2.8"'), stud: (y, m) => round(7, y - 5, 2.8, m),
  both: (y, m) => both((s) => round(s * 7, y - 5, 2.8, m)), chain: (y, m, h) => round(7, y - 4, 3, m) + line("M7 " + (y - 4) + "Q" + (h.w - 26) + " " + (y + 17) + " " + (h.w + 2) + " 12", m, 2.4, 'stroke-dasharray="1 4"')
};
const lipRings = {
  none: () => "", snakebites: (m) => both((s) => round(s * 11, 48, 3, m)), hoops: (m) => both((s) => line("M" + s * 10 + " 42C" + s * 15 + " 43 " + s * 14 + " 52 " + s * 8 + " 49", m, 2.8)),
  side: (m) => line("M10 42C16 43 15 53 8 50", m, 3), labret: (m) => round(0, 50, 3.2, m), medusa: (m) => round(0, 31, 2.8, m), corners: (m) => both((s) => round(s * 19, 37, 2.8, m))
};
// "y" is the middle of the brow.
const browRings = {
  none: () => "", bar: (y, m) => line("M35 " + (y - 6) + "L40 " + (y + 7), m, 2.6) + round(35, y - 7, 3, m) + round(40, y + 8, 3, m),
  ring: (y, m) => round(38, y + 1, 5.5, "none", 'stroke="' + m + '" stroke-width="2.8"'), slit: (y, m, skin) => line("M31 " + (y + 7) + "L35 " + (y - 8), skin, 4), double: (y, m, skin) => line("M29 " + (y + 7) + "L33 " + (y - 8) + "M37 " + (y + 7) + "L41 " + (y - 8), skin, 3.5)
};

// Small drawings for shirts, pins and patches, about 30 wide around 0,0.
const emblems = {
  skull: (c = "#fff8f0") => shape("M-14 -3A14 13 0 0 1 14 -3Q14 5 8 7V13H-8V7Q-14 5 -14 -3Z", c) + both((s) => round(s * 5.5, -1, 4, "#1a1620")) + line("M-3 9V13M3 9V13", "#1a1620", 1.8),
  bolt: (c) => shape("M4 -17L-11 3H-1L-4 17L11 -4H1Z", c, 'stroke="' + c + '" stroke-width="3" stroke-linejoin="round"'), heart: (c) => heart(0, 3, 1.35, c),
  broken: (c) => heart(0, 3, 1.35, c) + line("M1 -6L-4 1L4 5L0 13", "#1a1620", 3), star: (c) => star(0, 1, 15, c),
  flame: (c) => shape("M0 16Q-14 14 -12 1Q-10 -6 -5 -9Q-5 -3 -1 -2Q-3 -12 5 -17Q4 -8 10 -3Q15 12 0 16Z", c) + shape("M0 13Q-6 11 -4 5Q0 7 1 1Q7 8 0 13Z", "#fbcb55"),
  crosses: (c) => both((s) => line("M" + (s * 9 - 5) + " -5l10 10m0 -10l-10 10", c, 4.5)),
  bee: () => both((s) => oval(s * 10, -4, 9, 5.5, "#fff8f0", 'transform="rotate(' + s * -24 + ' ' + s * 10 + ' -4)"') + oval(s * 9, -5, 5, 2.4, "#d8443c", 'transform="rotate(' + s * -24 + ' ' + s * 9 + ' -5)"')) + oval(0, 3, 6.5, 11, "#fbcb55") + line("M-5 1H5M-5.5 6H5.5", "#1a1620", 3) + round(0, -9, 4.5, "#1a1620") + line("M-2 -13l-3 -4M2 -13l3 -4", "#1a1620", 1.8),
  smiley: (c) => round(0, 0, 14, c) + both((s) => line("M" + (s * 5 - 2.5) + " -6l5 5m0 -5l-5 5", "#1a1620", 2.4)) + line("M-7 5Q0 12 7 5", "#1a1620", 2.6),
  ghost: () => shape("M-11 13V-4A11 11 0 0 1 11 -4V13L6 9L0 13L-6 9Z", "#fff8f0", 'stroke="#fff8f0" stroke-width="3" stroke-linejoin="round"') + both((s) => oval(s * 4.5, -3, 2.4, 3.6, "#1a1620")),
  bat: (c) => shape("M0 -3L-4 -9L-5 -4Q-14 -10 -22 -5Q-15 -3 -15 5Q-9 1 -5 6L0 11L5 6Q9 1 15 5Q15 -3 22 -5Q14 -10 5 -4L4 -9Z", c, 'stroke="' + c + '" stroke-width="2" stroke-linejoin="round"'),
  cherry: () => line("M-6 5Q-4 -8 6 -13Q5 -2 8 5", "#3f9c86", 3) + round(-7, 8, 6.5, "#c9263a") + round(8, 8, 6.5, "#c9263a")
};
const chainLine = (d, m, gap) => line(d, m, gap ? 4.5 : 3, gap ? 'stroke-dasharray="' + gap + '"' : "");
const necklaces = {
  none: () => "", chain: (m) => chainLine("M-28 64Q0 98 28 64", m, "5 8"), balls: (m) => chainLine("M-28 64Q0 104 28 64", m, "0 6"),
  cross: (m) => chainLine("M-28 64Q0 98 28 64", m, "0 5") + line("M0 82V104M-7 89H7", m, 4.5),
  layers: (m) => chainLine("M-28 61Q0 84 28 61", m, "5 8") + chainLine("M-28 66Q0 104 28 66", m) + star(0, 90, 7.5, "#7fb7a4") + round(0, 90, 2.4, "#1a1620"),
  choker: () => box(-30, 60, 60, 7, 2, "#1a1620"), studs: (m) => box(-30, 59, 60, 9, 2, "#1a1620") + [-21, -10.5, 0, 10.5, 21].map((x) => shape("M" + (x - 4) + " 66L" + x + " 74L" + (x + 4) + " 66Z", m, 'stroke="' + m + '" stroke-width="2" stroke-linejoin="round"')).join(""),
  heart: (m) => box(-30, 60, 60, 7, 2, "#1a1620") + heart(0, 71, .85, m) + heart(0, 71, .4, "#1a1620"), lock: (m) => chainLine("M-28 63Q0 92 28 63", m, "5 8") + line("M-5 84V80A5 5 0 0 1 5 80V84", m, 3.5) + box(-9, 83, 18, 15, 4, m) + round(0, 90, 2.4, "#1a1620"),
  tags: (m) => chainLine("M-28 64Q0 96 28 64", m, "0 5") + '<g transform="rotate(12 3 82)">' + box(-2, 82, 12, 20, 5, m) + "</g>" + box(-8, 82, 12, 20, 5, m, 'stroke="#1a1620" stroke-width="1.5"'),
  pearls: () => [-26, -16, -5.5, 5.5, 16, 26].map((x) => round(x, 80 - Math.abs(x) * .4, 5.5, "#fff8f0")).join("")
};
// Makeup sits under the eyes ("under") or over them ("over").
const makeupStyles = {
  none: {},
  wing: { over: (c) => both((s) => shape("M" + s * 9 + " -13Q" + s * 25 + " -26 " + s * 41 + " -10L" + s * 54 + " -17Q" + s * 48 + " 1 " + s * 41 + " 2Q" + s * 38 + " -18 " + s * 9 + " -13Z", c)) },
  shadow: { under: (c) => both((s) => shape("M" + (s * 25 - 24) + " 0A24 24 0 0 1 " + (s * 25 + 24) + " 0Z", c)) },
  smoky: { under: (c, size) => both((s) => oval(s * 28, -3, size + 9, size + 4, c, 'opacity=".78" transform="rotate(' + s * -14 + " " + s * 28 + ' -3)"')) },
  smudge: { under: (c, size) => both((s) => oval(s * 26, 1, size + 5, size + 4, c) + line("M" + s * 17 + " 18V28M" + s * 25 + " 20V34M" + s * 33 + " 18V27", c, 4.5)) },
  lower: { over: (c, size) => both((s) => line("M" + (s * 25 - size) + " 3A" + size + " " + size + " 0 0 0 " + (s * 25 + size) + " 3", c, 4.5) + line("M" + s * 41 + " 14l" + s * 5 + " 6M" + s * 32 + " 20l" + s * 3 + " 7", c, 3.5)) },
  tears: { over: (c, size) => both((s) => shape("M" + (s * 25 - 4) + " " + (size - 3) + "H" + (s * 25 + 4) + "L" + s * 25 + " " + (size + 27) + "Z", c, 'stroke="' + c + '" stroke-width="3" stroke-linejoin="round"')) },
  diamonds: { under: (c, size) => both((s) => shape("M" + (s * 25 - 9) + " 0L" + s * 25 + " " + (-size - 17) + "L" + (s * 25 + 9) + " 0L" + s * 25 + " " + (size + 17) + "Z", c, 'stroke="' + c + '" stroke-width="3" stroke-linejoin="round"')) },
  star: { under: (c, size) => star(25, 1, size + 21, c) }, slash: { under: (c) => shape("M12 -46L40 -50L36 -14L45 -14L18 40L24 2L10 4Z", c, 'stroke="' + c + '" stroke-width="4" stroke-linejoin="round"') },
  hearts: { over: (c) => both((s) => heart(s * 40, 25, .62, c)) }, dots: { over: (c, size) => both((s) => [-10, 0, 10].map((x) => round(s * 25 + x, size + 8 - Math.abs(x) * .25, 2.6, c)).join("")) }
};

const browStyles = {
  soft: "M-11 1Q0 -6 11 0", straight: "M-11 0H11", thick: "M-11 0H11", arch: "M-12 4Q-1 -9 12 1", angry: "M-11 -4L11 4", worried: "M-11 4L11 -4", short: "M-5 0H5",
  thin: "M-12 1Q0 -5 12 0", bushy: "M-12 1Q0 -5 12 0", round: "M-11 4Q0 -11 11 4", high: "M-11 -4Q0 -12 11 -5", wave: "M-12 2Q-6 -5 0 0T12 -2", flick: "M-12 2L8 -3L12 3", dots: "M-5 0h.1M5 0h.1", none: ""
};
const browWidth = { thick: 11, short: 8, thin: 4, bushy: 13, dots: 8 };
// Each eye is drawn around its own center, 25 to each side of the nose. t and b are how far the lids sit above and below.
// "tilt" lifts the outer corner (negative) or drops it. Eyes without whites are drawn whole in the pupil layer.
const eyeShapes = {
  round: { rx: 19, t: 19, b: 19 }, big: { rx: 23, t: 23, b: 23 }, small: { rx: 14, t: 14, b: 14 }, sparkle: { rx: 19, t: 19, b: 19, shine: 2 },
  uneven: { rx: 19, t: 19, b: 19 }, sleepy: { rx: 19, t: 19, b: 19, lid: .5 }, hooded: { rx: 20, t: 17, b: 17, lid: .3 },
  almond: { rx: 21, t: 13, b: 11 }, cat: { rx: 21, t: 13, b: 10, tilt: -13 }, droopy: { rx: 20, t: 15, b: 13, tilt: 11 }, tall: { rx: 15, t: 22, b: 20, shine: 2 },
  wide: { rx: 24, t: 15, b: 15 }, sharp: { rx: 22, t: 7, b: 15, tilt: -6 }, monolid: { rx: 21, t: 8, b: 11, crease: true }, anime: { rx: 17, t: 22, b: 18, iris: .8, shine: 2 },
  heart: { rx: 19, t: 19, b: 19, pupil: "heart" }, star: { rx: 19, t: 19, b: 19, pupil: "star" }, ring: { rx: 19, t: 19, b: 19, pupil: "ring" },
  dot: { bare: 7 }, button: { bare: 12, shine: 1 }, happy: { closed: "M-14 6Q0 -12 14 6" }, sad: { closed: "M-14 -4Q0 12 14 -4" }, wink: { rx: 19, t: 19, b: 19, wink: true }
};
// Old looks stored "lashes" as an eye. It still draws round eyes with lashes.
eyeShapes.lashes = { ...eyeShapes.round, lash: "top" };
const eyeStyles = Object.keys(eyeShapes);
const eyeOutline = (cx, e, s) => {
  const k = 1.33, path = "M" + (cx - e.rx) + " 0C" + (cx - e.rx) + " " + (-e.t * k) + " " + (cx + e.rx) + " " + (-e.t * k) + " " + (cx + e.rx) + " 0C" + (cx + e.rx) + " " + (e.b * k) + " " + (cx - e.rx) + " " + (e.b * k) + " " + (cx - e.rx) + " 0Z";
  return { d: path, turn: e.tilt ? ' transform="rotate(' + e.tilt * s + " " + cx + ' 0)"' : "" };
};
// Lashes follow the lid itself. An angle of 0 is the outer corner, 90 the top of the eye and -90 its bottom.
const LASH = "#24122f";
const lidPoint = (e, s, angle, out = 0) => {
  const turn = angle * Math.PI / 180, tall = angle < 0 ? e.b : e.t;
  return [s * (25 + (e.rx + out) * Math.cos(turn)), -(tall + out) * Math.sin(turn)];
};
const spot = (point) => point.map((value) => value.toFixed(1)).join(" ");
// A line along the upper lid that starts as nothing at the nose and gets heavier toward the outer corner.
const lidLine = (e, s, heavy, from = 158) => {
  if (e.lined) return "";
  const steps = [...Array(13).keys()].map((n) => from * (1 - n / 12));
  return shape("M" + steps.map((angle) => spot(lidPoint(e, s, angle, -1.5))).join("L") + "L" + steps.reverse().map((angle, n) => spot(lidPoint(e, s, angle, heavy * (1 - n / 12)))).join("L") + "Z", LASH, 'stroke="' + LASH + '" stroke-width="1.5" stroke-linejoin="round"');
};
// One lash: a short round-ended stroke, like the brows and the mouth, swept outward.
const lash = (e, s, angle, long, sweep = 10) => {
  const aim = Math.sign(angle || 1);
  return line("M" + spot(lidPoint(e, s, angle)) + "Q" + spot(lidPoint(e, s, angle, long * .6)) + " " + spot(lidPoint(e, s, angle - aim * sweep, long)), LASH, 3.4);
};
const flick = (e, s, long) => shape("M" + spot(lidPoint(e, s, 34, 3)) + "Q" + spot(lidPoint(e, s, 16, 5)) + " " + spot([s * (25 + e.rx + long), -e.t * .42 - long * .5]) + "Q" + spot([s * (25 + e.rx + long * .45), -e.t * .1]) + " " + spot(lidPoint(e, s, 0, -1)) + "Z", LASH, 'stroke="' + LASH + '" stroke-width="2" stroke-linejoin="round"');
const many = (e, s, list) => list.map((one) => lash(e, s, ...one)).join("");
// A closed eye is one curve, so its lashes grow from the outer end of it.
const shutLashes = (e, s, count, long) => [...Array(count).keys()].map((n) => line("M" + s * (38 - n * 7) + " " + (e.end - n * Math.sign(e.end) * 4) + "l" + s * (long - n * 2) + " " + (e.end > 0 ? 1 - n * 4 : 3 + n * 3), LASH, 3.4)).join("");
const lashStyles = {
  none: () => "",
  liner: (e, s) => e.end ? "" : lidLine(e, s, 4),
  top: (e, s) => e.end ? shutLashes(e, s, 2, 8) : lidLine(e, s, 3) + many(e, s, [[44, 7], [16, 8]]),
  bottom: (e, s) => e.end ? "" : many(e, s, [[-38, 5], [-66, 5]]),
  both: (e, s) => lashStyles.top(e, s) + lashStyles.bottom(e, s),
  doll: (e, s) => e.end ? shutLashes(e, s, 2, 10) : lidLine(e, s, 3.5) + many(e, s, [[108, 4.5, 0], [76, 5, 6], [44, 9], [14, 10]]),
  flutter: (e, s) => e.end ? shutLashes(e, s, 2, 12) : lidLine(e, s, 4) + many(e, s, [[46, 8, 16], [24, 12, 14], [2, 10, 10]]),
  wing: (e, s) => e.end ? shutLashes(e, s, 1, 13) : lidLine(e, s, 3) + flick(e, s, 11)
};
// Eyeliner has its own color, and it belongs on an eyelid. So a wide open eye lowers one a little, to about the same height on every eye,
// and each style is one brush stroke along its edge: a hair's width at the nose, heaviest past the middle, then out into the wing in one curve.
// heavy: how thick. wing: how far out and up it goes. corner and inner: where the lid ends, 0 is the middle of the eye. low: how much further the lid comes down.
// tear: the point at the nose. crease: the same stroke again, up in the fold. bare: the lid stays up.
const linerStyles = {
  none: null,
  thin: { heavy: 2.2, wing: [1.5, 2] }, bold: { heavy: 6.5, wing: [3.5, 5] },
  kitten: { heavy: 3.4, wing: [6, 7] }, cat: { heavy: 5, wing: [10, 13] }, siren: { heavy: 3.8, low: 3.5, corner: .1, inner: 0, wing: [11, 9], tear: 5 },
  straight: { heavy: 4, corner: .12, wing: [10.5, 2] }, puppy: { heavy: 4.4, corner: -.2, wing: [7, -4] },
  double: { heavy: 4, wing: [10, 13], second: [10, 9.5] }, fishtail: { heavy: 4, wing: [9.5, 11], second: [8.5, -8] }, hollow: { heavy: 2.4, wing: [1, 1], open: [10, 15] },
  crease: { heavy: 3.2, wing: [6, 7], crease: 2.6 }, floating: { bare: true, crease: 3.6, wing: [9, 6] },
  under: { bare: true, below: 2.8 }, rimmed: { heavy: 5.5, wing: [4, 5], below: 2 }, lifted: { heavy: 2, wing: [1, 1], flick: [10, 9] },
  dotted: { heavy: 3.2, wing: [5, 6], dots: true }, inner: { heavy: 3, inner: 0, wing: [7, 7], tear: 8 }
};
// The lid under a style, measured from the middle of the eye. Both ends lie on the outline of the eye itself.
const linerLid = (e, { low = 0, inner = .3, corner = .3 }) => {
  const high = Math.max(.8, (e.lid ? e.t - e.lid * (e.t + e.b) : Math.min(e.t, 12 + Math.max(0, e.t - 12) * .2)) - low), edge = (y) => e.rx * Math.sqrt(Math.max(0, 1 - (y / (y < 0 ? e.t : e.b)) ** 2));
  return { high, nose: [-edge(high * inner), -high * inner], out: [edge(high * corner) - .6, -high * corner] };
};
const linerAt = (s) => (x, y) => (s * (25 + x)).toFixed(1) + " " + y.toFixed(1);
const inked = (d, c) => shape(d, c, 'stroke="' + c + '" stroke-width="1.2" stroke-linejoin="round"');
// Hair hangs at the temples, so no wing goes further than this.
const wingEnd = (e, [far, up], from) => [Math.min(29.5, e.rx + far), from - up - (e.tilt ?? 0) * .3];
function lidBrush(e, s, c, lid, heavy, wing, tear = 0) {
  const at = linerAt(s), { high, nose, out } = lid, rx = e.rx, tip = wingEnd(e, wing, out[1]), far = Math.max(1, tip[0] - rx), up = out[1] - tip[1], roof = -high - heavy * .82, lean = Math.atan2(up, far), pull = Math.hypot(far, up) * .8, point = Math.min(tear, Math.max(0, 22.5 - rx));
  return inked("M" + (point ? at(nose[0] - point, nose[1] + point * .45) + "Q" + at(nose[0], nose[1] - .5) + " " + at(nose[0] + rx * .1, -high * .5) : at(...nose)) +
    "C" + at(nose[0] + rx * .16, Math.min(nose[1] - 2, roof * .78)) + " " + at(-rx * .42, roof) + " " + at(rx * .1, roof) +
    "C" + at(rx * .58, roof) + " " + at(tip[0] - Math.cos(lean) * pull, tip[1] + Math.sin(lean) * pull - heavy * .5) + " " + at(...tip) +
    "Q" + at(out[0] + (tip[0] - out[0]) * .5, out[1] - up * .26 + 1) + " " + at(...out) + lidEdge(e, s, lid, true) + "Z", c);
}
// The edge of the lid, from the outer corner to the nose or back.
const lidEdge = (e, s, { high, nose, out }, back) => {
  const at = linerAt(s), rx = e.rx, points = [[out[0] - rx * .14, -high * .82], [rx * .5, -high], [rx * .06, -high], [-rx * .46, -high], [nose[0] + rx * .12, Math.min(nose[1] - 1, -high * .72)], nose];
  const way = back ? points : [...points.slice(0, -1).reverse(), out];
  return "C" + way.slice(0, 3).map((point) => at(...point)).join(" ") + "C" + way.slice(3).map((point) => at(...point)).join(" ");
};
// Along the lower lashes: nothing at the nose, fullest below the outer corner.
const lowerBrush = (e, s, c, heavy, from = -168, to = -4) => {
  const steps = Array.from({ length: 15 }, (_, n) => n / 14), angle = (n) => from + (to - from) * n;
  return inked("M" + steps.map((n) => spot(lidPoint(e, s, angle(n), -.6))).join("L") + "L" + steps.reverse().map((n) => spot(lidPoint(e, s, angle(n), heavy * Math.sin(Math.PI * n ** 1.7)))).join("L") + "Z", c);
};
const leaf = (s, c, from, tip, to, sag = 1.5) => inked("M" + linerAt(s)(...from) + "Q" + linerAt(s)((from[0] + tip[0]) / 2, (from[1] + tip[1]) / 2 + sag) + " " + linerAt(s)(...tip) + "Q" + linerAt(s)((to[0] + tip[0]) / 2, (to[1] + tip[1]) / 2 + sag) + " " + linerAt(s)(...to) + "Z", c);
function drawLiner(e, s, c, kind) {
  const style = linerStyles[kind];
  if (!style) return "";
  const { heavy, wing = [0, 0], tear, second, open, crease, below, flick, dots } = style, reach = open ?? flick ?? wing;
  const spots = dots ? [-34, -62, -90].map((angle, n) => { const [x, y] = lidPoint(e, s, angle, 6); return round(x.toFixed(1), y.toFixed(1), 2.3 - n * .3, c); }).join("") : "";
  // A closed eye is one curve. It keeps the wing, which carries on from its outer end.
  if (e.end) return (style.bare && style.below ? "" : line(e.path, c, 5.5, 'transform="translate(' + s * 25 + ' 0)"')) +
    (reach[0] < 3 ? "" : e.end > 0 ? leaf(s, c, [7, e.end - 9], [14 + reach[0], e.end - 4 - reach[1] * .45], [13, e.end + 2.4], 1.8) : leaf(s, c, [8.5, e.end + 2], [14 + reach[0], e.end - 3 - Math.max(2, reach[1]) * .6], [12, e.end + 5], 2.4)) + spots;
  const lid = linerLid(e, style), at = linerAt(s), corner = [lid.out[0], lid.out[1]];
  let drawn = heavy ? lidBrush(e, s, c, lid, heavy, wing, tear) : "";
  if (crease) {
    const fold = Math.max(e.t + (style.bare ? 3 : 1), lid.high + (heavy ?? 0) + 4);
    drawn += lidBrush({ ...e, rx: e.rx - 1 }, s, c, { high: fold, nose: [-e.rx * .6, -fold * .86], out: [e.rx * .86, -fold * .52] }, crease, style.bare ? wing : [2, 3]);
  }
  if (second) { const [x, y] = second[1] < 0 ? [e.rx * .96, e.b * .26] : [e.rx * .9, e.b * .42]; drawn += leaf(s, c, [x + .8, y - 1.8], wingEnd(e, second, y), [x - 3, y + 3], second[1] < 0 ? -1 : 2.2); }
  if (open) { const tip = wingEnd(e, open, corner[1]); drawn += line("M" + at(e.rx * .3, -lid.high - 2) + "C" + at(e.rx * .7, -lid.high - 2) + " " + at(tip[0] - 7, tip[1] + 5) + " " + at(...tip) + "Q" + at((tip[0] + e.rx) / 2 + 1, corner[1] + 1) + " " + at(e.rx - .2, corner[1] + 5.5), c, 2.3); }
  if (below) drawn += lowerBrush(e, s, c, below);
  // Turned around: it grows out of the lower lashes and lifts the corner from below.
  if (flick) {
    const tip = wingEnd(e, flick, 0), steps = Array.from({ length: 9 }, (_, n) => -112 + n * 11.5);
    drawn += inked("M" + steps.map((angle, n) => spot(lidPoint(e, s, angle, n * .5 - .4))).join("L") + "Q" + at(e.rx + 4.5, 0) + " " + at(...tip) + "Q" + at(e.rx + 1.5, -3) + " " + spot(lidPoint(e, s, 4, -.4)) + "L" + steps.reverse().map((angle) => spot(lidPoint(e, s, angle, -.6))).join("L") + "Z", c);
  }
  return drawn + spots;
}
// The lowered lid itself, for the inside of the eye.
function drawLid(e, s, fill, kind) {
  const style = linerStyles[kind];
  if (!style || style.bare) return "";
  const at = linerAt(s), lid = linerLid(e, style);
  return shape("M" + at(-e.rx - 6, lid.nose[1]) + "L" + at(...lid.nose) + lidEdge(e, s, lid) + "L" + at(e.rx + 6, lid.out[1]) + "V-60H" + (s * (19 - e.rx)).toFixed(1) + "Z", fill);
}
const noseStyles = {
  oval: (c) => oval(0, 14, 6, 9, c), dot: (c) => round(0, 15, 5, c), long: (c) => box(-6, 0, 12, 27, 6, c), wide: (c) => oval(0, 16, 11, 7, c),
  point: (c) => shape("M-1 6L8 21H-5Z", c, 'stroke="' + c + '" stroke-width="5" stroke-linejoin="round"'), hook: (c) => line("M3 6V18H-5", c, 5), big: (c) => round(0, 15, 12, c),
  button: (c) => oval(0, 16, 4.5, 4, c), triangle: (c) => shape("M0 6L9 20H-9Z", c, 'stroke="' + c + '" stroke-width="3" stroke-linejoin="round"'), curve: (c) => line("M-2 4Q8 14 0 20", c, 4.5),
  nostrils: (c) => both((s) => oval(s * 5, 17, 2.6, 3.2, c)), button2: (c) => oval(0, 15, 9, 7, c) + both((s) => round(s * 4, 17, 2, darker(c, .3))), bridge: (c) => line("M0 -2V16Q0 21 -6 20", c, 4.5),
  pig: (c) => oval(0, 15, 10, 8, c) + both((s) => oval(s * 4, 15, 2, 3, darker(c, .35))), none: () => ""
};
// Face paint and stickers, on the cheek under the right eye.
const paintStyles = {
  none: () => "", heart: (c) => heart(40, 30, .55, c), star: (c) => star(40, 30, 7, c), tear: (c) => shape("M40 22Q46 31 40 35Q34 31 40 22Z", c),
  cross: (c) => line("M35 25l10 10M45 25l-10 10", c, 3.5), moon: (c) => shape("M44 22A9 9 0 1 0 44 38A7 7 0 1 1 44 22Z", c), sparkle: (c) => shape("M40 20Q41 29 50 30Q41 31 40 40Q39 31 30 30Q39 29 40 20Z", c),
  glitter: (c) => both((s) => [[30, 24], [38, 30], [46, 25], [42, 36], [34, 35]].map(([x, y]) => round(s * x, y, 1.8, c)).join("")), whiskers: (c) => both((s) => line("M" + s * 30 + " 24H" + s * 54 + "M" + s * 30 + " 31L" + s * 52 + " 35", c, 2.5)),
  flower: (c) => flower(40, 30, 7, c, "#fbcb55"), lines: (c) => both((s) => line("M" + s * 32 + " 20V34M" + s * 40 + " 20V34", c, 3)), bolt: (c) => '<g transform="translate(40 30) scale(.5)">' + emblems.bolt(c) + "</g>"
};
// Drawn around 0,0. "K" is the line color and "L" the lip color.
const mouthStyles = {
  smile: line("M-13 -2Q0 10 13 -2", "K", 5.5), flat: box(-11, -3, 22, 7, 3.5, "K"), smirk: line("M-10 3Q3 4 12 -5", "K", 5.5),
  lips: shape("M-16 0Q-8 -9 0 -5Q8 -9 16 0Q0 15 -16 0Z", "L") + line("M-11 0H11", "K", 2.5), grin: shape("M-16 -5H16Q14 12 0 12Q-14 12 -16 -5Z", "K") + box(-12, -5, 24, 6, 2, "#fff8f0"),
  tooth: line("M-13 -2Q0 9 13 -2", "K", 5) + box(-4, 2, 8, 8, 2, "#fff8f0"), tongue: line("M-13 -2Q0 9 13 -2", "K", 5) + shape("M-1 4H11V9A6 6 0 0 1 -1 9Z", "#f0607d"),
  oh: oval(0, 2, 7, 9, "K"), cat: line("M-14 -2Q-11 7 -4 5Q0 4 0 -2Q0 4 4 5Q11 7 14 -2", "K", 4.5), kiss: heart(0, 1, .75, "L"),
  beam: shape("M-20 -7Q0 -3 20 -7Q18 13 0 13Q-18 13 -20 -7Z", "K", 'stroke="L" stroke-width="5" stroke-linejoin="round"') + shape("M-17 -5Q0 -1 17 -5Q16 4 0 5Q-16 4 -17 -5Z", "#fff8f0"),
  pout: shape("M-10 1Q-11 -8 -3 -7Q0 -5 3 -7Q11 -8 10 1Q8 10 0 10Q-8 10 -10 1Z", "L") + line("M-6 1Q0 -2 6 1", "K", 2.5),
  fangs: line("M-14 -2Q0 9 14 -2", "K", 5) + both((s) => shape("M" + s * 10 + " 2L" + s * 6.5 + " 11L" + s * 3 + " 4Z", "#fff8f0", 'stroke="#fff8f0" stroke-width="1.5" stroke-linejoin="round"')), wobble: line("M-15 1Q-10 -6 -5 1T5 1T15 1", "K", 5),
  small: line("M-7 0Q0 5 7 0", "K", 4.5), open: shape("M-13 -4H13Q12 13 0 13Q-12 13 -13 -4Z", "K") + shape("M-7 7Q0 3 7 7Q6 12 0 12Q-6 12 -7 7Z", "#f0607d"),
  laugh: shape("M-18 -6H18Q16 16 0 16Q-16 16 -18 -6Z", "K") + box(-14, -6, 28, 5, 2, "#fff8f0") + shape("M-9 10Q0 4 9 10Q7 15 0 15Q-7 15 -9 10Z", "#f0607d"),
  uwu: line("M-12 -1Q-6 6 0 0Q6 6 12 -1", "K", 4.5), bite: line("M-13 -2Q0 9 13 -2", "K", 5) + both((s) => box(s * 4 - 3, -4, 6, 6, 1.5, "#fff8f0")),
  gap: shape("M-16 -5H16Q14 12 0 12Q-14 12 -16 -5Z", "K") + box(-12, -5, 10, 6, 2, "#fff8f0") + box(2, -5, 10, 6, 2, "#fff8f0"),
  braces: shape("M-16 -5H16Q14 12 0 12Q-14 12 -16 -5Z", "K") + box(-12, -5, 24, 6, 2, "#fff8f0") + line("M-12 -2H12", "#9aa3b5", 2) + [-8, -3, 2, 7].map((x) => box(x, -3.5, 3, 3, .5, "#c7ccd8")).join(""),
  blep: line("M-12 -1Q0 7 12 -1", "K", 4.5) + shape("M-4 3H4V9A4 4 0 0 1 -4 9Z", "#f0607d"), sad: line("M-12 5Q0 -6 12 5", "K", 5), shout: oval(0, 4, 10, 12, "K") + oval(0, 10, 6, 4, "#f0607d")
};
const cheekStyles = {
  round: (c, y) => both((s) => round(s * 43, y, 12.5, c)), wide: (c, y) => both((s) => oval(s * 42, y + 1, 16, 9, c)), hearts: (c, y) => both((s) => heart(s * 43, y, .95, c)),
  lines: (c, y) => both((s) => line("M" + (s * 42 - 8) + " " + (y + 4) + "l4 -8M" + (s * 42) + " " + (y + 4) + "l4 -8M" + (s * 42 + 8) + " " + (y + 4) + "l4 -8", c, 3.5)), none: () => ""
};
const cheekTones = { own: "own", pink: "#ff8fb0", peach: "#ff9f7a", berry: "#b8456f", red: "#e4573d" };
const markStyles = {
  none: () => "",
  freckles: (c) => both((s) => [[31, 24], [40, 20], [36, 31], [47, 28], [28, 32]].map(([x, y]) => round(s * x, y, 2, c)).join("")),
  sprinkle: (c) => [[-19, 13], [-11, 19], [11, 19], [19, 13], [-26, 21], [26, 21]].map(([x, y]) => round(x, y, 2, c)).join(""),
  moleLip: (c) => round(20, 32, 3, c), moleCheek: (c) => round(-33, 26, 3, c), moleEye: (c) => round(47, 12, 3, c), moles: (c) => round(-49, 15, 2.8, c) + round(-40, 21, 2.8, c),
  plaster: () => '<g transform="rotate(-24 38 26)">' + box(23, 20, 30, 12, 6, "#f3c79b") + box(33, 20, 10, 12, 0, "#fbe3c8") + "</g>",
  scar: (c) => line("M-40 -28L-31 -15M-40 -19L-33 -24", c, 3), stars: () => both((s) => star(s * 43, 25, 6, "#fbcb55"))
};
const beardStyles = {
  none: () => "",
  stubble: (h, c) => shape("M" + -h.w + " 14V" + (h.b - h.c) + "Q" + -h.w + " " + h.b + " " + (-h.w + h.c) + " " + h.b + "H" + (h.w - h.c) + "Q" + h.w + " " + h.b + " " + h.w + " " + (h.b - h.c) + "V14Q" + (h.w - 8) + " 25 0 25Q" + (-h.w + 8) + " 25 " + -h.w + " 14Z", c, 'opacity=".24"'),
  moustache: (h, c) => shape("M0 24Q9 19 22 29Q10 34 0 30Q-10 34 -22 29Q-9 19 0 24Z", c),
  handlebar: (h, c) => line("M0 27Q10 34 21 28Q28 24 25 18M0 27Q-10 34 -21 28Q-28 24 -25 18", c, 6),
  goatee: (h, c) => shape("M-13 45H13V" + (h.b + 1) + "Q0 " + (h.b + 14) + " -13 " + (h.b + 1) + "Z", c), patch: (h, c) => box(-4, 45, 8, 9, 3, c),
  // Thin at the ears, full at the chin, open around the mouth.
  beard: (h, c) => shape("M" + (-h.w - 1) + " 2V" + (h.b - h.c + 4) + "Q" + (-h.w - 1) + " " + (h.b + 7) + " " + (-h.w + h.c) + " " + (h.b + 7) + "H" + (h.w - h.c) + "Q" + (h.w + 1) + " " + (h.b + 7) + " " + (h.w + 1) + " " + (h.b - h.c + 4) + "V2H" + (h.w - 7) + "Q" + (h.w - 8) + " 33 25 32Q12 21 0 26Q-12 21 -25 32Q" + (-h.w + 8) + " 33 " + (-h.w + 7) + " 2ZM-15 36Q0 30 15 36Q14 50 0 50Q-14 50 -15 36Z", c, 'fill-rule="evenodd"'),
  wizard: (h, c) => shape("M" + (-h.w - 1) + " 8Q" + -h.w + " " + (h.b + 26) + " 0 " + (h.b + 45) + "Q" + h.w + " " + (h.b + 26) + " " + (h.w + 1) + " 8Q" + (h.w - 8) + " 25 24 24Q0 18 -24 24Q" + (-h.w + 8) + " 25 " + (-h.w - 1) + " 8Z", c)
};
const earStyles = { round: [12, 13], small: [8, 9], big: [17, 19], point: [12, 13], none: [0, 0] };
