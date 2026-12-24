"use strict";
// Linking up. One person makes a code, the other types it in, and the database lets exactly those two in (link.sql).
// app.js hands in the client and what to do once someone is in. A code from a link only fills the field in; nobody joins without tapping.
const pairCode = {
  // Look-alike letters are never part of a code, so they can only be a slip of the finger.
  clean: (text) => String(text ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1").replace(/U/g, "V").slice(0, 8),
  // The sample opens with a word instead of a code. It has four letters, so it can never be a real one.
  peek: (text) => /^\s*peek\s*$/i.test(text ?? ""),
  show: (text) => { const code = pairCode.clean(text); return code.length > 4 ? code.slice(0, 4) + " " + code.slice(4) : code; },
  fromHash: (hash) => { const found = /^#join=([0-9A-Za-z -]{8,12})$/.exec(hash); return found && pairCode.clean(found[1]).length === 8 ? pairCode.clean(found[1]) : ""; }
};

function createLink(client, { enter, peek, say, shy, partner, home, kept, keep }) {
  const byId = (id) => document.getElementById(id);
  const form = byId("join"), login = byId("login"), code = byId("join-code"), account = byId("join-account"), button = byId("join-now"), other = byId("join-other"), swap = byId("gate-swap");
  const sheet = byId("invite-sheet"), shown = byId("invite-code"), message = byId("invite-message"), send = byId("invite-send"), again = byId("invite-again");
  let session = null, busy = false, making = false, current = "";
  const settle = (request) => request.then((result) => result, (failure) => ({ error: failure }));
  const offline = (error) => !navigator.onLine || error?.name === "AuthRetryableFetchError";

  // "login": they have an account. "join": they have a code. With a session but no place here yet, only the code is asked for.
  function show(which, waiting = session) {
    session = waiting;
    login.hidden = which !== "login";
    form.hidden = which !== "join";
    other.hidden = !session;
    swap.hidden = !which || Boolean(session);
    swap.textContent = which === "join" ? "I already have an account" : "I have a code";
    fit();
  }
  // Someone who is signed in already, or only looks around, has no account to make.
  function fit() {
    const looking = pairCode.peek(code.value);
    account.hidden = looking || Boolean(session);
    for (const field of account.querySelectorAll("input")) field.disabled = account.hidden;
    button.textContent = looking ? "Look around" : session ? "Link us up" : "Make my account";
  }
  swap.onclick = () => {
    const joining = form.hidden;
    show(joining ? "join" : "login");
    say(joining ? "One code opens it for both of you." : "Just for the two of you.");
    (joining ? code.value ? form.elements.email : code : login.elements.email).focus();
  };
  code.addEventListener("input", () => {
    fit();
    // The space comes back by itself, and the cursor stays at the end where people type.
    const typed = pairCode.show(code.value), end = code.selectionEnd === code.value.length;
    if (typed === code.value) return;
    code.value = typed;
    if (end) code.setSelectionRange(typed.length, typed.length);
  });
  form.elements.password.addEventListener("focus", () => shy(true));
  form.elements.password.addEventListener("blur", () => shy(false));
  other.onclick = async () => {
    other.disabled = true;
    session = null;
    await settle(client.auth.signOut({ scope: "local" }));
    other.disabled = false;
    show("login");
    say("Just for the two of you.");
  };

  const words = {
    wrong: "That code isn’t right. Check it letter by letter.",
    none: "That code has run out or was used. Ask for a new one.",
    slow: "Too many tries. Wait an hour, then try again.",
    full: "Two people are already in here, and that’s all it holds."
  };
  async function makeAccount() {
    const email = form.elements.email.value.trim(), password = form.elements.password.value;
    const made = await settle(client.auth.signUp({ email, password }));
    // With email confirmation on, a known address comes back as a person without identities instead of an error.
    const known = made.error?.code === "user_already_exists" || made.data?.user?.identities?.length === 0;
    // Someone who is in already may type a code as well. No code is waiting then, but their password still opens the door.
    if (known || /code is waiting/i.test(made.error?.message)) {
      const { data, error } = await settle(client.auth.signInWithPassword({ email, password }));
      if (error && !known && !offline(error)) throw new Error(words.none);
      if (error) throw new Error(offline(error) ? "No connection. Try again when you’re online." : "You already have an account with that email. Use its password here.");
      return data.session;
    }
    if (made.error) {
      throw new Error(offline(made.error) ? "No connection. Try again when you’re online."
        : made.error.code === "signup_disabled" ? "New accounts are turned off right now. Whoever set this up can turn them on."
        : made.error.code === "weak_password" ? "That password is too easy to guess. Try a longer one."
        : made.error.status === 429 ? "Too many tries. Wait a while, then try again."
        : made.error.status >= 500 ? "The server didn’t answer. Try again in a minute." : "Couldn’t make the account. Check the email and try again.");
    }
    if (!made.data.session) throw new Error("Check your email and tap the link in it. Then sign in here, and we’ll ask for the code again.");
    return made.data.session;
  }
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    if (pairCode.peek(code.value)) return void peek();
    const typed = pairCode.clean(code.value);
    if (typed.length !== 8) { say("The code has eight letters and numbers."); code.focus(); return; }
    if (!session && form.elements.password.value.length < 10) { say("Make the password at least 10 characters."); form.elements.password.focus(); return; }
    busy = button.disabled = true;
    say(session ? "Checking the code…" : "Making your account…");
    try {
      const email = form.elements.email.value.trim(), password = session ? "" : form.elements.password.value;
      let mine = session ?? await makeAccount();
      session = mine;
      form.elements.password.value = "";
      const { data, error } = await settle(client.rpc("join_pair", { p_code: typed }));
      if (error) {
        show("join", mine);
        throw new Error(offline(error) || !error.code ? "No connection. Try again when you’re online." : "Codes aren’t set up for this app yet. Whoever set it up needs to run link.sql.");
      }
      if (data === "again") {
        // They took the place that was left, so their account is the old one now, with everything in it. Its door opens with the same password.
        const back = password ? await settle(client.auth.signInWithPassword({ email, password })) : { error: true };
        if (back.error) {
          session = null;
          await settle(client.auth.signOut({ scope: "local" }));
          show("login");
          throw new Error("You’re back in. Sign in once more to open it.");
        }
        mine = back.data.session;
      } else if (data !== "in") {
        show("join", mine);
        throw new Error(words[data] ?? words.wrong);
      }
      session = null;
      // The other one comes in with the same code, so this phone keeps it for the invitation.
      keep(typed);
      form.reset();
      feel.play("success");
      await enter(mine);
    } catch (problem) {
      say(problem.message);
      feel.play("error");
    } finally { busy = button.disabled = false; }
  });

  /* For the person who is already in */
  const address = () => home + "#join=" + pairCode.clean(current);
  const settled = (code) => {
    current = code;
    send.disabled = false;
    shown.replaceChildren(...[...pairCode.clean(code)].map((letter) => Object.assign(document.createElement("b"), { textContent: letter })));
    shown.setAttribute("aria-label", "Your code: " + [...pairCode.clean(code)].join(" "));
    shown.querySelectorAll("b").forEach((letter, n) => play(letter, [{ transform: "translateY(60%)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, delay: n * 28 + (n > 3 ? 40 : 0), easing: easeOut, fill: "backwards" }));
    feel.play("pick");
  };
  // There is one code for both of them. As long as it still opens the door, the same one shows every time.
  async function make(fresh = false) {
    if (making) return;
    making = send.disabled = again.disabled = true;
    message.textContent = "";
    shown.textContent = "";
    shown.setAttribute("aria-busy", "true");
    const old = fresh ? "" : pairCode.clean(kept());
    const open = old && await settle(client.rpc("pair_code_open", { p_code: old }));
    const { data, error } = open?.data === true ? { data: old } : await settle(client.rpc("invite_partner"));
    byId("invite-how").textContent = open?.data === true ? "It’s the code you came in with. They type the same one." : "They open the app and type this in.";
    making = again.disabled = false;
    shown.removeAttribute("aria-busy");
    if (!sheet.open) return;
    if (error || !data) {
      current = "";
      message.textContent = /already in/.test(error?.message) ? "They’re already in." : error?.code ? "Codes aren’t set up yet. Run link.sql first." : "Couldn’t make a code. Check your connection.";
      return;
    }
    keep(pairCode.clean(data));
    settled(data);
  }
  send.onclick = async () => {
    if (!current) return;
    const text = "Come be the other half of our app. The code is " + pairCode.show(current) + ". It works for a week.";
    try {
      if (native.here) native.share(text + " " + address());
      else if (navigator.share) await navigator.share({ title: "Us, Here", text, url: address() });
      else { await navigator.clipboard.writeText(text + " " + address()); message.textContent = "Copied. Paste it to them."; }
    } catch (problem) { if (problem?.name !== "AbortError") message.textContent = "Couldn’t open sharing. Read them the code instead."; }
  };
  again.onclick = () => void make(true);
  sheet.addEventListener("close", () => { current = ""; shown.replaceChildren(); shown.removeAttribute("aria-label"); });
  trays.prepare(sheet, () => making);

  return {
    show,
    // From a link they were sent. It is only written into the field.
    offer(text) { code.value = pairCode.show(text); show("join"); say("Your code is in. Pick an email and a password."); },
    invite() { trays.open(sheet, partner(), "happy"); void make(); },
    // The other one just arrived.
    arrived() { if (sheet.open) trays.close(sheet); },
    clear() { session = null; form.reset(); form.hidden = swap.hidden = other.hidden = true; }
  };
}
