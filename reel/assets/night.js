"use strict";
// The two of them on the sofa, on the app's terrace at night. The film opens and ends here, and the end runs back into the beginning.
function nightScene(root, { ending = false, long }) {
  const { seg, spring, along, wave, blinks, mix, clamp, ease } = Film;
  root.insertAdjacentHTML("beforeend", '<svg class="front" viewBox="0 0 1080 1920"></svg>');
  const world = Film.land(root, "home", { bottom: 850 }), svg = root.querySelector(".front");
  const stars = [[96, 470], [210, 352], [368, 620], [500, 420], [642, 372], [742, 560], [980, 640], [1010, 330], [60, 700], [450, 180], [180, 170], [890, 190]];
  world.sky.innerHTML = '<path transform="translate(948 520) scale(.6)" d="M92 64A92 92 0 1 1 10 -92a72 72 0 1 0 82 156Z" fill="#fbcb55"/>' + stars.map(([x, y], n) => '<circle class="star" cx="' + x + '" cy="' + y + '" r="' + (3 + n % 3) + '" fill="#ffeadd"/>').join("");
  const bulbs = [...Array(9).keys()].map((n) => { const x = n * 135, y = 640 + 92 * (1 - ((x - 540) / 540) ** 2); return '<g class="lamp"><circle class="glow" cx="' + x + '" cy="' + (y + 22) + '" r="34"/><circle class="bulb" cx="' + x + '" cy="' + (y + 22) + '" r="12"/></g>'; }).join("");
  svg.innerHTML = '<path d="M-20 632Q540 836 1100 632" fill="none" stroke="#150d38" stroke-width="4"/>' + bulbs +
    // The terrace wall and floor, then the sofa.
    '<path d="M-10 1070H1090V1500H-10Z" fill="#4b3a8c"/><path d="M-10 1052H1090V1092H-10Z" fill="#6a57ad"/><path d="M-10 1092H1090V1110H-10Z" fill="#1f104a" opacity=".16"/><path d="M-10 1480H1090V1930H-10Z" fill="#2a1d5e"/>' +
    '<ellipse cx="540" cy="1766" rx="520" ry="34" fill="#150d38" opacity=".5"/><g fill="#5f4c9f"><rect x="120" y="1660" width="46" height="104" rx="18"/><rect x="914" y="1660" width="46" height="104" rx="18"/></g>' +
    '<rect x="84" y="968" width="912" height="600" rx="120" fill="#9a86cf"/><path d="M540 990V1300" stroke="#8571bd" stroke-width="10" stroke-linecap="round"/>' +
    '<g class="two"></g><rect x="60" y="1500" width="960" height="190" rx="70" fill="#8571bd"/><g class="feet"></g>' +
    // One blanket for both, with the two hills of the app's icon on it.
    '<g class="blanket"><path class="his" fill="' + Film.cast.him.color + '"/><path class="hers" fill="' + Film.cast.her.color + '"/><path class="fold" fill="none" stroke="#1c0d2b" stroke-width="9" stroke-linecap="round" opacity=".13"/></g>' +
    '<rect x="6" y="1180" width="140" height="500" rx="68" fill="#a996dc"/><rect x="934" y="1180" width="140" height="500" rx="68" fill="#a996dc"/><g class="phones"></g>';
  const two = svg.querySelector(".two"), him = Film.person(two, "him"), her = Film.person(two, "her");
  // The app cuts a bust off at the chest. Here the shirt goes on down behind the blanket, and only the sleeves end there.
  for (const one of [him, her]) one.group.querySelector('clipPath[id$="-bust"] path').setAttribute("d", "M-150 -160H150V112H47V230H-47V112H-150Z");
  // Bunny slippers, straight out of the wardrobe, sticking out from under the blanket.
  const feet = ["him", "her"].flatMap((who, at) => {
    const whole = document.createElementNS("http://www.w3.org/2000/svg", "g");
    whole.innerHTML = avatarMarkup({ ...Film.cast[who].look, shoesColor: who === "him" ? "white" : "babyPink" }, Film.cast[who].color, { body: true });
    return [...whole.querySelectorAll(".foot")].map((foot, side) => { const g = document.createElementNS("http://www.w3.org/2000/svg", "g"); g.append(foot); svg.querySelector(".feet").append(g); return { g, x: (at ? 700 : 300) + (side ? 62 : -62), at, side }; });
  });
  const phones = svg.querySelector(".phones");
  const make = (who, picture) => {
    const g = document.createElementNS("http://www.w3.org/2000/svg", "g"), own = Film.cast[who].color, other = Film.cast[who === "him" ? "her" : "him"].color, case1 = Film.tint(own, .56), dark = Film.tint(own, .32);
    g.innerHTML = '<path class="limb far" fill="none" stroke="' + INK + '" stroke-width="24" stroke-linecap="round"/><path class="limb close" fill="none" stroke="' + INK + '" stroke-width="24" stroke-linecap="round"/>' +
      '<g class="phone"><g class="back"><rect x="-82" y="-150" width="164" height="300" rx="36" fill="' + INK + '"/><rect x="-74" y="-142" width="148" height="284" rx="30" fill="' + case1 + '"/><rect x="-58" y="-126" width="62" height="76" rx="22" fill="' + dark + '"/><circle cx="-38" cy="-104" r="12" fill="' + INK + '"/><circle cx="-16" cy="-74" r="12" fill="' + INK + '"/><path d="M0 62C-34 38-30 10-10 12-3 13 0 20 0 24 0 20 3 13 10 12 30 10 34 38 0 62Z" fill="' + dark + '"/></g>' +
      '<g class="face"><rect x="-100" y="-176" width="200" height="352" rx="40" fill="' + INK + '"/><rect x="-90" y="-166" width="180" height="332" rx="32" fill="' + Film.tint(own, .42) + '"/>' +
      '<svg x="-90" y="-166" width="180" height="332" viewBox="0 0 180 332"><path d="M0 236q46-46 92-14t88-24V300a32 32 0 0 1-32 32H32a32 32 0 0 1-32-32Z" fill="' + other + '"/></svg>' +
      '<clipPath id="film-widget-' + who + (ending ? "-end" : "") + '"><rect x="-82" y="-132" width="164" height="77" rx="15"/></clipPath>' + (picture ? '<image href="' + picture + '" x="-82" y="-132" width="164" height="77" clip-path="url(#film-widget-' + who + '-end)"/>' : "") +
      '<g fill="#fffaf4" opacity=".55">' + [0, 1, 2, 3].map((n) => '<rect x="' + (-78 + n * 42) + '" y="-34" width="31" height="31" rx="9"/><rect x="' + (-78 + n * 42) + '" y="118" width="31" height="31" rx="9"/>').join("") + "</g></g></g>" +
      '<g class="grip1">' + Film.hand() + '</g><g class="grip2">' + Film.hand() + "</g>";
    phones.append(g);
    return { g, phone: g.querySelector(".phone"), back: g.querySelector(".back"), face: g.querySelector(".face"), far: g.querySelector(".far"), close: g.querySelector(".close"), grip1: g.querySelector(".grip1"), grip2: g.querySelector(".grip2") };
  };
  const his = make("him", ending && "assets/stills/end-his.png"), hers = make("her", ending && "assets/stills/end-her.png");
  // The light a screen throws up at a face. It changes a little with every post that goes by.
  const light = (one, who, color) => {
    const h = heads[Film.cast[who].look.head], id = "film-face-" + who + (ending ? "-end" : ""), g = document.createElementNS("http://www.w3.org/2000/svg", "g");
    g.innerHTML = '<clipPath id="' + id + '"><rect x="' + -h.w + '" y="' + h.t + '" width="' + h.w * 2 + '" height="' + (h.b - h.t) + '" rx="' + h.c + '"/></clipPath><ellipse cy="66" rx="92" ry="62" fill="' + color + '" clip-path="url(#' + id + ')"/>';
    one.head.querySelector(".lips").before(g);
    return g;
  };
  const hisLight = light(him, "him", "#d9e6ff"), herLight = light(her, "her", "#ffe9d6");
  for (const one of [hisLight, herLight]) one.style.mixBlendMode = "soft-light";
  const lamps = [...svg.querySelectorAll(".glow")], twinkles = [...world.sky.querySelectorAll(".star")];

  // How far a phone is turned to us: 0 shows its back, 1 its screen.
  const hold = (p, { x, y, s, r, turn, sx, sy, thumb }) => {
    const flip = Math.cos(turn * Math.PI), wide = Math.max(.03, Math.abs(flip)), grow = mix(1, 1.32, turn);
    p.phone.setAttribute("transform", "translate(" + x.toFixed(1) + " " + y.toFixed(1) + ") rotate(" + r.toFixed(2) + ") scale(" + (s * grow * wide).toFixed(4) + " " + (s * grow).toFixed(4) + ")");
    p.back.setAttribute("visibility", flip >= 0 ? "inherit" : "hidden");
    p.face.setAttribute("visibility", flip < 0 ? "inherit" : "hidden");
    const half = mix(84, 128, turn) * s * mix(1, wide, .6), low = y + mix(70, 116, turn) * s;
    p.far.setAttribute("d", Film.arm(sx - 96, sy, x - half, low + 30, 34)); p.close.setAttribute("d", Film.arm(sx + 96, sy, x + half, low + 30, -34));
    Film.place(p.grip1, x - half + 6, low, 1.55, -78 + r); Film.place(p.grip2, x + half - 6, low + thumb, 1.55, 78 + r);
  };
  function draw(t) {
    // The ending arrives with the phones turned to us, then everything goes back to how it began.
    const loop = ending ? t - long : t, breath = wave(loop, 2.4), slow = wave(loop, 4.8);
    const show = ending ? seg(t, .35, .5, ease.both) - seg(t, 2.35, .55, ease.both) : 0;
    const settle = ending ? 1 - seg(t, 0, .5) : 0;
    world.drift(0);
    twinkles.forEach((one, n) => { one.style.opacity = (.62 + .38 * wave(loop, 2.4, n * .37)).toFixed(3); });
    lamps.forEach((one, n) => { one.style.opacity = (.32 + .1 * wave(loop, 2.4, n * .21)).toFixed(3); });
    // Every .6 seconds one of them flicks to the next post.
    const flick = (shift) => { const k = ((loop + shift) % 1.2 + 1.2) % 1.2; return k < .34 ? Math.sin(k / .34 * Math.PI) : 0; };
    const f1 = flick(0) * (1 - show), f2 = flick(.6) * (1 - show);
    // Partway through the opening they lean on each other and peek at the other screen.
    const lean = ending ? 0 : seg(t, 1.05, .6, ease.both) * (1 - seg(t, 2.35, .4, ease.both)), glance = ending ? 0 : seg(t, 1.3, .22, ease.both) - seg(t, 1.95, .22, ease.both);
    const near = ending ? along(t, [[0, 0], [2.7, 0], [3.4, 1], [4.2, 1], [4.6, 0]]) : 0, lie = Math.max(lean, near);
    const happy = ending ? clamp(show * 1.6) : 0, rest = .46 - .3 * happy;
    him.set({ x: 318 + lie * 26, y: 872 - breath * 5 + f1 * 3 + settle * 30, s: 2.42, tilt: lie * 7 + slow * 1.2, look: [glance * .9 * 0 + .1 - happy * .1, .95 - happy * .95], lid: blinks(loop + (ending ? 0 : 0), ending ? [-3.6, -2.2, -1.15] : [.55, 1.75, 2.35], rest), say: happy > .5 ? "" : "small", squash: breath * .006 });
    her.set({ x: 762 - lie * 58, y: 902 - wave(loop, 2.4, .18) * 5 + f2 * 3 + lie * 12 + settle * 36, s: 2.34, tilt: -lie * 15 - slow * 1.4, look: [-glance * 1.1 - happy * .1, .95 - glance * .5 - happy * .95], lid: blinks(loop, ending ? [-3.3, -1.9, -.9] : [.95, 2.1], rest + .04), say: happy > .5 || glance > .4 ? "" : "small", squash: wave(loop, 2.4, .18) * .006 });
    hisLight.style.opacity = (.62 + f1 * .3 + wave(loop, .8) * .05).toFixed(3); herLight.style.opacity = (.62 + f2 * .3 + wave(loop, .8, .4) * .05).toFixed(3);
    const dip = (n) => breath * 4 * (n ? -1 : 1);
    hold(his, { x: 318 + lie * 16, y: 1232 - breath * 3 - show * 26, s: 1.02, r: -4 + slow * .8 + show * 2, turn: show, sx: 318, sy: 1150, thumb: -f1 * 34 });
    hold(hers, { x: 762 - lie * 30, y: 1246 - breath * 3 - show * 26, s: 1.02, r: 5 - slow * .8 - show * 3, turn: show, sx: 762, sy: 1168, thumb: -f2 * 34 });
    const up = breath * 6;
    svg.querySelector(".his").setAttribute("d", "M136 1700Q96 1700 96 1660V" + (1390 - up) + "Q190 " + (1222 - up) + " 360 " + (1262 - up) + "T690 1400V1700Z");
    svg.querySelector(".hers").setAttribute("d", "M944 1700Q984 1700 984 1660V" + (1376 - dip(1)) + "Q880 " + (1236 - dip(1)) + " 720 " + (1290 - dip(1)) + "Q520 1370 470 1520Q440 1620 452 1700Z");
    svg.querySelector(".fold").setAttribute("d", "M250 " + (1420 - up) + "Q300 1500 270 1600M820 " + (1440 - up) + "Q780 1520 806 1610");
    feet.forEach(({ g, x, at, side }) => { const wag = wave(loop, 1.2, at * .3 + side * .5) * (at ? 5 : 3.5); Film.place(g, x, 1734, 1.75, wag + (side ? 7 : -7)); g.firstElementChild.setAttribute("transform", "translate(0 -262)"); });
  }
  draw.hisPhone = his.g;
  return draw;
}
