"use strict";
// Today shows one thing at a time: what is waiting from them, the most pressing first, and how many come after it.
// Each button in the send tray already knows its own state, so this only reads them.

function createNext({ them }) {
  const byId = (id) => document.getElementById(id), tray = byId("send-sheet"), row = byId("next-row"), card = byId("next-thing"), date = byId("today-chip");
  const name = () => them() || "They";
  const kinds = [
    ["open-ask", () => byId("ask-face").innerHTML, (button) => button.getAttribute("aria-label")],
    ["open-note", () => icon("note"), () => name() + " left you a note"],
    ["open-song", () => icon("music"), () => name() + " sent a song"],
    ["open-question", () => "?", (button) => button.hasAttribute("data-both") ? "Both answered. Read them." : name() + " answered. Your turn."]
  ];
  // Something opened but not answered goes to the back, so it never stands in front of the rest.
  let passed = [], top = null;
  const waiting = () => kinds.filter(([id]) => !byId(id).hidden && ["asked", "new"].includes(byId(id).dataset.state))
    .sort((a, b) => passed.indexOf(a[0]) - passed.indexOf(b[0]));

  function draw() {
    const line = waiting();
    passed = passed.filter((id) => line.some(([one]) => one === id));
    card.hidden = !line.length;
    // The next date fills the place when nothing waits.
    date.hidden = Boolean(line.length) || !byId("chip-number").textContent;
    const alone = card.hidden && date.hidden;
    row.toggleAttribute("data-alone", alone);
    byId("send-label").textContent = alone ? "Send something" : "Send";
    if (!line.length) return void (top = null);
    const [id, picture, words] = line[0], more = line.length - 1, said = words(byId(id));
    top = id;
    byId("next-picture").innerHTML = picture();
    byId("next-words").textContent = said;
    byId("next-more").textContent = more ? "+" + more : "";
    card.setAttribute("aria-label", said + (more ? " " + more + " more after this." : ""));
  }
  card.onclick = () => {
    const id = top;
    if (!id) return;
    passed = [...passed.filter((one) => one !== id), id];
    byId(id).click();
    draw();
  };
  // From the send tray to the one picked, without closing in between.
  tray.addEventListener("click", (event) => { if (event.target.closest(".do")) trays.swap(tray); }, true);
  new MutationObserver(draw).observe(tray, { subtree: true, attributes: true, attributeFilter: ["data-state", "aria-label", "hidden"] });

  return {
    draw,
    clear() {
      for (const [id] of kinds) byId(id).dataset.state = "idle";
      byId("chip-number").textContent = "";
      draw();
      byId("next-words").textContent = "";
      byId("next-picture").replaceChildren();
      card.removeAttribute("aria-label");
    }
  };
}
