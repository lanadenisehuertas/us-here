"""Two phones, two accounts and the real SQL, all on this computer. Nothing reaches a live project.

One phone is WebKit in the size of an iPhone 13 mini, the other is Chrome in the size of a Nothing Phone.
npm install --no-save @electric-sql/pglite && python tests/pair.py

Each part has a project of its own. PART picks one (linking, people, today, shots, asks, promises, plans, albums, trouble, leaving, account), and PORT its
address, so several can run at the same time. ENGINE=chrome gives both phones Chrome, for a computer where the two browsers next to each other crash. SHOTS names a folder for pictures of a failure.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from urllib.request import Request, urlopen
import json
import os
import re
import subprocess
import sys
import zipfile

root = Path("site").resolve()
port = int(os.getenv("PORT", 8123))
shots = os.getenv("SHOTS")
home = f"http://localhost:{port}/"
password = "a long test password"


def ask(path, body=None):
    request = Request(home + "test/" + path, json.dumps(body or {}).encode(), {"Content-Type": "application/json"})
    return json.load(urlopen(request, timeout=20))


def sql(words):
    return ask("sql", {"sql": words})


class Phone:
    def __init__(self, browser, name, **options):
        self.name, self.errors = name, []
        self.context = browser.new_context(service_workers="block", accept_downloads=True, **options)
        # As if it was opened from the home screen, so the iPhone doesn't ask for that first.
        self.context.add_init_script("Object.defineProperty(navigator, 'standalone', { get: () => true })")
        self.context.route(re.compile(r"^https://"), lambda route: route.abort())
        self.p = self.context.new_page()
        self.p.set_default_timeout(15000)
        self.p.on("pageerror", lambda error: self.errors.append(str(error)))
        self.p.on("console", lambda line: self.errors.append(line.text) if line.type == "error" and not re.search(r"Viewport argument|AudioContext encountered|Failed to load resource|ERR_|access control|WebSocket|due to|Cross-Origin", line.text) else None)

    def nav(self, view):
        self.p.click('nav button[data-view="' + view + '"]')

    def back(self):
        # As if the phone had been asleep and the app comes to the front again.
        self.p.evaluate("document.dispatchEvent(new Event('visibilitychange'))")

    def group(self, inside):
        # Us keeps its settings in groups that open on a tap.
        group = self.p.locator("details", has=self.p.locator(inside))
        if group.get_attribute("open") is None:
            group.locator("summary").click()

    def send(self, button):
        # Everything there is to send stands behind one button on Today.
        self.p.click("#open-send")
        self.p.click(button)
        expect(self.p.locator("#send-sheet")).to_be_hidden()

    def close(self, tray):
        self.p.click(tray + " .close")
        expect(self.p.locator(tray)).to_be_hidden()

    def until(self, words, arg=None):
        for _ in range(150):
            if self.p.evaluate(words, arg):
                return
            self.p.wait_for_timeout(100)
        raise AssertionError(self.name + ", never true: " + words)

    def enter(self, email):
        # Someone who has been here before.
        self.context.add_init_script("for (const key of ['intro', 'welcomed', 'look-seen']) localStorage.setItem('us-here-' + key, 'yes')")
        self.p.goto(home)
        self.sign_in(email)

    def join(self, email, code, address=""):
        p = self.p
        p.goto(home + address)
        expect(p.locator("#intro")).to_be_visible()
        # Skip leads to the last page, and that one to the code.
        p.click("#intro-skip")
        expect(p.locator("#intro-next")).to_have_text(re.compile("code"))
        p.click("#intro-next")
        expect(p.locator("#intro")).to_be_hidden()
        expect(p.locator("#join")).to_be_visible()
        p.fill("#join-code", code)
        p.fill('#join [name="email"]', email)
        p.fill('#join [name="password"]', password)
        p.click("#join-now")

    def sign_in(self, email):
        self.p.fill('#login [name="email"]', email)
        self.p.fill('#login [name="password"]', password)
        self.p.click("#login .primary")
        expect(self.p.locator("#gate")).to_be_hidden()

    def post(self, file):
        self.p.set_input_files("#daily-file", root / file)
        expect(self.p.locator("#print")).to_be_hidden()
        expect(self.p.locator("#daily-mine img")).to_have_count(1)


def linking(a, b, c):
    # Nobody can make an account while no code is waiting.
    c.join("stranger@pair.test", "AAAA AAAA")
    expect(c.p.locator("#gate-message")).to_contain_text("That code has run out")
    assert sql("select count(*)::int n from auth.users")[0]["n"] == 0
    code = sql("select public.new_pair_code() code")[0]["code"]
    a.join("first@pair.test", code)
    expect(a.p.locator("#gate")).to_be_hidden()
    expect(a.p.locator("#welcome")).to_be_visible()
    a.p.fill("#welcome-name", "Sam")
    a.p.click("#welcome-next")
    a.p.click("#welcome-skip")
    expect(a.p.locator("#welcome")).to_be_hidden()
    expect(a.p.locator("#today-line")).to_contain_text("Just you so far")
    a.nav("style")
    a.p.click("#invite")
    expect(a.p.locator("#invite-code b")).to_have_count(8)
    # One code for both of them: the first phone shows the one it came in with.
    assert "".join(a.p.locator("#invite-code b").all_inner_texts()) == code.replace(" ", ""), code
    # A wrong one is refused without an end to it.
    b.join("second@pair.test", "ZZZZ ZZZZ", "#join=" + code)
    expect(b.p.locator("#gate-message")).to_contain_text("isn’t right")
    b.p.fill("#join-code", code)
    b.p.click("#join-now")
    expect(b.p.locator("#gate")).to_be_hidden()
    # The first phone hears about it without a reload.
    expect(a.p.locator("#toast")).to_contain_text("two of you now")
    expect(a.p.locator("#invite-sheet")).to_be_hidden()
    b.p.fill("#welcome-name", "Kai")
    b.p.click("#welcome-next")
    b.p.click("#welcome-skip")
    expect(a.p.locator("#name-theirs")).to_have_text("Kai")
    expect(b.p.locator("#name-theirs")).to_have_text("Sam")
    # A third one never gets in, with or without a code.
    c.p.click("#join-now")
    expect(c.p.locator("#gate-message")).to_contain_text("run out")
    assert sql("select count(*)::int n from gallery_members")[0]["n"] == 2


def people(a, b):
    b.nav("style")
    expect(b.p.locator("#dress-now")).to_have_text("Dress Sam")
    b.p.click("#dress-now")
    b.p.click("#dress-shuffle")
    b.p.click("#save-look")
    expect(b.p.locator("#dress-sheet")).to_be_hidden()
    a.until("() => Boolean(people.me.look)")
    assert a.p.evaluate("JSON.stringify(people.me.look)") == b.p.evaluate("JSON.stringify(people.them.look)")
    a.nav("style")
    a.p.click("#person-me")
    a.p.fill("#person-name", "Sammy")
    a.p.click("#save-person")
    expect(b.p.locator("#name-theirs")).to_have_text("Sammy")
    a.p.click("#since-open")
    a.p.fill("#since-day", "2024-02-29")
    a.p.click("#since-save")
    expect(a.p.locator("#since-count")).to_be_visible()
    # The start date is not sent live. It is there when the other one comes back to the app.
    b.back()
    expect(b.p.locator("#since-count")).to_be_visible()
    # A look saved while this phone slept shows as well, although nobody told it.
    ask("quiet", {"quiet": True})
    b.p.click("#dress-now"); b.p.click("#dress-shuffle"); b.p.click("#save-look")
    expect(b.p.locator("#dress-sheet")).to_be_hidden()
    ask("quiet", {"quiet": False})
    a.back()
    a.until("(look) => JSON.stringify(people.me.look) === look", b.p.evaluate("JSON.stringify(people.them.look)"))
    assert a.p.inner_text("#since-count") == b.p.inner_text("#since-count")


def today(a, b):
    a.nav("today"); b.nav("today")
    a.post("icon-192.png")
    expect(b.p.locator("#pair-count")).to_have_text("1 of 2")
    # Theirs stays hidden until mine is in.
    b.post("icon-512.png")
    for phone in (a, b):
        expect(phone.p.locator("#pair-count")).to_have_text("2 of 2")
        phone.until("() => [...document.querySelectorAll('.daily-tile img')].filter((image) => image.naturalWidth).length === 2")
    # A note on my photo shows on the other phone.
    a.p.click("#daily-mine")
    a.p.click('#viewer-actions button:has-text("note")')
    a.p.fill("#note-text", "Coffee first <b>always</b>")
    a.p.click("#save-note")
    a.close("#viewer") if a.p.locator("#viewer").is_visible() else None
    b.until("() => Boolean(day.theirs?.note)")
    b.p.click("#daily-theirs")
    expect(b.p.locator("#viewer-note")).to_contain_text("Coffee first <b>always</b>")
    b.close("#viewer")
    # A song, through the form both phones use.
    b.send("#open-song")
    b.p.fill("#music-link", "https://open.spotify.com/track/abc?si=1")
    b.p.fill("#music-label", "Ours")
    b.p.click("#send-music")
    # The record stays up until they leave it.
    expect(b.p.locator("#player")).to_contain_text("Ours")
    b.close("#song-sheet")
    expect(a.p.locator("#open-song")).to_have_attribute("aria-label", re.compile("Ours"))
    # The question of the day: hidden until both are in.
    a.send("#open-question")
    a.p.fill("#question-text", "The bakery")
    a.p.click("#send-answer")
    expect(a.p.locator("#question-pair")).to_contain_text("The bakery")
    a.close("#question-sheet")
    b.send("#open-question")
    expect(b.p.locator("#question-sheet")).to_be_visible()
    b.p.wait_for_timeout(600)
    assert "bakery" not in b.p.inner_text("#question-sheet")
    b.p.fill("#question-text", "The beach")
    b.p.click("#send-answer")
    expect(b.p.locator("#question-pair")).to_contain_text("The bakery")
    b.close("#question-sheet")


def asks(a, b):
    a.send("#open-ask")
    a.p.fill("#ask-own", "Back rub")
    a.p.click('#ask-form button[type="submit"]')
    expect(a.p.locator("#ask-own")).to_have_value("")
    a.close("#ask-sheet")
    b.until("() => document.querySelector('#open-ask').dataset.state !== 'idle' || document.querySelector('#answer-sheet').open")
    if b.p.locator("#answer-sheet").is_hidden():
        b.send("#open-ask")
    expect(b.p.locator("#answer-own, #answer-title").first).to_be_visible()
    b.p.click("#answer-yes")
    expect(b.p.locator("#answer-message")).not_to_be_empty()
    b.close("#answer-sheet")
    a.until("async () => { const { data } = await client.from('asks').select('answer'); return data.length === 1 && Boolean(data[0].answer); }")
    b.send("#open-note")
    b.p.fill("#letter-text", "You left your charger here")
    b.p.click("#send-letter")
    expect(b.p.locator("#letter-text")).to_have_value("")
    b.close("#letter-sheet")
    a.until("async () => (await client.from('asks').select('id').eq('kind', 'note')).data.length === 1")
    if a.p.locator("#answer-sheet").is_visible():
        a.p.click("#answer-yes")
        a.close("#answer-sheet")
    # The list of everything grows while it is open on the other phone, and a note that is taken back leaves it.
    a.nav("gallery"); a.p.click("#open-past")
    expect(a.p.locator("#past-list")).to_contain_text("You left your charger here")
    b.send("#open-note")
    b.p.fill("#letter-text", "Second note, for the list")
    b.p.click("#send-letter")
    expect(a.p.locator("#past-list")).to_contain_text("Second note, for the list")
    expect(b.p.locator("#letter-text")).to_have_value("")
    b.p.click('#letter-sheet [data-past="note"]')
    b.p.locator('#past-list .past-main:has-text("Second note")').click()
    b.p.click('#past-list button:text-is("Take back")')
    expect(b.p.locator("#past-list")).not_to_contain_text("Second note, for the list")
    expect(a.p.locator("#past-list")).not_to_contain_text("Second note, for the list")
    expect(a.p.locator("#past-list")).to_contain_text("You left your charger here")


def keeping(a, b):
    # Both keep the same day at the same moment, each with a note.
    for phone, words in ((a, "Rain all day."), (b, "Best soup.")):
        phone.p.click("#keep-day")
        phone.p.fill("#archive-note", words)
    a.p.evaluate("document.querySelector('#save-day').click()")
    b.p.evaluate("document.querySelector('#save-day').click()")
    for phone in (a, b):
        expect(phone.p.locator("#keep-open")).to_be_visible()
        phone.close("#keep-sheet")
        phone.nav("gallery")
        expect(phone.p.locator("#kept-count")).to_have_text("1")
    kept = sql("select count(*)::int n, min(note) note from memories where pair_day is not null")[0]
    assert kept["n"] == 1 and "Rain" in kept["note"] and "soup" in kept["note"], kept


def promises(a, b):
    a.nav("promises"); b.nav("promises")
    a.p.click("#new-promise")
    a.p.fill("#promise-body", "Dinner by the sea")
    a.p.select_option("#promise-who", "self")
    a.p.click("#save-promise")
    expect(a.p.locator("#promise-list")).to_contain_text("Dinner by the sea")
    expect(b.p.locator("#promise-list")).to_contain_text("Dinner by the sea")
    row = b.p.locator("#promise-list li").first
    row.locator('button:has-text("Kept"), button:has-text("kept"), [aria-label*="kept" i]').first.click()
    a.p.click("#kept-promises")
    expect(a.p.locator("#promise-list")).to_contain_text("Dinner by the sea")
    a.p.click("#open-promises")
    a.p.click("#forever-promises")
    a.p.click("#new-promise")
    a.p.fill("#promise-body", "The window seat")
    a.p.click("#save-promise")
    b.p.click("#forever-promises")
    expect(b.p.locator("#promise-list")).to_contain_text("The window seat")


def plans(a, b):
    a.nav("gallery"); b.nav("gallery")
    a.p.click("#show-ahead"); b.p.click("#show-ahead")
    a.p.click("#new-plan")
    a.p.fill('#plan-form [name="title"]', "Stargazing")
    a.p.fill('#plan-form [name="day"]', a.p.evaluate("new Date(Date.parse(coupleDay()) + 3 * 864e5).toISOString().slice(0, 10)"))
    a.p.click('[data-add="plan-price"]')
    a.p.fill('#plan-form [name="price_low"]', "1,500")
    a.p.click("#save-plan")
    expect(a.p.locator("#plan-editor")).to_be_hidden()
    expect(b.p.locator("#plan-list")).to_contain_text("Stargazing")
    # Both change it at once: the second one is told, and nothing is lost.
    for phone, words in ((a, "Blanket"), (b, "Tea")):
        phone.p.locator("#plan-list button, #plan-list .plan").first.click()
        phone.p.click("#plan-edit")
        phone.p.click('[data-add="plan-words"]')
        phone.p.fill('#plan-form [name="note"]', words)
    a.p.click("#save-plan")
    expect(a.p.locator("#plan-editor")).to_be_hidden()
    b.p.click("#save-plan")
    expect(b.p.locator("#plan-error")).not_to_be_empty()
    b.p.click("#save-plan")
    expect(b.p.locator("#plan-editor")).to_be_hidden()
    assert sql("select note from plans")[0]["note"] == "Tea"
    if b.p.locator("#plan-sheet").is_hidden():
        b.p.locator("#plan-list button, #plan-list .plan").first.click()
    b.p.click("#plan-went")
    if b.p.locator("#plan-early").is_visible():
        b.p.click("#plan-early button")
    b.until("async () => (await client.from('memories').select('id').eq('title', 'Stargazing')).data.length === 1")
    b.p.wait_for_timeout(500)
    for tray in ("#editor", "#memory-dialog", "#plan-sheet"):
        if b.p.locator(tray).is_visible():
            b.close(tray)


def albums(a, b):
    a.nav("gallery"); a.p.click("#show-kept")
    a.p.click("#new-memory")
    a.p.set_input_files("#files", [root / "icon-192.png", root / "icon-512.png"])
    a.p.fill('#editor-form [name="title"]', "Picnic")
    a.p.fill('#editor-form [name="date"]', "2026-05-01")
    a.p.click("#save-memory")
    expect(a.p.locator("#editor")).to_be_hidden()
    if a.p.locator("#memory-dialog").is_hidden():
        a.p.locator('#gallery :text("Picnic")').first.click()
    expect(a.p.locator("#memory-photos .photo")).to_have_count(2)
    a.until("() => [...document.querySelectorAll('#memory-photos img')].filter((image) => image.naturalWidth).length === 2")
    a.close("#memory-dialog")
    b.nav("gallery"); b.p.click("#show-kept")
    b.p.locator('#gallery :text("Picnic")').first.click()
    expect(b.p.locator("#memory-photos .photo")).to_have_count(2)
    b.until("() => [...document.querySelectorAll('#memory-photos img')].filter((image) => image.naturalWidth).length === 2")
    # Deleting is undone from the list of deleted things, on the other phone too.
    b.p.click("#delete-memory")
    if b.p.locator("#confirm-sheet").is_visible():
        b.p.click("#confirm-yes")
    expect(b.p.locator("#memory-dialog")).to_be_hidden()
    expect(a.p.locator('#gallery :text("Picnic")')).to_have_count(0)
    a.nav("style")
    a.group("#open-removed")
    a.p.click("#open-removed")
    a.p.locator('#removed-list li:has-text("Picnic") button').first.click()
    a.close("#removed-sheet")
    expect(b.p.locator('#gallery :text("Picnic")').first).to_be_visible()
    # Everything in one zip.
    b.nav("style")
    b.group("#backup")
    b.p.locator("#backup").scroll_into_view_if_needed()
    b.p.click("#backup")
    expect(b.p.locator("#backup")).to_contain_text("Save the file", timeout=30000)
    with b.p.expect_download() as saved:
        b.p.click("#backup")
    names = zipfile.ZipFile(saved.value.path()).namelist()
    assert sum(name.lower().endswith((".jpg", ".jpeg", ".png")) for name in names) >= 2, names
    # The widget keeps how it looks.
    a.group("#open-widgets")
    a.p.click("#open-widgets")
    a.group("#widget-title")
    a.p.fill("#widget-title", "ours")
    a.until("async () => JSON.stringify((await client.rpc('widget_look')).data ?? '').includes('ours')")
    # A second one, with a look of its own. The first stays as it is, and the home screen gets both.
    a.p.click("#widget-more")
    a.p.fill("#widget-title", "two")
    a.until("async () => { const { data } = await client.rpc('widget_snapshot_all', { p_also: '' }); return data?.look.title === 'ours' && data.looks[2]?.title === 'two'; }")
    a.p.click("#widget-drop")
    a.until("async () => { const { data } = await client.rpc('widget_snapshot_all', { p_also: '' }); return data && !data.looks[2]; }")
    a.close("#widget-sheet")
    # The map finds nothing placed and says so.
    a.nav("map")
    expect(a.p.locator("#map-empty")).to_be_visible()


def trouble(a, b):
    """The server goes away for a while, and comes back."""
    a.nav("promises"); a.p.click("#open-promises")
    a.p.click("#new-promise")
    a.p.fill("#promise-body", "Written without a server")
    ask("down", {"down": True})
    a.p.click("#save-promise")
    expect(a.p.locator("#promise-error")).not_to_be_empty()
    b.nav("today")
    b.p.set_input_files("#daily-file", root / "icon-192.png")
    expect(b.p.locator("#retry-daily")).to_be_visible(timeout=20000)
    ask("down", {"down": False})
    a.p.click("#save-promise")
    expect(a.p.locator("#promise-list")).to_contain_text("Written without a server")
    b.p.click("#retry-daily")
    expect(b.p.locator("#print")).to_be_hidden()
    assert sql("select count(*)::int n from promises where body = 'Written without a server'")[0]["n"] == 1


def leaving(a, b):
    a.post("icon-192.png")
    b.post("icon-512.png")
    a.p.reload()
    expect(a.p.locator("#workspace")).to_be_visible()
    expect(a.p.locator("#pair-count")).to_have_text("2 of 2")
    a.nav("style")
    a.group("#open-account")
    a.p.click("#open-account")
    a.p.click("#logout-others")
    expect(a.p.locator("#account-message")).to_contain_text("Only this phone")
    a.close("#account-sheet")
    a.group("#logout")
    a.p.click("#logout")
    expect(a.p.locator("#gate")).to_be_visible()
    assert not a.p.locator("#gallery img, .daily-tile img").count()
    a.sign_in("first@pair.test")
    expect(a.p.locator("#name-theirs")).to_have_text("Kai")


def several(a, b):
    """Several photos in one day, on both phones."""
    tile = lambda phone, which: phone.p.locator(".daily-tile", has=phone.p.locator("#daily-" + which))
    a.post("icon-192.png")
    b.post("icon-192.png")
    a.post("icon-512.png")
    # The newest one is on top on both phones, with the count.
    for phone, which in ((a, "mine"), (b, "theirs")):
        expect(tile(phone, which)).to_have_attribute("data-count", "2")
    b.p.click("#daily-theirs")
    expect(b.p.locator("#viewer")).to_be_visible()
    b.close("#viewer")
    # Kept with all three. One that is taken afterwards joins the day by itself.
    a.p.click("#keep-day"); a.p.click("#save-day")
    expect(a.p.locator("#keep-open")).to_be_visible()
    a.close("#keep-sheet")
    assert sql("select count(*)::int n from photos")[0]["n"] == 3
    b.post("icon-512.png")
    expect(tile(a, "theirs")).to_have_attribute("data-count", "2")
    assert sql("select count(*)::int n from photos")[0]["n"] == 4
    a.p.click("#keep-day")
    expect(a.p.locator("#memory-photos .photo")).to_have_count(4)
    a.close("#memory-dialog")
    # Deleting the newest brings the one before it back, on both phones.
    a.p.click("#daily-mine")
    a.p.locator("#viewer-actions").get_by_text("Delete").click()
    a.p.click("#confirm-yes")
    for phone, which in ((a, "mine"), (b, "theirs")):
        expect(tile(phone, which)).not_to_have_attribute("data-count", re.compile("."))
        expect(phone.p.locator("#pair-count")).to_have_text("2 of 2")
    # A photo sent without a connection waits, and goes by itself later.
    ask("down", {"down": True})
    a.p.set_input_files("#daily-file", root / "icon-192.png")
    expect(a.p.locator("#retry-daily")).to_be_visible(timeout=20000)
    ask("down", {"down": False})
    a.p.click("#retry-daily")
    expect(tile(b, "theirs")).to_have_attribute("data-count", "2", timeout=20000)


def account(a, b):
    """A new email, a new password, and leaving in both ways."""
    form = lambda phone, name: phone.p.locator("#" + name + "-form")
    a.post("icon-192.png")
    b.post("icon-512.png")
    expect(b.p.locator("#pair-count")).to_have_text("2 of 2")
    b.p.click("#keep-day"); b.p.click("#save-day")
    expect(b.p.locator("#keep-open")).to_be_visible()
    b.close("#keep-sheet")

    def open_account(phone, button):
        phone.nav("style")
        phone.group("#open-account")
        phone.p.click("#open-account")
        phone.p.click(button)

    # The email of the other one is taken, and a wrong password changes nothing.
    open_account(a, "#change-email")
    form(a, "email").locator('[name="email"]').fill("second@pair.test")
    form(a, "email").locator('[name="password"]').fill("not the password")
    form(a, "email").locator("button.primary").click()
    expect(a.p.locator("#email-message")).to_contain_text("not your password")
    form(a, "email").locator('[name="password"]').fill(password)
    form(a, "email").locator("button.primary").click()
    expect(a.p.locator("#email-message")).to_contain_text("already has an account")
    form(a, "email").locator('[name="email"]').fill("new@pair.test")
    form(a, "email").locator('[name="password"]').fill(password)
    form(a, "email").locator("button.primary").click()
    expect(a.p.locator("#email-sheet")).to_be_hidden()
    expect(a.p.locator("#toast")).to_contain_text("new@pair.test")
    # The eye shows the password and hides it again.
    open_account(a, "#change-password")
    a.p.fill('#password-form [name="now"]', password)
    eye = form(a, "password").locator(".secret button").first
    eye.click()
    expect(a.p.locator('#password-form [name="now"]')).to_have_attribute("type", "text")
    eye.click()
    expect(a.p.locator('#password-form [name="now"]')).to_have_attribute("type", "password")
    a.p.fill('#password-form [name="next"]', "another long password")
    form(a, "password").locator("button.primary").click()
    expect(a.p.locator("#password-sheet")).to_be_hidden()
    assert sql("select count(*)::int n from auth.users where email = 'new@pair.test' and encrypted_password = 'another long password'")[0]["n"] == 1
    # Leaving, with everything left for the other one. A password that is wrong keeps the account.
    was = sql("select id from auth.users where email = 'new@pair.test'")[0]["id"]
    open_account(a, "#delete-account")
    form(a, "leave").locator("button.primary, button.danger").first.click()
    expect(a.p.locator("#leave-message")).to_contain_text("Pick")
    a.p.locator('#leave-form label:has([value="leave"])').click()
    a.p.fill('#leave-form [name="password"]', password)
    form(a, "leave").locator("button.primary, button.danger").first.click()
    expect(a.p.locator("#leave-message")).to_contain_text("not your password")
    a.p.fill('#leave-form [name="password"]', "another long password")
    form(a, "leave").locator("button.primary, button.danger").first.click()
    expect(a.p.locator("#gate")).to_be_visible()
    assert not a.p.locator("#gallery img, .daily-tile img").count()
    assert sql("select count(*)::int n from auth.sessions s join auth.users u on u.id = s.user_id where u.email like 'left-%'")[0]["n"] == 0
    a.p.fill('#login [name="email"]', "new@pair.test") if a.p.locator("#login").is_visible() else None
    # The other one still has the day, and can let someone in again.
    b.back()
    b.nav("gallery")
    expect(b.p.locator("#kept-count")).to_have_text("1")
    b.nav("style")
    expect(b.p.locator("#invite")).to_be_visible()
    b.p.click("#invite")
    expect(b.p.locator("#invite-code b")).to_have_count(8)
    code = "".join(b.p.locator("#invite-code b").all_inner_texts())
    b.close("#invite-sheet")
    # Coming back with another email finds everything again.
    a.p.goto(home + "#join=" + code)
    a.p.reload()
    a.p.goto(home + "#join=" + code)
    expect(a.p.locator("#join")).to_be_visible()
    a.p.fill("#join-code", code)
    a.p.fill('#join [name="email"]', "back@pair.test")
    a.p.fill('#join [name="password"]', password)
    a.p.click("#join-now")
    expect(a.p.locator("#gate")).to_be_hidden()
    assert sql("select id from auth.users where email = 'back@pair.test'")[0]["id"] == was
    if a.p.locator("#welcome").is_visible():
        a.p.click("#welcome-skip")
    a.nav("gallery")
    expect(a.p.locator("#kept-count")).to_have_text("1")
    # The other way of leaving takes along everything that person sent.
    theirs = sql("select id from auth.users where email = 'second@pair.test'")[0]["id"]
    assert sql(f"select count(*)::int n from storage.objects where name like '{theirs}/%'")[0]["n"] > 0
    open_account(b, "#delete-account")
    b.p.locator('#leave-form label:has([value="erase"])').click()
    b.p.fill('#leave-form [name="password"]', password)
    form(b, "leave").locator("button.primary, button.danger").first.click()
    expect(b.p.locator("#gate")).to_be_visible()
    assert sql(f"select (select count(*) from storage.objects where name like '{theirs}/%')::int + (select count(*) from photos where uploaded_by = '{theirs}')::int + (select count(*) from daily_photos where user_id = '{theirs}')::int n")[0]["n"] == 0
    a.back()
    a.nav("today")
    expect(a.p.locator("#pair-count")).to_have_text("1 of 2")


def keep(a, b):
    today(a, b)
    keeping(a, b)


parts = {"linking": linking, "people": people, "today": keep, "shots": several, "asks": asks, "promises": promises, "plans": plans, "albums": albums, "trouble": trouble, "leaving": leaving, "account": account}


def run(chrome, webkit, name):
    server = subprocess.Popen(["node", "tests/backend.mjs", str(port)], stdout=subprocess.PIPE, text=True)
    phones = []
    try:
        assert "ready" in server.stdout.readline(), "The backend didn’t start"
        phones += [Phone(webkit, "iPhone", viewport={"width": 375, "height": 812}, device_scale_factor=2, has_touch=True),
                   Phone(chrome, "Android", viewport={"width": 412, "height": 915}, device_scale_factor=2, has_touch=True)]
        if name == "linking":
            phones.append(Phone(chrome, "Stranger", viewport={"width": 390, "height": 844}))
        else:
            ask("pair", {"people": [["first@pair.test", password, "Sam", "#8636ce"], ["second@pair.test", password, "Kai", "#f78b64"]]})
            phones[0].enter("first@pair.test")
            phones[1].enter("second@pair.test")
        parts[name](*phones)
        for phone in phones:
            assert not phone.errors, (phone.name, phone.errors[:8])
        print("Passed", name, flush=True)
        return True
    except Exception as problem:
        print("FAILED", name, str(problem)[:700], flush=True)
        for phone in phones:
            if shots:
                try:
                    phone.p.screenshot(path=f"{shots}/{name}-{phone.name}.png", scale="css")
                except Exception as missed:
                    print("   no picture:", str(missed)[:80])
            print("  ", phone.name, phone.p.evaluate("[...document.querySelectorAll('dialog[open]')].map((sheet) => sheet.id + ': ' + [...sheet.querySelectorAll('.feedback')].map((line) => line.textContent).join('|'))"), phone.p.locator("#toast").all_inner_texts(), phone.errors[:5])
        for line in ask("log"):
            print("   server:", json.dumps(line)[:420], flush=True)
        return False
    finally:
        for phone in phones:
            phone.context.close()
        server.kill()
        server.wait()


with sync_playwright() as pw:
    expect.set_options(timeout=15000)
    chrome = pw.chromium.launch(channel="chrome")
    webkit = chrome if os.getenv("ENGINE") == "chrome" else pw.webkit.launch()
    try:
        chosen = os.getenv("PART")
        good = [run(chrome, webkit, name) for name in ([chosen] if chosen else parts)]
    finally:
        for browser in (chrome, webkit):
            try:
                browser.close()
            except Exception:
                # A browser that is already gone says nothing about the app.
                pass
sys.exit(0 if all(good) else 1)
