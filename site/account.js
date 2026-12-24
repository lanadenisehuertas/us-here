"use strict";
// The account of whoever holds this phone: the email, the password and leaving for good. app.js hands in the client and what happens afterwards.

/* Every password field gets an eye. It hides itself again when the form is cleared or sent. */
function addEyes() {
  for (const field of document.querySelectorAll("input[type=password]")) {
    const box = document.createElement("span"), eye = document.createElement("button");
    box.className = "secret";
    eye.type = "button";
    field.setAttribute("aria-label", field.closest("label").firstChild.textContent.trim());
    field.replaceWith(box);
    box.append(field, eye);
    const show = (open) => {
      field.type = open ? "text" : "password";
      eye.innerHTML = icon(open ? "eyeOff" : "eye");
      eye.setAttribute("aria-label", open ? "Hide password" : "Show password");
    };
    // The keyboard stays up, and the cursor stays where it was.
    eye.addEventListener("pointerdown", (event) => event.preventDefault());
    eye.onclick = (event) => {
      event.preventDefault();
      const at = field.selectionStart;
      show(field.type === "password");
      try { field.setSelectionRange(at, at); } catch {}
    };
    field.form.addEventListener("submit", () => show(false), true);
    field.form.addEventListener("reset", () => show(false));
    field.spellcheck = false;
    field.autocapitalize = "none";
    show(false);
  }
}
addEyes();

function createAccount(client, { me, people, alone, originals, bucket, quiet, gone, copy, sample }) {
  const byId = (id) => document.getElementById(id);
  const sheet = byId("account-sheet"), emailSheet = byId("email-sheet"), emailForm = byId("email-form"), passwordSheet = byId("password-sheet"), passwordForm = byId("password-form"), leaveSheet = byId("leave-sheet"), leaveForm = byId("leave-form");
  let busy = false;
  const settle = (request) => request.then((result) => result, (failure) => ({ error: failure }));
  const offline = (error) => !navigator.onLine || error?.name === "AuthRetryableFetchError";
  const inWords = (error, otherwise) => offline(error) ? "No connection. Try again when you’re online."
    : error.status === 429 ? "Too many tries. Wait a minute, then try again."
    : error.status >= 500 ? "The server didn’t answer. Try again in a minute."
    : otherwise;

  // Someone may be holding a phone that was left lying around, so anything that matters asks for the password first.
  async function prove(field) {
    if (!field.value) { field.focus(); throw new Error("Type your password."); }
    const { error } = await settle(client.auth.signInWithPassword({ email: me().email, password: field.value }));
    if (!error) return;
    if (!offline(error)) field.focus();
    throw new Error(inWords(error, "That’s not your password. Try again."));
  }
  // One form at a time, and its tray stays until it has an answer.
  function onSubmit(form, message, work) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy || !me()) return;
      const owner = me(), button = form.querySelector("button:not([type])");
      if (sample) return void (message.textContent = "This is the sample. It has no account.");
      busy = button.disabled = true;
      try { await work((text) => { message.textContent = text; }); }
      catch (problem) { if (me() === owner) { message.textContent = problem.message; feel.play("error"); } }
      finally { busy = button.disabled = false; }
    });
  }
  function open() {
    byId("account-email").textContent = me()?.email ?? "";
    trays.open(sheet, people().me, "happy");
  }
  byId("open-account").onclick = open;

  /* Email */
  byId("change-email").onclick = () => {
    emailForm.reset();
    byId("email-message").textContent = "";
    trays.swap(sheet);
    trays.open(emailSheet, people().me, "happy");
  };
  onSubmit(emailForm, byId("email-message"), async (say) => {
    const field = emailForm.elements.email, next = field.value.trim().toLowerCase();
    if (!next || !field.checkValidity()) { field.focus(); throw new Error("Check the new email."); }
    if (next === me().email?.toLowerCase()) throw new Error("That’s already your email.");
    say("Saving…");
    await prove(emailForm.elements.password);
    const { data, error } = await settle(client.auth.updateUser({ email: next }));
    if (error) throw new Error(inWords(error, error.code === "email_exists" ? "That email already has an account." : "Couldn’t save it. Check the email."));
    emailForm.elements.password.value = "";
    // Some projects want the new address confirmed first. Until then the old one still opens the app.
    if (data?.user?.new_email) return say("Tap the link we sent to " + next + ". Until then the old one works.");
    me().email = next;
    trays.close(emailSheet);
    feel.play("success");
    toast.show("Sign in with " + next + " from now on.");
  });

  /* Password */
  function openPassword(forgotten = false) {
    passwordForm.reset();
    byId("password-email").value = me()?.email ?? "";
    byId("password-now").hidden = forgotten;
    byId("password-message").textContent = "";
    trays.swap(sheet);
    trays.open(passwordSheet, people().me, "happy");
  }
  byId("change-password").onclick = () => openPassword();
  onSubmit(passwordForm, byId("password-message"), async (say) => {
    const { now, next } = passwordForm.elements;
    if (next.value.length < 10) { next.focus(); throw new Error("Make it at least 10 characters."); }
    say("Saving…");
    if (!byId("password-now").hidden) await prove(now);
    const { error } = await settle(client.auth.updateUser({ password: next.value }));
    if (error) throw new Error(inWords(error, error.code === "same_password" ? "That’s the one you have now." : error.code === "weak_password" ? "That one is too easy to guess." : "Couldn’t save it. Try again."));
    passwordForm.reset();
    trays.close(passwordSheet);
    feel.play("success");
    toast.show("Password changed.");
  });

  // For a lost phone. This one stays signed in.
  byId("logout-others").onclick = async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    const { error } = sample ? {} : await settle(client.auth.signOut({ scope: "others" }));
    button.disabled = false;
    byId("account-message").textContent = error ? "Couldn’t sign the others out. Try again." : "Done. Only this phone is signed in.";
  };

  /* Deleting the account. What was sent stays with the other one, or goes first. */
  byId("delete-account").onclick = () => {
    const them = people().them.name || "your person", last = alone();
    leaveForm.reset();
    byId("leave-stay").textContent = last ? "They wait here if anyone comes back" : them[0].toUpperCase() + them.slice(1) + " still has everything you sent";
    byId("leave-gone").textContent = last ? "Photos, notes, songs and answers" : "Your photos, notes, songs and answers, on both phones";
    byId("leave-note").textContent = last ? "You’re the last one here. Only a new setup code opens this again." : "Your dates and promises belong to both of you, so they stay. This can’t be undone.";
    byId("leave-message").textContent = "";
    trays.swap(sheet);
    trays.open(leaveSheet, people().me, "calm");
  };
  byId("leave-copy").onclick = () => { trays.close(leaveSheet); copy(); };
  async function erase(say) {
    const { data: far, error: unknown } = await settle(client.from("photos").select("original_path").eq("uploaded_by", me().id).like("original_path", "%/far/%").limit(5000));
    if (unknown) throw new Error("Couldn’t reach your photos. Nothing was deleted.");
    for (const [n, photo] of (far ?? []).entries()) {
      say("Erasing big photos, " + (far.length - n) + " to go");
      if (!await originals.drop(photo.original_path)) throw new Error("Couldn’t erase every big photo. Your account is still here.");
    }
    // It answers with the files nothing points to any more. Asked again, it names only what is left.
    for (let round = 0; round < 4; round++) {
      const { data, error } = await settle(client.rpc("erase_mine"));
      if (error) throw new Error(inWords(error, "Couldn’t erase it all. Your account is still here."));
      const files = (data ?? []).map((row) => row.erase_mine ?? row);
      if (!files.length) return;
      for (let at = 0; at < files.length; at += 100) {
        say("Erasing, " + (files.length - at) + " to go");
        await settle(bucket.remove(files.slice(at, at + 100)));
      }
    }
    throw new Error("Some photos are still there. Tap again to finish.");
  }
  onSubmit(leaveForm, byId("leave-message"), async (say) => {
    const choice = leaveForm.elements.memories.value;
    if (!choice) throw new Error("Pick what happens to your memories.");
    say("Checking your password…");
    await prove(leaveForm.elements.password);
    if (choice === "erase") await erase(say);
    say("Deleting your account…");
    await quiet();
    const { error } = await settle(client.rpc("leave_pair"));
    if (error) throw new Error(inWords(error, "Couldn’t delete it. Try again."));
    leaveForm.reset();
    await gone();
  });

  for (const [dialog, form] of [[sheet], [emailSheet, emailForm], [passwordSheet, passwordForm], [leaveSheet, leaveForm]]) {
    trays.prepare(dialog, () => busy);
    // Nothing that was typed waits in a closed tray.
    if (form) dialog.addEventListener("close", () => form.reset());
  }
  return {
    // After a "forgot my password" link nobody can be asked for the old one.
    renew: () => openPassword(true), sheet: passwordSheet,
    clear() { for (const form of [emailForm, passwordForm, leaveForm]) form.reset(); for (const id of ["account-email", "account-message", "email-message", "password-message", "leave-message"]) byId(id).textContent = ""; }
  };
}
