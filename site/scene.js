"use strict";
// The two characters. They stay on screen in every view: "them" reaches down, "me" reaches up.
// Every value is a spring, so a new pose picks up from wherever the last one had got to.
function createScene(shell) {
  const host = document.getElementById("scene");
  const arms = document.getElementById("arms");
  const base = 400;
  const springs = {
    bx: [130, 19], by: [130, 18], br: [150, 17], fx: [150, 18], fy: [150, 17], fs: [170, 18],
    px: [240, 26], py: [240, 26], mouth: [210, 17], open: [260, 20], lid: [900, 52],
    lx: [190, 17], ly: [190, 17], rx: [215, 18], ry: [215, 18],
    reach: [150, 20], arm: [300, 32], hand: [300, 32], turn: [190, 22]
  };
  const places = new Set(["bx", "by", "br", "fx", "fy", "lx", "ly", "rx", "ry", "reach"]);

  function make(who) {
    const body = document.createElement("div");
    body.className = "body body-" + who;
    const face = document.createElement("div");
    face.className = "face";
    const hair = document.createElement("div");
    hair.className = "hair";
    host.append(hair, body, face);
    const limbs = document.createElementNS("http://www.w3.org/2000/svg", "g");
    limbs.setAttribute("class", "limbs limbs-" + who);
    limbs.innerHTML = '<path class="arm"/><path class="arm"/><g class="hand">' + fingers + '</g><g class="hand">' + fingers + '</g>';
    arms.append(limbs);
    return {
      body, face, hair, look: null,
      arm: limbs.querySelectorAll(".arm"), hand: limbs.querySelectorAll(".hand"), now: null, speed: {}, goal: {}
    };
  }
  // Undressed, a person is their body with eyes on it. Dressed, the avatar's head takes the place of that face.
  function wear(who, person) {
    const actor = cast[who], eyes = '<ellipse cx="-25" rx="25" ry="28"/><ellipse cx="25" rx="25" ry="28"/>';
    actor.look = person?.look ?? null;
    actor.face.classList.toggle("worn", Boolean(actor.look));
    actor.face.innerHTML = '<svg viewBox="-60 -40 120 110">' + (actor.look ? avatarMarkup(actor.look, person.color, { body: "bust" }) :
      '<clipPath id="lids-' + who + '"><ellipse cx="-25" rx="25.6" ry="28.6"/><ellipse cx="25" rx="25.6" ry="28.6"/></clipPath>' +
      '<g class="whites" fill="' + CREAM + '">' + eyes + '</g>' +
      '<g class="pupils" fill="' + INK + '"><ellipse cx="-25" rx="9.5" ry="12"/><ellipse cx="25" rx="9.5" ry="12"/></g>' +
      '<g clip-path="url(#lids-' + who + ')"><rect class="lid" x="-54" y="-98" width="108" height="62"/></g>' +
      '<path class="mouth" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>') +
      '<path class="lash" d="M-42 5q17 15 34 0M8 5q17 15 34 0" fill="none" stroke-width="6" stroke-linecap="round" visibility="hidden"/></svg>';
    for (const part of ["whites", "pupils", "lid", "lash", "mouth", "lips"]) actor[part] = actor.face.querySelector("." + part);
    actor.hair.innerHTML = person && !actor.look ? '<svg viewBox="-40 -44 80 56">' + hairMarkup(person.hair, "var(--" + who + "-hair)") + '</svg>' : "";
  }
  const cast = { them: make("them"), me: make("me") };
  wear("them");
  wear("me");
  let view = "gate", facts = {}, width = 0, height = 0, frame = 0, previous = 0, blinkTimer;

  function box(selector) {
    const node = [...document.querySelectorAll(selector)].find((item) => item.getClientRects().length);
    if (!node) return null;
    const rect = node.getBoundingClientRect(), origin = shell.getBoundingClientRect();
    return {
      left: rect.left - origin.left, right: rect.right - origin.left, width: rect.width,
      top: rect.top - origin.top, bottom: rect.bottom - origin.top, height: rect.height, crest: Number(node.dataset.crest) || 0
    };
  }

  // Peek: a head behind the top edge of something, hands on that edge.
  function peek(edge, at, radius, look) {
    const x = edge.left + edge.width * at;
    // The top of a hill is half an ellipse, so everything on it sits a little lower toward the sides.
    const top = (across) => edge.top + edge.crest * (1 - Math.sqrt(Math.max(0, 1 - ((across - edge.left) / edge.width * 2 - 1) ** 2)));
    return {
      bx: x, by: top(x) + radius * .34, br: radius, fx: x, fy: top(x) - radius * .2, fs: radius / 90,
      px: look, py: .75, mouth: 1, open: 0, lid: 0,
      lx: x - radius * 1.08, rx: x + radius * 1.08, ly: top(x - radius * 1.08) + 1, ry: top(x + radius * 1.08) + 1, reach: radius, arm: 0, hand: 1, turn: 0
    };
  }
  // Hold: a huge body above or below, arms around whatever sits between the two.
  function hold(who, gap, left, right) {
    const up = who === "them", big = Math.max(width * .9, 330), size = Math.min(1, gap.height / 104);
    return {
      bx: width * (up ? .42 : .56), by: up ? gap.bottom + 84 - big : gap.top - 34 + big, br: big,
      fx: width * (up ? .47 : .54), fy: gap.top + gap.height * .42, fs: up ? size : size * .96,
      px: .1, py: up ? 1 : -1, mouth: 1, open: 0, lid: 0,
      lx: left.left + left.width * .24, rx: right.right - right.width * .24,
      ly: up ? left.top + 1 : left.bottom - 1, ry: up ? right.top + 1 : right.bottom - 1,
      reach: width * .35, arm: 1, hand: 1, turn: up ? 0 : 1
    };
  }
  function away(who) {
    const up = who === "them", y = up ? -240 : height + 260, x = width / 2;
    return {
      bx: x, by: y, br: 120, fx: x, fy: y, fs: .7, px: 0, py: 0, mouth: 1, open: 0, lid: 0,
      lx: x - 60, rx: x + 60, ly: y, ry: y, reach: 60, arm: 0, hand: 0, turn: up ? 0 : 1
    };
  }

  // A head is taller than a pair of eyes, so it stands in its gap, or looks over the edge down to its cheeks.
  function fit(goal, spot) {
    if (spot.edge) {
      goal.fs = spot.radius / 72;
      goal.fy += spot.radius * .2 - 31 * goal.fs;
    } else {
      goal.fs = Math.min(1.1, spot.gap.height / 138);
      goal.fy = spot.gap.bottom - 55 * goal.fs;
    }
  }
  function pose() {
    const nobody = { them: away("them"), me: away("me") };
    if (view === "today" || view === "gate") {
      const upper = box('[data-gap="them"]'), lower = box('[data-gap="me"]');
      const left = box(view === "gate" ? "#gate-card" : "#daily-mine"), right = box(view === "gate" ? "#gate-card" : "#daily-theirs");
      if (!upper || !lower || !left || !right) return nobody;
      const them = hold("them", upper, left, right), me = hold("me", lower, left, right);
      // The headline ends on the left, so a head with tall hair stands to its right.
      if (cast.them.look) { fit(them, { gap: upper }); them.fx = width * .62; }
      if (cast.me.look) fit(me, { gap: lower });
      if (view === "gate") return { them, me };
      // Whoever has not posted yet hangs back, half asleep. Posting brings them closer.
      if (!facts.theirs) Object.assign(them, { by: them.by - 30, lid: .42, mouth: .05, px: -.5, py: .8 });
      if (!facts.mine) Object.assign(me, { by: me.by + 26, mouth: .25, px: facts.theirs ? .7 : -.6 });
      // Late in the evening, whoever is still missing wakes up and worries about it.
      if (facts.late && !facts.theirs) Object.assign(them, { lid: .06, mouth: -.45 });
      if (facts.late && !facts.mine) Object.assign(me, { lid: 0, mouth: -.45, px: -.5 });
      if (facts.mine && facts.theirs) {
        Object.assign(them, { px: .25, by: them.by + 14, open: .5 });
        Object.assign(me, { px: -.1, by: me.by - 12, open: .5 });
      } else if (facts.theirs) them.px = -.7;
      return { them, me };
    }
    const first = box('[data-perch~="them"]'), second = box('[data-perch~="me"]');
    if (!first || !second) return nobody;
    const shared = Math.abs(first.left - second.left) < 2;
    // On the map they hold a string between them, so they stand at its ends.
    const string = view === "map", radius = string ? Math.min(46, first.width * .125) : shared ? Math.min(56, first.width * .15) : Math.min(66, first.width * .36);
    const goals = {
      them: peek(first, string ? .17 : shared ? .26 : .5, radius, shared ? .45 : .5),
      me: peek(second, string ? .83 : shared ? .74 : .5, radius, shared ? -.45 : -.5)
    };
    if (cast.them.look) fit(goals.them, { edge: first, radius });
    if (cast.me.look) fit(goals.me, { edge: second, radius });
    return goals;
  }

  // A blink moves one eyelid. Everything that stays as it was is not written again, because every write makes the browser look at it again.
  const written = new WeakMap();
  function put(node, name, value) {
    if (written.get(node) === value) return;
    written.set(node, value);
    node.setAttribute(name, value);
  }
  function draw(actor) {
    const at = actor.now;
    actor.body.style.transform = "translate(" + (at.bx - base) + "px," + (at.by - base) + "px) scale(" + at.br / base + ")";
    actor.face.style.transform = "translate(" + at.fx + "px," + at.fy + "px) scale(" + at.fs + ")";
    actor.hair.style.transform = "translate(" + at.bx + "px," + (at.by - at.br) + "px) scale(" + Math.max(.6, Math.min(1.25, at.br / 90)) + ")";
    const reachX = actor.look ? 6.5 : 9, reachY = actor.look ? 6.5 : 10;
    put(actor.pupils, "transform", "translate(" + at.px * reachX + " " + at.py * reachY + ")");
    put(actor.lid, "transform", "translate(0 " + Math.max(0, Math.min(1, at.lid)) * (actor.look ? 48 : 68) + ")");
    // Closed eyes are a line, so sleep reads at a glance.
    const shut = at.lid > .85;
    if (shut !== actor.shut) {
      actor.shut = shut;
      actor.lash.setAttribute("visibility", shut ? "visible" : "hidden");
      if (actor.look) actor.lash.setAttribute("stroke", actor.mouth.getAttribute("stroke"));
      else for (const part of ["whites", "pupils", "lid"]) actor[part].setAttribute("visibility", shut ? "hidden" : "visible");
    }
    const open = Math.max(0, at.open) * 15, curve = 43 + at.mouth * 17;
    put(actor.mouth, "d", "M-15 43Q0 " + (curve + open) + " 15 43" + (open > 1 ? "Q0 " + (43 + open * .15) + " -15 43Z" : ""));
    actor.mouth.classList.toggle("wide", open > 1);
    // Their own mouth shows at rest. Laughing, worrying and sleeping use the moving one.
    if (actor.look) {
      const moving = open > 3 || at.mouth < .5;
      if (moving !== actor.moving) {
        actor.moving = moving;
        actor.mouth.setAttribute("visibility", moving ? "visible" : "hidden");
        actor.lips.setAttribute("visibility", moving ? "hidden" : "visible");
      }
    }
    const dip = at.turn > .5 ? -1 : 1;
    const inside = (value) => Math.max(5, Math.min(width - 5, value));
    [["lx", "ly", -1], ["rx", "ry", 1]].forEach(([x, y, side], index) => {
      const hx = at[x], hy = at[y], sx = at.fx + side * at.reach, sy = at.fy + 4 * dip;
      const bend = Math.max(12, Math.min(46, Math.abs(hy - sy) * .42));
      // Fast hands drag the middle of the arm behind them, which is what makes it read as a noodle.
      const lagX = -actor.speed[x] * .035, lagY = -actor.speed[y] * .035;
      put(actor.arm[index], "d", "M" + sx + " " + sy +
        "C" + inside(sx + side * bend + lagX) + " " + (sy + (hy - sy) * .2 + lagY) +
        " " + inside(hx + side * bend * .9 + lagX) + " " + (hy - dip * (bend + 6) + lagY) + " " + hx + " " + hy);
      actor.arm[index].style.opacity = at.arm;
      put(actor.hand[index], "transform", "translate(" + hx + " " + hy + ") rotate(" + at.turn * 180 * side + ") translate(0 -6)");
      actor.hand[index].style.opacity = at.hand;
    });
  }

  function tick(time) {
    const elapsed = Math.min(.034, (time - previous) / 1000 || .016);
    previous = time;
    let moving = false;
    for (const actor of Object.values(cast)) {
      for (const key in springs) {
        const [pull, drag] = springs[key];
        for (let left = elapsed; left > 0; left -= .008) {
          const step = Math.min(.008, left);
          actor.speed[key] += (pull * (actor.goal[key] - actor.now[key]) - drag * actor.speed[key]) * step;
          actor.now[key] += actor.speed[key] * step;
        }
        const fine = places.has(key) ? .15 : .005;
        if (Math.abs(actor.goal[key] - actor.now[key]) > fine || Math.abs(actor.speed[key]) > fine * 8) moving = true;
        else { actor.now[key] = actor.goal[key]; actor.speed[key] = 0; }
      }
      draw(actor);
    }
    frame = moving ? requestAnimationFrame(tick) : 0;
  }
  function wake() {
    if (frame) return;
    previous = performance.now();
    frame = requestAnimationFrame(tick);
  }

  // One tab switch asks for a new pose several times, and measuring the page is the slow part. So it happens once, just before the next picture.
  let asked = 0;
  function aim() { asked ||= requestAnimationFrame(settle); }
  function settle() {
    asked = 0;
    width = shell.clientWidth;
    height = shell.clientHeight;
    if (!width) return;
    arms.setAttribute("viewBox", "0 0 " + width + " " + height);
    const next = pose();
    for (const who of ["them", "me"]) {
      const actor = cast[who], goal = next[who];
      if (facts.asleep) Object.assign(goal, { lid: 1, mouth: .12, open: 0 });
      else if (facts.shy) Object.assign(goal, { lid: 1, mouth: .7 });
      actor.goal = goal;
      // Dots keep one size on screen, however large the body behind them is.
      // Only the big bodies on Today stay behind a dressed head. Elsewhere the head is enough.
      actor.body.style.visibility = actor.look && view !== "today" && view !== "gate" ? "hidden" : "";
      actor.body.style.setProperty("--dot", 9 * base / goal.br + "px");
      if (!actor.now || calmMotion.matches) {
        actor.now = { ...goal };
        for (const key in springs) actor.speed[key] = 0;
        draw(actor);
      }
    }
    if (!calmMotion.matches) wake();
  }

  function boop(who) {
    if (calmMotion.matches) return;
    const actor = cast[who];
    actor.speed.br -= actor.now.br > 200 ? 420 : 190;
    actor.speed.fy += who === "them" ? -260 : 260;
    actor.speed.lx -= 260;
    actor.speed.rx += 260;
    actor.goal.open = .9;
    if (!facts.asleep) actor.goal.lid = 0;
    wake();
    clearTimeout(actor.settle);
    actor.settle = setTimeout(aim, 520);
  }
  function blink() {
    clearTimeout(blinkTimer);
    blinkTimer = setTimeout(() => {
      if (document.visibilityState === "visible" && !calmMotion.matches && !facts.asleep && !facts.shy) {
        const actor = Math.random() < .5 ? cast.them : cast.me, before = actor.goal, open = before.lid;
        before.lid = 1;
        wake();
        // A new pose replaces the goal object, so a late blink can never undo it.
        setTimeout(() => { before.lid = open; if (actor.goal === before) wake(); }, 120);
      }
      blink();
    }, 2600 + Math.random() * 3600);
  }
  blink();

  // They look at whatever is touched, then back to what they were doing.
  let glance;
  shell.addEventListener("pointerdown", (event) => {
    if (calmMotion.matches || facts.asleep || facts.shy) return;
    const origin = shell.getBoundingClientRect(), x = event.clientX - origin.left, y = event.clientY - origin.top;
    for (const { now, goal } of Object.values(cast)) {
      if (!now) continue;
      const far = Math.max(90, Math.hypot(x - now.fx, y - now.fy));
      Object.assign(goal, { px: (x - now.fx) / far, py: (y - now.fy) / far });
    }
    wake();
    clearTimeout(glance);
    glance = setTimeout(aim, 1100);
  }, { passive: true });

  // They answer a tap wherever their head shows, on every screen. Buttons, photos and maps keep their own taps.
  shell.addEventListener("click", (event) => {
    if (event.target.closest("button,a,input,select,label,summary,.leaflet-container,nav")) return;
    const origin = shell.getBoundingClientRect(), x = event.clientX - origin.left, y = event.clientY - origin.top;
    const near = Object.entries(cast).map(([who, { now, look }]) => [who, now ? Math.hypot(now.fx - x, now.fy - y) / (now.fs * (look ? 92 : 66)) : 9]).sort((a, b) => a[1] - b[1])[0];
    const gap = event.target.closest("[data-gap]")?.dataset.gap, who = near[1] < 1 ? near[0] : gap;
    if (!who) return;
    boop(who);
    feel.play(["honk", "giggle", "boing"][Math.floor(Math.random() * 3)]);
  });
  new ResizeObserver(aim).observe(shell);
  document.fonts?.ready.then(aim);

  return {
    go(next) { view = next; aim(); },
    know(more) { facts = { ...facts, ...more }; aim(); },
    dress(people) {
      for (const who of ["them", "me"]) {
        cast[who].moving = cast[who].shut = undefined;
        wear(who, people[who]);
        if (cast[who].now) draw(cast[who]);
      }
      aim();
    },
    aim, boop,
    // Something good happened to both of them.
    cheer() { boop("them"); setTimeout(() => boop("me"), 110); },
    // Both turn to a spot on the screen for a moment, glad about it.
    watch(x, y) {
      if (calmMotion.matches || facts.asleep) return;
      const origin = shell.getBoundingClientRect();
      for (const { now, goal } of Object.values(cast)) {
        if (!now) continue;
        const dx = x - origin.left - now.fx, dy = y - origin.top - now.fy, far = Math.max(60, Math.hypot(dx, dy));
        Object.assign(goal, { px: dx / far, py: dy / far, lid: 0, open: .7, mouth: 1 });
      }
      wake();
      clearTimeout(glance);
      glance = setTimeout(aim, 1500);
    }
  };
}
