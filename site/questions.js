"use strict";
// One question a day, the same one on both phones. Neither answer shows until both are in, and questions.sql is what keeps it that way.
// Add new ones at the end. The day decides which one it is, so moving the old ones around changes the coming days.
const dayQuestions = [
  "What did I do this week that you never thanked me for?",
  "Which photo of us would you save first?",
  "What smell makes you think of me?",
  "What’s a small thing you want us to do before the month ends?",
  "Which of my habits did you secretly pick up?",
  "What were you wrong about when we first met?",
  "What song is stuck in your head right now?",
  "If we had tomorrow off, where would we be by noon?",
  "What’s the best thing we’ve eaten together?",
  "When did you last want to call me and didn’t?",
  "What do I say that nobody else says?",
  "What are you looking forward to, even a little?",
  "Which of my clothes do you want to keep?",
  "What’s one thing you’d like me to ask you about more?",
  "What made you laugh today?",
  "What did you notice about me before we ever talked?",
  "Which place felt like ours the first time we went?",
  "What’s a chore you’d trade me for a kiss?",
  "What would you order for me without asking?",
  "What’s something you’re proud of that you haven’t told me?",
  "What’s our worst photo, and why do you like it?",
  "What do you do when you miss me?",
  "Which trip should we take again, exactly the same?",
  "What’s a rule our future home needs?",
  "What’s the kindest thing I’ve said to you?",
  "What would our movie be called?",
  "What’s one worry I can take off you this week?",
  "Which friend of yours gets me the most?",
  "What do you want to be better at by next year?",
  "What’s a food I got you to like?",
  "What’s the most us thing we’ve ever done?",
  "What time of day do you think of me the most?",
  "What do you wish we had a photo of?",
  "What’s a promise you’re glad I kept?",
  "What would you name our pet? Any pet.",
  "What’s your favorite thing to do with me that costs nothing?",
  "Which message of mine do you still remember?",
  "What did you learn from your parents about love?",
  "What’s a silly thing you’d fight for?",
  "What’s the first thing you want to do next time we see each other?",
  "What’s one thing you’d never change about us?",
  "What was the best part of today?",
  "Where do you want to wake up on your next birthday?",
  "What do I worry about that I don’t need to?",
  "What’s a skill of mine you’d steal?",
  "What would you cook if I came over hungry right now?",
  "What was going on the moment you knew?",
  "Which holiday do we do best?",
  "What would you tell yourself the day before we met?",
  "What’s something new you want to try with me?",
  "What’s the last thing you looked up because of me?",
  "What’s your favorite sound I make?",
  "When do you feel the most taken care of?",
  "Which of our plans keeps getting pushed back? Let’s pick a day.",
  "What’s a compliment you never believe?",
  "What should we stop saving for a special day?",
  "What do you like about how we fight?",
  "What’s the best present you never asked for?",
  "What’s a tradition we made by accident?",
  "What do you want more of this week: rest, noise, or me?",
  "What’s the weirdest dream you remember with me in it?",
  "Which three words would your best friend use for us?",
  "What’s something I’m good at that I don’t see?",
  "What did you almost say the last time we were together?",
  "What’s your comfort show, and may I watch it with you?",
  "If I had a warning label, what would it say?",
  "What’s a tiny luxury you want us to have one day?",
  "What’s one thing we should do slower?",
  "Which street, café or corner is ours?",
  "What’s the longest you could go without telling me good news?",
  "What do you hope we still do when we’re seventy?",
  "What’s the nicest thing that happened to you this week?",
  "What do you want me to remind you of on bad days?",
  "What’s an opinion of mine that changed yours?",
  "What’s in your bag or pocket right now?",
  "What’s your favorite thing about my family?",
  "What should our next photo be?",
  "What do you do better since you met me?",
  "What’s a question you’ve been meaning to ask me?",
  "Which day with me would you live twice?",
  "What’s one thing that felt hard today?",
  "What’s your plan if we win a free weekend?",
  "What’s the cheapest date you ever loved?",
  "What are you saving to tell me in person?",
  "What’s a word only we use?",
  "What do you like to be called?",
  "What would you put in a box for us to open in ten years?",
  "What do I look like when I’m happy?",
  "Who falls asleep first, and whose fault is it?",
  "What’s one thing you want to thank me for right now?"
];
const questionFor = (day) => dayQuestions[Math.floor(Date.parse(day + "T00:00:00Z") / 864e5) % dayQuestions.length];

function createQuestions(client, { people, today, seen, remember, changed }) {
  const byId = (id) => document.getElementById(id);
  const sheet = byId("question-sheet"), form = byId("question-form"), field = byId("question-text"), chip = byId("open-question"), message = byId("question-message"), send = byId("send-answer");
  let owner = null, rows = [], busy = false, request = 0, timer = 0, changing = false;
  const draft = trays.draft(sheet, form, () => Boolean(owner));
  const them = () => people().them.name || "They";
  const before = (day, days) => new Date(Date.parse(day + "T00:00:00Z") - days * 864e5).toISOString().slice(0, 10);
  const read = (from, to) => client.rpc("read_answers", { p_from: from, p_to: to }).then((result) => result, (error) => ({ error }));
  // Whoever answers first settles the question, so the saved words win over this phone's list.
  const pick = (list, day) => {
    const mine = list.find((row) => row.day === day && row.user_id === owner), theirs = list.find((row) => row.day === day && row.user_id !== owner);
    return { day, mine, theirs, question: (theirs ?? mine)?.question ?? questionFor(day) };
  };

  function said(who, text) {
    const bubble = element("div", "", "said " + who);
    bubble.append(element("strong", who === "me" ? "You" : people().them.name || "Them"), element("p", text));
    return bubble;
  }
  // For a day on the road. Nothing to show when only one of you answered.
  function pair({ question, mine, theirs }) {
    const block = element("div", "", "answered");
    if (question) block.append(element("h4", question));
    for (const [who, one] of [["them", theirs], ["me", mine]]) if (one?.body) block.append(said(who, one.body));
    return block;
  }
  function render() {
    if (!owner) return;
    const now = pick(rows, today()), { mine, theirs } = now, both = mine && theirs, fresh = theirs && !mine || both && seen("answers-seen") !== now.day;
    chip.dataset.state = fresh ? "new" : "idle";
    byId("question-chip").textContent = both ? "Answers" : mine ? "Answered" : "Question";
    chip.setAttribute("aria-label", both ? "Read today’s answers" : theirs ? them() + " answered today’s question. Your turn." : mine ? "You answered. Waiting for " + (people().them.name || "them") + "." : "Answer today’s question");
    byId("question-title").textContent = now.question;
    const writing = !mine || changing;
    form.hidden = !writing;
    byId("question-pair").replaceChildren(...both ? [said("them", theirs.body), said("me", mine.body)] : mine && !changing ? [said("me", mine.body)] : []);
    byId("question-wait").textContent = both ? "" : theirs ? them() + " already answered. Yours opens it." : mine && !changing ? "It opens for both of you once " + (people().them.name || "they") + (people().them.name ? " answers." : " answer.") : "Neither of you sees the other’s answer until both are in.";
    byId("question-change").hidden = !mine || both || changing;
  }
  async function refresh() {
    if (!owner) return;
    const person = owner, ticket = ++request, day = today(), { data, error } = await read(before(day, 45), day);
    if (person !== owner || ticket !== request) return;
    // Without questions.sql the rest of the app carries on and the button stays away.
    if (error) return void (chip.hidden ||= /PGRST202|42883/.test(error.code));
    chip.hidden = false;
    const waited = pick(rows, day);
    rows = data;
    render();
    changed();
    const now = pick(rows, day);
    if (sheet.open && now.mine && now.theirs && waited.mine && !waited.theirs) opened();
    wait();
  }
  // Their answer has no live signal, because a signal would have to say who wrote what. The open tray looks again now and then.
  function wait() {
    clearTimeout(timer);
    const { mine, theirs } = pick(rows, today());
    if (sheet.open && mine && !theirs) timer = setTimeout(refresh, 15e3);
  }
  function opened() {
    const day = today();
    remember("answers-seen", day);
    render();
    feel.play("reveal");
    scene.cheer();
    [...byId("question-pair").children].forEach((bubble, n) => play(bubble, [{ opacity: 0, transform: "translateX(" + (n ? 28 : -28) + "px) scale(.9)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: n * 110, easing: easeSpring, fill: "backwards" }));
  }
  function open() {
    if (!owner) return;
    changing = false;
    message.textContent = "";
    const { mine, theirs, day } = pick(rows, today()), both = mine && theirs, first = both && seen("answers-seen") !== day;
    if (!mine && !draft.unsaved()) draft.start();
    render();
    trays.open(sheet, people()[theirs && !mine ? "them" : "me"], "happy");
    if (first) opened();
    void refresh();
  }
  chip.onclick = open;
  byId("question-change").onclick = () => {
    changing = true;
    field.value = pick(rows, today()).mine.body;
    draft.start();
    render();
    field.focus();
  };
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const body = field.value.trim();
    if (busy || !body) return void (body || field.focus());
    const person = owner, { day, question } = pick(rows, today());
    busy = send.disabled = true;
    message.textContent = "";
    const { error } = await client.rpc("answer_question", { p_day: day, p_question: question, p_body: body }).then((result) => result, (failure) => ({ error: failure }));
    busy = send.disabled = false;
    if (person !== owner) return;
    if (error && !/Both are in/.test(error.message)) {
      feel.play("error");
      message.textContent = /day is over/.test(error.message) ? "It’s past midnight, so there’s a new question. Your words are still here." : "Didn’t send. Check your connection and try again.";
      return void refresh();
    }
    changing = false;
    draft.done();
    form.reset();
    await refresh();
    if (person !== owner) return;
    const now = pick(rows, day);
    if (now.mine && now.theirs) opened(); else feel.play("send");
    wait();
  });
  sheet.addEventListener("close", () => { clearTimeout(timer); changing = false; });
  trays.prepare(sheet, () => busy);

  return {
    render, refresh, open,
    // Only once both were opened here, so nothing is told before it is seen.
    lately: () => { const now = pick(rows, today()); return now.mine?.body && now.theirs?.body && seen("answers-seen") === now.day ? [now.mine, now.theirs] : []; },
    // Two answers without their question, for a list that already says it.
    block: ({ mine, theirs }) => pair({ mine, theirs }),
    // The answers of one day, for its page. Nothing when there aren't two.
    async on(day) {
      let one = pick(rows, day);
      if (!one.mine && !one.theirs && day < before(today(), 45)) {
        const person = owner, { data } = await read(day, day);
        if (person !== owner) return null;
        one = pick(data ?? [], day);
      }
      return one.mine?.body && one.theirs?.body ? pair(one) : null;
    },
    // Everything, for the backup. The database hands out 1,000 rows at a time, which is more than a year.
    async all() {
      const found = [];
      for (let to = today(); ; to = before(to, 401)) {
        const { data, error } = await read(before(to, 400), to);
        if (error || !data.length) return found;
        found.push(...data);
      }
    },
    start(id) { owner = id; render(); void refresh(); },
    clear() {
      owner = null;
      rows = [];
      request += 1;
      clearTimeout(timer);
      changing = false;
      draft.done();
      form.reset();
      for (const id of ["question-title", "question-pair", "question-wait", "question-message", "question-chip"]) byId(id).replaceChildren();
    }
  };
}
