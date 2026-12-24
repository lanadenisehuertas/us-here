"use strict";
// The body, the clothes, and the list of everything the dressing tray offers. avatar.js draws the head.
// Every garment is its own piece with its own color. Same coordinates as the head: the ground is at y 287.

const builds = {
  regular: { sh: 54, hip: 46, leg: 17 }, slim: { sh: 47, hip: 39, leg: 14 }, broad: { sh: 63, hip: 50, leg: 18 }, soft: { sh: 56, hip: 57, leg: 21 }, curvy: { sh: 49, hip: 54, leg: 19 }, petite: { sh: 43, hip: 38, leg: 15 }
};
const strip = (d, color, width, more = "") => '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="' + width + '" stroke-linejoin="round" ' + more + '/>';
const soft = (d, fill, width = 4) => shape(d, fill, 'stroke="' + fill + '" stroke-width="' + width + '" stroke-linejoin="round"');
const at = (x, y, art, more = "") => '<g transform="translate(' + x + " " + y + ")" + more + '">' + art + "</g>";
const legAt = (b) => b.hip * .5;
// The arm runs from the shoulder (0) to the wrist (1).
const armAt = (b, s, t) => [s * (b.sh - 9 + 17 * t), 86 + 76 * t];
const along = (b, s, from, to) => { const [x1, y1] = armAt(b, s, from), [x2, y2] = armAt(b, s, to); return "M" + x1 + " " + y1 + "L" + x2 + " " + y2; };
const handAt = (b, s) => armAt(b, s, 1.1);

/* Fabric */
const fabrics = {
  solid: null,
  stripes: (c, d) => [14, box(0, 0, 14, 6.5, 0, d)], pinstripe: (c, d) => [9, box(0, 0, 2, 9, 0, d)], sailor: (c, d) => [9, box(0, 0, 9, 3, 0, d)],
  checks: (c, d) => [16, box(0, 0, 8, 8, 0, d) + box(8, 8, 8, 8, 0, d)], gingham: (c, d) => [14, box(0, 0, 7, 14, 0, d, 'opacity=".5"') + box(0, 0, 14, 7, 0, d, 'opacity=".5"')],
  plaid: (c, d) => [26, box(4, 0, 8, 26, 0, d, 'opacity=".62"') + box(0, 4, 26, 8, 0, d, 'opacity=".62"') + box(18, 0, 1.8, 26, 0, "#fff8f0", 'opacity=".8"') + box(0, 18, 26, 1.8, 0, "#fff8f0", 'opacity=".8"')],
  dots: (c, d) => [14, round(3.5, 3.5, 2.6, d) + round(10.5, 10.5, 2.6, d)], hearts: (c, d) => [22, heart(6, 6, .36, d) + heart(17, 17, .36, d)], stars: (c, d) => [24, star(6, 6, 3.6, d) + star(18, 18, 3.6, d)],
  daisies: (c, d) => [26, flower(7, 7, 4.4, d, "#fbcb55") + flower(20, 20, 4.4, d, "#fbcb55")], leopard: (c, d) => [22, [[5, 6, 20], [16, 4, 130], [12, 15, 250], [2, 17, 80]].map(([x, y, turn]) => '<g transform="rotate(' + turn + " " + x + " " + y + ')">' + line("M" + (x - 2.6) + " " + y + "a2.7 2.7 0 1 1 3.4 2.4", d, 2) + "</g>").join("")],
  zebra: (c, d) => [24, line("M-2 4Q6 0 11 6T26 4M-2 16Q5 12 10 18T26 15", d, 4)], camo: (c, d) => [30, shape("M2 3Q10 -2 14 5T9 14T1 10Z", d) + shape("M18 17Q27 13 28 21T19 28T15 22Z", darker(d, .35)) + shape("M19 2Q27 3 25 9T18 8Z", darker(c, .3))],
  argyle: (c, d) => [24, shape("M12 0L20 12L12 24L4 12Z", d) + line("M0 0L24 24M24 0L0 24", "#fff8f0", 1)], tartan: (c, d) => [20, box(0, 0, 5, 20, 0, d) + box(0, 0, 20, 5, 0, d) + box(0, 0, 5, 5, 0, "#17131c") + box(12, 0, 1.5, 20, 0, "#fbcb55")]
};
function fabric(id, kind, c, d) {
  const make = fabrics[kind];
  if (!make) return { fill: c, defs: "" };
  const [size, art] = make(c, d);
  return { fill: "url(#" + id + ")", defs: '<pattern id="' + id + '" patternUnits="userSpaceOnUse" width="' + size + '" height="' + size + '">' + box(0, 0, size, size, 0, c) + art + "</pattern>" };
}

/* Tops. "sleeve" is how far down the arm it runs, "hem" where it ends, "loose" never tucks in. */
const necks = { crew: [23, "Q0 86 23 68"], vee: [23, "L0 101L23 68"], scoop: [29, "Q0 108 29 68"], wide: [33, "Q0 88 33 68"], high: [23, "H23"] };
function torso(b, hem, neck = "crew", { grow = 0, flare = 0 } = {}) {
  const w = b.sh + grow, hip = b.hip + Math.max(-2, grow), waist = Math.min(hem, 172);
  const foot = "L" + hip + " " + waist + (hem > waist ? "L" + (hip + flare) + " " + hem + "Q0 " + (hem + 7) + " " + -(hip + flare) + " " + hem + "L" + -hip + " " + waist : "H" + -hip) + "Z";
  if (neck === "bare") return "M" + -(w - 5) + " 95Q" + -(w - 5) / 2 + " 89 0 95Q" + (w - 5) / 2 + " 89 " + (w - 5) + " 95" + foot;
  const [start, edge] = necks[neck], shoulder = Math.max(start, w - 22);
  return "M" + -w + " 92Q" + -w + " 68 " + -shoulder + " 68H" + -start + edge + "H" + shoulder + "Q" + w + " 68 " + w + " 92" + foot;
}
const thinStraps = (k) => both((s) => line("M" + s * 27 + " 95L" + s * 24 + " 69", k.c, 5));
const collar = (fill, size = 1) => both((s) => soft("M" + s * 23 + " 64L" + s * 3 + " " + 84 * size + "L" + s * 22 + " " + 93 * size + "L" + s * 32 + " 70Z", fill));
const neckband = (k, neck) => strip("M" + -necks[neck][0] + " 68" + necks[neck][1], k.d, 5);
const buttons = (from, to, fill, gap = 17) => Array.from({ length: Math.floor((to - from) / gap) + 1 }, (_, n) => round(0, from + n * gap, 2.6, fill)).join("");
const hood = (c, d) => shape("M-44 88Q-52 46 0 42Q52 46 44 88Z", c) + shape("M-32 84Q-38 54 0 52Q38 54 32 84Z", d);
const tops = {
  tee: { sleeve: .44, art: (k) => neckband(k, "crew") },
  baby: { sleeve: .28, hem: 140, art: (k) => neckband(k, "crew") + strip("M" + -(k.b.hip + 3) + " 138H" + (k.b.hip + 3), k.d, 4) },
  vneck: { neck: "vee", sleeve: .44, art: (k) => neckband(k, "vee") },
  tank: { neck: "scoop", grow: -11, art: (k) => neckband(k, "scoop") },
  cami: { neck: "bare", over: thinStraps, art: (k) => line("M-26 95Q0 101 26 95", k.d, 3) },
  tube: { neck: "bare", hem: 142, art: (k) => line("M0 94V140", k.d, 3) + line("M-10 100L0 106L10 100", k.d, 2.5) },
  longsleeve: { sleeve: .97, art: (k) => neckband(k, "crew") },
  oversized: { sleeve: .62, hem: 200, grow: 7, loose: true, wide: 33, art: (k) => neckband(k, "crew") },
  sweater: { sleeve: .97, loose: true, wide: 28, grow: 2, cuffs: true, art: (k) => neckband(k, "crew") + strip("M" + -(k.b.hip + 1) + " " + (k.hem - 5) + "H" + (k.b.hip + 1), k.d, 9, 'stroke-dasharray="3 2.5"') },
  turtleneck: { neck: "high", sleeve: .97, cuffs: true, art: (k) => box(-25, 56, 50, 19, 7, k.c) + line("M-20 69H20", k.d, 3) },
  hoodie: { sleeve: .97, loose: true, wide: 29, grow: 3, cuffs: true, back: (k) => hood(k.c, k.d), art: (k) => neckband(k, "crew") + soft("M-24 172L-17 143H17L24 172Z", k.d) + line("M-9 82V104M9 82V100", "#fff8f0", 3.5) },
  button: { neck: "vee", sleeve: .97, art: (k) => line("M0 98V" + (k.hem - 2), k.d, 3) + buttons(108, k.hem - 6, k.d) + collar(k.c === "#fff8f0" ? "#ffffff" : mixColor(k.c, "#ffffff", .3)) },
  polo: { neck: "vee", sleeve: .44, art: (k) => line("M0 96V112", k.d, 3) + round(0, 105, 2.4, "#fff8f0") + collar(k.d) },
  raglan: { sleeve: .8, sleeveColor: "d", art: (k) => both((s) => shape("M" + s * 23 + " 68H" + s * (k.b.sh - 22) + "Q" + s * k.b.sh + " 68 " + s * k.b.sh + " 92L" + s * (k.b.sh - 8) + " 122Q" + s * 32 + " 96 " + s * 23 + " 68Z", k.d)) + neckband(k, "crew") },
  layered: { sleeve: .44, under: true, art: (k) => neckband(k, "crew") },
  mesh: { sleeve: 0, net: true, grow: -9, neck: "scoop", art: (k) => neckband(k, "scoop") },
  bones: { sleeve: .97, art: (k) => neckband(k, "crew") + line("M0 92V158", "#fff8f0", 4.5) + [0, 1, 2, 3].map((n) => line("M-6 " + (100 + n * 13) + "Q-22 " + (96 + n * 13) + " -30 " + (106 + n * 12) + "M6 " + (100 + n * 13) + "Q22 " + (96 + n * 13) + " 30 " + (106 + n * 12), "#fff8f0", 4.5)).join("") },
  wrap: { neck: "vee", sleeve: .8, art: (k) => strip("M-23 68L8 118L" + k.b.hip + " 140M23 68L0 101", k.d, 5) + line("M" + (k.b.hip - 6) + " 140l10 14M" + (k.b.hip - 6) + " 140l2 18", k.d, 4) },
  sailor: { neck: "vee", sleeve: .44, art: (k) => soft("M-30 66L0 104L30 66L" + (k.b.sh - 8) + " 72L" + (k.b.sh - 12) + " 92L12 110H-12L" + -(k.b.sh - 12) + " 92L" + -(k.b.sh - 8) + " 72Z", k.d) + shape("M-22 67L0 98L22 67Z", k.skin) + line("M" + -(k.b.sh - 16) + " 87L-12 104M" + (k.b.sh - 16) + " 87L12 104", "#fff8f0", 2.5) + at(0, 110, soft("M0 0L-15 -8V9ZM0 0L15 -8V9Z", "#d8443c") + line("M-2 4L-9 22M2 4L9 22", "#d8443c", 6)) },
  blouse: { neck: "wide", sleeve: .3, puff: true, art: (k) => scallopEdge(-31, 31, 74, k.d) + at(0, 88, soft("M0 0L-13 -8V8ZM0 0L13 -8V8Z", k.d) + round(0, 0, 4, k.c)) },
  corset: { neck: "bare", hem: 168, art: (k) => line("M-20 97L-15 164M20 97L15 164", k.d, 3) + [0, 1, 2, 3, 4].map((n) => line("M-6 " + (104 + n * 12) + "L6 " + (112 + n * 12) + "M6 " + (104 + n * 12) + "L-6 " + (112 + n * 12), "#fff8f0", 2)).join("") },
  jersey: { neck: "vee", sleeve: .5, loose: true, grow: 3, wide: 30, stripe: true, art: (k) => neckband(k, "vee") + line("M-13 116H-3V128H-12V144H-2M13 116H4V144H13V130H5", k.d, 5.5) },
  henley: { sleeve: .97, art: (k) => neckband(k, "crew") + line("M0 80V108", k.d, 7) + buttons(87, 104, "#fff8f0", 9) },
  shoulders: { neck: "bare", sleeve: .97, from: .14, art: (k) => soft("M" + -(k.b.sh + 1) + " 94Q0 82 " + (k.b.sh + 1) + " 94L" + (k.b.sh - 2) + " 106Q0 97 " + -(k.b.sh - 2) + " 106Z", k.c, 3) + line("M" + -(k.b.sh - 3) + " 107Q0 98 " + (k.b.sh - 3) + " 107", k.d, 3) },
  slip: { neck: "bare", hem: 232, flare: 12, dress: true, over: thinStraps, art: (k) => line("M-26 95Q0 104 26 95", k.d, 3) },
  sundress: { neck: "scoop", hem: 226, flare: 26, dress: true, sleeve: .26, puff: true, art: (k) => strip("M" + -(k.b.hip + 1) + " 166H" + (k.b.hip + 1), k.d, 7) + neckband(k, "scoop") },
  pinafore: { neck: "scoop", hem: 222, flare: 22, dress: true, grow: -9, shirt: true, art: (k) => strip("M" + -(k.b.hip + 1) + " 160H" + (k.b.hip + 1), k.d, 6) + both((s) => round(s * 24, 98, 3.6, "#fbcb55")) },
  maxi: { neck: "vee", hem: 264, flare: 18, dress: true, sleeve: .6, art: (k) => neckband(k, "vee") + line("M-14 180L-20 262M14 180L20 262", k.d, 3) }
};
const scallopEdge = (from, to, y, fill) => { const count = 7, step = (to - from) / count; return Array.from({ length: count }, (_, n) => round(from + step * (n + .5), y + 7 * Math.sin(Math.PI * (n + .5) / count), step * .62, fill)).join(""); };

/* Bottoms */
function trousers(b, hem, { flare = 0, room = 3 } = {}) {
  const x = legAt(b), hip = b.hip + 2;
  return "M" + -hip + " 162H" + hip + "L" + (x + b.leg + room + flare) + " " + hem + "H" + (x - b.leg - Math.min(room, 3) - flare * .3) + "L3 198H-3L" + -(x - b.leg - Math.min(room, 3) - flare * .3) + " " + hem + "H" + -(x + b.leg + room + flare) + "Z";
}
const skirt = (b, hem, flare) => "M" + -(b.hip + 1) + " 162H" + (b.hip + 1) + "L" + (b.hip + flare) + " " + hem + "Q0 " + (hem + 8) + " " + -(b.hip + flare) + " " + hem + "Z";
const fly = (k) => line("M0 168V188Q0 194 -7 195", k.d, 2.5) + both((s) => line("M" + s * (k.b.hip - 4) + " 174Q" + s * (k.b.hip - 14) + " 186 " + s * (k.b.hip + 1) + " 190", k.d, 2.5));
const turnUp = (k, hem, extra = 0) => both((s) => { const x = legAt(k.b); return strip("M" + s * (x - k.b.leg - 3) + " " + (hem - 4) + "H" + s * (x + k.b.leg + 3 + extra), k.d, 8); });
const legLine = (k, draw) => both((s) => draw(s, s * legAt(k.b)));
const folds = (k, hem, flare, count = 7) => Array.from({ length: count }, (_, n) => { const x = (n + 1) / (count + 1) * 2 - 1; return "M" + x * k.b.hip + " 172L" + x * (k.b.hip + flare) + " " + (hem + 3 * (1 - x * x)); }).join("");
const bottoms = {
  jeans: { cut: (b) => trousers(b, 252), art: (k) => fly(k) + turnUp(k, 252) },
  skinny: { cut: (b) => trousers(b, 254, { room: 0 }), art: (k) => fly(k) },
  baggy: { cut: (b) => trousers(b, 264, { room: 8, flare: 2 }), art: (k) => fly(k) + legLine(k, (s, x) => line("M" + (x - 12) + " 254q10 6 24 0M" + (x - 10) + " 244q10 5 20 0", k.d, 2.5)) },
  wide: { cut: (b) => trousers(b, 264, { flare: 10 }), art: (k) => legLine(k, (s, x) => line("M" + x + " 186L" + (x + s * 4) + " 260", k.d, 2.5)) },
  flares: { cut: (b) => "M" + -(b.hip + 2) + " 162H" + (b.hip + 2) + "L" + (legAt(b) + b.leg + 1) + " 228L" + (legAt(b) + b.leg + 15) + " 266H" + (legAt(b) - b.leg - 2) + "L3 198H-3L" + -(legAt(b) - b.leg - 2) + " 266H" + -(legAt(b) + b.leg + 15) + "L" + -(legAt(b) + b.leg + 1) + " 228Z", art: (k) => fly(k) },
  ripped: { cut: (b) => trousers(b, 254), art: (k) => fly(k) + legLine(k, (s, x) => soft("M" + (x - 9) + " 220H" + (x + 9) + "L" + (x + 7) + " 230H" + (x - 8) + "Z", k.skin, 3) + line("M" + (x - 8) + " 225H" + (x + 8), "#fff8f0", 2)) + soft("M" + (legAt(k.b) - 7) + " 242h12v5h-11Z", k.skin, 3) },
  cargo: { cut: (b) => trousers(b, 256, { room: 5 }), art: (k) => fly(k) + both((s) => box(s * (legAt(k.b) + 13) - 9, 212, 18, 21, 3, k.d) + box(s * (legAt(k.b) + 13) - 10, 210, 20, 7, 3, mixColor(k.d, "#ffffff", .16))) },
  joggers: { cut: (b) => trousers(b, 250, { room: 5 }), art: (k) => turnUp(k, 254) + line("M-5 170V186M5 170V183", "#fff8f0", 3) },
  track: { cut: (b) => trousers(b, 256, { room: 4 }), art: (k) => both((s) => line("M" + s * (k.b.hip - 1) + " 170L" + s * (legAt(k.b) + k.b.leg + 1) + " 262", "#fff8f0", 3) + line("M" + s * (k.b.hip - 7) + " 170L" + s * (legAt(k.b) + k.b.leg - 5) + " 262", "#fff8f0", 3)) },
  bondage: { cut: (b) => trousers(b, 256, { room: 3 }), art: (k) => fly(k) + legLine(k, (s, x) => strip("M" + (x - 18) + " 214H" + (x + 18) + "M" + (x - 18) + " 238H" + (x + 18), k.d, 5) + box(x - 4, 210, 8, 8, 1.5, "none", 'stroke="' + k.m + '" stroke-width="2.4"')) + line("M-20 238Q0 258 20 238", k.d, 4) },
  leggings: { cut: (b) => trousers(b, 266, { room: -1 }), art: (k) => line("M-16 170H16", k.d, 3) },
  shorts: { cut: (b) => trousers(b, 208, { flare: 5 }), art: (k) => fly(k) },
  cutoffs: { cut: (b) => trousers(b, 200, { flare: 4 }), art: (k) => fly(k) + legLine(k, (s, x) => line("M" + (x - 15) + " 201v5M" + (x - 8) + " 201v7M" + (x - 1) + " 201v5M" + (x + 6) + " 201v7M" + (x + 13) + " 201v5", mixColor(k.c, "#ffffff", .6), 2)) },
  jorts: { cut: (b) => trousers(b, 236, { room: 7, flare: 4 }), art: (k) => fly(k) + turnUp(k, 236, 8) },
  mini: { skirt: true, cut: (b) => skirt(b, 206, 9), art: (k) => strip("M" + -(k.b.hip + 1) + " 166H" + (k.b.hip + 1), k.d, 6) },
  pleated: { skirt: true, cut: (b) => skirt(b, 212, 17), art: (k) => line(folds(k, 212, 17), k.d, 2.5) + strip("M" + -(k.b.hip + 1) + " 166H" + (k.b.hip + 1), k.d, 8) },
  midi: { skirt: true, cut: (b) => skirt(b, 240, 18), art: (k) => line(folds(k, 240, 18, 3), k.d, 2.5) + strip("M" + -(k.b.hip + 1) + " 166H" + (k.b.hip + 1), k.d, 6) },
  maxi: { skirt: true, cut: (b) => skirt(b, 268, 20), art: (k) => strip("M" + -(k.b.hip + 1) + " 166H" + (k.b.hip + 1), k.d, 6) + strip("M" + -(k.b.hip + 14) + " 232Q0 241 " + (k.b.hip + 14) + " 232", k.d, 4) },
  tutu: { skirt: true, cut: (b) => skirt(b, 192, 26), art: (k) => [-3, -2, -1, 0, 1, 2, 3].map((n) => round(n * (k.b.hip + 24) / 3.3, 194 - Math.abs(n), 12, n % 2 ? k.d : k.c)).join("") + strip("M" + -(k.b.hip + 1) + " 166H" + (k.b.hip + 1), k.d, 7) },
  tiered: { skirt: true, cut: (b) => skirt(b, 226, 24), art: (k) => strip("M" + -(k.b.hip + 9) + " 186Q0 194 " + (k.b.hip + 9) + " 186M" + -(k.b.hip + 17) + " 206Q0 215 " + (k.b.hip + 17) + " 206", k.d, 4) + strip("M" + -(k.b.hip + 1) + " 166H" + (k.b.hip + 1), k.d, 6) },
  overalls: { bib: true, cut: (b) => trousers(b, 254, { room: 5 }), art: (k) => turnUp(k, 254, 2), over: (k) => both((s) => line("M" + s * 30 + " 70L" + s * 24 + " 112", k.c, 10)) + soft("M-27 112H27L" + (k.b.hip - 2) + " 170H" + -(k.b.hip - 2) + "Z", k.fill, 5) + box(-14, 124, 28, 22, 4, k.d) + both((s) => round(s * 23, 114, 4, "#fbcb55")) },
  skirtalls: { skirt: true, bib: true, cut: (b) => skirt(b, 212, 16), art: () => "", over: (k) => both((s) => line("M" + s * 28 + " 70L" + s * 22 + " 112", k.c, 9)) + soft("M-25 112H25L" + (k.b.hip - 2) + " 168H" + -(k.b.hip - 2) + "Z", k.fill, 5) + soft("M0 137Q-9 128 -4 125T0 129T4 125T0 137Z", k.d, 2) + both((s) => round(s * 21, 114, 4, "#fbcb55")) }
};

/* Outerwear: two open halves, so whatever is underneath still shows. */
const half = (b, s, hem, { open = 15, flare = 7 } = {}) => "M" + s * 21 + " 65H" + s * (b.sh - 18) + "Q" + s * (b.sh + 5) + " 66 " + s * (b.sh + 5) + " 93L" + s * (b.hip + 6) + " " + Math.min(hem, 170) + "L" + s * (b.hip + flare) + " " + hem + "H" + s * open + "Z";
const zip = (k, hem) => both((s) => line("M" + s * 20 + " 70L" + s * 16 + " " + hem, k.m, 3, 'stroke-dasharray="1 4"'));
const lapels = (fill, low = 118) => both((s) => soft("M" + s * 21 + " 64L" + s * 37 + " 74L" + s * 29 + " 84L" + s * 35 + " 91L" + s * 18 + " " + low + "Z", fill, 3));
const outers = {
  none: null,
  denim: { hem: 166, art: (k) => both((s) => box(s * 34 - 9, 104, 18, 17, 3, k.d) + round(s * 34, 109, 2.4, "#eaa62e") + line("M" + s * 19 + " 76L" + s * 17 + " 164", k.d, 3) + soft("M" + s * 21 + " 64L" + s * 36 + " 78L" + s * 22 + " 88Z", mixColor(k.c, "#ffffff", .18), 3)) + strip("M" + -(k.b.hip + 6) + " 162H-15M15 162H" + (k.b.hip + 6), k.d, 7) },
  leather: { hem: 164, art: (k) => lapels(mixColor(k.c, "#ffffff", .16), 112) + both((s) => [[34, 77], [31, 90]].map(([x, y]) => round(s * x, y, 2.4, k.m)).join("")) + line("M17 112L15 162", k.m, 3.5, 'stroke-dasharray="1 4"') + line("M-24 132L-42 142M24 132L42 142", k.m, 3) + strip("M" + -(k.b.hip + 6) + " 160H-15M15 160H" + (k.b.hip + 6), k.d, 7) },
  zipup: { hem: 176, back: (k) => hood(k.c, k.d), cuffs: true, art: (k) => zip(k, 174) + both((s) => line("M" + s * 24 + " 144L" + s * 38 + " 164", k.d, 4)) + line("M-20 84V108M20 84V104", "#fff8f0", 3.5) },
  cardigan: { hem: 184, cuffs: true, wide: 30, art: (k) => both((s) => strip("M" + s * 21 + " 66L" + s * 15 + " 184", k.d, 7) + box(s * 34 - 10, 146, 20, 18, 4, k.d)) + [112, 132, 152, 172].map((y) => round(-16, y, 3, "#fff8f0")).join("") },
  blazer: { hem: 184, art: (k) => lapels(k.d, 128) + round(-16, 142, 3, k.m) + round(-15, 158, 3, k.m) + line("M-28 154H-42M28 154H42M28 106H40", k.d, 3.5) },
  puffer: { hem: 172, wide: 36, art: (k) => both((s) => [88, 108, 128, 148].map((y) => strip("M" + s * 17 + " " + y + "Q" + s * 38 + " " + (y + 7) + " " + s * (k.b.sh + 4 - (y - 88) * .1) + " " + y, k.d, 3.5)).join("")) + zip(k, 170) + soft("M-30 66Q-26 54 -21 60L-20 76ZM30 66Q26 54 21 60L20 76Z", k.c, 8), quilt: true },
  varsity: { hem: 166, sleeveColor: "d", cuffs: true, art: (k) => buttons(86, 156, "#fff8f0", 18).replaceAll('cx="0"', 'cx="-17"') + line("M" + -34 + " 98l-6 16M-34 98l6 16M-38 108h8", k.d, 4) + strip("M" + -(k.b.hip + 6) + " 163H-15M15 163H" + (k.b.hip + 6), k.d, 8) },
  bomber: { hem: 164, wide: 33, cuffs: true, art: (k) => zip(k, 160) + strip("M" + -(k.b.hip + 5) + " 160H-15M15 160H" + (k.b.hip + 5), k.d, 10, 'stroke-dasharray="3 2.5"') + strip("M-24 68L-20 84M24 68L20 84", k.d, 8) },
  flannel: { hem: 186, art: (k) => both((s) => soft("M" + s * 21 + " 64L" + s * 37 + " 80L" + s * 20 + " 90Z", k.c, 3) + strip("M" + s * 20 + " 88L" + s * 15 + " 186", k.d, 4)) },
  tied: { tied: true, art: (k) => strip("M" + -(k.b.hip + 2) + " 170Q0 184 " + (k.b.hip + 2) + " 170", k.fill, 15) + soft("M-5 178L-20 212L-7 216L2 184ZM5 178L18 208L6 214L0 184Z", k.fill, 5) + box(-9, 172, 18, 14, 6, k.d) },
  vest: { hem: 164, sleeveless: true, art: (k) => both((s) => line("M" + s * 20 + " 68L" + s * 16 + " 162", k.d, 4)) + at(-32, 106, '<g transform="scale(.6)">' + emblems.skull() + "</g>") + at(32, 100, '<g transform="rotate(10) scale(.55)">' + emblems.bolt("#fbcb55") + "</g>") + at(33, 138, '<g transform="scale(.6)">' + emblems.star("#f0308f") + "</g>") + [[-44, 76], [-37, 74], [40, 74], [46, 78], [-40, 146], [-32, 148]].map(([x, y]) => round(x, y, 2.6, k.m)).join("") },
  sweatervest: { closed: true, sleeveless: true, hem: 172, art: (k) => strip("M-23 68L0 104L23 68", k.d, 6) + strip("M" + -(k.b.hip + 3) + " 168H" + (k.b.hip + 3), k.d, 8, 'stroke-dasharray="3 2.5"') },
  trench: { hem: 244, flare: 12, art: (k) => lapels(k.d, 122) + strip("M" + -(k.b.hip + 6) + " 160H-15M15 160H" + (k.b.hip + 6), k.d, 8) + [132, 146, 184, 204].map((y) => round(-22, y, 3, k.d) + round(22, y, 3, k.d)).join("") },
  fur: { hem: 168, wide: 40, art: (k) => both((s) => [74, 90, 106, 122, 138, 154].map((y, n) => round(s * (18 + n % 2 * 3), y, 9, k.d) + round(s * (k.b.sh - 6 - n * 1.6), y + 4, 9, mixColor(k.c, "#ffffff", .2), 'opacity=".5"')).join("")) },
  cape: { cape: true, art: (k) => soft("M-22 66Q0 74 22 66L" + (k.b.sh + 6) + " 82L" + (k.b.sh + 24) + " 150Q0 172 " + -(k.b.sh + 24) + " 150L" + -(k.b.sh + 6) + " 82Z", k.fill, 6) + line("M0 76V160", k.d, 3) + round(0, 78, 5, k.m) },
  raincoat: { hem: 208, flare: 12, wide: 32, back: (k) => hood(k.c, k.d), art: (k) => [92, 118, 144, 170].map((y) => strip("M-19 " + y + "H19", k.d, 4)).join("") + both((s) => box(s * 36 - 11, 158, 22, 8, 3, k.d)) }
};

/* Socks and tights, drawn on one leg around x 0. */
const legwear = {
  none: null, ankle: { from: 246 }, crew: { from: 234, band: true }, tube: { from: 218, rings: true }, knee: { from: 206 }, thigh: { from: 184, band: true },
  tights: { from: 165 }, sheer: { from: 165, opacity: .55 }, striped: { from: 165, stripes: 11 }, stripedKnee: { from: 206, stripes: 9 }, fishnet: { from: 165, net: 9 }, bignet: { from: 165, net: 15 },
  torn: { from: 165, torn: true }, warmers: { from: 224, warm: true }, frilly: { from: 238, frill: true }, odd: { from: 214, odd: true }
};
function legArt(b, s, look, id, skin, c, d) {
  const style = legwear[look.legs], w = b.leg;
  if (!style) return "";
  const { from } = style, h = 268 - from, clip = id + "-leg" + (s > 0 ? "r" : "l");
  const cut = (art) => '<clipPath id="' + clip + '"><rect x="' + -w + '" y="' + from + '" width="' + w * 2 + '" height="' + h + '"/></clipPath><g clip-path="url(#' + clip + ')">' + art + "</g>";
  if (style.net) return cut(line(Array.from({ length: Math.ceil((h + 60) / style.net) }, (_, n) => { const y = from - 40 + n * style.net; return "M" + -w + " " + y + "l" + w * 2 + " " + w * 2 + "M" + w + " " + y + "l" + -w * 2 + " " + w * 2; }).join(""), c, 1.8));
  if (style.warm) return box(-w - 4, from, w * 2 + 8, 38, 9, c) + [7, 15, 23, 31].map((y) => line("M" + (-w - 1) + " " + (from + y) + "H" + (w + 1), d, 2.5)).join("");
  const fill = style.odd && s > 0 ? d : c;
  return box(-w - .6, from, w * 2 + 1.2, h, 0, fill, style.opacity ? 'opacity="' + style.opacity + '"' : "") +
    (style.stripes ? cut(Array.from({ length: Math.ceil(h / style.stripes / 2) }, (_, n) => box(-w, from + n * style.stripes * 2, w * 2, style.stripes, 0, d)).join("")) : "") +
    (style.band ? box(-w - 1.5, from, w * 2 + 3, 7, 2, d) : "") + (style.rings ? [4, 12].map((y) => box(-w - .6, from + y, w * 2 + 1.2, 4, 0, d)).join("") : "") +
    (style.frill ? scallopEdge(-w - 3, w + 3, from - 2, "#fff8f0") : "") + (style.torn ? [[-3, 196, 8, 6], [5, 222, 7, 9], [-6, 240, 6, 5]].map(([x, y, rx, ry]) => oval(x * s, y, Math.min(rx, w - 6), ry, skin)).join("") : "");
}

/* Shoes, drawn on one foot around x 0. Toes point a little outward, so "s" is the side. */
const upper = (top, w = 20) => "M" + -w + " 281V266Q" + -w + " " + top + " " + (-w + 11) + " " + top + "H" + (w - 11) + "Q" + w + " " + top + " " + w + " 266V281Z";
const shaft = (top, w = 18) => "M" + -w + " " + top + "H" + w + "V262Q" + (w + 4) + " 268 " + (w + 4) + " 282H" + (-w - 4) + "Q" + (-w - 4) + " 268 " + -w + " 262Z";
const sole = (fill, h = 8, w = 23) => box(-w, 287 - h, w * 2, h, Math.min(4, h / 2), fill);
const laces = (from, to, fill, w = 8) => Array.from({ length: Math.floor((to - from) / 7) + 1 }, (_, n) => line("M" + -w + " " + (from + n * 7) + "H" + w, fill, 2.6)).join("");
const shoes = {
  sneakers: (k) => shape(upper(250), k.c) + shape("M-20 281V273Q0 262 20 273V281Z", k.d) + laces(255, 263, "#fff8f0", 7) + sole("#fff8f0"),
  canvas: (k) => shape(shaft(234), k.c) + shape("M-20 281Q-20 268 0 268Q20 268 20 281Z", "#fff8f0") + laces(240, 262, "#fff8f0", 7) + round(k.s * 13, 246, 5, "#fff8f0") + sole("#fff8f0") + line("M-22 282H22", k.d, 2),
  skate: (k) => shape(upper(249, 22), k.c) + line("M-21 270Q-6 270 4 262T21 266", "#fff8f0", 3.5) + laces(254, 262, k.d, 8) + sole("#fff8f0", 9, 24),
  checkered: (k) => shape(upper(252), k.fill) + shape("M-9 252H9L7 262H-7Z", k.d) + sole("#fff8f0"),
  runners: (k) => shape(upper(250), k.c) + line("M-15 262L-7 276M-7 259L1 273", k.d, 4) + laces(254, 261, "#fff8f0", 6) + soft("M-22 285V279Q0 274 22 279V285Z", k.d, 3),
  loafers: (k) => shape(upper(258), k.c) + box(-13, 264, 26, 7, 2, k.d) + sole(darker(k.c, .5), 5, 22),
  mary: (k) => shape("M-20 282V271Q-20 262 -13 262Q0 278 13 262Q20 262 20 271V282Z", k.c) + strip("M-17 259H17", k.c, 5) + round(k.s * 11, 259, 3, k.m) + sole(k.d, 6, 22),
  marychunk: (k) => shape("M-20 274V262Q-20 254 -13 254Q0 270 13 254Q20 254 20 262V274Z", k.c) + strip("M-17 250H17M-17 242H17", k.c, 5) + sole(k.d, 14, 23) + line("M-22 280H22", mixColor(k.d, "#ffffff", .2), 2),
  heels: (k) => shape("M-15 268Q0 282 15 268Q17 280 7 286H-7Q-17 280 -15 268Z", k.c) + strip("M-15 256H15", k.c, 4),
  boots: (k) => shape(shaft(226), k.c) + laces(232, 266, k.d, 7) + line("M0 230V268", k.d, 2) + sole(k.d, 9, 25) + box(-20, 224, 40, 6, 3, mixColor(k.c, "#ffffff", .16)),
  platforms: (k) => shape("M-18 212H18V252Q23 258 23 272H-23Q-23 258 -18 252Z", k.c) + [222, 236, 250].map((y) => strip("M-18 " + y + "H18", k.d, 5) + box(k.s * 9 - 4, y - 4, 8, 8, 1.5, "none", 'stroke="' + k.m + '" stroke-width="2.4"')).join("") + sole(k.d, 17, 25) + line("M-22 279H22", mixColor(k.d, "#ffffff", .25), 2.5),
  chelsea: (k) => shape(shaft(238), k.c) + shape("M" + k.s * 8 + " 240H" + k.s * 18 + "V260H" + k.s * 11 + "Z", k.d) + sole(darker(k.c, .5), 6, 23),
  cowboy: (k) => shape("M-19 214Q-10 224 0 214Q10 224 19 214L17 262Q21 270 12 286H-12Q-21 270 -17 262Z", k.c) + line("M-9 230Q0 244 9 230M-9 242Q0 256 9 242", k.d, 3) + sole(k.d, 4, 15),
  rain: (k) => shape(shaft(222), k.c) + line("M" + -k.s * 11 + " 230V252", "#ffffff", 4, 'opacity=".55"') + box(-20, 222, 40, 6, 3, k.d) + sole(k.d, 7, 24),
  uggs: (k) => shape(shaft(238, 21), k.c) + scallopEdge(-22, 22, 236, "#fff3e2") + line("M0 246V276", k.d, 2.5) + sole(k.d, 6, 26),
  slides: (k) => oval(0, 276, 18, 9, k.skin) + soft("M-19 276Q0 256 19 276L18 280Q0 266 -18 280Z", k.c, 4) + sole(k.d, 7, 22),
  sandals: (k) => oval(0, 275, 17, 10, k.skin) + strip("M-16 280Q0 262 16 280M-15 256H15M0 257V268", k.c, 5) + sole(k.d, 6, 21),
  crocs: (k) => shape(upper(254, 23), k.c) + [[-10, 264], [0, 261], [10, 264], [-6, 271], [6, 271]].map(([x, y]) => round(x, y, 2.4, k.d)).join("") + sole(k.d, 5, 24),
  bunnies: (k) => shape(upper(258, 23), k.c) + both((n) => oval(n * 8, 252, 4.5, 11, k.c, 'transform="rotate(' + n * 12 + " " + n * 8 + ' 258)"')) + both((n) => round(n * 7, 268, 2, "#1a1620")) + oval(0, 273, 2.6, 2, "#ff7fb6") + sole(k.d, 4, 23),
  barefoot: (k) => oval(0, 277, 17, 10, k.skin) + [-9, -3, 3, 9].map((x) => line("M" + x + " 283v2", k.shade, 2)).join("")
};

/* Things worn over clothes */
const belts = {
  none: null,
  plain: (k) => strip("M" + -(k.b.hip + 2) + " 168H" + (k.b.hip + 2), k.c, 10) + box(-8, 161, 16, 14, 3, "none", 'stroke="' + k.m + '" stroke-width="3.5"'),
  studs: (k) => strip("M" + -(k.b.hip + 2) + " 168H" + (k.b.hip + 2), k.c, 12) + Array.from({ length: 9 }, (_, n) => { const x = (n - 4) * k.b.hip / 4.6; return shape("M" + (x - 4) + " 168L" + x + " 164L" + (x + 4) + " 168L" + x + " 172Z", k.m); }).join(""),
  double: (k) => strip("M" + -(k.b.hip + 2) + " 163H" + (k.b.hip + 2), k.c, 6) + strip("M" + -(k.b.hip + 3) + " 172Q0 186 " + (k.b.hip + 3) + " 172", k.c, 7) + round(0, 179, 4, k.m),
  chain: (k) => strip("M" + -(k.b.hip + 2) + " 167H" + (k.b.hip + 2), k.c, 7) + line("M12 170Q" + (k.b.hip - 4) + " 226 " + (k.b.hip + 1) + " 172", k.m, 4, 'stroke-dasharray="4 6"') + line("M20 170Q" + (k.b.hip - 6) + " 208 " + (k.b.hip - 2) + " 172", k.m, 3),
  sash: (k) => strip("M" + -(k.b.hip + 2) + " 166H" + (k.b.hip + 2), k.c, 12) + at(-(k.b.hip - 8), 168, soft("M0 0L-17 -9V9ZM0 0L15 -9V9Z", k.c, 5) + line("M-2 6L-9 32M3 6L6 30", k.c, 7) + round(0, 0, 5, k.d)),
  fanny: (k) => strip("M" + -(k.b.hip + 2) + " 166H" + (k.b.hip + 2), k.d, 6) + soft("M-24 162H24L20 184Q0 192 -20 184Z", k.c, 6) + line("M-18 170H18", k.d, 3)
};
const bags = {
  none: null,
  crossbody: (k) => strip("M" + -(k.b.sh - 18) + " 67L" + (k.b.hip - 2) + " 172", k.d, 6) + box(k.b.hip - 20, 166, 36, 30, 8, k.c) + strip("M" + (k.b.hip - 20) + " 178H" + (k.b.hip + 16), k.d, 4) + round(k.b.hip - 2, 181, 3.4, k.m),
  sling: (k) => strip("M" + (k.b.sh - 14) + " 67L" + -(k.b.hip + 3) + " 160", k.c, 15) + '<g transform="rotate(-42 6 104)">' + box(-18, 94, 44, 22, 8, k.d) + line("M-10 101H16", k.m, 2.5) + "</g>",
  tote: (k) => strip("M" + (k.b.sh - 12) + " 68Q" + (k.b.sh + 14) + " 100 " + (k.b.sh + 12) + " 150M" + (k.b.sh - 4) + " 72Q" + (k.b.sh + 28) + " 104 " + (k.b.sh + 28) + " 150", k.d, 5) + box(k.b.sh - 2, 148, 46, 50, 5, k.c) + heart(k.b.sh + 21, 172, .9, k.d),
  backpack: (k) => both((s) => strip("M" + s * (k.b.sh - 20) + " 67L" + s * (k.b.sh - 18) + " 142", k.c, 11) + box(s * (k.b.sh - 19) - 7, 106, 14, 7, 2, k.d)),
  baguette: (k) => strip("M" + (k.b.sh - 12) + " 68Q" + (k.b.sh + 16) + " 88 " + (k.b.sh + 6) + " 116", k.d, 5) + soft("M" + (k.b.sh - 22) + " 116H" + (k.b.sh + 26) + "L" + (k.b.sh + 22) + " 140H" + (k.b.sh - 18) + "Z", k.c, 7) + box(k.b.sh - 4, 122, 14, 10, 3, k.m),
  messenger: (k) => strip("M" + (k.b.sh - 18) + " 67L" + -(k.b.hip - 4) + " 172", k.d, 9) + box(-(k.b.hip + 22), 162, 50, 38, 6, k.c) + box(-(k.b.hip + 22), 162, 50, 20, 6, k.d) + [[-14, 190], [2, 192], [14, 188]].map(([x, y], n) => round(-(k.b.hip - 3) + x, y, 4, ["#f0308f", "#fbcb55", "#a6dd3c"][n])).join(""),
  heart: (k) => strip("M" + -(k.b.sh - 18) + " 67L" + (k.b.hip - 2) + " 168", k.m, 3, 'stroke-dasharray="4 3"') + heart(k.b.hip, 182, 1.5, k.c)
};
const wrists = {
  none: null,
  watch: (k) => strip(along(k.b, -1, .84, .95), k.c, 24) + round(...armAt(k.b, -1, .9), 7.5, "#fff8f0", 'stroke="' + k.m + '" stroke-width="3"') + at(...armAt(k.b, -1, .9), line("M0 0V-4M0 0H3", "#1a1620", 1.6)),
  beads: (k) => both((s) => [-10, -5, 0, 5, 10].map((x, n) => { const [ax, ay] = armAt(k.b, s, .92); return round(ax + x, ay + (n % 4 ? 2 : 0), 3.6, n % 2 ? k.c : k.d); }).join("")),
  jelly: (k) => both((s) => [["#1a1620", .72], [k.c, .79], ["#a6dd3c", .86], ["#f0308f", .93]].map(([fill, t]) => strip(along(k.b, s, t, t + .05), fill, 24)).join("")),
  spikes: (k) => both((s) => strip(along(k.b, s, .76, .94), "#1a1620", 25) + [-8, 0, 8].map((x) => { const [ax, ay] = armAt(k.b, s, .85); return shape("M" + (ax + x - 3.5) + " " + (ay + 3) + "L" + (ax + x) + " " + (ay - 6) + "L" + (ax + x + 3.5) + " " + (ay + 3) + "Z", k.m); }).join("")),
  warmers: (k) => both((s) => Array.from({ length: 6 }, (_, n) => strip(along(k.b, s, .5 + n * .085, .5 + (n + 1) * .085 + .01), n % 2 ? k.d : k.c, 25)).join("")),
  gloves: (k) => both((s) => strip(along(k.b, s, .9, 1.04), k.c, 23) + round(...handAt(k.b, s), 12.5, k.c)),
  fingerless: (k) => both((s) => strip(along(k.b, s, .72, 1.08), k.c, 23)),
  bangles: (k) => both((s) => [.78, .85, .92].map((t) => strip(along(k.b, s, t, t + .025), k.m, 25)).join("")),
  scrunchie: (k) => { const [x, y] = armAt(k.b, -1, .9); return [-10, -5, 0, 5, 10].map((n) => round(x + n, y + Math.abs(n) * .12, 6, k.c)).join("") + [-7, 2, 9].map((n) => round(x + n, y, 2, k.d)).join(""); },
  cuffs: (k) => both((s) => strip(along(k.b, s, .82, .94), k.m, 25) + strip(along(k.b, s, .87, .89), darker(k.m, .3), 25))
};
const neckwear = {
  none: null,
  tie: (k) => soft("M-7 72H7L4 84H-4Z", k.d, 3) + soft("M-4 84H4L10 138L0 150L-10 138Z", k.fill, 3), skinny: (k) => soft("M-5 74H5L3 84H-3Z", k.d, 3) + soft("M-3 84H3L5 140L0 148L-5 140Z", k.fill, 2),
  loose: (k) => '<g transform="rotate(8 0 80)">' + soft("M-8 88H8L5 100H-5Z", k.d, 3) + soft("M-4 100H4L10 146L0 158L-10 146Z", k.fill, 3) + "</g>" + strip("M-23 68L-6 90M23 68L6 90", k.c, 6),
  bow: (k) => at(0, 78, soft("M0 0L-21 -11V11ZM0 0L21 -11V11Z", k.fill, 6) + round(0, 0, 5.5, k.d)), ribbon: (k) => at(0, 80, soft("M0 0Q-12 -14 -20 -6T0 0ZM0 0Q12 -14 20 -6T0 0Z", k.c, 5) + line("M-2 3L-10 30M2 3L10 30", k.c, 5) + round(0, 0, 4, k.d)),
  scarf: (k) => soft("M-31 66Q0 86 31 66L30 80Q0 98 -30 80Z", k.fill, 8) + soft("M10 84L26 80L32 132H14Z", k.fill, 5) + line("M17 138v7M24 138v7M30 138v7", k.d, 3), bandana: (k) => soft("M-28 67Q0 80 28 67L0 108Z", k.fill, 6) + [[-10, 80], [10, 80], [0, 92]].map(([x, y]) => round(x, y, 2.4, k.d)).join(""),
  lei: (k) => [-26, -20, -11, 0, 11, 20, 26].map((x, n) => flower(x, 70 + (26 - Math.abs(x)) * 1.15, 8, n % 2 ? k.c : k.d, "#fbcb55")).join(""), ruff: (k) => scallopEdge(-32, 32, 68, k.c) + scallopEdge(-26, 26, 66, k.d),
  headset: (k) => strip("M-26 74Q-30 60 -20 58M26 74Q30 60 20 58", k.d, 6) + both((s) => box(s * 27 - 9, 68, 18, 26, 8, k.c))
};
// In the right hand.
const holdings = {
  none: null,
  phone: (k) => box(-9, -26, 20, 34, 5, "#1a1620") + box(-6, -23, 14, 28, 3, k.c), coffee: (k) => soft("M-9 -24H11L8 8H-6Z", "#fff8f0", 3) + box(-8, -14, 18, 12, 2, k.c) + box(-11, -31, 24, 8, 3, "#6e4428"),
  boba: (k) => line("M6 -44L2 -8", k.d, 5) + soft("M-10 -26H12L9 8H-7Z", k.c, 3) + box(-13, -31, 28, 7, 3, "#fff8f0") + [[-3, 2], [3, 3], [0, -4], [6, -3]].map(([x, y]) => round(x, y, 3, "#3a221b")).join(""),
  flowers: (k) => shape("M-13 -22H15L3 14H-1Z", "#fff8f0", 'stroke="#fff8f0" stroke-width="4" stroke-linejoin="round"') + [[-11, -30, 9], [13, -30, 9], [1, -40, 10], [1, -26, 9]].map(([x, y, r], n) => flower(x, y, r, n % 2 ? k.c : k.d, "#fbcb55")).join(""),
  rose: (k) => line("M0 14V-26", "#3f9c86", 4) + soft("M0 -8Q12 -16 14 -6Q6 -2 0 -8Z", "#3f9c86", 2) + round(0, -34, 11, k.c) + line("M-5 -35Q0 -42 5 -36T-1 -30", k.d, 3),
  bear: (k) => both((s) => round(s * 10 + 2, -32, 6, k.c)) + round(2, -20, 15, k.c) + oval(2, 6, 12, 15, k.c) + oval(2, -16, 6, 5, k.d) + both((s) => round(s * 6 + 2, -23, 2, "#1a1620")) + round(2, -18, 2, "#1a1620"),
  camera: (k) => box(-16, -14, 36, 26, 6, k.c) + box(-6, -20, 16, 8, 3, k.d) + round(2, -1, 9, "#1a1620") + round(2, -1, 5, "#6fa5e8") + round(14, -8, 2.4, "#fbcb55"),
  icecream: (k) => soft("M-8 -14H12L2 14Z", "#d9a06a", 3) + line("M-4 -10L6 2M8 -10L-2 2", "#a8673b", 1.8) + round(2, -23, 12, k.c) + round(2, -36, 9, k.d) + round(2, -46, 3.5, "#c9263a"),
  balloon: (k) => line("M0 6Q14 -40 6 -96", "#8d8896", 1.8) + heart(6, -112, 2.3, k.c) + line("M-9 -122q3 -6 8 -6", "#ffffff", 4, 'opacity=".6"'),
  book: (k) => box(-15, -26, 32, 38, 3, k.c) + box(-15, -26, 6, 38, 2, k.d) + box(-4, -17, 15, 7, 2, "#fff8f0"),
  guitar: (k) => '<g transform="rotate(16)">' + box(-3, -112, 7, 74, 2, "#6e4428") + box(-6, -124, 13, 15, 3, "#3a221b") + soft("M-15 -34Q-6 -46 0 -36Q8 -46 17 -32Q10 -20 20 -4Q20 16 0 16T-18 -4Q-10 -20 -15 -34Z", k.c, 3) + round(1, -12, 6, k.d) + line("M0 -110V4", "#fff8f0", 1.4) + "</g>",
  skateboard: (k) => '<g transform="rotate(7)">' + box(-10, -62, 24, 92, 12, k.c) + box(-6, -50, 16, 8, 2, "#1a1620") + box(-6, 12, 16, 8, 2, "#1a1620") + '<g transform="translate(2 -16) scale(.62)">' + emblems.bolt(k.d) + "</g></g>",
  gift: (k) => box(-16, -22, 36, 32, 4, k.c) + box(-2, -22, 8, 32, 0, k.d) + at(2, -26, soft("M0 0L-13 -9V5ZM0 0L13 -9V5Z", k.d, 4)), wand: (k) => line("M0 12L6 -34", k.d, 5) + star(7, -44, 13, k.c), mic: (k) => line("M0 14V-14", "#1a1620", 8) + round(0, -23, 11, k.c) + line("M-7 -26H7M-8 -20H8", k.d, 2)
};

/* Everything the tray offers. The first choice of each list is the fallback for anything unknown.
   group and sub are the two rows of tabs, "view" is what the camera frames, "crop" what a tile shows. */
const names = Object.keys;
const crops = {
  head: "-104 -122 208 200", cheeks: "-64 -30 128 90", eyes: "-60 -42 120 84", liner: "-66 -48 132 92", brows: "-60 -52 120 80", mouth: "-34 12 68 52", nose: "-34 -16 68 56", ears: "-104 -80 208 160", lips: "-34 18 68 42",
  top: "-96 46 192 142", dress: "-104 50 208 220", bottom: "-84 152 168 136", legs: "-60 164 120 126", shoes: "-58 206 116 86", waist: "-68 138 136 76", bag: "-104 54 208 160", wrist: "-92 128 60 60", hand: "22 78 104 104", tall: "2 36 156 156", neck: "-56 46 112 112", print: "-42 84 84 64", build: "-104 -122 208 414"
};
const lookParts = [
  { key: "skin", group: "Body", sub: "Body", label: "Skin", colors: skinTones, view: "head" }, { key: "build", group: "Body", sub: "Body", label: "Build", choices: names(builds), crop: "build", view: "body" },
  { key: "head", group: "Body", sub: "Head", label: "Head", choices: names(heads), view: "head" }, { key: "ears", group: "Body", sub: "Head", label: "Ears", choices: names(earStyles), view: "head" },
  { key: "hairColor", group: "Hair", sub: "Front", label: "Hair color", colors: hairTones, view: "head" }, { key: "hair", group: "Hair", sub: "Front", label: "Front", choices: ["none", ...names(shortCuts), ...names(hairStyles).filter((id) => id !== "none" && !shortCuts[id])], view: "head" },
  { key: "hairBack", group: "Hair", sub: "Back", label: "Back", choices: names(hairBacks), crop: "hairback", view: "hair" },
  { key: "hairColor2", group: "Hair", sub: "Dye", label: "Second color", colors: hairTones, view: "hair" }, { key: "hairMix", group: "Hair", sub: "Dye", label: "Second color", choices: names(hairMixes), view: "hair" }, { key: "hairShine", group: "Hair", sub: "Dye", label: "Shine", choices: names(hairShines), view: "hair" },
  { key: "beard", group: "Hair", sub: "Beard", label: "Beard", choices: names(beardStyles), view: "head" }, { key: "clipColor", group: "Hair", sub: "Clips", label: "Clip color", colors: clothTones, view: "head" }, { key: "clip", group: "Hair", sub: "Clips", label: "Hair clip", choices: names(clips), view: "head" },
  { key: "eyeColor", group: "Face", sub: "Eyes", label: "Eye color", colors: eyeTones, view: "eyes" }, { key: "eyes", group: "Face", sub: "Eyes", label: "Eyes", choices: eyeStyles.filter((id) => id !== "lashes"), crop: "eyes", view: "eyes" }, { key: "lashes", group: "Face", sub: "Eyes", label: "Lashes", choices: names(lashStyles), crop: "eyes", view: "eyes" },
  { key: "linerColor", group: "Face", sub: "Eyeliner", label: "Eyeliner color", colors: makeupTones, view: "eyes" }, { key: "liner", group: "Face", sub: "Eyeliner", label: "Eyeliner", choices: names(linerStyles), crop: "liner", view: "eyes" },
  { key: "brows", group: "Face", sub: "Brows", label: "Brows", choices: names(browStyles), crop: "brows", view: "eyes", tile: { hair: "middle", hat: "none" } }, { key: "nose", group: "Face", sub: "Nose", label: "Nose", choices: names(noseStyles), crop: "nose", view: "face" },
  { key: "mouth", group: "Face", sub: "Mouth", label: "Mouth", choices: names(mouthStyles), crop: "mouth", view: "face" },
  { key: "cheekColor", group: "Face", sub: "Cheeks", label: "Blush color", colors: cheekTones, view: "face" }, { key: "cheeks", group: "Face", sub: "Cheeks", label: "Blush", choices: names(cheekStyles), crop: "cheeks", view: "face" }, { key: "marks", group: "Face", sub: "Cheeks", label: "Freckles and marks", choices: names(markStyles), crop: "cheeks", view: "eyes" },
  { key: "makeupColor", group: "Face", sub: "Makeup", label: "Eye makeup color", colors: makeupTones, view: "eyes" }, { key: "makeup", group: "Face", sub: "Makeup", label: "Eye makeup", choices: names(makeupStyles), crop: "eyes", view: "eyes" }, { key: "lipColor", group: "Face", sub: "Mouth", label: "Lip color", colors: lipTones, view: "eyes" },
  { key: "paintColor", group: "Face", sub: "Stickers", label: "Sticker color", colors: makeupTones, view: "eyes" }, { key: "paint", group: "Face", sub: "Stickers", label: "Sticker", choices: names(paintStyles), crop: "cheeks", view: "face" },
  { key: "topColor", group: "Clothes", sub: "Tops", label: "Color", colors: clothTones, view: "top" }, { key: "top", group: "Clothes", sub: "Tops", label: "Top", choices: names(tops).filter((id) => !tops[id].dress), crop: "top", view: "body", alone: true },
  { key: "trimColor", group: "Clothes", sub: "Tops", label: "Second color", colors: trimTones, view: "top" }, { key: "topFabric", group: "Clothes", sub: "Tops", label: "Pattern", choices: names(fabrics), crop: "top", view: "top", alone: true }, { key: "print", group: "Clothes", sub: "Tops", label: "Print", choices: ["none", ...names(emblems)], crop: "print", view: "top", alone: true }, { key: "tuck", group: "Clothes", sub: "Tops", label: "Tuck", choices: ["auto", "in", "out"], crop: "waist", view: "top" },
  { key: "dressColor", group: "Clothes", sub: "Dresses", label: "Color", colors: clothTones, view: "body" }, { key: "dress", group: "Clothes", sub: "Dresses", label: "Dress", choices: ["none", ...names(tops).filter((id) => tops[id].dress)], crop: "dress", view: "body", alone: true }, { key: "under", group: "Clothes", sub: "Dresses", label: "Under the dress", choices: ["bare", "bottoms"], crop: "dress", view: "body", alone: true, tile: { dress: "sundress" } }, { key: "dressFabric", group: "Clothes", sub: "Dresses", label: "Pattern", choices: names(fabrics), crop: "dress", view: "body", alone: true, tile: { dress: "sundress" } },
  { key: "outerColor", group: "Clothes", sub: "Jackets", label: "Color", colors: clothTones, view: "top" }, { key: "outer", group: "Clothes", sub: "Jackets", label: "Jacket", choices: names(outers), crop: "bag", view: "body", alone: true }, { key: "outerColor2", group: "Clothes", sub: "Jackets", label: "Second color", colors: trimTones, view: "top" }, { key: "outerFabric", group: "Clothes", sub: "Jackets", label: "Pattern", choices: names(fabrics), crop: "bag", view: "top", alone: true, tile: { outer: "flannel" } }, { key: "pin", group: "Clothes", sub: "Jackets", label: "Pin", choices: ["none", ...names(emblems)], crop: "print", view: "top", alone: true },
  { key: "bottomColor", group: "Clothes", sub: "Bottoms", label: "Color", colors: clothTones, view: "legs" }, { key: "bottom", group: "Clothes", sub: "Bottoms", label: "Bottoms", choices: names(bottoms), crop: "bottom", view: "body", alone: true }, { key: "bottomColor2", group: "Clothes", sub: "Bottoms", label: "Second color", colors: trimTones, view: "legs" }, { key: "bottomFabric", group: "Clothes", sub: "Bottoms", label: "Pattern", choices: names(fabrics), crop: "bottom", view: "legs", alone: true },
  { key: "legsColor", group: "Clothes", sub: "Socks", label: "Color", colors: clothTones, view: "legs" }, { key: "legs", group: "Clothes", sub: "Socks", label: "Socks and tights", choices: names(legwear), crop: "legs", view: "legs", alone: true }, { key: "legsColor2", group: "Clothes", sub: "Socks", label: "Second color", colors: trimTones, view: "legs" },
  { key: "shoesColor", group: "Clothes", sub: "Shoes", label: "Color", colors: clothTones, view: "feet" }, { key: "shoes", group: "Clothes", sub: "Shoes", label: "Shoes", choices: names(shoes), crop: "shoes", view: "feet", alone: true }, { key: "shoesColor2", group: "Clothes", sub: "Shoes", label: "Second color", colors: trimTones, view: "feet" },
  { key: "hatColor", group: "Extras", sub: "Hats", label: "Color", colors: clothTones, view: "head" }, { key: "hat", group: "Extras", sub: "Hats", label: "Hat", choices: names(hats), view: "head" },
  { key: "glassesColor", group: "Extras", sub: "Glasses", label: "Color", colors: clothTones, view: "eyes" }, { key: "glasses", group: "Extras", sub: "Glasses", label: "Glasses", choices: names(glassesStyles), view: "eyes" },
  { key: "metal", group: "Extras", sub: "Jewelry", label: "Metal", colors: metalTones, view: "head" }, { key: "necklace", group: "Extras", sub: "Jewelry", label: "Necklace", choices: names(necklaces), crop: "neck", view: "top", alone: true }, { key: "earrings", group: "Extras", sub: "Jewelry", label: "Earrings", choices: names(earringStyles), crop: "ears", view: "head" },
  { key: "wristColor", group: "Extras", sub: "Jewelry", label: "Wrist color", colors: clothTones, view: "top" }, { key: "wrist", group: "Extras", sub: "Jewelry", label: "Wrists", choices: names(wrists), crop: "wrist", view: "top", alone: true },
  { key: "noseRing", group: "Extras", sub: "Piercings", label: "Nose", choices: names(noseRings), crop: "nose", view: "face" }, { key: "lipRing", group: "Extras", sub: "Piercings", label: "Lip", choices: names(lipRings), crop: "lips", view: "eyes" }, { key: "browRing", group: "Extras", sub: "Piercings", label: "Brow", choices: names(browRings), crop: "brows", view: "eyes" },
  { key: "neckColor", group: "Extras", sub: "Neck", label: "Color", colors: clothTones, view: "top" }, { key: "neck", group: "Extras", sub: "Neck", label: "Ties and scarves", choices: names(neckwear), crop: "neck", view: "top", alone: true }, { key: "neckFabric", group: "Extras", sub: "Neck", label: "Pattern", choices: names(fabrics), crop: "neck", view: "top", alone: true, tile: { neck: "scarf" } },
  { key: "beltColor", group: "Extras", sub: "Belts", label: "Color", colors: clothTones, view: "legs" }, { key: "belt", group: "Extras", sub: "Belts", label: "Belt", choices: names(belts), crop: "waist", view: "legs", alone: true },
  { key: "bagColor", group: "Extras", sub: "Bags", label: "Color", colors: clothTones, view: "body" }, { key: "bag", group: "Extras", sub: "Bags", label: "Bag", choices: names(bags), crop: "bag", view: "body", alone: true },
  { key: "heldColor", group: "Extras", sub: "Holding", label: "Color", colors: clothTones, view: "body" }, { key: "held", group: "Extras", sub: "Holding", label: "Holding", choices: names(holdings), crop: "hand", view: "body", alone: true }
];
crops.hairback = "-130 -122 260 310";
const starterLook = {
  skin: "s3", build: "regular", head: "square", ears: "round", hairColor: "brown", hair: "crop", hairBack: "same", hairColor2: "copper", hairMix: "none", hairShine: "none", beard: "none", clipColor: "pink", clip: "none",
  eyeColor: "ink", eyes: "round", lashes: "none", brows: "soft", nose: "oval", mouth: "smile", cheekColor: "own", cheeks: "round", marks: "none", linerColor: "black", liner: "none", makeupColor: "black", makeup: "none", lipColor: "none", paintColor: "pink", paint: "none",
  topColor: "own", top: "tee", trimColor: "auto", topFabric: "solid", print: "none", tuck: "auto", dressColor: "pink", dress: "none", dressFabric: "solid", under: "bare", outerColor: "denim", outer: "none", outerColor2: "auto", outerFabric: "solid", pin: "none",
  bottomColor: "denim", bottom: "jeans", bottomColor2: "auto", bottomFabric: "solid", legsColor: "white", legs: "none", legsColor2: "auto", shoesColor: "white", shoes: "sneakers", shoesColor2: "auto",
  hatColor: "yellow", hat: "none", glassesColor: "ink", glasses: "none", metal: "silver", necklace: "none", earrings: "none", wristColor: "black", wrist: "none", noseRing: "none", lipRing: "none", browRing: "none",
  neckColor: "red", neck: "none", neckFabric: "solid", beltColor: "black", belt: "none", bagColor: "tan", bag: "none", heldColor: "pink", held: "none"
};
// What a tile draws on its bare stand: only the pieces it is about.
const tileShows = { Tops: ["top"], Dresses: ["dress"], Jackets: ["outer"], Bottoms: ["bottom"], Socks: ["legs"], Shoes: ["shoes"], Neck: ["neck"], Belts: ["belt"], Bags: ["bag"], Holding: ["held"], Jewelry: ["necklace", "wrist"] };
const tileShowsMore = { under: ["dress", "bottom"], tuck: ["top", "bottom"], pin: ["outer", "top", "pin"], outerFabric: ["outer"], necklace: ["necklace"], wrist: ["wrist"] };
const tilePieces = (part) => tileShowsMore[part.key] ?? tileShows[part.sub];
// Colors that also belong on a tab about something else.
const alsoColors = { Back: ["hairColor"], Beard: ["hairColor"], Dye: ["hairColor"], Brows: ["hairColor"] };
// The piece each color belongs to. Taking the color off takes the piece off, and any color puts it back.
const colorOf = { hairColor: "hair", linerColor: "liner", hairColor2: "hairMix", clipColor: "clip", cheekColor: "cheeks", makeupColor: "makeup", paintColor: "paint", dressColor: "dress", outerColor: "outer", legsColor: "legs", hatColor: "hat", glassesColor: "glasses", wristColor: "wrist", neckColor: "neck", beltColor: "belt", bagColor: "bag", heldColor: "held" };
const subsOf = (group) => [...new Set(lookParts.filter((part) => part.group === group).map((part) => part.sub))];
const lookGroups = [...new Set(lookParts.map((part) => part.group))];
const partIds = (part) => part.choices ?? names(part.colors);
const partFor = (key) => lookParts.find((part) => part.key === key);
const hasLips = (mouth) => Boolean(Object.hasOwn(mouthStyles, mouth) && mouthStyles[mouth].includes('"L"'));
const withLips = (art) => {
  const first = art.slice(0, art.indexOf(">") + 1), drawn = first.includes('stroke="K"');
  const under = drawn ? first.replace('stroke="K"', 'stroke="L"').replace(/stroke-width="[\d.]+"/, 'stroke-width="12"') : first.replace('fill="K"', 'fill="L" stroke="L" stroke-width="7" stroke-linejoin="round"');
  return under + (drawn ? art.replace(/stroke-width="[\d.]+"/, 'stroke-width="3"') : art);
};
const knownPart = (part, id) => partIds(part).includes(id) || Boolean(part.colors) && isCustom(id);

// Before clothes were separate pieces, one "top" also stood for a jacket, a tie or a bag.
const oldTops = {
  crew: { top: "tee" }, vee: { top: "vneck" }, turtle: { top: "turtleneck" }, collar: { top: "button" }, stripes: { top: "longsleeve", topFabric: "stripes" }, straps: { top: "tee", topColor: "white", bottom: "overalls" },
  double: { top: "tee" }, sling: { top: "tee", bag: "sling", bagColor: "black" }, fishnet: { top: "mesh" }, tie: { top: "button", topColor: "white", neck: "tie" }, bowtie: { top: "button", topColor: "white", neck: "bow" },
  leather: { top: "tee", topColor: "charcoal", outer: "leather", outerColor: "black" }, vest: { top: "tee", topColor: "black", outer: "vest" }, plaid: { top: "tee", topColor: "white", outer: "flannel", outerFabric: "plaid" }
};
// Turns whatever is stored into a complete, known look. Null stays null: that person is still undressed.
function readLook(stored) {
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return null;
  const old = Object.hasOwn(oldTops, stored.top) ? oldTops[stored.top] : null;
  const given = { ...stored, ...old };
  if (old?.outer && old.outer !== "leather") Object.assign(given, { outerColor: stored.topColor, outerColor2: stored.trimColor });
  if (old?.neck) given.neckColor = stored.trimColor === "auto" ? stored.topColor : stored.trimColor;
  if (old?.bottom) given.bottomColor = stored.topColor;
  if (given.eyes === "lashes") Object.assign(given, { eyes: "round", lashes: "top" });
  // Lips used to come with the mouth, and only a color was stored. A look from then keeps the lips it was drawn with.
  given.lipColor ??= hasLips(given.mouth) ? "natural" : "none";
  return Object.fromEntries(lookParts.map((part) => [part.key, knownPart(part, given[part.key]) ? given[part.key] : starterLook[part.key]]));
}
// Only what differs from the plain starter is stored, which keeps a look well under the size the database allows.
const packLook = (look) => look && Object.fromEntries(Object.entries(look).filter(([key, id]) => starterLook[key] !== id || key === "skin" || key === "lipColor"));

/* Starting points: a set of separate pieces to pull apart, never one costume. The face and hair stay as they are. */
const ideas = {
  "band practice": { top: "tee", topColor: "black", print: "skull", outer: "leather", outerColor: "black", bottom: "ripped", bottomColor: "charcoal", shoes: "canvas", shoesColor: "black", belt: "studs", held: "guitar", heldColor: "cherry" },
  "2009 forever": { top: "layered", topColor: "black", trimColor: "hotPink", print: "broken", bottom: "skinny", bottomColor: "black", shoes: "checkered", shoesColor: "white", shoesColor2: "black", belt: "studs", wrist: "jelly", wristColor: "purple" },
  "scene kid": { top: "hoodie", topColor: "hotPink", trimColor: "black", topFabric: "zebra", bottom: "skinny", bottomColor: "lime", shoes: "canvas", shoesColor: "black", wrist: "warmers", wristColor: "black" },
  "front row": { top: "mesh", topColor: "black", bottom: "pleated", bottomColor: "red", bottomFabric: "tartan", legs: "fishnet", legsColor: "black", shoes: "platforms", shoesColor: "black", wrist: "spikes", outer: "vest", outerColor: "denim" },
  "velvet hour": { dress: "slip", dressColor: "black", outer: "cardigan", outerColor: "burgundy", legs: "sheer", legsColor: "black", shoes: "marychunk", shoesColor: "black", neck: "ribbon", neckColor: "black" },
  "sunday coffee": { top: "turtleneck", topColor: "cream", outer: "trench", outerColor: "tan", bottom: "jeans", shoes: "loafers", shoesColor: "brown", held: "coffee", heldColor: "brown" },
  "movie night": { top: "hoodie", topColor: "grey", bottom: "joggers", bottomColor: "charcoal", shoes: "bunnies", shoesColor: "white" },
  "beach day": { top: "button", topColor: "sky", topFabric: "daisies", bottom: "shorts", bottomColor: "white", shoes: "slides", shoesColor: "yellow", held: "icecream", heldColor: "pink", neck: "lei", neckColor: "hotPink" },
  "market run": { top: "baby", topColor: "butter", bottom: "overalls", bottomColor: "denim", shoes: "sneakers", bag: "tote", bagColor: "cream", held: "flowers", heldColor: "coral" },
  "library date": { top: "button", topColor: "white", outer: "sweatervest", outerColor: "forest", outerFabric: "argyle", bottom: "pleated", bottomColor: "khaki", legs: "knee", legsColor: "white", shoes: "mary", shoesColor: "brown", held: "book", heldColor: "rust" },
  "rainy walk": { top: "longsleeve", topColor: "white", topFabric: "stripes", trimColor: "navy", outer: "raincoat", outerColor: "yellow", bottom: "skinny", bottomColor: "navy", shoes: "rain", shoesColor: "red" },
  "dress up": { top: "button", topColor: "white", outer: "blazer", outerColor: "ink", bottom: "wide", bottomColor: "ink", shoes: "loafers", shoesColor: "black", neck: "tie", neckColor: "burgundy", held: "rose", heldColor: "red" }
};
const outfitKeys = lookParts.filter((part) => part.group === "Clothes" || ["Belts", "Bags", "Holding", "Neck"].includes(part.sub) || part.key === "wrist" || part.key === "wristColor").map((part) => part.key);
const wearIdea = (id) => ({ ...Object.fromEntries(outfitKeys.map((key) => [key, starterLook[key]])), ...ideas[id] });

/* Shuffling. Colors come from sets that already go together, so a random look still looks chosen. */
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const colorSets = [
  ["black", "charcoal", "burgundy", "black", "silver"], ["cream", "denim", "brown", "tan", "red"], ["white", "navy", "mustard", "white", "navy"], ["lavender", "white", "purple", "white", "yellow"], ["babyPink", "denim", "white", "red", "red"],
  ["forest", "khaki", "brown", "brown", "cream"], ["black", "hotPink", "lime", "black", "hotPink"], ["sky", "white", "navy", "white", "orange"], ["rust", "cream", "olive", "brown", "mustard"], ["red", "black", "charcoal", "black", "white"],
  ["mint", "lavender", "white", "pink", "yellow"], ["navy", "grey", "charcoal", "white", "coral"], ["butter", "olive", "denim", "tan", "green"], ["plum", "black", "mauve", "black", "gold"]
];
const colorSlots = { topColor: 0, dressColor: 0, bottomColor: 1, outerColor: 2, shoesColor: 3, bagColor: 3, beltColor: 3, hatColor: 4, neckColor: 4, legsColor: 4, clipColor: 4, wristColor: 4, heldColor: 4, glassesColor: 3 };
const rare = {
  beard: .2, marks: .35, hat: .3, glasses: .25, clip: .2, earrings: .4, hairMix: .3, hairShine: .3, makeup: .3, liner: .3, paint: .12, lashes: .35, noseRing: .2, lipRing: .15, browRing: .12, necklace: .4, print: .3, pin: .12,
  outer: .5, dress: .12, legs: .55, neck: .15, belt: .3, bag: .3, wrist: .3, held: .25
};
const patterned = { topFabric: .3, dressFabric: .5, outerFabric: .12, bottomFabric: .15, neckFabric: .3 };
function shuffleLook(look = starterLook, keys = lookParts.map((part) => part.key)) {
  const set = pickOne(colorSets), next = { ...look }, whole = keys.length > 12;
  for (const key of keys) {
    const part = partFor(key), ids = partIds(part);
    if (key in colorSlots) next[key] = set[colorSlots[key]];
    else if (["trimColor", "outerColor2", "bottomColor2", "legsColor2", "shoesColor2"].includes(key)) next[key] = Math.random() < .6 ? "auto" : pickOne(set);
    else if (key in patterned) next[key] = Math.random() < patterned[key] ? pickOne(ids.slice(1)) : "solid";
    else if (key in rare && whole) next[key] = Math.random() < rare[key] ? pickOne(ids.filter((id) => id !== "none")) : "none";
    else next[key] = pickOne(ids.length > 1 ? ids.filter((id) => id !== look[key]) : ids);
  }
  if (whole) {
    if (Math.random() > .25) next.lipColor = hasLips(next.mouth) ? "natural" : "none";
    if (Math.random() > .2) next.eyeColor = pickOne(["ink", "brown", "hazel", "amber", "green", "blue"]);
    if (Math.random() > .3) next.hairColor = pickOne(["black", "espresso", "brown", "chestnut", "auburn", "copper", "burgundy", "ginger", "honey", "ash", "sandy", "blonde"]);
    if (Math.random() > .4) next.hairBack = "same";
    // The odder faces stay in the tray, but a surprise look should mostly be someone you'd recognize.
    if (Math.random() > .12) Object.assign(next, { eyes: pickOne(["round", "big", "almond", "cat", "droopy", "tall", "wide", "hooded", "anime", "sparkle", "monolid"]), nose: pickOne(["oval", "dot", "long", "wide", "curve", "button", "point", "bridge"]) });
    if (Math.random() > .2) next.mouth = pickOne(["smile", "grin", "smirk", "small", "open", "laugh", "flat"].filter((id) => id in mouthStyles));
    if (["none", "point"].includes(next.ears) && Math.random() > .15) next.ears = pickOne(["round", "small", "big"]);
    next.tuck = "auto";
  }
  if (keys.includes("skin") && (whole ? Math.random() > .1 : false)) next.skin = pickOne(names(skinTones).filter((id) => /^s\d+$/.test(id)));
  return next;
}

/* Drawing */
let avatarCount = 0;
// x and y aim the pupils. The scene moves .pupils, .lid and .mouth itself afterward.
// body: true draws the whole person, "bust" stops at the chest, false draws the head alone. alone: the names of the pieces to show on a bare stand, for the tiles.
function avatarMarkup(look, color, { x = 0, y = 0, mood = "happy", body = true, alone = false } = {}) {
  const tone = (table, id) => isCustom(id) ? customHex(id) : table[id] === "own" ? color : table[id];
  const id = "look-" + ++avatarCount, metal = tone(metalTones, look.metal), b = builds[look.build];
  const skin = alone ? "#cbb9e0" : tone(skinTones, look.skin), shade = darker(skin, alone ? .1 : .2);
  // A color and what goes with it: the second color if one was picked, otherwise a darker shade, or a lighter one on near-black.
  const cloth = (first, second = "auto") => { const c = tone(clothTones, first); return [c, second !== "auto" ? tone(clothTones, second) : luminance(c) < .06 ? mixColor(c, "#ffffff", .3) : darker(c, .24)]; };
  return alone ? figure(look, { b, id, metal, skin, shade, cloth, only: alone }) : headAnd(look, { color, tone, b, id, metal, skin, shade, cloth, x, y, mood, body });
}

function figure(look, { b, id, metal: m, skin, shade, cloth, only }) {
  // On a stand, everything that isn't asked for is left off.
  if (only) {
    const shown = (name) => only.includes(name);
    look = { ...look, ...Object.fromEntries(["dress", "outer", "legs", "neck", "belt", "bag", "wrist", "held", "necklace", "pin"].filter((name) => !shown(name)).map((name) => [name, "none"])),
      top: shown("top") ? look.top : "", bottom: shown("bottom") ? look.bottom : "", shoes: shown("shoes") ? look.shoes : "" };
  }
  const lx = legAt(b), defs = [];
  // One garment's colors, and its fabric if it has a pattern. A pattern needs a second color that shows.
  const piece = (name, first, second, kind = "solid", more = {}) => {
    const [c, d] = cloth(first, second), print = kind === "solid" ? c : second === "auto" || !second ? (luminance(c) > .55 ? darker(c, .45) : "#fff8f0") : d;
    const cut = fabric(id + "-" + name, kind, c, print);
    if (cut.defs) defs.push(cut.defs);
    return { b, c, d, m, skin, shade, fill: cut.fill, ...more };
  };
  const dress = look.dress && look.dress !== "none" ? tops[look.dress] : null, style = dress ?? tops[look.top], bottom = dress && look.under !== "bottoms" ? null : bottoms[look.bottom], outer = outers[look.outer];
  const tucked = style && !dress && !style.hem && (look.tuck === "in" || look.tuck !== "out" && !style.loose && Boolean(bottom?.skirt || bottom?.bib));
  const hem = style?.hem ?? (tucked ? 172 : 180);
  const t = style && piece("top", dress ? look.dressColor : look.topColor, dress ? "auto" : look.trimColor, dress ? look.dressFabric : look.topFabric, { hem });
  const p = bottom && piece("bottom", look.bottomColor, look.bottomColor2, look.bottomFabric), o = outer && piece("outer", look.outerColor, look.outerColor2, look.outerFabric);
  const sleeves = (item, k, { plus = 0, fill = item.sleeveColor === "d" ? k.d : k.fill } = {}) => !item.sleeve ? "" : both((s) => {
    const width = (item.wide ?? 26) + plus, from = item.from ?? 0, [cx, cy] = armAt(b, s, from);
    return round(cx, cy, item.puff ? 19 : width / 2, fill) + (item.puff ? line(along(b, s, item.sleeve, item.sleeve), k.d, 6) : strip(along(b, s, from, item.sleeve), fill, width)) +
      (item.quilt ? [.3, .55, .8].map((n) => strip(along(b, s, n, n + .035), k.d, width)).join("") : "") + (item.stripe ? strip(along(b, s, item.sleeve - .13, item.sleeve - .06), "#fff8f0", width) : "") +
      (item.cuffs ? strip(along(b, s, item.sleeve - .1, item.sleeve), k.d, width - 1) : strip(along(b, s, item.sleeve - .035, item.sleeve), k.d, width)) +
      line("M" + (armAt(b, s, .3)[0] - s * width / 2) + " " + armAt(b, s, .3)[1] + "L" + (armAt(b, s, item.sleeve - .06)[0] - s * width / 2) + " " + armAt(b, s, Math.max(.3, item.sleeve - .06))[1], k.d, 2.2, item.sleeve > .4 ? "" : 'visibility="hidden"');
  });
  const net = () => both((s) => '<clipPath id="' + id + "-net" + (s > 0 ? "r" : "l") + '"><path d="' + limbOutline(b, s) + '"/></clipPath><g clip-path="url(#' + id + "-net" + (s > 0 ? "r" : "l") + ')">' +
    line(Array.from({ length: 16 }, (_, n) => { const x = s * (b.sh + 2), y2 = 60 + n * 9; return "M" + (x - 26) + " " + y2 + "l52 34M" + (x + 26) + " " + y2 + "l-52 34"; }).join(""), "#17131c", 1.8) + "</g>");
  const shirtUnder = dress?.shirt ? shape(torso(b, 160, "crew"), "#fff8f0") + sleeves({ sleeve: .5 }, { d: "#ddd3ea", fill: "#fff8f0", b }) : "";
  const top = !style ? "" : shirtUnder + (style.under ? sleeves({ sleeve: .97, wide: 24 }, { d: t.d, fill: "#fff8f0", b }) + both((s) => [.52, .64, .76, .88].map((n) => strip(along(b, s, n, n + .06), t.d, 24)).join("")) : "") + (style.net ? net() : "") +
    shape(torso(b, hem, style.neck, style), t.fill) + (style.over?.(t) ?? "") + sleeves(style, t) + style.art(t) +
    (look.print !== "none" && !dress && emblems[look.print] ? at(0, hem < 150 ? 110 : 122, '<g transform="scale(' + (hem < 150 ? .8 : 1) + ')">' + emblems[look.print](contrast(t.d, t.c) < 3 ? "#fff8f0" : t.d) + "</g>") : "");
  const legsBottom = !bottom ? "" : shape(bottom.cut(b), p.fill, 'stroke="' + p.fill + '" stroke-width="2" stroke-linejoin="round"') + bottom.art(p) + (bottom.bib ? "" : strip("M" + -(b.hip + 1) + " 164H" + (b.hip + 1), p.d, 5));
  const jacket = !outer ? "" : outer.tied || outer.cape ? outer.art(o) :
    (outer.closed ? shape(torso(b, outer.hem, "vee", { grow: -4 }), o.fill) : both((s) => shape(half(b, s, outer.hem, outer), o.fill))) + (outer.sleeveless ? "" : sleeves({ sleeve: .98, wide: 31, ...outer }, o)) + outer.art(o);
  const [sockC, sockD] = cloth(look.legsColor, look.legsColor2), patterns = look.legsColor2 === "auto" && look.legs?.startsWith("striped") ? "#17131c" : sockD;
  const shoe = shoes[look.shoes], f = shoe && piece("shoes", look.shoesColor, look.shoesColor2, look.shoes === "checkered" ? "checks" : "solid");
  const feet = both((s) => at(s * (lx + 1), 0, box(-b.leg, 165, b.leg * 2, 108, 8, skin) + (shoe ? "" : oval(0, 277, 17, 10, skin)) + (look.legs !== "none" ? legArt(b, s, look, id, skin, sockC, look.legs?.startsWith("striped") && sockC === "#fff8f0" ? patterns : sockD) : "")));
  const footwear = shoe ? both((s) => '<g class="foot">' + at(s * (lx + 1), 0, shoe({ ...f, s })) + "</g>") : "";
  // Trousers fall over shoes. Tall boots go over trousers that are snug enough.
  const over = bottom && ["skinny", "leggings", "ripped"].includes(look.bottom) || bottom?.skirt;
  const tucks = Boolean(bottom) && !over;
  const accessory = (table, key, first, kind) => table[look[key]]?.(piece(key, look[first], "auto", kind)) ?? "";
  const pin = look.pin !== "none" && emblems[look.pin] ? at(-(b.sh - 20), outer && !outer.tied ? 92 : 100, '<g transform="scale(.6)">' + emblems[look.pin]("#fbcb55") + "</g>") : "";
  const back = [outer?.back?.(o), style?.back?.(t)].filter(Boolean).join("");
  // One darker sheet down the far side, and one inside each trouser leg. It gives flat clothes a front and a side.
  const side = (from, to, wide = 0) => shape("M" + (b.sh - 17) + " " + from + "Q" + (b.sh + wide) + " " + (from + 2) + " " + (b.sh + wide) + " 92L" + (b.hip + wide) + " " + to + "H" + (b.hip + wide - 13) + "L" + (b.sh + wide - 15) + " 96Z", "#1c0d2b", 'opacity=".12"');
  const seat = bottom && !bottom.skirt && !["shorts", "cutoffs", "jorts"].includes(look.bottom) ? both((s) => shape("M" + (s * lx + b.leg - 8) + " 190H" + (s * lx + b.leg) + "V246H" + (s * lx + b.leg - 8) + "Z", "#1c0d2b", 'opacity=".12"')) : "";
  const body = oval(0, 288, b.hip + 34, 7, "#1c0d2b", 'opacity=".14"') + back + feet + (tucks ? footwear : "") +
    both((s) => strip(along(b, s, 0, 1.04), skin, 21) + round(...armAt(b, s, 0), 10.5, skin)) + shape(torso(b, 176, "high"), skin) + box(-24, 40, 48, 40, 0, skin) + shape("M-24 52H24V62Q0 74 -24 62Z", shade) +
    both((s) => line("M" + (armAt(b, s, .34)[0] - s * 10.5) + " " + armAt(b, s, .34)[1] + "L" + (armAt(b, s, .9)[0] - s * 10.5) + " " + armAt(b, s, .9)[1], shade, 2.2)) +
    (tucked ? top + legsBottom : legsBottom + seat + top) + (style && !style.net ? side(70, Math.min(hem, 172) - 1) : "") + (tucks ? "" : footwear) + (bottom?.over && !dress ? bottom.over(p) : "") + (outer?.tied ? "" : accessory(belts, "belt", "beltColor")) + jacket + (outer && !outer.tied && !outer.cape ? side(68, Math.min(outer.hem ?? 172, 172), 5) : "") + (outer?.tied ? accessory(belts, "belt", "beltColor") : "") +
    accessory(bags, "bag", "bagColor") + pin + (look.necklace !== "none" ? '<g transform="translate(0 12) scale(.86)">' + necklaces[look.necklace](m) + "</g>" : "") + accessory(neckwear, "neck", "neckColor", look.neckFabric) +
    both((s) => { const [hx, hy] = handAt(b, s); return round(hx, hy, 11.5, skin) + oval(hx - s * 8.500, hy - 2, 4.500, 8, skin, 'transform="rotate(' + s * 24 + " " + (hx - s * 8.500) + " " + (hy - 2) + ')"') + line("M" + (hx - s * 4) + " " + (hy + 1) + "q" + s * 1 + " 4 " + s * -1 + " 7", shade, 1.800); }) + accessory(wrists, "wrist", "wristColor") +
    (holdings[look.held] ? at(...handAt(b, 1), holdings[look.held](piece("held", look.heldColor)) + strip("M-10 2Q0 12 11 1", skin, 9, 'stroke-linecap="round"')) : "");
  return (defs.length ? "<defs>" + defs.join("") + "</defs>" : "") + body;
}
function limbOutline(b, s) {
  const [x1, y1] = armAt(b, s, 0), [x2, y2] = armAt(b, s, 1);
  return "M" + (x1 - s * 11) + " " + (y1 - 8) + "Q" + x1 + " " + (y1 - 18) + " " + (x1 + s * 11) + " " + (y1 - 6) + "L" + (x2 + s * 11) + " " + y2 + "L" + (x2 - s * 11) + " " + y2 + "Z";
}

function headAnd(look, { color, tone, b, id, metal, skin, shade, cloth, x, y, mood, body }) {
  const deep = darker(skin, .6), hairColor = tone(hairTones, look.hairColor), h = heads[look.head];
  const dark = luminance(skin) < .06, ink = dark ? mixColor(skin, "#ffc9b0", .38) : deep;
  const front = hairStyles[look.hair](h), behind = hairBacks[look.hairBack] ? hairBacks[look.hairBack](h) : front, covered = coveringHats.has(look.hat);
  const mix = hairMixes[look.hairMix]?.(h, behind), [clip, clipDark] = cloth(look.clipColor), [hat, hatDark] = cloth(look.hatColor), [frame, frameLight] = cloth(look.glassesColor);
  const paint = (text, layer) => (text ?? "").replaceAll('"C"', '"' + (mix && (!mix.only || mix.only === layer) ? "url(#" + id + "-hair)" : hairColor) + '"').replaceAll('"D"', '"' + (luminance(hairColor) < .03 ? mixColor(hairColor, "#ffffff", .2) : darker(hairColor, .3)) + '"').replaceAll('"A"', '"' + clip + '"');
  const [earW, earH] = earStyles[look.ears];
  const ears = earW ? both((s) => (look.ears === "point" ? soft("M" + s * (h.w - 6) + " -6L" + s * (h.w + 21) + " -17L" + s * (h.w + 2) + " 19Z", skin, 6) : oval(s * (h.w + earW * .3), 5, earW, earH, skin)) + line("M" + s * (h.w + earW * .45) + " 1l" + s * -3 + " 7", shade, 3)) : "";
  const earring = both((s) => at(s * (h.w + Math.max(3, earW * .4)), 5 + earH, earringStyles[look.earrings](clip, clipDark, metal)));

  // Eyes: the white is an outline that also clips the iris and the lid, so any shape can blink and look around.
  const e = eyeShapes[look.eyes], iris = tone(eyeTones, look.eyeColor), size = e.bare ? e.bare + 6 : e.closed ? 15 : e.t;
  const eyeFor = (s) => look.eyes === "uneven" && s > 0 ? eyeShapes.small : e, shut = (s) => e.closed || e.wink && s > 0;
  const outline = (s) => { const eye = eyeOutline(s * 25, eyeFor(s), s); return 'd="' + eye.d + '"' + eye.turn; };
  const open = e.bare || e.closed ? "" : both((s) => shut(s) ? "" : "<path " + outline(s) + ' fill="#fffaf4"/>');
  const window2 = e.bare ? both((s) => round(s * 25, 0, e.bare + 3, "#fff")) : e.closed ? "" : both((s) => shut(s) ? "" : "<path " + outline(s) + "/>");
  const pupil = (s) => {
    const cx = s * 25, eye = eyeFor(s);
    if (e.bare) return round(cx, 0, e.bare, iris) + (e.shine ? round(cx + 4, -4, 3.4, "#fff") : round(cx + 2, -2, 1.8, "#fff"));
    if (shut(s)) return "";
    const r = (e.iris ?? .56) * Math.max(eye.rx * .92, (eye.t + eye.b) / 2);
    if (e.pupil === "heart") return heart(cx, 1, r * .1, iris);
    if (e.pupil === "star") return star(cx, 1, r * 1.05, iris);
    return round(cx, 0, r, iris) + (e.pupil === "ring" ? round(cx, 0, r * .62, "#fffaf4") + round(cx, 0, r * .3, iris) : round(cx, 0, r * .52, iris === eyeTones.white ? "#8d8896" : "#1c0d2b")) + round(cx + r * .33, -r * .33, e.shine ? r * .4 : r * .24, "#fff") + (e.shine ? round(cx - r * .38, r * .38, r * .22, "#fff") : "");
  };
  const eyes = '<clipPath id="' + id + '-eye">' + window2 + "</clipPath>" + open + '<g clip-path="url(#' + id + '-eye)"><g class="pupils" transform="translate(' + x * 7 + " " + y * 7 + ')">' + both(pupil) + "</g>" +
    (e.lid ? box(-54, -50, 108, 50 - e.t + e.lid * (e.t + e.b), 0, shade) : "") + (e.bare || e.closed ? "" : both((s) => shut(s) ? "" : "<g" + eyeOutline(s * 25, eyeFor(s), s).turn + ">" + drawLid(eyeFor(s), s, shade, look.liner) + "</g>")) + '<rect class="lid" x="-54" y="-76" width="108" height="52" fill="' + shade + '"/></g>' +
    both((s) => shut(s) ? line(e.closed ?? "M-14 4Q0 -9 14 4", ink, 5.5, 'transform="translate(' + s * 25 + ' 0)"') : e.crease ? line("M" + s * (25 - 19) + " -11Q" + s * 25 + " -19 " + s * (25 + 21) + " -8", ink, 3) : "");
  const lashFrame = e.bare ? { rx: e.bare, t: e.bare, b: e.bare } : e.closed ? { rx: 14, t: 4, b: 8, end: Number(e.closed.split(/[ Q]/)[1]), path: e.closed } : null;
  const liner = both((s) => {
    const eye = lashFrame ?? eyeFor(s);
    return shut(s) && !e.closed ? drawLiner({ rx: 14, t: 4, b: 8, end: 4, path: "M-14 4Q0 -9 14 4" }, s, tone(makeupTones, look.linerColor), look.liner) : "<g" + eyeOutline(s * 25, eye, s).turn + ">" + drawLiner(eye, s, tone(makeupTones, look.linerColor), look.liner) + "</g>";
  });
  // With eyeliner on, the lashes grow out of its lid.
  const lined = linerStyles[look.liner]?.heavy ? linerStyles[look.liner] : null;
  const lashes = both((s) => {
    const eye = lashFrame ?? eyeFor(s);
    return shut(s) && !e.closed ? "" : "<g" + eyeOutline(s * 25, eye, s).turn + ">" + lashStyles[look.lashes](lined && !eye.end ? { ...eye, t: linerLid(eye, lined).high, lined: true } : eye, s) + "</g>";
  });

  const browColor = look.hair === "none" ? darker(skin, .5) : contrast(hairColor, skin) < 1.45 ? (dark ? mixColor(skin, "#ffc9b0", .24) : darker(hairColor, .45)) : hairColor;
  const makeup = makeupStyles[look.makeup], makeupTone = tone(makeupTones, look.makeupColor), browAt = -size - 9 - (linerStyles[look.liner]?.crease ? Math.max(0, 21 - size) : 0), frown = mood === "worried" ? "worried" : look.brows;
  const brow = (s) => browStyles[frown] ? '<g transform="translate(' + s * 26 + " " + (look.eyes === "uneven" && s > 0 ? -23 : browAt) + ") scale(" + s + ' 1)">' + line(browStyles[frown], browColor, browWidth[look.brows] ?? 7) + "</g>" : "";
  const lip = look.lipColor === "natural" ? mixColor(skin, "#d9304f", .62) : tone(lipTones, look.lipColor);
  const bare = look.lipColor === "none", said = bare && hasLips(look.mouth) ? { lips: "flat", pout: "small", kiss: "small" }[look.mouth] ?? look.mouth : look.mouth;
  // Lips show on every mouth. The plain ones get them from their own shape, a little wider, underneath.
  const plain = mouthStyles[said], painted = bare || hasLips(said) ? plain : withLips(plain);
  const mouth = ({ worried: line("M-12 5Q0 -7 12 5", ink, 5.5), calm: mouthStyles.flat }[mood] ?? painted).replaceAll('"K"', '"' + (look.beard === "wizard" ? "#4a1420" : ink) + '"').replaceAll('"L"', '"' + lip + '"');
  const blush = look.cheekColor === "own" ? mixColor(skin, "#c8402f", .26) : tone(cheekTones, look.cheekColor);
  const headPath = "M" + -h.w + " " + (h.t + h.r) + "Q" + -h.w + " " + h.t + " " + (-h.w + h.r) + " " + h.t + "H" + (h.w - h.r) + "Q" + h.w + " " + h.t + " " + h.w + " " + (h.t + h.r) + "V" + (h.b - h.c) + "Q" + h.w + " " + h.b + " " + (h.w - h.c) + " " + h.b + "H" + (-h.w + h.c) + "Q" + -h.w + " " + h.b + " " + -h.w + " " + (h.b - h.c) + "Z";
  return (mix ? hairFill(id + "-hair", mix, hairColor, tone(hairTones, look.hairColor2)) : "") +
    (body === "bust" ? '<clipPath id="' + id + '-bust"><path d="M-150 -160H150V112H-150Z"/></clipPath><g clip-path="url(#' + id + '-bust)">' : "") +
    paint(behind.back, "back") + (body ? figure(look, { b, id, metal, skin, shade, cloth }) : "") + (body === "bust" ? "</g>" : "") +
    '<g class="head">' + ears + earring + shape(headPath, skin) + cheekStyles[look.cheeks](blush, 25) + beardStyles[look.beard](h, look.hair === "none" ? darker(hairColor, .1) : hairColor) + markStyles[look.marks](darker(skin, .42)) +
    (makeup.under?.(makeupTone, size) ?? "") + eyes + (e.closed ? "" : makeup.over?.(makeupTone, size) ?? "") + (look.liner === "none" ? "" : liner) + lashes + paintStyles[look.paint](tone(makeupTones, look.paintColor)) +
    noseStyles[look.nose](shade) + '<g class="lips" transform="translate(0 38)">' + mouth + "</g>" +
    '<path class="mouth" transform="translate(0 38) scale(.8) translate(0 -43)" fill="none" stroke="' + ink + '" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" visibility="hidden"/>' +
    noseRings[look.noseRing](noseBottom[look.nose], metal, h) + lipRings[look.lipRing](metal) + paint(front.on, "on") + (covered ? "" : paint(front.top)) + (front.on && !covered ? hairShines[look.hairShine](h) : "") +
    paint(covered && ["bun", "ponytail"].includes(look.hair) ? "" : look.hairBack === "same" ? front.ties : (behind.ties ?? "") + (look.hair === "bun" ? front.ties : "")) + both(brow) + browRings[look.browRing](browAt, metal, skin) +
    glassesStyles[look.glasses](h, frame, frameLight) + hats[look.hat](h, hat, hatDark, metal) + at(h.w * -.6, covered ? -40 : h.t + 15, clips[look.clip](clip, clipDark, metal)) + "</g>";
}

// A small head for lists and cards. Anyone who hasn't been dressed yet stays a plain dot with eyes.
function headIcon(person) {
  return '<svg class="mini-head" viewBox="-84 -106 168 186" aria-hidden="true">' + (person.look ? avatarMarkup(person.look, person.color, { y: .2, body: false })
    : '<circle cy="8" r="74" stroke="#fffaf4" stroke-width="9" fill="' + person.color + '"/><g transform="translate(0 2) scale(1.2)">' + stillFace(0, .3, "happy", person.color) + "</g>") + "</svg>";
}
// The whole person, standing. Someone who hasn't been dressed yet gets the starter clothes on a plain body.
const wholePerson = (person, crop = "-124 -128 248 424") => '<svg class="whole" viewBox="' + crop + '" aria-hidden="true">' + '<g class="person-art">' + avatarMarkup(person.look ?? starterLook, person.color, { y: .1 }) + "</g></svg>";
