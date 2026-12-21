"use strict";

function createPromiseBook(client) {
  const byId = (id) => document.getElementById(id);
  const view = byId("promises-view");
  const form = byId("promise-form");
  const body = byId("promise-body");
  const who = byId("promise-who");
  const date = byId("promise-date");
  const add = byId("new-promise");
  const save = byId("save-promise");
  const cancel = byId("cancel-promise");
  const message = byId("promise-message");
  const openFilter = byId("open-promises");
  const keptFilter = byId("kept-promises");
  const list = byId("promise-list");
  const more = byId("more-promises");
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" });
  const keptFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
  const pageSize = 30;

  let viewer;
  let channel;
  let showKept = false;
  let rows = [];
  let nextOffset = 0;
  let editing;
  let draftId;
  let request = 0;
  let session = 0;
  let saving = false;

  function node(tag, text, className) {
    const item = document.createElement(tag);
    if (text) item.textContent = text;
    if (className) item.className = className;
    return item;
  }

  function flip(direction) {
    return { both: "both", self: "partner", partner: "self" }[direction];
  }

  function directionForViewer(promise) {
    return promise.created_by === viewer ? promise.made_by : flip(promise.made_by);
  }

  function closeEditor() {
    form.hidden = true;
    form.reset();
    add.setAttribute("aria-expanded", "false");
    add.textContent = "+ Add a promise";
    save.textContent = "Save promise";
    editing = undefined;
    draftId = undefined;
  }

  function openEditor(promise) {
    if (saving) return;
    editing = promise;
    draftId = promise?.id ?? crypto.randomUUID();
    body.value = promise?.body ?? "";
    who.value = promise ? directionForViewer(promise) : "both";
    date.value = promise?.target_date ?? "";
    form.hidden = false;
    add.setAttribute("aria-expanded", "true");
    add.textContent = "Close form";
    save.textContent = editing ? "Save changes" : "Save promise";
    message.textContent = "";
    body.focus();
  }

  function render() {
    list.replaceChildren();
    if (!rows.length) {
      list.append(node("li", showKept ? "Kept promises will stay here." : "Write down a promise you’d like to remember.", "quiet"));
      return;
    }
    for (const promise of rows) {
      const item = node("li", "", "card promise-card");
      const direction = directionForViewer(promise);
      const details = [{ both: "Both of us", self: "You promised", partner: "Your partner promised" }[direction]];
      if (promise.target_date) details.push("By " + dateFormat.format(new Date(promise.target_date + "T00:00:00Z")));
      if (promise.kept_at) details.push("Kept " + keptFormat.format(new Date(promise.kept_at)));
      const controls = node("div", "", "actions");
      const toggle = node("button", promise.kept_at ? "Reopen" : "Mark kept");
      toggle.type = "button";
      toggle.onclick = () => void setKept(promise, toggle);
      const edit = node("button", "Edit");
      edit.type = "button";
      edit.setAttribute("aria-label", "Edit promise: " + promise.body);
      edit.onclick = () => openEditor(promise);
      controls.append(toggle, edit);
      item.append(node("p", promise.body), node("p", details.join(" · "), "quiet"), controls);
      list.append(item);
    }
  }

  async function load(append = false) {
    if (!viewer || view.hidden) return;
    const current = ++request;
    const offset = append ? nextOffset : 0;
    more.disabled = true;
    try {
      let query = client.from("promises").select("id, created_by, body, made_by, target_date, kept_at, created_at");
      query = showKept
        ? query.not("kept_at", "is", null).order("kept_at", { ascending: false })
        : query.is("kept_at", null).order("created_at", { ascending: false });
      const { data, error } = await query.order("id", { ascending: false }).range(offset, offset + pageSize);
      if (current !== request) return;
      if (error) throw error;
      const page = data.slice(0, pageSize);
      const combined = append ? [...rows, ...page] : page;
      rows = [...new Map(combined.map((item) => [item.id, item])).values()];
      nextOffset = offset + page.length;
      more.hidden = data.length <= pageSize;
      render();
    } catch {
      if (current === request) message.textContent = "Couldn’t load promises. Open this tab again to retry.";
    } finally {
      if (current === request) more.disabled = false;
    }
  }

  function filter(kept) {
    showKept = kept;
    openFilter.setAttribute("aria-pressed", String(!kept));
    keptFilter.setAttribute("aria-pressed", String(kept));
    rows = [];
    nextOffset = 0;
    list.replaceChildren();
    more.hidden = true;
    void load();
  }

  async function setKept(promise, button) {
    const activeSession = session;
    const keep = !promise.kept_at;
    button.disabled = true;
    message.textContent = "";
    try {
      let query = client.from("promises").update({ kept_at: keep ? new Date().toISOString() : null }).eq("id", promise.id);
      query = keep ? query.is("kept_at", null) : query.eq("kept_at", promise.kept_at);
      const { data, error } = await query.select("id").maybeSingle();
      if (activeSession !== session) return;
      if (error) throw error;
      message.textContent = data ? (keep ? "Promise kept." : "Promise reopened.") : "This promise was already updated.";
      await load();
    } catch {
      if (activeSession === session) message.textContent = "Couldn’t update the promise. Try again.";
    } finally {
      button.disabled = false;
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!viewer || saving || !draftId) return;
    const text = body.value.trim();
    if (!text) {
      message.textContent = "Write your promise before saving.";
      return;
    }
    if (date.value && !/^\d{4}-\d{2}-\d{2}$/.test(date.value)) {
      message.textContent = "Choose a target date with a four-digit year.";
      return;
    }

    const activeSession = session;
    const edited = editing;
    const fields = {
      body: text,
      made_by: edited && edited.created_by !== viewer ? flip(who.value) : who.value,
      target_date: date.value || null,
    };
    const id = draftId;
    saving = true;
    save.disabled = true;
    cancel.disabled = true;
    add.disabled = true;
    message.textContent = "Saving…";
    try {
      const result = edited
        ? await client.from("promises").update(fields).eq("id", id).select("id").single()
        : await client.from("promises").insert({ id, created_by: viewer, ...fields });
      if (activeSession !== session) return;
      if (result.error) {
        if (edited) throw result.error;
        const existing = await client.from("promises").select("id").eq("id", id).eq("created_by", viewer).maybeSingle();
        if (!existing.data) throw result.error;
      }
      if (activeSession !== session) return;
      closeEditor();
      if (!edited && showKept) filter(false);
      else await load();
      if (activeSession === session) {
        add.disabled = false;
        add.focus();
        message.textContent = edited ? "Promise updated." : "Promise saved.";
      }
    } catch {
      if (activeSession === session) message.textContent = "Couldn’t confirm the save. Try again.";
    } finally {
      if (activeSession === session) {
        saving = false;
        save.disabled = false;
        cancel.disabled = false;
        add.disabled = false;
      }
    }
  });

  add.onclick = () => {
    if (!form.hidden) closeEditor();
    else openEditor();
  };
  cancel.onclick = () => {
    closeEditor();
    add.focus();
  };
  more.onclick = () => void load(true);
  openFilter.onclick = () => filter(false);
  keptFilter.onclick = () => filter(true);

  return {
    start(userId) {
      if (viewer === userId) return;
      viewer = userId;
      session += 1;
      channel = client.channel("couple-promises")
        .on("postgres_changes", { event: "*", schema: "public", table: "promises" }, () => void load())
        .subscribe();
    },
    refresh() {
      return load();
    },
    clear() {
      viewer = undefined;
      session += 1;
      request += 1;
      if (channel) void client.removeChannel(channel);
      channel = undefined;
      saving = false;
      save.disabled = false;
      cancel.disabled = false;
      add.disabled = false;
      more.disabled = false;
      message.textContent = "";
      closeEditor();
      filter(false);
    },
  };
}
