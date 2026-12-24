"use strict";
// The land around the two of them: ridges that pass by, a road for Days, a garden for Promises and a terrace for Us.
// One light, one hue for each hour, and everything further away is closer to the color of the sky.
// Colors are classes, so styles.css can change them with the hour, the pair and the look.
const worlds = (() => {
  // Each ridge repeats after 400, and is drawn twice, so it can pass by without a seam.
  const twice = (points) => [...points, ...points.slice(1).map(([x, y]) => [x + 400, y])];
  const peaks = twice([[0, 96], [34, 62], [58, 78], [104, 26], [150, 74], [186, 52], [226, 88], [282, 38], [318, 70], [352, 56], [400, 96]]);
  const hills = twice([[0, 84], [70, 50], [140, 74], [214, 36], [300, 78], [400, 84]]);
  const swells = twice([[0, 92], [96, 66], [206, 96], [306, 70], [400, 92]]);
  const straight = (points) => "M" + points.map((point) => point.join(" ")).join("L");
  function smooth(points) {
    let line = "M" + points[0].join(" ");
    points.slice(1).forEach(([x, y], at) => { const [px, py] = points[at], half = (px + x) / 2; line += "C" + half + " " + py + " " + half + " " + y + " " + x + " " + y; });
    return line;
  }
  // The side of a mountain that faces away from the light.
  const shaded = peaks.slice(1, -1).map(([x, y], at) => {
    const [bx, by] = peaks[at + 2];
    return y < peaks[at][1] && y < by ? "M" + x + " " + y + "L" + bx + " " + by + "L" + (x + 7) + " " + (by + 16) + "L" + (x - 5) + " " + (y + 24) + "Z" : "";
  }).join("");

  const cypress = (x, y, size) => '<g transform="translate(' + x + " " + y + ") scale(" + size + ')"><path class="tree" d="M0 3C-8-8-8-34 0-62 8-34 8-8 0 3Z"/><path class="dark" d="M0 3C3-18 3-42 0-62 8-34 8-8 0 3Z"/></g>';
  const pine = (x, y, size) => '<g transform="translate(' + x + " " + y + ") scale(" + size + ')"><path class="stem" d="M-1 2Q-3-18 1-36M0-24Q8-30 11-37"/><path class="tree" d="M-25-37C-25-47-12-49-8-52-2-58 9-57 13-51 22-50 28-44 26-37 12-33-12-33-25-37Z"/><path class="dark" d="M-25-37C-10-41 14-41 26-37 12-33-12-33-25-37Z"/></g>';
  const both = (draw, list) => list.map(([x, y, size]) => draw(x, y, size) + draw(x + 400, y, size)).join("");

  let made = 0;
  function ridge(kind) {
    const id = "ridge-" + (made += 1), line = kind === "far" ? straight(peaks) : smooth(kind === "mid" ? hills : swells);
    const trees = kind === "near" ? both(cypress, [[88, 68, .62], [99, 67, .86], [111, 70, .5], [262, 84, .7], [374, 88, .56]]) + both(pine, [[186, 94, .8], [318, 73, .92]])
      : kind === "mid" ? both(cypress, [[52, 58, .3], [60, 56, .4], [226, 40, .34], [234, 42, .26]]) : "";
    return '<svg class="ridge ' + kind + '" viewBox="0 0 800 160" preserveAspectRatio="none"><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop class="crest" offset=".1"/><stop class="foot" offset="1"/></linearGradient>' +
      '<path d="' + line + 'V160H0Z" fill="url(#' + id + ')"/>' + (kind === "far" ? '<path class="dark" d="' + shaded + '"/>' : "") + trees + "</svg>";
  }
  const vista = () => ridge("far") + '<i class="mist"></i>' + ridge("mid") + ridge("near");

  // Behind every screen: the sky of the hour, one light, thin cloud, and the far land passing by.
  function paper() {
    const cloud = (x, y, size) => '<svg class="cloud" viewBox="0 0 200 40" style="left:' + x + "%;top:" + y + "%;width:" + size + 'px"><path d="M58 4h66a7 7 0 0 1 0 14h52a7 7 0 0 1 0 14H22a7 7 0 0 1 0-14h36a7 7 0 0 1 0-14Z"/></svg>';
    const stars = [[40, 190, 1.6], [96, 236, 1], [150, 188, 1.300], [214, 210, 1], [60, 290, 1], [350, 230, 1.700], [300, 300, 1], [24, 330, 1.300], [180, 270, 1], [390, 360, 1], [262, 244, 1.200], [122, 330, 1.100]].map(([x, y, r]) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '"/>').join("");
    return '<svg class="sky" viewBox="0 0 400 420" preserveAspectRatio="xMaxYMin slice"><g class="stars">' + stars + '</g><g class="disc"><circle class="halo" r="112"/><circle class="halo" r="72"/><circle class="sun" r="38"/><path class="moon" d="M12-35A37 37 0 1 0 35 16 30 30 0 0 1 12-35Z"/></g></svg>' +
      cloud(-6, 21, 190) + cloud(48, 34, 230) + ridge("far") + '<i class="mist"></i>' + ridge("mid");
  }

  // The road through one month. Rows run left to right, then back, the way a path climbs a hill.
  const columns = 5, step = 80, top = 46;
  function stop(index) {
    const row = Math.floor(index / columns), along = index % columns, across = row % 2 ? columns - 1 - along : along;
    return { x: 10 + across * 20, y: top + row * step + Math.sin(across * 1.9 + row) * 6, row, across };
  }
  function road(count) {
    const stops = [...Array(count).keys()].map(stop), height = stops.at(-1).y + 60;
    // Drawn in percent across and pixels down, so stones and road agree at any width.
    let line = "M-6 " + (stops[0].y - 4) + "L" + stops[0].x + " " + stops[0].y;
    stops.slice(1).forEach((here, n) => {
      const from = stops[n];
      line += here.row === from.row ? "C" + (from.x + here.x) / 2 + " " + from.y + " " + (from.x + here.x) / 2 + " " + here.y + " " + here.x + " " + here.y
        : "C" + (here.across ? 107 : -7) + " " + from.y + " " + (here.across ? 107 : -7) + " " + here.y + " " + here.x + " " + here.y;
    });
    const last = stops.at(-1), free = last.row % 2 ? [6, 20, 40] : [94, 80, 60];
    const open = free.filter((x) => Math.abs(x - last.x) > 16 && (last.row % 2 ? x < last.x : x > last.x));
    return {
      stops, height,
      art: '<svg class="lane" viewBox="0 0 100 ' + height + '" preserveAspectRatio="none"><path class="lane-under" d="' + line + '" transform="translate(0 3)"/><path class="lane-top" d="' + line + '"/></svg>' +
        open.map((x, n) => '<svg class="roadside" style="left:' + x + "%;top:" + (last.y - 44 + n * 5) + 'px" viewBox="-32 -66 64 72">' + (n % 2 ? pine(0, 0, 1) : cypress(-9, 0, .74) + cypress(3, 1, 1)) + "</svg>").join("")
    };
  }

  // One plant per promise: a sprout to look after, a flower once it is kept, a tree in both colors when it is forever.
  const leafPair = (y, size) => '<g transform="translate(0 ' + y + ") scale(" + size + ')"><path class="tree" d="M0 0C-5-12-17-15-25-12-21-2-11 3 0 0Z"/><path class="dark" d="M0 0C5-12 17-15 25-12 21-2 11 3 0 0Z"/></g>';
  const shade = '<ellipse class="under" rx="17" ry="3.500"/>';
  const plants = {
    keep: () => shade + '<path class="stalk" d="M0 0Q3-18 0-40"/>' + leafPair(-15, .62) + leafPair(-28, .5) + '<path class="tree" d="M0-38C-7-46-5-56 0-62 5-56 7-46 0-38Z"/>',
    forever: ([mine, theirs]) => shade + '<path class="stem" d="M0 0Q-3-22 1-46M0-24Q-10-32-13-42M1-28Q10-36 14-46" style="stroke-width:4"/>' +
      '<circle cx="-14" cy="-56" r="20" fill="' + theirs + '"/><circle cx="15" cy="-58" r="19" fill="' + mine + '"/><circle cx="1" cy="-74" r="19" fill="' + theirs + '"/><path d="M1-93A19 19 0 0 1 18-66 20 20 0 0 1 32-50 19 19 0 0 1 4-43C16-52 16-78 1-93Z" fill="#2a1140" opacity=".16"/>',
    kept: ([mine, theirs], n) => {
      const tone = [mine, theirs, "#ff6f91"][n % 3];
      const petals = (r, size, dim) => [0, 60, 120, 180, 240, 300].map((turn) => '<g transform="rotate(' + (turn + (dim ? 30 : 0)) + ')"><ellipse class="petal" cy="' + -r + '" rx="' + size + '" ry="' + size * 1.45 + '"' + (dim ? ' opacity=".72"' : "") + "/></g>").join("");
      return shade + '<path class="stalk" d="M0 0Q-4-30 0-62"/>' + leafPair(-20, .62) + '<g transform="translate(0 -70) scale(1.24)"><g fill="' + tone + '">' + petals(10, 6.5, true) + petals(9, 6) + '</g><circle class="heartwood" r="5.500" fill="#fbcb55"/></g>';
    }
  };
  const plant = (kind, tones, n) => (plants[kind] ?? plants.kept)(tones, n);
  const grass = (seed) => [...Array(22).keys()].map((n) => { const x = n * 19 + (n * seed) % 13, tall = 16 + (n * seed * 7) % 20; return '<path d="M' + x + " 122Q" + (x + 1) + " " + (122 - tall * .6) + " " + (x + (n % 2 ? 7 : -6)) + " " + (122 - tall) + "Q" + (x + 4) + " " + (122 - tall * .5) + " " + (x + 5) + ' 122Z"/>'; }).join("");
  // Every plant gets the room it needs, so none stands in front of another. What doesn't fit goes into a bed of its own, one screen wide.
  // The beds share the plants evenly, so the first one never holds a single plant. Each plant keeps its number, and with it its color.
  const wide = { keep: 37, kept: 47, forever: 66 }, most = 376;
  function beds(kinds) {
    const rooms = kinds.map((kind) => wide[kind] ?? wide.kept), sum = (list) => list.reduce((all, n) => all + rooms[n], 0), total = sum([...rooms.keys()]);
    for (let count = Math.ceil(total / most);; count += 1) {
      const all = Array.from({ length: count }, () => []);
      let before = 0;
      rooms.forEach((room, n) => { all[Math.floor((before + room / 2) / total * count)].push(n); before += room; });
      if (all.some((list) => sum(list) > most)) continue;
      return all.map((list) => {
        const gap = Math.min(24, (most - sum(list)) / list.length);
        let x = 200 - (sum(list) + gap * (list.length - 1)) / 2;
        return list.map((n) => { const own = { n, kind: kinds[n], x: x + rooms[n] / 2 }; x += rooms[n] + gap; return own; });
      });
    }
  }
  function bed(list, tones) {
    const view = ' viewBox="0 0 400 120" preserveAspectRatio="xMidYMax meet">';
    return '<svg class="grass"' + view + grass(5) + '</svg><svg class="plants"' + view + list.map(({ n, kind, x }) =>
      '<g transform="translate(' + x.toFixed(1) + " " + (108 + n % 2 * 6) + ') scale(.92)"><g class="plant" data-n="' + n + '"><rect x="-22" y="-98" width="44" height="104" fill="#0000"/><g class="grown">' + plant(kind, tones, n) + "</g></g></g>").join("") +
      '</svg><svg class="grass front"' + view + grass(11) + "</svg>";
  }

  // Their terrace, over the same land.
  const bulbs = [...Array(9).keys()].map((n) => { const x = -10 + n * 52.5, y = 128 + 30 * (1 - ((x - 200) / 210) ** 2); return '<circle class="glow" cx="' + x + '" cy="' + (y + 9) + '" r="13"/><circle class="bulb" cx="' + x + '" cy="' + (y + 9) + '" r="4.600"/>'; }).join("");
  const room = '<div class="outside">' + vista() + '</div><svg viewBox="0 0 400 470" preserveAspectRatio="xMidYMax slice"><path class="wire" d="M-60 104Q200 208 460 104"/>' + bulbs +
    '<path class="wall" d="M-60 304H460V384H-60Z"/><path class="wall-shade" d="M-60 316H460V322H-60Z"/><path class="rail" d="M-60 298H460V312H-60Z"/><path class="floor" d="M-60 372H460V480H-60Z"/><path class="wall-shade" d="M-60 372H460V380H-60Z"/>' +
    "</svg>";

  return { vista, paper, road, beds, bed, plant, room };
})();
for (const node of document.querySelectorAll("[data-vista]")) node.innerHTML = worlds.vista();
