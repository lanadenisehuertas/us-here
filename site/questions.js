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
  "What’s one thing you want to thank me for right now?",
  // From here on new ones. With 391 questions, 26 December 2026 is the first of them, and the next 300 days follow in order.
  "What’s the first thing you remember about my voice?",
  "What do I do when I think nobody is looking?",
  "What should our kitchen always have in it?",
  "If we swapped lives for a day, what would you do first as me?",
  "What took more energy today than it should have?",
  "What’s something you believed as a kid that you still half believe?",
  "What’s your favorite smell in the whole world?",
  "What’s the best thing you’ve ever eaten on a stranger’s tip?",
  "Where in the world do you want to see the sunrise with me?",
  "Which of my friends would you call in a crisis?",
  "What’s your favorite way to be woken up?",
  "Stay in or go out tonight, and what would we do?",
  "What are you learning right now, even slowly?",
  "What’s the strangest thing you’ve ever eaten?",
  "What’s something I did this month that you noticed?",
  "What did you want to be when you grew up, and why?",
  "What would you make if you had a whole studio for a day?",
  "What’s worth spending more on, and what never is?",
  "What did you dream about last night?",
  "Which of our dates would you redo with a bigger budget?",
  "What’s my most predictable order at a restaurant?",
  "What room do you want in our future home that nobody else has?",
  "If we were a band, what would we be called and who sings?",
  "What did you eat today that you’d recommend?",
  "What does a good apology look like to you?",
  "What texture makes you happy?",
  "What dish should we learn to cook together?",
  "Window seat or aisle, and why is the answer obvious?",
  "What’s a family recipe you want to keep alive?",
  "What makes a kiss memorable?",
  "Sunrise or sunset with me, and where?",
  "What would you try if you knew you couldn’t fail?",
  "What’s your most useless talent?",
  "What part of our life right now do you want to remember?",
  "What was your favorite toy, and where is it now?",
  "What story would you write about us, in one sentence?",
  "What’s a chore you secretly like?",
  "What’s the bravest thing you’ve seen me do?",
  "What’s a first we haven’t had yet?",
  "What would I grab first if the house was on fire, apart from you?",
  "What city would you try living in with me for a year?",
  "If you could relive one ordinary day of your childhood, which one?",
  "What annoyed you today that we should laugh about together?",
  "When do you feel most like yourself?",
  "What’s the best view you’ve ever had?",
  "Pineapple on pizza: where do we stand as a couple?",
  "What’s a place you went alone that you want to show me?",
  "What did your family do on Sundays when you were small?",
  "What does a perfect hug feel like to you?",
  "Big party, small dinner, or just us two: how would you celebrate a big day?",
  "What’s a habit you want to start, and how can I help?",
  "What would you be arrested for in a cartoon?",
  "What’s one thing about this year you’re thankful for?",
  "What was the best day of a childhood summer?",
  "Which photo of us should be a painting?",
  "Who would win at keeping a plant alive, and why?",
  "What’s a sign that we’re a good team?",
  "What’s a first impression of mine that turned out right?",
  "What’s a word I say too much?",
  "What do you want our Sundays to look like in five years?",
  "If we had to survive in the wild, who does what?",
  "What’s a small win from this week?",
  "What’s something you’ve forgiven that you’re proud of forgiving?",
  "Which sound means you’re home?",
  "What’s your perfect breakfast in bed?",
  "What’s the best souvenir you ever got?",
  "Which relative are you most like?",
  "What’s a way I show love that you didn’t expect?",
  "Text or call when you miss me?",
  "What’s something you used to hate and now love?",
  "What’s a conspiracy theory you’d invent about us?",
  "Who should we thank for helping us along?",
  "What were you scared of as a kid?",
  "What would our flag look like?",
  "What do you want our weekend routine to be?",
  "What would you love to hear me say tonight?",
  "What’s a moment with me you replay when you can’t sleep?",
  "What do I do that makes you feel calm right away?",
  "What’s a skill we should learn together?",
  "If we were in a heist movie, what’s my role?",
  "What was the weather like in your head today?",
  "What’s a moment you felt really seen by me?",
  "What’s the most comforting food you know?",
  "What snack would you share with me but nobody else?",
  "Beach, mountains or a city: where do we recharge?",
  "What’s a family tradition you’d bring into ours?",
  "What’s the most romantic thing that isn’t supposed to be romantic?",
  "Would you rather relive our first date or skip to a day ten years ahead?",
  "What’s a goal you’re quietly working on?",
  "Which household object do you trust least?",
  "What’s a hard time we got through that you’re proud of?",
  "What was your favorite snack after school?",
  "If you could invent a holiday just for us, what would we celebrate?",
  "What’s one thing we could fix at home that would make life nicer?",
  "What do you want to celebrate about us this month?",
  "What’s the funniest misunderstanding we’ve had?",
  "What would my superpower be, judging by how I actually live?",
  "What’s one tradition you want to start this year?",
  "Which decade would we have been the best couple in?",
  "Who did you talk to today that made you smile?",
  "What’s a part of your past you wish I could have met?",
  "Which season suits us best?",
  "What’s the most overrated food?",
  "What would our road trip snacks be?",
  "What’s a story about you that your family always tells?",
  "What’s a love song that feels too true?",
  "Cook together, or order in and do nothing?",
  "What’s a small risk you want to take this month?",
  "What’s your karaoke song, and will you sing it for me?",
  "What do I do that makes your day easier?",
  "What did you collect as a kid?",
  "What would you draw if I asked you to draw me right now?",
  "How do you like to spend a lazy rainy day?",
  "Which of my stories do you like hearing again?",
  "Which outfit of mine do you remember from a specific day?",
  "What’s my secret talent that I’d never admit to?",
  "What would you like our home to smell like?",
  "If our day could have one extra room, like a nap room, what would it be?",
  "What’s something you did today just for yourself?",
  "What makes you feel safe in a relationship?",
  "What color would you paint a room just for us?",
  "What would our signature drink be called?",
  "Which country’s food would you travel just to eat?",
  "Which friend would you trust to plan our surprise party?",
  "What did I do that made you fall a little more?",
  "Matching outfits: cute or never?",
  "What’s the best decision you made this year?",
  "What’s the worst haircut you’ve ever had?",
  "What’s a quality of mine you’d want in a best friend?",
  "Which teacher do you still remember, and why?",
  "What should our next small project together be?",
  "How much time alone do you need in a week?",
  "What would you do with me if we had one more hour today?",
  "What was the first meal we shared, and what would you order now?",
  "What would I be famous for in a small town?",
  "Where should we go when we have a week and no plan?",
  "If you could have dinner with any version of me, which age would you pick?",
  "What did you notice today that most people missed?",
  "What did your younger self want that you have now?",
  "What’s your favorite kind of rain?",
  "Which restaurant would you take me to for big news?",
  "What’s the smallest trip that felt the biggest?",
  "Who in your life do you want me to know better?",
  "What do you love about the way I love you?",
  "Would you rather know the future or forget one bad day?",
  "What’s something you’re better at than you were a year ago?",
  "What would your wrestler name be?",
  "What’s a worry from last year that turned out fine?",
  "What was your first best friend like?",
  "What would a museum about you have in its first room?",
  "What’s a purchase that changed your life a little?",
  "What three wishes would you make for us?",
  "When did you first feel at home with me?",
  "Which job would I be terrible at, and why?",
  "What do you want us to be known for among our friends?",
  "If we had a cooking show, what’s the name and the signature dish?",
  "What’s something you want to say no to this week?",
  "What’s a lesson you learned the hard way?",
  "What’s a taste that takes you right back to childhood?",
  "What’s a food you’d never try, and could I change your mind?",
  "Where would you take me on a surprise trip?",
  "What’s the best thing a friend ever did for you?",
  "How do you like to be cheered up?",
  "Spontaneous trip or a perfectly planned one?",
  "What would you like more courage for?",
  "What’s the most embarrassing song you know all the words to?",
  "What’s an ordinary moment with me that felt special?",
  "What’s a game you made up as a kid?",
  "What would our first song be called if we wrote one?",
  "What’s something small we should buy for us?",
  "What’s a little thing about today you want me to know?",
  "What’s a time I surprised you without meaning to?",
  "What’s my tell when I’m tired but pretending I’m not?",
  "What’s a dream of yours I should help with?",
  "If you could freeze one week of your life, which one would it be?",
  "What would make tonight perfect?",
  "What do you want me to do when you go quiet?",
  "What’s the coziest place you’ve ever been?",
  "What would you order for a midnight snack right now?",
  "What’s on your packing list that I would forget?",
  "What would you want my family to know about you?",
  "What’s a date you’ve imagined but never told me about?",
  "Morning person or night owl, and who is right?",
  "What does a good year look like to you?",
  "Which emoji are you today?",
  "What have I taught you, even by accident?",
  "What did your room look like when you were ten?",
  "Which three things describe our life right now?",
  "Which part of the day should be phone-free?",
  "What’s the best way to end a day together?",
  "What’s the most nervous you’ve been around me?",
  "What’s my tell when I’m about to cry?",
  "What’s one thing you want to own one day that would make you very happy?",
  "Which game would we be unbeatable at as a team?",
  "What’s the last thing that made you proud of yourself?",
  "Which of your values do you never bend on?",
  "What would a perfect slow morning with me look like?",
  "A house by the sea or a flat in the city?",
  "What would you do if you were invisible for an hour?",
  "What should we call this chapter of our life?",
  "Which trip of ours went wrong in the best way?",
  "Which animal am I before coffee?",
  "Which age are you most curious to be with me?",
  "If we had a mascot, what would it be?",
  "What song have you played the most this week?",
  "What’s something you’re still figuring out about yourself?",
  "Which part of my face do you look at first?",
  "Dogs, cats, or a very calm fish?",
  "What’s the weirdest compliment you’ve ever gotten?",
  "What’s a song that belongs to a day we had?",
  "What would I name a boat?",
  "What’s a place we should go back to when we’re old?",
  "If you could only eat one cuisine with me forever, which?",
  "What do you need from me this week?",
  "When did you last feel really brave?",
  "What should I never stop doing?",
  "Movie night: do we choose, or play the first thing we see?",
  "If animals could talk, which would be the rudest?",
  "What did we talk about for hours that you’d talk about again?",
  "What do you think I’m most proud of, honestly?",
  "What do you want to do for our next anniversary that we’ve never done?",
  "What would our couple costume be this year?",
  "What tiny thing can I do for you tomorrow?",
  "What’s a fear you’ve never said out loud?",
  "What’s a small gesture that means a lot to you?",
  "Would you rather have a talking pet or a flying car?",
  "What’s a word you always spell wrong?",
  "What’s the first gift you remember from me?",
  "What’s a fear of mine you think I could beat?",
  "What kind of old couple do you think we’ll be?",
  "What’s a rule of yours that I made you break?",
  "What’s one thing you want to finish before the weekend?",
  "What does home mean to you right now?",
  "What’s the sweetest thing a stranger has said about us?",
  "Board games: are you a sore loser, honestly?",
  "What’s your hot take that would start a family argument?",
  "Which of our inside jokes could you explain to a stranger?",
  "What do I care about more than I let on?",
  "If we opened a tiny shop together, what would it sell?",
  "If we got lost in a city with no phones, what would you do first?",
  "Which part of your day would you skip if you could?",
  "What’s a kind thing someone did for you that changed you?",
  "What do you want to hear more often?",
  "Would you rather sing in public or dance in public with me?",
  "What’s the silliest way you’ve ever hurt yourself?",
  "What’s a small thing I did once that you still think about?",
  "What would I do with a whole free day if nobody needed me?",
  "What’s a big decision you want us to make together, not alone?",
  "What would you do with one million, after the boring stuff?",
  "What did you learn today, even something tiny?",
  "What part of growing up do you miss?",
  "What’s the most attractive thing I do without noticing?",
  "One huge holiday a year or many small ones?",
  "Which cartoon would you live in for a week?",
  "When did you last laugh so hard with me you couldn’t breathe?",
  "Which fictional character am I most like?",
  "What do you want to stop worrying about by next year?",
  "What song should play every time I walk in?",
  "What’s on your mind that you haven’t said yet?",
  "How do you know when you need a break?",
  "If you wrote me a love letter today, how would it start?",
  "Breakfast for dinner: yes or absolutely yes?",
  "What’s the worst gift you’ve ever pretended to love?",
  "What’s a picture of us you love that nobody else would understand?",
  "What would my autobiography be called?",
  "What would our perfect street have on it?",
  "If we had a shared superpower, what would it be?",
  "What’s the best thing you saw online this week?",
  "What’s the hardest thing you’ve done that nobody saw?",
  "What does a good night together look like to you?",
  "Would you rather live without music or without movies?",
  "What would your villain origin story be?",
  "What did you tell your friends about me after our first date?",
  "What’s a habit of mine you hope never changes?",
  "What do you want to teach our future kids, or our future dog?",
  "Which era of history would you sneak us into for a night?",
  "How full is your battery today, from one to ten, and what would charge it?",
  "What do you want people to feel after they spend time with you?",
  "What’s a compliment you want to give me but keep forgetting?",
  "A handwritten letter or a long voice message?",
  "What’s the funniest thing I’ve said half asleep?",
  "If you were a dessert, which would you be?",
  "What’s something about love you understand now that you didn’t before?",
  "If you could rename me for a week, what name?",
  "Who taught you how to be kind?",
  "What’s a rule you’d make if you ran the world for a day?",
  "What’s a dream you gave up on, and do you want it back?",
  "What’s a movie you think I need to see, and why?",
  "What’s the best advice you ignored?",
  "If we could learn any language overnight, which one and why?",
  "What would you like to be forgiven for?",
  "If a movie were made about how we met, who plays us?",
  "When do you feel closest to me without us talking?",
  "What would you put on a billboard about me?",
  "What’s one way I can love you better?",
  "What would you bring to a picnic to impress me?",
  "What do you think we’re best at as a team?",
  "If you could have one meal on repeat for a month, what would it be?",
  "What’s something we disagree on that you secretly enjoy?",
  "If we were stuck in an elevator for an hour, what would we talk about?",
  "What would you want me to know if you couldn’t tell me in person?"
];
const questionFor = (day) => dayQuestions[Math.floor(Date.parse(day + "T00:00:00Z") / 864e5) % dayQuestions.length];

function createQuestions(client, { people, today, notify, seen, remember, changed }) {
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
    chip.toggleAttribute("data-both", Boolean(both));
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
    if (!error) notify({ news: "answer", ref: day });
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
