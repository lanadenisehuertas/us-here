"use strict";
// The first time on each phone: a few full screens that set things up by doing them. Every screen can be skipped.
// app.js hands in what each step needs: people(), save(person), colors(color, pick), dress(), shoot(), notices and done().
let installPrompt = null;
addEventListener("beforeinstallprompt", (event) => { event.preventDefault(); installPrompt = event; });
addEventListener("appinstalled", () => { installPrompt = null; });
const installedApp = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
// The site opened inside our own Android app, which says so on the way in. It lasts as long as this window.
const insideAndroidApp = (() => {
  // The old app came in through Chrome, which names it as the referrer. The new one draws the page itself and lends it a bridge.
  const inside = document.referrer.startsWith("android-app://us.here.app") || Boolean(window.UsHereApp);
  try { if (inside) sessionStorage.setItem("us-here-android", "yes"); return inside || sessionStorage.getItem("us-here-android") === "yes"; } catch { return inside; }
})();
const androidDownload = /Android/.test(navigator.userAgent) && window.US_HERE?.androidApp === true && !insideAndroidApp;
// The first Android app only showed the site through Chrome. The one after it draws the page itself, so the first one is asked to update.
const oldAndroidApp = insideAndroidApp && !window.UsHereApp && window.US_HERE?.androidApp === true;
// Chrome on Android can ask for the icon itself. Everywhere else someone has to do it by hand.
async function askInstall() {
  if (!installPrompt) return null;
  const prompt = installPrompt;
  installPrompt = null;
  await prompt.prompt();
  return (await prompt.userChoice).outcome === "accepted";
}

function createWelcome({ people, save, colors, dress, shoot, notices, preview, done, alone, invite, introduced }) {
  const byId = (id) => document.getElementById(id);
  const sheet = byId("welcome"), stage = byId("welcome-stage"), tools = byId("welcome-tools"), message = byId("welcome-message"), next = byId("welcome-next"), back = byId("welcome-back");
  const iphone = /iPhone|iPad/.test(navigator.userAgent);
  let steps = [], at = 0, me = null, hour = "19:00", busy = false, parade = 0, turn = 0, asked = false;
  const node = (tag, text, className) => Object.assign(document.createElement(tag), { textContent: text ?? "", className: className ?? "" });
  const theirName = () => people().them.name || "them";
  const themNow = () => people().them, dressed = () => Boolean(themNow().look);

  const screens = {
    hello: {
      title: "Just the two of you.", text: "", next: "Let’s go",
      build() {
        const list = node("ul", "", "what");
        for (const [sign, words] of [["camera", "One photo each, every day"], ["note", "Notes, songs and small asks"], ["map", "Every day you keep, and where it was"]]) {
          const item = node("li");
          item.innerHTML = icon(sign);
          item.append(node("span", words));
          list.append(item);
        }
        tools.append(list);
      }
    },
    me: {
      title: "First, you.", text: "Your color follows you around the app.", next: "That’s me",
      build() {
        const label = node("label", "What do they call you?"), name = node("input");
        name.id = "welcome-name";
        name.maxLength = 16;
        name.autocomplete = "off";
        name.enterKeyHint = "done";
        name.placeholder = "Name or nickname";
        name.value = me.name;
        name.oninput = () => { me.name = name.value.trim().slice(0, 16); };
        label.append(name);
        const row = node("div", "", "swatches");
        const draw = () => row.replaceChildren(...colors(me.color, (color) => { me.color = color; feel.play("pick"); figures(); hop("me"); }));
        draw();
        tools.append(label, row);
      },
      async leave() {
        if (me.id) await save(me);
      }
    },
    them: {
      title: () => dressed() ? "Look at them." : "You dress them.", text: () => dressed() ? "They can’t change it. Only you can." : "And they dress you. No take-backs, no peeking at your own closet.",
      next: "Next",
      build() {
        const button = node("button", dressed() ? "Change their clothes" : "Dress " + theirName(), "wide");
        button.type = "button";
        button.onclick = () => { stopParade(); dress(); };
        tools.append(button);
      }
    },
    link: {
      title: "Now get them in here.", text: "Send them a code. It lets one person in.", next: () => alone() ? "Later" : "Next",
      build() {
        const button = node("button", alone() ? "Make a code" : "They’re in", "wide");
        button.type = "button";
        button.disabled = !alone();
        button.onclick = () => invite();
        tools.append(button);
      }
    },
    install: {
      title: "Put us on your home screen.", next: () => iphone && !preview ? "Done, I’ll open it there" : "Next",
      text: () => androidDownload ? "The widgets come with it." : iphone ? "Reminders only work from there." : "It opens like any other app.",
      build() {
        if (androidDownload) {
          const link = node("a", "Download the app", "wide");
          link.href = "./us-here.apk";
          link.download = "us-here.apk";
          const list = node("ol", "", "steps");
          list.append(...["Open the file when it’s there", "Allow your browser to install it", "Open Us, Here and sign in"].map((line) => { const item = node("li"); item.append(node("span", line)); return item; }));
          return tools.append(link, list);
        }
        if (installPrompt) {
          const button = node("button", "Add it now", "wide");
          button.type = "button";
          button.onclick = async () => { if (await askInstall()) { feel.play("success"); step(1); } };
          return tools.append(button);
        }
        const list = node("ol", "", "steps");
        const lines = iphone ? ["Tap Share in Safari", "Tap Add to Home Screen", "Open it from the new icon and sign in"] : ["Open your browser’s menu", "Tap Add to home screen or Install app"];
        list.append(...lines.map((line) => { const item = node("li"); item.append(node("span", line)); return item; }));
        tools.append(list);
        if (iphone && !preview) {
          const stay = node("button", "Stay in Safari for now", "wide plain");
          stay.type = "button";
          stay.onclick = () => { steps = ["install", "me", alone() ? "link" : "them", "photo"]; at = 0; step(1); };
          tools.append(stay);
        }
      }
    },
    remind: {
      title: "Hear from each other.", text: "When their photo is in, when they ask or nudge you, and once a day if you forget yours:", next: "Allow notifications",
      build() {
        const row = node("div", "", "hours");
        row.setAttribute("role", "group");
        row.setAttribute("aria-label", "Reminder time");
        const label = node("label", "Another time", "any-time"), other = node("input");
        other.type = "time";
        other.max = "23:50";
        other.value = hour;
        const choose = (value) => {
          hour = value;
          for (const button of row.children) button.setAttribute("aria-pressed", String(button.value === hour));
          feel.play("pick");
          ping();
        };
        for (const value of ["12:00", "17:00", "19:00", "21:00"]) {
          const button = node("button", notices.sayTime(value));
          button.value = value;
          button.type = "button";
          button.setAttribute("aria-pressed", String(value === hour));
          button.onclick = () => { other.value = value; choose(value); };
          row.append(button);
        }
        other.onchange = () => { if (/^\d\d:\d\d/.test(other.value)) choose(other.value.slice(0, 5) > "23:50" ? "23:50" : other.value.slice(0, 5)); else other.value = hour; };
        label.append(other);
        const later = node("button", "Not now", "wide plain");
        later.type = "button";
        later.onclick = () => step(1);
        tools.append(row, label, later);
      },
      async leave() {
        const { on, text } = await notices.remind(hour);
        if (!on) throw new Error(text || "Not turned on. You can do it later in Us.");
      }
    },
    photo: { title: "Now the first one.", text: "Your ceiling counts. So does your lunch.", next: "Take today’s photo", finish: "Not now" }
  };
  const say = (value) => typeof value === "function" ? value() : value ?? "";

  /* The stage: both people, full height. Each screen moves them, so one scene runs through the whole welcome. */
  const actor = {}, inner = {};
  for (const who of ["them", "me"]) {
    actor[who] = node("div", "", "walker " + who);
    inner[who] = node("div", "", "step");
    actor[who].append(inner[who]);
    stage.append(actor[who]);
  }
  // Nobody is dressed yet on the first visit, so the first screens borrow ready-made looks. They are never saved.
  const guests = [["curls", "black", "s6", "sunday coffee"], ["bob", "auburn", "s2", "band practice"], ["fringe", "black", "s4", "2009 forever"], ["afro", "espresso", "s7", "beach day"], ["waves", "honey", "s2", "library date"], ["spikes", "black", "s3", "scene kid"], ["braids", "brown", "s5", "market run"], ["quiff", "copper", "s1", "movie night"]];
  const guest = (index) => {
    const [hair, hairColor, skin, idea] = guests[index % guests.length];
    return { ...starterLook, ...wearIdea(idea), hair, hairColor, skin };
  };
  // Everyone on this stage can be tapped. Buttons below say the same things, so nothing depends on finding it.
  stage.addEventListener("click", (event) => {
    const who = ["them", "me"].map((name) => [name, actor[name].getBoundingClientRect()]).filter(([, box]) => event.clientX > box.left && event.clientX < box.right && event.clientY > box.top)
      .sort((a, b) => Math.abs(event.clientX - a[1].left - a[1].width / 2) - Math.abs(event.clientX - b[1].left - b[1].width / 2))[0]?.[0];
    if (who) poke.react(inner[who].querySelector("svg"), event, who === "me" ? me?.color ?? people().me.color : people().them.color);
  });
  const watcher = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  watcher.setAttribute("class", "watcher");
  watcher.setAttribute("viewBox", "-300 -60 600 420");
  // It looks at whatever was just touched.
  sheet.addEventListener("pointerdown", (event) => {
    const box = watcher.getBoundingClientRect(), x = Math.max(-1, Math.min(1, (event.clientX - box.left - box.width / 2) / 160)), y = event.clientY < box.top + 70 ? -.6 : 1;
    watcher.style.setProperty("--look", "translate(" + x * 10 + "px," + (y * 9 - 6) + "px)");
  });
  const bubble = node("div", "", "ping"), phone = node("div", "", "phone"), prints = node("div", "", "prints");
  bubble.innerHTML = '<svg viewBox="0 0 320 60" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M70-60Q30-10 62 34M250-60q40 50 8 94" stroke-width="13"/><path d="M50 30v18M62 32v20M74 30v18M246 30v18M258 32v20M270 30v18" stroke-width="10"/></svg><b></b><span></span>';
  phone.innerHTML = '<i></i><i></i><i></i><i></i><i></i><img src="./icon-192.png" alt=""><i></i><i></i>';
  prints.innerHTML = "<i></i><i></i>";
  stage.prepend(watcher);
  stage.append(prints, phone, bubble);

  const breathing = (person) => '<div class="breath">' + wholePerson(person) + "</div>";
  function figures() {
    const pair = people();
    const meeting = steps[at] === "hello", name = steps[at];
    // The same shades the rest of the app will use, even before this color is saved.
    const drawn = pairColors(pair.them, me ? { id: me.id, color: me.color } : pair.me), mine = drawn.me;
    inner.me.innerHTML = breathing({ ...pair.me, ...(me ?? {}), color: mine, look: pair.me.look ?? (meeting ? guest(1) : null) });
    inner.them.innerHTML = breathing({ ...pair.them, color: drawn.them, look: pair.them.look ?? (meeting ? guest(0) : null) });
    sheet.style.setProperty("--me", mine);
    sheet.style.setProperty("--on-me", onColor(mine));
    sheet.style.setProperty("--them", drawn.them);
    // Words sit right on the hill and the sky, so each step says which color can be read there.
    const [sky, hill] = { hello: [drawn.them, mine], me: [mine, drawn.them], them: [drawn.them, mine], link: [drawn.them, mine], install: [mine, drawn.them], remind: ["#3a2c7d", mine], photo: [drawn.them, mine] }[name];
    sheet.style.setProperty("--on-sky", onColor(sky));
    sheet.style.setProperty("--on-ground", onColor(hill));
    watcher.innerHTML = watcherMarkup(name === "them" || name === "photo" ? pair.me.hair : pair.them.hair);
  }
  const hop = (who) => play(inner[who], [{ transform: "none" }, { transform: "translateY(-16px) scale(.98,1.03)" }, { transform: "scale(1.04,.96)" }, { transform: "none" }], { duration: 420, easing: easeOut, fill: "none" });
  // Undressed, they try on ready-made looks one after another. It shows what the button does.
  function stopParade() { clearInterval(parade); parade = 0; }
  function startParade() {
    stopParade();
    if (dressed() || calmMotion.matches) return;
    parade = setInterval(() => {
      if (!sheet.open || dressed() || document.visibilityState !== "visible") return;
      inner.them.innerHTML = breathing({ ...themNow(), look: guest(++turn + 1) });
      hop("them");
    }, 1300);
  }
  function ping() {
    bubble.querySelector("b").textContent = notices.sayTime(hour);
    bubble.querySelector("span").textContent = "Photo time. Your ceiling counts.";
    play(bubble, [{ transform: "translate(-50%,-170%) rotate(4deg)" }, { transform: "translate(-50%,0) rotate(-2deg)" }], { duration: 360, easing: easeOut });
  }

  function show(entering) {
    const name = steps[at], screen = screens[name];
    stopParade();
    sheet.dataset.step = name;
    byId("welcome-title").textContent = say(screen.title);
    byId("welcome-text").textContent = say(screen.text);
    message.textContent = "";
    tools.replaceChildren();
    screen.build?.();
    next.textContent = say(screen.next);
    back.textContent = screen.finish ?? "Back";
    back.hidden = !at;
    // One question on its own has its "Not now", so it needs neither Skip nor dots.
    byId("welcome-skip").hidden = Boolean(screen.finish) || steps.length === 1;
    if (name === "remind") asked = true;
    const dots = byId("welcome-dots");
    dots.hidden = steps.length === 1;
    dots.setAttribute("aria-label", "Step " + (at + 1) + " of " + steps.length);
    dots.replaceChildren(...steps.map((_, index) => node("i", "", (index <= at ? "on" : "") + (index === at ? " here" : ""))));
    figures();
    if (name === "them") startParade();
    if (name === "remind") ping();
    if (entering) {
      play(watcher, [{ transform: "translateY(110px)" }, { transform: "none" }], { duration: 620, delay: 90, easing: easeSpring, fill: "backwards" });
      play(sheet.querySelector(".welcome-card"), [{ transform: "translateX(" + entering * 26 + "px)", opacity: .3 }, { transform: "none", opacity: 1 }], { duration: 300, easing: easeOut, fill: "none" });
      byId("welcome-title").focus({ preventScroll: true });
    }
  }
  function step(by) {
    if (at + by >= steps.length) return finish();
    at = Math.max(0, at + by);
    feel.play("pop");
    show(by);
  }
  function finish(then) {
    stopParade();
    document.documentElement.classList.remove("welcoming");
    done(asked);
    const leaving = play(sheet, [{ transform: "none" }, { transform: "translateY(100%)" }], { duration: 320, easing: "cubic-bezier(.5,0,.8,.4)" });
    leaving.onfinish = () => { sheet.close(); leaving.cancel(); };
    then?.();
  }
  next.onclick = async () => {
    if (busy) return;
    const name = steps[at], owner = me;
    if (name === "photo") return finish(shoot);
    if (name === "install" && iphone && !preview && !steps.includes("me")) return finish();
    busy = next.disabled = true;
    message.textContent = "";
    try {
      await screens[name].leave?.();
      if (sheet.open && owner === me) step(1);
    } catch (problem) {
      message.textContent = problem.message;
      feel.play("error");
    } finally { busy = next.disabled = false; }
  };
  back.onclick = () => steps[at] === "photo" ? finish() : step(-1);
  byId("welcome-skip").onclick = () => finish();
  sheet.addEventListener("cancel", (event) => { event.preventDefault(); if (at) step(-1); else if (steps.length === 1) finish(); });
  sheet.addEventListener("close", () => { stopParade(); document.documentElement.classList.remove("welcoming"); });

  return {
    get open() { return sheet.open; },
    // only: one step on its own, for someone who set everything up before.
    start(only) {
      const { id, name, chosen, color } = people().me;
      me = { id, name, color: chosen ?? color, hair: people().me.hair };
      // On an iPhone the home-screen app is a separate place that signs in on its own, so the rest waits until they're in it.
      steps = installedApp() ? ["hello", "me", "them", "remind", "photo"] : iphone && !preview ? ["hello", "install"] : ["hello", "me", "them", "install", "remind", "photo"];
      // The pages before signing in already said what this is. Dressing someone waits until they're here.
      steps = steps.map((name) => name === "them" && alone() ? "link" : name).filter((name) => (name !== "remind" || notices.able) && (name !== "hello" || !introduced()));
      if (only) steps = [only];
      at = 0;
      asked = false;
      sheet.showModal();
      document.documentElement.classList.add("welcoming");
      show();
      byId("welcome-title").focus({ preventScroll: true });
      // They come in from their own sides and stop in the middle.
      for (const [who, side] of [["them", -1], ["me", 1]]) {
        play(actor[who], [{ transform: "translateX(" + side * 260 + "px)" }, { transform: "none" }], { duration: 1150, delay: 160, easing: "cubic-bezier(.3,.2,.4,1)", fill: "backwards" });
        play(inner[who], [{ transform: "rotate(0)" }, { transform: "rotate(5deg) translateY(-7px)" }, { transform: "rotate(0)" }, { transform: "rotate(-5deg) translateY(-7px)" }, { transform: "rotate(0)" }], { duration: 380, iterations: 3, delay: 160, fill: "none" });
      }
      setTimeout(() => { if (sheet.open && at === 0) { hop("them"); hop("me"); } }, calmMotion.matches ? 0 : 1380);
    },
    // The dress tray opens on top, so the figure here follows what was saved.
    render() { if (sheet.open) show(); }
  };
}
