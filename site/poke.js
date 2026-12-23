"use strict";
// Tap a person and the part you touched answers: hair swishes, a nose honks, a belly giggles, a foot taps.
// Small movements only. app.js, welcome.js and dresser.js hand in the drawing and the tap.
const poke = (() => {
  const space = "http://www.w3.org/2000/svg";
  const recent = new WeakMap();
  const drawings = {
    heart: heart(0, 0, .7, "C"), star: star(0, 0, 8, "C"), note: '<path d="M-4 7V-8L6 -10V4" fill="none" stroke="C" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round"/><circle cx="-7" cy="7" r="4" fill="C"/><circle cx="3" cy="4" r="4" fill="C"/>',
    dash: '<path d="M0 -6V6" stroke="C" stroke-width="4.500" stroke-linecap="round"/>', puff: '<circle r="6" fill="C"/>'
  };
  // Where in the drawing the finger landed. A tap from a keyboard has no place, so it goes to the cheeks.
  function partAt(svg, event) {
    if (!event?.detail && !event?.clientX) return { part: "cheek", x: 30, y: 20 };
    const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const wide = Math.abs(x);
    if (wide > 125 || y > 300) return null;
    const part = y < -32 ? "hair" : y < 12 ? "eyes" : y < 26 && wide < 16 ? "nose" : y < 62 ? "cheek" : y < 176 ? wide > 38 ? "hand" : "belly" : y < 250 ? "knees" : "feet";
    return { part, x, y };
  }
  // Turns around a point of the drawing instead of its corner.
  const turn = (degrees, y, x = 0) => "translate(" + x + "px," + y + "px) rotate(" + degrees + "deg) translate(" + -x + "px," + -y + "px)";
  const squash = (tall, y = 288) => "translate(0px," + y + "px) scale(" + (2 - tall) + "," + tall + ") translate(0px," + -y + "px)";
  function move(node, frames, duration, options = {}) {
    if (!node) return;
    for (const old of node.getAnimations()) if (old.id === "poke") old.cancel();
    play(node, frames.map((transform) => ({ transform })), { duration, easing: "ease-in-out", fill: "none", ...options }).id = "poke";
  }
  function throwMarks(svg, kinds, colors, { x, y }, spread = 1) {
    if (calmMotion.matches) return;
    const layer = document.createElementNS(space, "g");
    layer.setAttribute("pointer-events", "none");
    svg.append(layer);
    kinds.forEach((kind, index) => {
      const piece = document.createElementNS(space, "g"), angle = -Math.PI / 2 + (index - (kinds.length - 1) / 2) * .62 * spread, far = 46 + index % 2 * 14;
      piece.innerHTML = drawings[kind].replaceAll('"C"', '"' + colors[index % colors.length] + '"');
      layer.append(piece);
      const to = (share, size) => "translate(" + (x + Math.cos(angle) * far * share) + "px," + (y + Math.sin(angle) * far * share) + "px) rotate(" + (index % 2 ? 14 : -14) * share + "deg) scale(" + size + ")";
      piece.animate([{ transform: to(.2, .2), opacity: 1 }, { transform: to(.85, 1.15), opacity: 1, offset: .45, easing: "ease-in" }, { transform: to(1.15, .7), opacity: 0 }], { duration: 760, delay: index * 45, easing: easeOut, fill: "both" });
    });
    setTimeout(() => layer.remove(), 1000);
  }
  function laugh(svg, long = 640) {
    const lips = svg.querySelector(".lips"), mouth = svg.querySelector(".mouth");
    if (!lips || !mouth || calmMotion.matches) return;
    clearTimeout(svg.laughing);
    lips.setAttribute("visibility", "hidden");
    mouth.setAttribute("visibility", "visible");
    mouth.setAttribute("d", "M-17 40Q0 70 17 40Q0 45 -17 40Z");
    mouth.classList.add("wide");
    svg.laughing = setTimeout(() => {
      lips.setAttribute("visibility", "visible");
      mouth.setAttribute("visibility", "hidden");
      mouth.classList.remove("wide");
    }, long);
  }
  const blink = (svg, times = 1) => move(svg.querySelector(".lid"), Array.from({ length: times * 2 + 1 }, (_, n) => n % 2 ? "translateY(48px)" : "none"), 150 * times);
  const answers = {
    hair(svg, head, whole, spot, colors) {
      move(head, ["none", turn(-6, 54), turn(5, 54), turn(-2.500, 54), "none"], 520);
      throwMarks(svg, ["star", "star", "star"], ["#fbcb55", colors[0]], spot);
      return "swish";
    },
    eyes(svg, head, whole, spot) {
      blink(svg, 2);
      const side = Math.sign(spot.x) || 1;
      move(svg.querySelector(".pupils"), ["none", "translate(" + side * 7 + "px,0)", "translate(" + side * 7 + "px,0)", "none"], 720);
      return "wink";
    },
    nose(svg, head) {
      blink(svg);
      move(head, ["none", "translate(0,2px) " + turn(3, 54), "none"], 240);
      move(svg.querySelector(".pupils"), ["none", "translate(0,6px)", "translate(0,6px)", "none"], 520);
      return "honk";
    },
    cheek(svg, head, whole, spot, colors) {
      laugh(svg);
      move(head, ["none", turn(spot.x < 0 ? 5 : -5, 54), "none"], 420);
      throwMarks(svg, ["heart", "heart", "heart"], ["#ff6f91", colors[0]], { x: spot.x, y: spot.y - 6 });
      return "giggle";
    },
    belly(svg, head, whole, spot) {
      laugh(svg, 760);
      move(whole, ["none", turn(-1.800, 288), turn(1.800, 288), turn(-1.200, 288), "none"], 440);
      throwMarks(svg, ["dash", "dash"], ["#fbcb55"], { x: spot.x, y: spot.y }, 1.6);
      return "giggle";
    },
    hand(svg, head, whole, spot) {
      const side = Math.sign(spot.x);
      move(whole, ["none", turn(side * 3.500, 288), "none"], 340);
      throwMarks(svg, ["dash", "dash", "dash"], ["#fbcb55", "#fffaf4"], spot, .9);
      return "clap";
    },
    knees(svg, head, whole) {
      move(whole, ["none", squash(.965), squash(1.012), "none"], 380);
      return "boing";
    },
    feet(svg, head, whole, spot) {
      const foot = svg.querySelectorAll(".foot")[spot.x < 0 ? 0 : 1], heel = spot.x < 0 ? -20 : 20;
      move(foot, ["none", turn(spot.x < 0 ? 12 : -12, 284, heel), "none", turn(spot.x < 0 ? 12 : -12, 284, heel), "none"], 420);
      throwMarks(svg, ["puff", "puff"], ["#ffffff99"], { x: spot.x * 1.5, y: 276 }, 2.4);
      return "steps";
    }
  };
  // A run of quick taps gets a short dance.
  function dance(svg, head, whole, colors) {
    laugh(svg, 1500);
    move(whole, ["none", turn(-3, 288), turn(3, 288), turn(-3, 288), turn(3, 288), "none"], 1500);
    move(head, ["none", turn(6, 54), turn(-6, 54), turn(6, 54), turn(-6, 54), "none"], 1500);
    throwMarks(svg, ["note", "heart", "star", "heart", "note"], ["#fbcb55", "#ff6f91", ...colors], { x: 0, y: -70 });
    return "dance";
  }
  return {
    partAt,
    react(svg, event, color = "#8636ce") {
      const spot = partAt(svg, event);
      if (!spot) return null;
      const past = (recent.get(svg.parentNode) ?? []).filter((time) => performance.now() - time < 2200);
      past.push(performance.now());
      recent.set(svg.parentNode, past.length > 5 ? [] : past);
      const head = svg.querySelector(".head"), whole = svg.querySelector(".person-art") ?? svg.firstElementChild;
      feel.play(past.length > 5 ? dance(svg, head, whole, [color]) : answers[spot.part](svg, head, whole, spot, [color]));
      return spot.part;
    }
  };
})();
