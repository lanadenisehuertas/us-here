"use strict";
// What this is, before anyone signs in: a few pages to swipe through, made of the app's own parts. Shown once on each phone.
// The pages are a plain scrolling row, so a finger, the wheel, the arrow keys and a screen reader all move through it the usual way.
const intro = (() => {
  const byId = (id) => document.getElementById(id);
  const sheet = byId("intro"), track = byId("intro-track"), dots = byId("intro-dots"), next = byId("intro-next"), other = byId("intro-other");
  const iphone = /iPhone|iPad/.test(navigator.userAgent);
  const node = (tag, className, text) => Object.assign(document.createElement(tag), { className: className ?? "", textContent: text ?? "" });
  const picture = (kind) => { const image = node("img"), url = URL.createObjectURL(samplePhoto(kind)); image.alt = ""; image.draggable = false; image.onload = () => URL.revokeObjectURL(url); image.src = url; return image; };
  const them = { color: "#8636ce", hair: "none" }, me = { color: "#f78b64", hair: "tuft" };
  // Ready-made people. Nobody's real look is known yet.
  const outfits = [["curls", "black", "s6", "sunday coffee"], ["bob", "auburn", "s2", "band practice"], ["afro", "espresso", "s7", "beach day"], ["fringe", "black", "s4", "2009 forever"], ["spikes", "black", "s3", "scene kid"], ["waves", "honey", "s2", "library date"], ["braids", "brown", "s5", "market run"], ["quiff", "copper", "s1", "movie night"]];
  const dressed = (index, person) => { const [hair, hairColor, skin, idea] = outfits[index % outfits.length]; return { ...person, look: { ...starterLook, ...wearIdea(idea), hair, hairColor, skin } }; };
  let pages = [], at = -1, finish = () => {}, wardrobe = 0;

  const art = {
    photo(stage) {
      const pair = node("div", "two-up");
      for (const [who, kind, word] of [["them", "flowers", "Them"], ["me", "coffee", "You"]]) {
        const tile = node("figure", "snap " + who), frame = node("div");
        tile.innerHTML = holderMarkup(who === "me" ? me : them);
        frame.append(picture(kind));
        if (who === "them") frame.insertAdjacentHTML("beforeend", '<span class="hush">' + icon("lock") + "</span>");
        tile.append(frame, node("figcaption", "", word));
        pair.append(tile);
      }
      stage.append(pair);
    },
    keep(stage) {
      const map = node("div", "patch");
      map.innerHTML = '<svg viewBox="0 0 300 210" aria-hidden="true"><rect width="300" height="210" fill="#bfe3fb"/><path d="M-10 60Q60 20 118 54T214 40 310 78V220H-10Z" fill="#d9ecc9"/><path d="M-10 150Q70 120 140 160T310 138V220H-10Z" fill="#c3dfb2"/><path class="route" pathLength="1" d="M62 150Q104 78 156 118T244 82" fill="none" stroke="#2a1140" stroke-width="5" stroke-linecap="round"/></svg>';
      for (const [kind, x, y] of [["beach", 20.7, 71], ["noodles", 52, 56], ["night", 81.3, 39]]) {
        const pin = node("i", "stop");
        pin.style.cssText = "left:" + x + "%;top:" + y + "%";
        pin.append(picture(kind));
        map.append(pin);
      }
      const row = node("div", "week");
      [[1, 1, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1], [0, 1, 0], [1, 1, 1], [1, 1, 1]].forEach(([one, two, kept]) => { const day = node("i"); day.innerHTML = dayMark(one && them.color, two && me.color, kept); row.append(day); });
      stage.append(map, row);
    },
    say(stage) {
      const pile = node("div", "pile");
      const hug = node("div", "bit bit-hug"), note = node("div", "bit bit-note", "Your jacket’s still here. I’m keeping it."), song = node("div", "bit bit-song"), plan = node("div", "bit bit-plan");
      hug.innerHTML = askArt("hug");
      hug.append(node("b", "", "Hug, please"));
      makeRecord(song);
      plan.append(node("small", "", "In 5 days"), node("b", "", "Night market, then the pier"));
      pile.append(hug, note, song, plan);
      stage.append(pile);
    },
    dress(stage) {
      const pair = node("div", "models");
      for (const [who, first] of [["them", 0], ["me", 1]]) {
        const button = node("button", "model " + who), person = who === "me" ? me : them;
        let worn = first;
        button.type = "button";
        button.setAttribute("aria-label", "Try another outfit on " + (who === "me" ? "you" : "them"));
        const draw = () => { button.innerHTML = wholePerson(dressed(worn, person)); };
        button.change = () => {
          worn += 2;
          draw();
          play(button.firstElementChild, [{ transform: "scale(1.05,.94)" }, { transform: "scale(.98,1.03)", offset: .5 }, { transform: "none" }], { duration: 320, easing: easeOut, fill: "none" });
        };
        button.onclick = () => { clearInterval(wardrobe); button.change(); feel.play("pop"); };
        draw();
        pair.append(button);
      }
      stage.append(pair);
    },
    two(stage) {
      const code = node("div", "code sample");
      for (const letter of "K7QM2XPA") code.append(node("b", "", letter));
      const pair = node("div", "models near");
      for (const [index, person] of [[0, them], [1, me]]) { const one = node("div", "model"); one.innerHTML = wholePerson(dressed(index, person)); pair.append(one); }
      stage.append(code, pair);
    },
    home(stage) {
      const phone = node("div", "phone shown");
      phone.innerHTML = '<i></i><i></i><i></i><i></i><i></i><img src="./icon-192.png" alt=""><i></i><i></i>';
      stage.append(phone);
    }
  };
  const words = {
    photo: ["One photo each, every day.", "Theirs stays blurred until yours is in."],
    keep: ["Keep the good days.", "They line up by month, and on a map of everywhere you’ve been."],
    say: ["Say it with one tap.", "Ask for a hug. Leave a note. Send a song. Plan the next date."],
    dress: ["You dress them. They dress you.", "Nobody gets to pick their own clothes."],
    two: ["Only the two of you.", "One of you makes a code, the other types it in. Then the door is shut."],
    home: ["First, put it on your home screen.", ""]
  };

  function build(names) {
    pages = names.map((name, index) => {
      const page = node("section", "page"), stage = node("div", "page-art"), text = node("div", "page-words"), title = node("h2", "", words[name][0]);
      page.dataset.page = name;
      title.id = "intro-title-" + index;
      page.setAttribute("aria-labelledby", title.id);
      if (name !== "dress") stage.setAttribute("aria-hidden", "true");
      art[name](stage);
      text.append(title);
      if (words[name][1]) text.append(node("p", "", words[name][1]));
      if (name === "home") {
        const list = node("ol", "steps");
        list.append(...["Tap Share in Safari", "Tap Add to Home Screen", "Open it from the new icon and sign in there"].map((line) => { const item = node("li"); item.append(node("span", "", line)); return item; }));
        text.append(list, node("p", "", "Safari and the icon keep separate sign-ins, so start from the icon."));
      }
      page.append(stage, text);
      return page;
    });
    track.replaceChildren(...pages);
    dots.replaceChildren(...pages.map(() => node("i")));
  }
  function arrive(index) {
    if (index === at || !pages[index]) return;
    const first = at < 0;
    at = index;
    pages.forEach((page, n) => page.classList.toggle("here", n === index));
    [...dots.children].forEach((dot, n) => { dot.className = (n <= index ? "on" : "") + (n === index ? " here" : ""); });
    dots.setAttribute("aria-label", "Page " + (index + 1) + " of " + pages.length);
    sheet.dataset.page = pages[index].dataset.page;
    const last = index === pages.length - 1;
    next.textContent = last ? finish.words[0] : "Next";
    other.hidden = !last || !finish.words[1];
    other.textContent = finish.words[1] ?? "";
    byId("intro-skip").hidden = last;
    if (!first) feel.play("tab", index);
    clearInterval(wardrobe);
    if (pages[index].dataset.page === "dress" && !calmMotion.matches) {
      const [one, two] = pages[index].querySelectorAll(".model");
      let turn = 0;
      wardrobe = setInterval(() => { if (document.visibilityState === "visible") (turn++ % 2 ? two : one).change(); }, 1500);
    }
  }
  const nearest = () => Math.max(0, Math.min(pages.length - 1, Math.round(track.scrollLeft / Math.max(1, track.clientWidth))));
  // A tap on Next moves the dots and the button at once. While that slide runs, the scroll doesn't move them back.
  let waiting = 0, sliding = 0;
  track.addEventListener("scroll", () => { cancelAnimationFrame(waiting); waiting = requestAnimationFrame(() => { if (!sliding) arrive(nearest()); }); }, { passive: true });
  track.addEventListener("pointerdown", () => { clearTimeout(sliding); sliding = 0; });
  addEventListener("resize", () => { if (sheet.open) track.scrollLeft = at * track.clientWidth; });
  const go = (index) => {
    clearTimeout(sliding);
    // A slow phone slides late. The dots and the button stay with the tap until the pages stand still, or a second tap would land on another page's button.
    const settle = (last) => { sliding = setTimeout(() => {
      const now = track.scrollLeft;
      if (now !== last) return settle(now);
      sliding = 0;
      if (nearest() !== index) track.scrollLeft = index * track.clientWidth;
    }, 250); };
    settle(-1);
    arrive(index);
    track.scrollTo({ left: index * track.clientWidth, behavior: calmMotion.matches ? "auto" : "smooth" });
  };
  function leave(choice) {
    if (!sheet.open || sheet.leaving) return;
    clearInterval(wardrobe);
    document.documentElement.classList.remove("welcoming");
    sheet.leaving = play(sheet, [{ transform: "none" }, { transform: "translateY(100%)" }], { duration: 320, easing: "cubic-bezier(.5,0,.8,.4)" });
    sheet.leaving.onfinish = () => { sheet.leaving.cancel(); sheet.leaving = null; sheet.close(); track.replaceChildren(); pages = []; at = -1; };
    finish(choice);
  }
  next.onclick = () => { if (at < pages.length - 1) go(at + 1); else leave("first"); };
  other.onclick = () => leave("second");
  byId("intro-skip").onclick = () => go(pages.length - 1);
  sheet.addEventListener("cancel", (event) => { event.preventDefault(); if (at) go(at - 1); });
  sheet.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight" && at < pages.length - 1) { event.preventDefault(); go(at + 1); }
    if (event.key === "ArrowLeft" && at) { event.preventDefault(); go(at - 1); }
  });

  return {
    get open() { return sheet.open; },
    // buttons: what the last page offers. done("first" or "second") runs as the pages leave.
    show(buttons, done) {
      if (sheet.open) return;
      finish = (choice) => done(choice);
      const outside = iphone && !matchMedia("(display-mode: standalone)").matches && navigator.standalone !== true;
      finish.words = buttons;
      build(["photo", "keep", "say", "dress", "two", ...(outside ? ["home"] : [])]);
      for (const image of pages[0].querySelectorAll("img")) image.decode?.().catch(() => {});
      sheet.showModal();
      document.documentElement.classList.add("welcoming");
      track.scrollLeft = 0;
      at = -1;
      requestAnimationFrame(() => arrive(0));
      track.focus({ preventScroll: true });
    }
  };
})();
