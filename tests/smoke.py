"""Run from the repo root with Python Playwright. All requests are intercepted.

PART picks one independent part (layout, looks, days, people, plans, dress, lazy, welcome, allow, access, offline, photomap, asks, widget, notes, question, past, garden, back, letters, linking, sample, comfort, calm, landing). Without it, every part runs in order.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import json
import os
import re
import zipfile

root = Path("site").resolve()
views = ["today", "gallery", "map", "promises", "style"]


def serve(route):
    url = route.request.url.split("#")[0].split("?")[0]
    if url == "https://photon.komoot.io/api/":
        # Two made-up places, the second one far away.
        spots = [("Corner Cafe", "Sample City", 14.56, 121.02), ("Corner Cafe", "Elsewhere", 48.85, 2.35)]
        return route.fulfill(json={"features": [{"properties": {"name": name, "city": city, "country": city + " Land"}, "geometry": {"coordinates": [east, north]}} for name, city, north, east in spots]})
    if not url.startswith("https://pair.test/"):
        return route.abort()
    file = (root / (url.split("/", 3)[3] or "index.html")).resolve()
    if root not in file.parents or not file.is_file():
        return route.abort()
    route.fulfill(path=file)


def until(page, words, arg=None):
    # The page forbids text as code, so Playwright's own waiting can't run inside it.
    for _ in range(150):
        if page.evaluate(words, arg):
            return
        page.wait_for_timeout(100)
    raise AssertionError("Never true: " + words)


class Preview:
    def __init__(self, browser, width, height=812, fresh=False, **options):
        self.errors = []
        self.context = browser.new_context(viewport={"width": width, "height": height}, service_workers="block", **options)
        self.context.route("https://**/*", serve)
        # The first pages and the welcome open once per phone. They have tests of their own.
        done = ["us-here-intro"] if fresh else ["us-here-intro", "us-here-welcomed-preview"]
        self.context.add_init_script("try { for (const key of " + json.dumps(done) + ") localStorage.setItem(key, 'yes') } catch {}")
        self.page = self.context.new_page()
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.set_default_timeout(15000)
        self.page.goto("https://pair.test/")
        self.enter()

    def enter(self):
        self.page.click("#demo")
        expect(self.page.locator("#pair-count")).to_have_text("1 of 2")

    def until(self, words, arg=None):
        until(self.page, words, arg)

    def look(self):
        return self.page.evaluate("[...['dots', 'dark'].filter((part) => part in document.documentElement.dataset)].join('-').replace(/^dots$/, 'dots-light') || 'light'")

    def nav(self, view):
        self.page.click('nav button[data-view="' + view + '"]')

    def post(self, file="icon-192.png"):
        self.page.evaluate("""() => {
          const print = document.querySelector("#print"), box = (part) => { const at = document.querySelector(part).getBoundingClientRect(); return [at.left, at.top, at.width, at.height]; };
          window.landed = null;
          const eye = new MutationObserver(() => { if (print.dataset.state !== "landing" || print.hidden) return; eye.disconnect(); window.landed = [box(".print-photo"), box("#daily-mine")]; });
          eye.observe(print, { attributes: true });
        }""")
        self.page.set_input_files("#daily-file", root / file)
        expect(self.page.locator("#take-daily")).to_be_enabled()
        expect(self.page.locator("#pair-count")).to_have_text("2 of 2")
        # Two hands hold the print, and it lands in its tile. Then the overlay is gone.
        expect(self.page.locator("#print")).to_be_hidden()
        landed = self.page.evaluate("calmMotion.matches ? null : window.landed")
        if landed:
            assert all(abs(a - b) < 1.5 for a, b in zip(*landed)), "The print has to meet its tile: " + str(landed)

    def group(self, inside):
        # Us keeps its settings in groups that open on a tap.
        group = self.page.locator("details", has=self.page.locator(inside))
        if group.count() and group.get_attribute("open") is None:
            group.locator("summary").click()

    def send(self, button):
        # Everything there is to send stands behind one button on Today.
        self.page.click("#open-send")
        self.page.click(button)
        expect(self.page.locator("#send-sheet")).to_be_hidden()

    def close(self, tray):
        self.page.click(tray + " .close")
        expect(self.page.locator(tray)).to_be_hidden()

    def end(self):
        assert not self.errors, self.errors
        self.context.close()


def layout(browser):
    for width, height in [(320, 640), (375, 812), (412, 870)]:
        it = Preview(browser, width, height)
        p = it.page
        for theme in ["light", "dark", "dots-light", "dots-dark"]:
            it.nav("style")
            it.group("#theme")
            p.locator('#theme label', has=p.locator('[value="' + theme + '"]')).click()
            assert it.look() == theme, (it.look(), theme)
            for view in views:
                it.nav(view)
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), (width, theme, view)
                assert p.evaluate("document.querySelector('#shell').scrollTop") == 0
            it.nav("today")
            tiles = [p.locator(tile).bounding_box() for tile in ["#daily-mine", "#daily-theirs"]]
            assert tiles[0]["y"] == tiles[1]["y"] and tiles[0]["x"] < tiles[1]["x"], tiles
        it.end()


def looks(browser):
    """Light or dark, each plain or in dots, and the phone may choose between light and dark."""
    it = Preview(browser, 375, 812, color_scheme="light")
    p = it.page
    pick = lambda name: p.locator('#theme label', has=p.locator('[value="' + name + '"]')).click()
    chosen = lambda: p.evaluate("[document.querySelector('#theme input:checked').value, document.querySelector('#theme-match').checked, preference('theme', '')]")
    ground = lambda: p.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--page').trim()")
    title = lambda: p.evaluate("getComputedStyle(document.querySelector('.view-head h1')).fontFamily.split(',')[0]")
    it.nav("style")
    it.group("#theme")
    assert it.look() == "light" and chosen() == ["light", False, ""], chosen()
    grounds = set()
    for name in ["dark", "dots-light", "dots-dark", "light"]:
        pick(name)
        assert it.look() == name and chosen() == [name, False, name], chosen()
        grounds.add(ground())
        assert (title() == "Doto") == name.startswith("dots"), (name, title())
    assert len(grounds) == 4, grounds
    # With the phone: light by day and dark by night, and plain stays plain.
    p.locator("label.row", has=p.locator("#theme-match")).click()
    assert it.look() == "light" and chosen() == ["light", True, "auto"], chosen()
    p.emulate_media(color_scheme="dark")
    it.until("'dark' in document.documentElement.dataset")
    assert it.look() == "dark" and chosen() == ["dark", True, "auto"], chosen()
    pick("dots-dark")
    assert chosen() == ["dots-dark", True, "auto-dots"], chosen()
    # A tray that is open goes along.
    it.nav("today")
    it.send("#open-note")
    expect(p.locator("dialog[open]")).to_be_visible()
    before = p.evaluate("document.querySelector('dialog[open]').style.getPropertyValue('--sheet')")
    p.emulate_media(color_scheme="light")
    it.until("!('dark' in document.documentElement.dataset)")
    assert it.look() == "dots-light"
    assert p.evaluate("document.querySelector('dialog[open]').style.getPropertyValue('--sheet')") != before
    p.keyboard.press("Escape")
    # The other light than the phone's is a choice against it.
    it.nav("style")
    pick("dark")
    assert chosen() == ["dark", False, "dark"], chosen()
    # Phones that chose before there were four keep what they had.
    for old, scheme, now in [("paper", "dark", "light"), ("nothing", "light", "dots-dark"), ("auto", "light", "light"), ("auto", "dark", "dark"), ("something else", "dark", "light")]:
        p.emulate_media(color_scheme=scheme)
        p.evaluate("(old) => localStorage.setItem('us-here-theme', old)", old)
        p.reload()
        it.enter()
        assert it.look() == now, (old, scheme, it.look())
    it.end()


def days(browser):
    it = Preview(browser, 390, 850)
    p = it.page
    # A song, then a photo, then the day is kept with that song.
    it.send("#open-song")
    p.fill("#music-link", "Listen https://open.spotify.com/track/abc?si=tracking")
    p.fill("#music-label", "Our song")
    p.click("#send-music")
    # The record stays up after sending. Leaving is their own tap.
    expect(p.locator("#player")).to_contain_text("Our song")
    expect(p.locator("#song-sheet")).to_be_visible()
    it.close("#song-sheet")
    expect(p.locator("#open-song")).to_have_attribute("aria-label", re.compile("Our song$"))
    expect(p.locator(".music-link").first).to_have_attribute("href", "https://open.spotify.com/track/abc")
    expect(p.locator("#today-line")).to_contain_text("Your turn")
    it.post()
    expect(p.locator("#today-line")).to_contain_text("Both in")
    p.click("#keep-day")
    p.select_option("#archive-song", index=1)
    p.fill("#archive-note", "Same bench")
    p.click("#save-day")
    # Kept, and still here. Opening it is the next tap, if they want to.
    expect(p.locator("#keep-open")).to_be_visible()
    expect(p.locator("#today-view")).to_be_visible()
    kept = int(p.inner_text("#kept-count"))
    p.click("#keep-open")
    expect(p.locator("#memory-song")).to_contain_text("Our song")
    # Mine and both of theirs.
    expect(p.locator("#memory-photos .photo")).to_have_count(3)
    paths = set(p.locator("#memory-photos img").evaluate_all("nodes=>nodes.map(node=>node.dataset.path)"))
    it.close("#memory-dialog")
    # Another photo joins the kept day, and nothing in there changes.
    it.nav("today")
    it.post("icon-512.png")
    expect(p.locator("#keep-day")).to_have_text("Open today")
    expect(p.locator(".daily-tile", has=p.locator("#daily-mine"))).to_have_attribute("data-count", "2")
    p.click("#keep-day")
    expect(p.locator("#memory-photos img")).to_have_count(4)
    assert paths < set(p.locator("#memory-photos img").evaluate_all("nodes=>nodes.map(node=>node.dataset.path)"))
    it.close("#memory-dialog")
    # Past days: open one that has both photos, keep it, and the count goes up.
    it.nav("gallery")
    cell = p.locator('.day[aria-label$="both photos"]')
    if not cell.count():
        p.click("#month-back")
    expect(cell.first).to_be_visible()
    cell.first.click()
    expect(p.locator("#day-photos .photo")).to_have_count(2)
    p.click("#day-keep")
    expect(p.locator("#day-sheet")).to_be_hidden()
    p.click("#save-day")
    expect(p.locator("#keep-open")).to_be_visible()
    it.close("#keep-sheet")
    expect(p.locator("#kept-count")).to_have_text(str(kept + 1))
    # Every photo at once, like the phone's gallery: newest first, a month to a heading, and a tap opens it full screen.
    p.click("#all-photos")
    expect(p.locator("#grid-sheet")).to_be_visible()
    tiles = p.locator("#grid-body .grid-tile")
    expect(tiles.first).to_be_visible()
    assert tiles.count() >= 4 and p.locator("#grid-body h3").count() >= 1, tiles.count()
    it.until("() => document.querySelector('#grid-body .grid-tile img')?.naturalWidth > 0")
    days_shown = tiles.evaluate_all("nodes => nodes.map((node) => node.getAttribute('aria-label'))")
    box = tiles.first.bounding_box()
    assert abs(box["width"] - box["height"]) < 1 and box["width"] < 110, box
    tiles.first.click()
    expect(p.locator("#viewer")).to_be_visible()
    expect(p.locator("#viewer-next")).to_be_attached()
    p.keyboard.press("ArrowRight")
    p.keyboard.press("Escape")
    expect(p.locator("#viewer")).to_be_hidden()
    expect(p.locator("#grid-sheet")).to_be_visible()
    # Choosing some, like the phone's gallery: save two, then delete one of mine and bring it back.
    p.click("#grid-pick")
    expect(p.locator("#grid-bar")).to_be_visible()
    # The bar sits at the foot of the screen, and the photos fill everything above it.
    bar, grid = p.locator("#grid-bar").bounding_box(), p.locator("#grid-body").bounding_box()
    assert bar["height"] < 140 and abs(bar["y"] + bar["height"] - p.viewport_size["height"]) < 2 and abs(grid["y"] + grid["height"] - bar["y"]) < 2, (bar, grid)
    expect(p.locator("#grid-save")).to_be_disabled()
    tiles.nth(0).click()
    tiles.nth(1).click()
    expect(p.locator("#grid-title")).to_have_text("2 selected")
    expect(tiles.nth(0)).to_have_attribute("aria-pressed", "true")
    with p.expect_download():
        p.click("#grid-save")
    expect(p.locator("#toast")).to_contain_text("2 photos saved.")
    expect(p.locator("#grid-bar")).to_be_hidden()
    total = p.inner_text("#grid-count")
    p.click("#grid-pick")
    p.locator('#grid-body .grid-tile[aria-label$="You"]').first.click()
    p.click("#grid-drop")
    expect(p.locator("#confirm-sheet")).to_be_visible()
    p.click("#confirm-yes")
    expect(p.locator("#grid-count")).not_to_have_text(total)
    expect(p.locator("#toast")).to_contain_text("Photo deleted.")
    p.locator("#toast button").click()
    expect(p.locator("#grid-count")).to_have_text(total)
    it.close("#grid-sheet")
    assert days_shown, days_shown
    # Dates: add, delete, undo, delete again, restore from Us.
    albums = p.locator(".album").count()
    p.click("#new-memory")
    p.fill('#editor [name="title"]', "New Year's Eve")
    p.set_input_files("#files", [root / "icon-192.png", root / "icon-512.png"])
    p.select_option("#quality", "clean")
    p.click("#save-memory")
    expect(p.locator("#memory-photos .photo")).to_have_count(2)
    # Choosing photos: all of them can be saved, some can be saved, and mine can be deleted.
    saved = []
    p.on("download", lambda file: saved.append(file.suggested_filename))
    p.click("#save-all")
    expect(p.locator("#memory-message")).to_have_text("2 photos saved.")
    p.click("#pick-start")
    expect(p.locator("#pick-save")).to_be_disabled()
    p.click("#pick-all")
    expect(p.locator("#album-count")).to_have_text("2 selected")
    p.locator("#memory-photos .photo-cover").nth(1).click()
    expect(p.locator("#pick-delete")).to_have_text("Delete 1")
    p.click("#pick-save")
    expect(p.locator("#memory-message")).to_have_text("1 photo saved.")
    expect(p.locator("#pick-bar")).to_be_hidden()
    assert len(saved) == 3, saved
    p.click("#pick-start")
    p.locator("#memory-photos .photo-cover").first.click()
    p.click("#pick-delete")
    p.click("#confirm-yes")
    expect(p.locator("#toast")).to_contain_text("Photo deleted.")
    p.locator(".album").filter(has_text="Eve").click()
    expect(p.locator("#memory-photos .photo")).to_have_count(1)
    p.click("#delete-memory")
    p.click("#confirm-no")
    expect(p.locator("#memory-dialog")).to_be_visible()
    p.click("#delete-memory")
    p.click("#confirm-yes")
    expect(p.locator(".album")).to_have_count(albums)
    p.locator("#toast button").click()
    expect(p.locator(".album")).to_have_count(albums + 1)
    p.locator(".album").filter(has_text="Eve").click()
    p.click("#delete-memory")
    p.click("#confirm-yes")
    expect(p.locator(".album")).to_have_count(albums)
    it.nav("style")
    it.group("#open-removed")
    p.click("#open-removed")
    expect(p.locator("#removed-list li")).to_have_count(2)
    p.locator("#removed-list li").filter(has_text="Eve").get_by_text("Restore").click()
    expect(p.locator("#removed-list li")).to_have_count(1)
    it.close("#removed-sheet")
    it.nav("gallery")
    expect(p.locator(".album")).to_have_count(albums + 1)
    # Deleting today's photo from the full-screen view brings the empty tile back. Undo restores it.
    it.nav("today")
    p.click("#daily-mine")
    p.locator("#viewer-actions").get_by_text("Delete").click()
    p.click("#confirm-yes")
    # The one from before takes its place. Without that one the tile is empty again.
    tile = p.locator(".daily-tile", has=p.locator("#daily-mine"))
    expect(tile).not_to_have_attribute("data-count", re.compile("."))
    expect(p.locator("#pair-count")).to_have_text("2 of 2")
    if p.locator("#viewer").is_visible():
        it.close("#viewer")
    p.click("#daily-mine")
    p.locator("#viewer-actions").get_by_text("Delete").click()
    p.click("#confirm-yes")
    expect(p.locator("#pair-count")).to_have_text("1 of 2")
    p.locator("#toast button").click()
    expect(p.locator("#pair-count")).to_have_text("2 of 2")
    it.end()


def people(browser):
    it = Preview(browser, 390, 850)
    p = it.page
    it.nav("style")
    # The copy is one real zip: every photo, plus the words as JSON.
    expect(p.locator("#storage-words")).to_have_text(re.compile(r"^82 MB of 1 GB\. Room for \d+ more\.$"))
    it.group("#backup")
    p.click("#backup")
    expect(p.locator("#backup-message")).to_have_text("Ready. Nothing is missing.")
    with p.expect_download() as saved:
        p.click("#backup")
    with zipfile.ZipFile(saved.value.path()) as copy:
        assert copy.testzip() is None
        words = json.loads(copy.read("us-here.json"))
        assert len(copy.namelist()) == 1 + p.evaluate("new Set([...client.state.db.daily_photos.map((row) => row.photo_path), ...client.state.db.photos.map((row) => row.original_path)]).size") and any(name.startswith("Every day/") for name in copy.namelist())
        assert words["dates"] and words["promises"] and words["plans"] and not words["missing"]
    # A change on the other phone reloads that one date.
    p.evaluate("""() => { client.state.db.memories.find((row) => row.id === "m").title = "Picnic, renamed"; client.state.db.memories.push({ id: "far", title: "Not asked for", date: "2020-01-01", created_at: "2020" }); syncGallery({ new: { memory_id: "m" } }); }""")
    expect(p.locator("#gallery")).to_contain_text("Picnic, renamed")
    assert p.evaluate("memories.some((row) => row.id === 'far')") is False
    # Notifications are off until asked for, and each kind can be switched off.
    expect(p.locator("#notice-state")).to_have_text("Off")
    it.group("#notice-button")
    expect(p.locator("#notice-choices")).to_be_hidden()
    p.click("#notice-button")
    expect(p.locator("#notice-message")).to_have_text("On for this phone.")
    expect(p.locator("#notice-state")).to_have_text("7 PM")
    p.fill("#notice-hour", "21:25")
    p.locator("#notice-hour").blur()
    expect(p.locator("#notice-state")).to_have_text("9:25 PM")
    assert p.evaluate("client.state.db.notices.remind_at").startswith("21:25")
    p.uncheck("#notice-evening")
    expect(p.locator("#notice-message")).to_have_text("Saved.")
    expect(p.locator("#notice-state")).to_have_text("On")
    assert p.evaluate("client.state.db.notices.evening") is False
    p.uncheck("#notice-news")
    expect(p.locator("#notice-message")).to_have_text("Saved.")
    assert p.evaluate("client.state.db.notices.news") is False
    p.click("#notice-button")
    expect(p.locator("#notice-choices")).to_be_hidden()
    # Days together, set once for both phones.
    expect(p.locator("#since-count")).to_have_text("412")
    p.click("#since-open")
    p.fill("#since-day", p.evaluate("new Date(Date.parse(coupleDay()) - 864e5).toISOString().slice(0, 10)"))
    p.click("#since-save")
    expect(p.locator("#since-label")).to_have_text("day together")
    p.click("#since-open")
    p.click("#since-clear")
    expect(p.locator("#us-line")).to_be_visible()
    # Only they can dress me, so the button beside "Dress them" asks.
    # An ask of theirs that still waits doesn't get in the way.
    p.click("#dressed-by")
    expect(p.locator("#ask-own")).to_have_value("Dress me in something new?")
    it.close("#ask-sheet")
    p.click("#person-them")
    p.fill("#person-name", "Sample")
    p.locator('#person-swatches label', has=p.locator('[value="#f78b64"]')).click()
    p.click("#save-person")
    # The same color is fine. Theirs is drawn a little apart, the choice itself is kept.
    expect(p.locator("#person-sheet")).to_be_hidden()
    assert p.evaluate("people.me.chosen === people.them.chosen && people.me.color !== people.them.color")
    p.click("#person-them")
    p.locator('#person-swatches label', has=p.locator('[value="#3f7be8"]')).click()
    p.click("#save-person")
    expect(p.locator("#person-sheet")).to_be_hidden()
    assert p.evaluate("people.them.chosen") == "#3f7be8"
    assert p.evaluate("document.documentElement.style.getPropertyValue('--them') === people.them.color")
    # The sky follows their color, and everything written on it stays easy to read.
    assert p.evaluate("document.querySelector('#scenery').textContent === sceneryRules(people.them.color, people.me.color)")
    it.nav("today")
    expect(p.locator("#name-theirs")).to_have_text("Sample")
    expect(p.locator("#today-line")).to_contain_text("Sample’s in.")
    # Promises: the maker is relative to whoever wrote it.
    it.nav("promises")
    p.click("#new-promise")
    p.fill("#promise-body", "Dinner")
    p.select_option("#promise-who", "self")
    p.click("#save-promise")
    item = p.locator(".promise-card").filter(has_text="Dinner")
    expect(item).to_contain_text("You promised")
    expect(p.locator(".promise-card").filter(has_text="noodles")).to_contain_text("Sample promised")
    item.get_by_text("Mark kept").click()
    expect(item).to_have_count(0)
    p.click("#kept-promises")
    item.get_by_text("Reopen").click()
    expect(item).to_have_count(0)
    p.click("#open-promises")
    item.get_by_text("Edit").click()
    p.click("#cancel-promise")
    p.click("#confirm-yes")
    expect(item).to_have_count(0)
    p.locator("#toast button").click()
    expect(item).to_have_count(1)
    # A forever promise has no date and nothing to finish.
    p.click("#forever-promises")
    p.click("#new-promise")
    expect(p.locator('#promise-kind [value="forever"]')).to_be_checked()
    expect(p.locator("#promise-when")).to_be_hidden()
    p.fill("#promise-body", "Save you the window seat")
    p.click("#save-promise")
    lasting = p.locator(".promise-card").filter(has_text="window seat")
    expect(lasting).to_contain_text("from today")
    expect(lasting.get_by_text("Mark kept")).to_have_count(0)
    p.click("#open-promises")
    expect(lasting).to_have_count(0)
    # The look survives a reload, sample content does not.
    it.nav("style")
    it.group("#theme")
    p.locator('#theme label', has=p.locator('[value="dots-dark"]')).click()
    p.reload()
    it.enter()
    assert it.look() == "dots-dark"
    it.nav("style")
    expect(p.locator("#person-them strong")).to_have_text("Them")
    it.end()


def plans(browser):
    it = Preview(browser, 390, 850)
    p = it.page
    # A finger can slide along the tab bar, and letting go opens the tab under it.
    bar = p.locator("nav[aria-label='Main views']").bounding_box()
    y = bar["y"] + bar["height"] / 2
    p.mouse.move(bar["x"] + bar["width"] * 0.1, y)
    p.mouse.down()
    for step in range(1, 11):
        p.mouse.move(bar["x"] + bar["width"] * (0.1 + 0.04 * step), y)
    p.mouse.up()
    expect(p.locator('nav [data-view="map"]')).to_have_attribute("aria-pressed", "true")
    # The next plan is what Today counts down to.
    it.nav("today")
    expect(p.locator("#today-chip")).to_have_attribute("aria-label", re.compile("days to Night market"))
    p.evaluate("document.querySelector('#today-chip').click()")
    expect(p.locator("#plan-facts")).to_contain_text("₱300 to ₱600 each")
    expect(p.locator("#plan-steps li")).to_have_count(3)
    it.close("#plan-sheet")
    # A title is the only thing a plan needs. A link that can't be opened is refused.
    it.nav("gallery")
    p.click("#show-ahead")
    expect(p.locator(".ticket")).to_have_count(2)
    p.click("#new-plan")
    p.click("#save-plan")
    expect(p.locator("#plan-error")).to_contain_text("Give it a name")
    p.fill('#plan-form [name="title"]', "Stargazing")
    # Price, itinerary, note and the link wait behind their buttons.
    for extra in ["price_low", "steps", "note", "link"]:
        expect(p.locator('#plan-form [name="' + extra + '"]')).to_be_hidden()
    p.click("#paste-plan")
    p.fill('#plan-form [name="link"]', "javascript:alert(1)")
    p.click("#save-plan")
    expect(p.locator("#plan-error")).to_contain_text("https://")
    p.fill('#plan-form [name="link"]', "look https://www.instagram.com/reel/abc/?igsh=1")
    # A post is read by itself as soon as its link is there. It fills only what is still empty.
    expect(p.locator("#read-status")).to_contain_text("Filled in")
    assert p.input_value('#plan-form [name="title"]') == "Stargazing"
    expect(p.locator('#plan-form [name="place"]')).to_have_value("Salcedo Saturday Market")
    # The place it found has two candidates. The near one comes first, and choosing it pins it.
    rows = p.locator("#plan-form .found-row")
    expect(rows).to_have_count(2)
    expect(rows.first).to_contain_text("Sample City")
    rows.first.click()
    expect(rows).to_have_count(0)
    assert p.evaluate("pinTool.value()") == [14.56, 121.02]
    # What the reader found is open now, and the rest is one tap away.
    for extra in p.locator("#plan-extras button:visible").all():
        extra.click()
    expect(p.locator("#plan-extras")).to_be_hidden()
    # The date comes in parts: a time and what happens, one row each. A new part starts an hour after the last one.
    parts = p.locator("#plan-parts .part")
    count = parts.count()
    assert count >= 1, count
    p.click("#add-part")
    expect(parts).to_have_count(count + 1)
    p.keyboard.type("Stars on the hill")
    assert p.input_value('#plan-form [name="steps"]').endswith(" Stars on the hill")
    p.locator("#plan-parts .part").last.locator("button").click()
    expect(parts).to_have_count(count)
    assert "Stars" not in p.input_value('#plan-form [name="steps"]')
    p.fill('#plan-form [name="note"]', "")
    p.fill('#plan-form [name="price_low"]', "1,500")
    p.fill('#plan-form [name="price_high"]', "900")
    p.click("#save-plan")
    expect(p.locator("#plan-editor")).to_be_hidden()
    card = p.locator(".ticket").filter(has_text="Stargazing")
    expect(card).to_contain_text("₱900 to ₱1,500 each")
    card.click()
    expect(p.locator("#plan-links a").first).to_have_attribute("href", "https://www.instagram.com/reel/abc/")
    # Two people editing at once: the second save is told, not silently applied.
    p.click("#plan-edit")
    p.evaluate("client.state.db.plans.find((plan) => plan.title === 'Stargazing').version += 1")
    if p.locator('[data-add="plan-words"]').is_visible():
        p.click('[data-add="plan-words"]')
    p.fill('#plan-form [name="note"]', "Blanket")
    p.click("#save-plan")
    expect(p.locator("#plan-error")).to_contain_text("changed this while you were editing")
    p.click("#save-plan")
    expect(p.locator("#plan-editor")).to_be_hidden()
    # The same post again opens the plan that already has it.
    p.evaluate("planBook.draft('https://www.instagram.com/reel/abc/')")
    expect(p.locator("#plan-sheet")).to_be_visible()
    # Delete and undo, then turn it into a kept date.
    p.click("#plan-delete")
    p.click("#confirm-yes")
    expect(card).to_have_count(0)
    p.locator("#toast button").click()
    expect(card).to_have_count(1)
    card.click()
    p.click("#plan-went")
    # Its day is still ahead, so it asks when you really went.
    if p.locator("#plan-early").is_visible():
        p.click("#plan-early button")
    expect(p.locator("#memory-title")).to_have_text("Stargazing")
    expect(p.locator("#memory-note")).to_have_text(re.compile(r"^Blanket\n\n9:00 am Breakfast at the market\n"))
    it.close("#memory-dialog")
    expect(card).to_have_count(0)
    p.click("#show-kept")
    expect(p.locator(".album").filter(has_text="Stargazing")).to_have_count(1)
    # A date with a day that hasn't come yet is a plan, and nothing typed is lost on the way there.
    ahead = p.evaluate("new Date(Date.parse(coupleDay()) + 9 * 864e5).toISOString().slice(0, 10)")
    p.click("#new-memory")
    p.fill('#editor-form [name="title"]', "New year picnic")
    p.fill('#editor-form [name="date"]', ahead)
    p.click("#make-plan")
    expect(p.locator('#plan-form [name="title"]')).to_have_value("New year picnic")
    expect(p.locator('#plan-form [name="day"]')).to_have_value(ahead)
    # A closed post says so and takes a caption or a picture instead. A map link needs no reader at all.
    p.click("#paste-plan")
    p.fill('#plan-form [name="link"]', "https://www.instagram.com/reel/private1/")
    expect(p.locator("#read-status")).to_contain_text("A video")
    # A saved video goes to the reader as it is and fills the form.
    p.set_input_files("#read-videos", files=[{"name": "date.mp4", "mimeType": "video/mp4", "buffer": bytes(4096)}])
    expect(p.locator('#plan-form [name="price_low"]')).to_have_value("450")
    expect(p.locator("#read-status")).to_contain_text("sample video")
    p.fill('#plan-form [name="link"]', "https://www.google.com/maps/place/Sample+Park/@14.5,121.1,17z/data=!3m1!3d14.51!4d121.11")
    expect(p.locator('#plan-form [name="place"]')).to_have_value("Sample Park")
    assert p.evaluate("pinTool.value()") == [14.51, 121.11]
    # When Photon is down, typing offers one tap that asks the backup, and the next search doesn't wait for Photon again.
    p.route("https://photon.komoot.io/**", lambda route: route.abort())
    p.route("https://nominatim.openstreetmap.org/**", lambda route: route.fulfill(json=[{"name": "Night Market", "display_name": "Night Market, Sample Street, Sample City, Land", "lat": "14.55", "lon": "121.03"}]))
    p.fill('#plan-form [name="place"]', "Night market")
    again = p.locator("#plan-form .found-again")
    expect(again).to_contain_text("Night market")
    again.click()
    expect(p.locator("#plan-form .found-row").first).to_contain_text("Sample Street")
    p.locator("#plan-form .found-row").first.click()
    assert p.evaluate("pinTool.value()") == [14.55, 121.03]
    p.fill('#plan-form [name="place"]', "Night bar")
    expect(again).to_be_visible(timeout=2000)
    p.press('#plan-form [name="place"]', "Enter")
    expect(p.locator("#plan-form .found-row").first).to_contain_text("Night Market")
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    it.end()


def dress(browser):
    it = Preview(browser, 390, 850)
    p = it.page
    piece = lambda name: p.locator('#dress-parts [aria-label="' + name + '"]')

    def tab(group, sub):
        p.locator("#dress-groups button", has_text=group).click()
        p.locator("#dress-tabs button", has_text=sub).first.click()

    # Only the partner can be dressed.
    it.nav("style")
    p.click("#person-me")
    expect(p.locator("#open-dress")).to_be_hidden()
    it.close("#person-sheet")
    p.click("#dress-now")
    # The camera goes to what is being changed: close for a face, the whole person for clothes.
    tab("Face", "Mouth")
    it.until("Number(document.querySelector('#dress-svg').getAttribute('viewBox').split(' ')[2]) < 190")
    # Lips can go. The plain mouth stays, and picking lips or a color brings them back.
    piece("Mouth: lips").click()
    assert p.evaluate("document.querySelectorAll('#dress-figure .lips path').length") == 2
    p.locator('#dress-colors [aria-label="Lip color: none"]').click()
    expect(p.locator('#dress-colors [aria-label="Lip color: none"]')).to_have_attribute("aria-pressed", "true")
    assert p.evaluate("document.querySelectorAll('#dress-figure .lips path').length") == 0
    p.locator('#dress-colors [aria-label="Lip color: red"]').click()
    assert p.evaluate("document.querySelectorAll('#dress-figure .lips path').length") == 2
    p.locator('#dress-colors [aria-label="Lip color: none"]').click()
    piece("Mouth: smile").click()
    tab("Face", "Eyeliner")
    piece("Eyeliner: puppy").click()
    tab("Hair", "Front")
    piece("Front: two block").click()
    it.until("Number(document.querySelector('#dress-svg').getAttribute('viewBox').split(' ')[2]) > 230")
    # Pieces mix: a new skirt leaves the top alone, and undo steps back.
    tab("Clothes", "Tops")
    piece("Top: raglan").click()
    tab("Clothes", "Bottoms")
    piece("Bottoms: pleated").click()
    expect(piece("Bottoms: pleated")).to_have_attribute("aria-pressed", "true")
    p.click("#dress-back")
    expect(piece("Bottoms: pleated")).to_have_attribute("aria-pressed", "false")
    p.click("#dress-forward")
    expect(piece("Bottoms: pleated")).to_have_attribute("aria-pressed", "true")
    # Full screen and back. The figure never scrolls out of its stage.
    p.click("#dress-expand")
    expect(p.locator("#dress-sheet")).to_have_attribute("data-size", "full")
    tab("Extras", "Hats")
    piece("Hat: beanie").click()
    assert p.evaluate("document.querySelector('#dress-stage').scrollTop") == 0
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    p.click("#save-look")
    expect(p.locator("#dress-sheet")).to_be_hidden()
    look = p.evaluate("people.them.look")
    assert (look["top"], look["bottom"], look["hat"]) == ("raglan", "pleated", "beanie"), look
    assert (look["mouth"], look["lipColor"], look["liner"], look["hair"]) == ("smile", "none", "puppy", "twoBlock"), look
    # A look from before lips had their own switch keeps the mouth it was drawn with.
    assert p.evaluate("[readLook({ mouth: 'lips' }).lipColor, readLook({ mouth: 'smile' }).lipColor, readLook({ mouth: 'smile', lipColor: 'red' }).lipColor].join()") == "natural,none,red"
    assert p.evaluate("people.me.look === null")
    p.locator("#toast button").click()
    it.until("people.them.look === null")
    # Every part draws on its own, and anything unknown falls back instead of breaking the page.
    assert p.evaluate("""() => lookParts.every((part) => partIds(part).every((id) => avatarMarkup({ ...starterLook, [part.key]: id }, '#8636ce').length > 200))""")
    assert p.evaluate("""() => !/undefined|NaN/.test(lookParts.flatMap((part) => partIds(part).map((id) => avatarMarkup({ ...starterLook, [part.key]: id }, '#8636ce'))).join(''))""")
    assert p.evaluate("Object.values(ideas).every((idea) => Object.entries(idea).every(([key, id]) => partIds(lookParts.find((part) => part.key === key)).includes(id)))")
    assert p.evaluate("""() => { const look = readLook({ hair: '<img src=x>', hat: 'gone', topColor: 'x12ab9f', shoesColor: 'x"><b' }); return look.hair === starterLook.hair && look.hat === starterLook.hat && look.topColor === 'x12ab9f' && look.shoesColor === starterLook.shoesColor; }""")
    assert p.evaluate("""() => { for (let i = 0; i < 40; i += 1) { const look = shuffleLook(); if (JSON.stringify(readLook(packLook(look))) !== JSON.stringify(readLook(look))) return false; } return true; }""")
    it.end()


def lazy(browser):
    # Their photo waits for mine. One tap sends a drawn mood instead of a photo.
    it = Preview(browser, 375, 812)
    p = it.page
    theirs = p.locator("#daily-theirs")
    expect(theirs).to_have_attribute("aria-label", "Send yours to see their photo")
    with p.expect_file_chooser():
        theirs.click()
    p.evaluate("openNotice('shoot')")
    it.send("#mood-daily")
    expect(p.locator("#mood-list button")).to_have_count(6)
    p.locator("#mood-list button", has_text="So sleepy").click()
    expect(p.locator("#pair-count")).to_have_text("2 of 2")
    expect(theirs).to_have_attribute("aria-label", "View their photo")
    # The tray stays and says so.
    expect(p.locator("#mood-message")).to_contain_text("Sent")
    it.close("#mood-sheet")
    expect(p.locator("#mood-daily")).to_have_attribute("hidden", "")
    # Mine in, theirs missing: one nudge a day.
    p.evaluate("""() => { const db = client.state.db; db.daily_photos = db.daily_photos.filter((row) => row.user_id !== "b" || row.day !== coupleDay()); refreshToday(); }""")
    expect(theirs).to_have_attribute("aria-label", "Nudge them for a photo")
    expect(p.locator("#print")).to_be_hidden()
    theirs.click()
    expect(p.locator("#toast")).to_contain_text("Nudged")
    expect(theirs).to_be_disabled()
    # A photo shared from another app asks first.
    p.evaluate("offerPhoto(new File([new Uint8Array([1])], 'a.jpg', { type: 'image/jpeg' }))")
    expect(p.locator("#shared-note")).to_contain_text("joins")
    it.close("#shared-sheet")
    it.end()
    # The blur is a choice, and each phone remembers it.
    it = Preview(browser, 375, 812)
    p = it.page
    it.nav("style")
    it.group("#wait-mine")
    p.uncheck("#wait-mine")
    it.nav("today")
    expect(p.locator("#daily-theirs")).to_have_attribute("aria-label", "View their photo")
    p.reload()
    it.enter()
    expect(p.locator("#daily-theirs")).to_have_attribute("aria-label", "View their photo")
    it.end()


def welcome(browser):
    it = Preview(browser, 375, 629, fresh=True)
    p = it.page
    title = p.locator("#welcome-title")
    # The first pages already said what this is, so it starts with you.
    expect(title).to_have_text("First, you.")
    p.fill("#welcome-name", "Sample")
    p.locator("#welcome-tools label", has=p.locator('[value="#3f9c86"]')).click()
    p.click("#welcome-next")
    expect(title).to_have_text("You dress them.")
    assert p.evaluate("people.me.name") == "Sample"
    # Dressing opens on top and comes back here.
    p.locator("#welcome-tools button").click()
    p.locator('#dress-parts [aria-label="Top: raglan"]').click()
    p.click("#save-look")
    expect(title).to_have_text("Look at them.")
    p.click("#welcome-next")
    expect(title).to_have_text("Put us on your home screen.")
    p.click("#welcome-back")
    expect(title).to_have_text("Look at them.")
    p.click("#welcome-next")
    p.click("#welcome-next")
    expect(title).to_have_text("Hear from each other.")
    expect(p.locator("#welcome-next")).to_have_text("Allow notifications")
    p.fill("#welcome-tools input[type=time]", "21:10")
    p.click("#welcome-next")
    expect(title).to_have_text("Now the first one.")
    assert p.evaluate("client.state.db.notices.remind_at").startswith("21:10")
    with p.expect_file_chooser():
        p.click("#welcome-next")
    expect(p.locator("#welcome")).to_be_hidden()
    # Once per phone, and again from Us when asked. Escape goes one step back.
    p.reload()
    it.enter()
    expect(p.locator("#welcome")).to_be_hidden()
    it.nav("style")
    it.group("#see-welcome")
    p.click("#see-welcome")
    p.click("#welcome-next")
    expect(title).to_have_text(re.compile("You dress them|Look at them"))
    p.keyboard.press("Escape")
    expect(title).to_have_text("First, you.")
    p.click("#welcome-skip")
    expect(p.locator("#welcome")).to_be_hidden()
    it.end()


def allow(browser):
    """Notifications belong to the phone. Someone who set everything up before is asked once on a new one, and never where they can't work."""
    config = 'window.US_HERE = { supabaseUrl: "https://pair-test.supabase.co", supabaseKey: "sb_publishable_test", pushKey: "test", storageGb: 1, moreStorageGb: 0, pairTimeZone: "Asia/Manila" };'
    library = "window.pairState = 'two';\n" + "\n".join((path.read_text(encoding="utf-8") for path in [root / "preview.js", root.parent / "tests" / "standin.js"]))
    # Stands in for the Android app. "say" is what the phone answers when it is asked.
    shell = """window.said = []; window.say = 'ready'; window.calm = 'off';
      window.UsHereApp = { begin: () => '', part: () => false, end: () => '', drop() {}, takeShare: () => '', pushOff() { said.push('off'); calm = 'off'; }, pushSettings() { said.push('settings'); },
        pushOn(mode) { said.push(mode); if (mode !== 'quiet' && say === 'ready') calm = 'ready'; const state = mode === 'quiet' ? calm : say; setTimeout(() => window.usHerePush(JSON.stringify({ state, reason: '', token: state === 'ready' ? 'token' : '' }))); } };"""

    def project(route):
        url = route.request.url.split("#")[0].split("?")[0]
        known = {"config.js": config, "vendor/supabase.js": library}.get(url.replace("https://pair.test/", ""))
        return route.fulfill(body=known, content_type="text/javascript") if known else serve(route)

    def phone(before):
        errors = []
        context = browser.new_context(viewport={"width": 375, "height": 740}, service_workers="block")
        context.route("https://**/*", project)
        context.add_init_script("Object.defineProperty(navigator, 'standalone', { get: () => true }); try { localStorage.setItem('us-here-intro', 'yes') } catch {}" + before)
        page = context.new_page()
        page.set_default_timeout(15000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto("https://pair.test/")
        return context, page, errors

    def enter(page):
        page.evaluate("standin.db.member_profiles.forEach((row) => { row.name = row.user_id === 'a' ? 'Kai' : 'Sam' })")
        if page.locator("#login").is_hidden():
            page.click("#gate-swap")
        page.fill('#login [name="email"]', "in@pair.test")
        page.fill('#login [name="password"]', "their password")
        page.click("#login .primary")
        expect(page.locator("#gate")).to_be_hidden()

    # Saying no to the phone's own question says so, and trying again works.
    context, p, errors = phone(shell)
    enter(p)
    title = p.locator("#welcome-title")
    expect(title).to_have_text("Hear from each other.")
    expect(p.locator("#welcome-skip")).to_be_hidden()
    expect(p.locator("#welcome-dots")).to_be_hidden()
    p.evaluate("say = 'blocked'")
    p.click("#welcome-next")
    expect(p.locator("#welcome")).to_contain_text("Notifications stay off")
    p.evaluate("say = 'ready'")
    p.click("#welcome-next")
    expect(p.locator("#welcome")).to_be_hidden()
    assert p.evaluate("said") == ["quiet", "ask", "ask"]
    assert p.evaluate("standin.calls.filter(([name]) => name === 'save_notice_device').map(([, sent]) => sent.p_endpoint)") == ["fcm:token"]
    p.click('nav button[data-view="style"]')
    expect(p.locator("#notice-state")).to_have_text("7 PM")
    # Once per phone. Signing out turns them off, so the next one to sign in is asked again.
    p.evaluate("client.auth.signOut()")
    expect(p.locator("#gate")).to_be_visible()
    enter(p)
    p.wait_for_timeout(1200)
    expect(p.locator("#welcome")).to_be_hidden()
    p.evaluate("notices.leave()")
    until(p, "() => said.includes('off')")
    p.evaluate("client.auth.signOut()")
    expect(p.locator("#gate")).to_be_visible()
    enter(p)
    expect(p.locator("#welcome")).to_be_visible()
    expect(title).to_have_text("Hear from each other.")
    # Not now is an answer too.
    p.click("#welcome-tools button.plain")
    expect(p.locator("#welcome")).to_be_hidden()
    p.reload()
    enter(p)
    p.wait_for_timeout(1200)
    expect(p.locator("#welcome")).to_be_hidden()
    assert not errors, errors
    context.close()
    # The first app can't show them, and a phone that blocked them before isn't asked either.
    for before in [shell + "delete window.UsHereApp.pushOn;", shell.replace("calm = 'off'", "calm = 'blocked'"), "delete window.PushManager;"]:
        context, p, errors = phone(before)
        enter(p)
        p.wait_for_timeout(1200)
        expect(p.locator("#welcome")).to_be_hidden()
        assert not errors, errors
        context.close()


def access(browser):
    # Away from home, Today says whose midnight ends the day.
    for zone, words in [("Asia/Manila", ""), ("Asia/Tokyo", "This day ends at midnight in Manila. That’s 1:00 AM here.")]:
        it = Preview(browser, 375, 812, timezone_id=zone)
        expect(it.page.locator("#day-ends")).to_have_text(words)
        it.end()
    # The signed-out screen with a stand-in for the real sign-in service.
    it = Preview(browser, 375, 812)
    p = it.page
    p.evaluate("""() => {
      window.sent = [];
      client.auth.resetPasswordForEmail = async (email, options) => { window.sent.push([email, options.redirectTo]); return { error: null }; };
    }""")
    # The sample has no account to change, and says so.
    it.nav("style")
    it.group("#open-account")
    p.click("#open-account")
    p.click("#change-password")
    p.click("#password-form .primary")
    expect(p.locator("#password-message")).to_contain_text("sample")
    it.close("#password-sheet")
    p.evaluate("showGate('Just for the two of you.')")
    p.click("#forgot")
    expect(p.locator("#gate-message")).to_contain_text("Type your email first")
    p.fill('#login [name="email"]', "one@pair.test")
    p.click("#forgot")
    expect(p.locator("#gate-message")).to_contain_text("a link is on its way")
    assert p.evaluate("window.sent") == [["one@pair.test", "https://pair.test/"]]
    # Session details from a reset link never stay in the address.
    p.goto("https://pair.test/#access_token=a&refresh_token=b&type=recovery")
    p.reload()
    expect(p.locator("#demo")).to_be_visible()
    assert "token" not in p.url
    it.end()


def signal(page, online):
    # Playwright's own offline mode also blocks local files in WebKit, which no phone does.
    page.evaluate("""(online) => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
      dispatchEvent(new Event(online ? 'online' : 'offline'));
    }""", online)


def notes(browser):
    # A few words with a photo: written after sending, kept with the day, and changed later.
    it = Preview(browser, 375, 812)
    p = it.page
    expect(p.locator("#name-theirs")).not_to_have_attribute("data-note", "")
    it.post()
    expect(p.locator("#name-theirs")).to_have_attribute("data-note", "")
    p.click('#toast button:has-text("Add a note")')
    p.fill("#note-text", "Coffee first")
    p.click("#save-note")
    expect(p.locator("#note-sheet")).to_be_hidden()
    expect(p.locator("#name-mine")).to_have_attribute("data-note", "")
    p.click("#daily-theirs")
    expect(p.locator("#viewer-note")).to_have_text("Saved you a seat.")
    expect(p.locator("#viewer-actions button")).to_have_count(0)
    p.click("#viewer .close")
    p.click("#daily-mine")
    expect(p.locator("#viewer-note")).to_have_text("Coffee first")
    p.click('#viewer-actions button:has-text("Edit note")')
    p.fill("#note-text", "Coffee first, always")
    # Closed by accident: the words are still there.
    p.click("#note-sheet .close")
    p.click('#toast button:has-text("Keep writing")')
    expect(p.locator("#note-text")).to_have_value("Coffee first, always")
    p.click("#save-note")
    expect(p.locator("#note-sheet")).to_be_hidden()
    p.click("#keep-day")
    p.fill("#archive-note", "We stayed until closing.")
    p.click("#save-day")
    p.click("#keep-open")
    expect(p.locator("#memory-note")).to_have_text("We stayed until closing.")
    # Three photos are too many for words under each. A mark says which have some, and the photo itself shows them.
    expect(p.locator("#memory-photos .noted")).to_have_count(2)
    p.locator('#memory-photos .photo-cover[aria-label*="Saved you a seat"]').click()
    expect(p.locator("#viewer-note")).to_have_text("Saved you a seat.")
    p.click("#viewer .close")
    p.locator('#memory-photos .photo-cover[aria-label*="Coffee first, always"]').click()
    expect(p.locator("#viewer-note")).to_have_text("Coffee first, always")
    p.click('#viewer-actions button:has-text("Edit note")')
    p.fill("#note-text", "")
    p.click("#save-note")
    expect(p.locator("#toast")).to_contain_text("Note removed")
    it.end()
    # Notes typed while adding photos to a date stay with the right photo, and a half-written date waits.
    it = Preview(browser, 390, 850)
    p = it.page
    it.nav("gallery")
    p.click("#new-memory")
    p.fill('#editor [name="title"]', "Two notes")
    p.click("#editor .close")
    expect(p.locator("#editor")).to_be_hidden()
    p.click("#new-memory")
    expect(p.locator('#editor [name="title"]')).to_have_value("Two notes")
    p.set_input_files("#files", [root / "icon-192.png", root / "icon-512.png"])
    expect(p.locator("#file-notes li")).to_have_count(2)
    p.locator("#file-notes input").nth(1).fill("The second one")
    p.click("#save-memory")
    expect(p.locator("#memory-photos .photo")).to_have_count(2)
    expect(p.locator("#memory-photos .photo").nth(1).locator(".photo-note")).to_have_text("The second one")
    # Deleted on the other phone while it is open here.
    p.evaluate("() => { client.rpc('set_removed', { p_kind: 'date', p_id: activeAlbum, p_removed: true }).then(() => loadMemories()); }")
    expect(p.locator("#memory-dialog")).to_be_hidden()
    expect(p.locator("#toast")).to_contain_text("deleted")
    it.end()
    # A photo's own day and place fill a new date. They are read on the phone, from the photo itself.
    from PIL import Image
    import tempfile
    shot = Path(tempfile.mkdtemp()) / "taken.jpg"
    notes = Image.Exif()
    notes.get_ifd(0x8769)[0x9003] = "2025:07:14 18:30:00"
    notes.get_ifd(0x8825).update({1: "N", 2: (48.0, 51.0, 29.0), 3: "E", 4: (2.0, 17.0, 40.0)})
    Image.new("RGB", (64, 48), (200, 120, 80)).save(shot, exif=notes)
    it = Preview(browser, 390, 850)
    p = it.page
    it.nav("gallery")
    p.click("#new-memory")
    p.set_input_files("#files", [shot])
    expect(p.locator('#editor [name="date"]')).to_have_value("2025-07-14")
    expect(p.locator("#files-hint")).to_contain_text("The day and the place on the map came from your photos.")
    it.end()
    # From Today too: a photo from the gallery lands where it was taken, with no switch touched.
    it = Preview(browser, 390, 850)
    p = it.page
    assert p.is_checked("#map-mine")
    p.set_input_files("#daily-file", shot)
    expect(p.locator("#print")).to_be_hidden()
    it.until("""() => {
      client.from("daily_photos").select("*").then(({ data }) => { window.placed = data; }, () => {});
      return (window.placed ?? []).some((row) => Math.abs(row.latitude - 48.858) < .01 && Math.abs(row.longitude - 2.294) < .01);
    }""")
    it.end()


def offline(browser):
    # Losing the connection while open: a note, and an unsent photo waits, then sends itself.
    it = Preview(browser, 375, 812, reduced_motion="reduce")
    p = it.page
    p.evaluate("""() => {
      window.failUpload = true;
      const upload = bucket.upload;
      bucket.upload = (...args) => window.failUpload ? Promise.resolve({ error: { message: 'Failed to fetch' } }) : upload(...args);
    }""")
    signal(p, False)
    expect(p.locator("#offline-note")).to_be_visible()
    p.set_input_files("#daily-file", root / "icon-192.png")
    expect(p.locator("#daily-message")).to_contain_text("No connection")
    expect(p.locator("#retry-daily")).to_be_visible()
    p.evaluate("window.failUpload = false")
    signal(p, True)
    expect(p.locator("#offline-note")).to_be_hidden()
    expect(p.locator("#pair-count")).to_have_text("2 of 2")
    expect(p.locator("#print")).to_be_hidden()
    it.end()
    # Opening with no connection: a screen of its own, and it recovers alone.
    it = Preview(browser, 375, 812)
    p = it.page
    p.evaluate("showOffline()")
    expect(p.locator("#reconnect")).to_be_visible()
    expect(p.locator("#login")).to_be_hidden()
    expect(p.locator("#workspace")).to_be_hidden()
    assert p.locator("#daily-theirs img").count() == 0
    p.click("#reconnect")
    expect(p.locator("#pair-count")).to_have_text("1 of 2")
    it.end()


def photomap(browser):
    it = Preview(browser, 375, 812)
    p = it.page
    it.nav("map")
    # Photos go on the map from the map itself. The photos alone are enough to keep the day.
    with p.expect_file_chooser() as chooser:
        p.click("#map-add")
    chooser.value.set_files([root / "icon-192.png"])
    expect(p.locator("#editor")).to_be_visible()
    assert p.is_checked("#photo-places")
    p.click("#save-memory")
    expect(p.locator("#memory-title")).to_contain_text("Photos")
    it.close("#memory-dialog")
    it.nav("map")
    stacks = p.locator(".stack-spot")
    expect(stacks.first).to_be_visible()
    expect(p.locator("#shelf-title")).to_contain_text("photos here")
    # Every photo with a place is somewhere on the map, once.
    total = int(re.search(r"\d+", p.inner_text("#shelf-title")).group())
    badges = p.locator(".stack").evaluate_all("(nodes) => nodes.map((node) => Number(node.querySelector('b')?.textContent ?? 1))")
    assert total > 1 and sum(badges) == total, (total, badges)
    # They hang on the string, clear of the bar, and an empty stretch of map says so.
    hung = p.locator("#places .shelf-print").first.bounding_box()
    bar = p.locator("nav").bounding_box()
    assert hung["y"] + hung["height"] <= bar["y"] and "blur" in p.evaluate("getComputedStyle(document.querySelector('nav')).backdropFilter || getComputedStyle(document.querySelector('nav')).webkitBackdropFilter")
    for _ in range(40):
        p.locator("#map").press("ArrowRight")
        p.wait_for_timeout(120)
        if p.locator("#places").is_hidden():
            break
    expect(p.locator("#shelf-title")).to_have_text("None right here")
    expect(p.locator("#places")).to_be_hidden()
    p.click("#map-all")
    expect(p.locator("#shelf-title")).to_contain_text("photos here")
    # The photos in view, all at once like the phone's gallery.
    p.click("#map-grid")
    expect(p.locator("#grid-sheet")).to_be_visible()
    expect(p.locator("#grid-body .grid-tile")).to_have_count(total)
    p.locator("#grid-body .grid-tile").first.click()
    expect(p.locator("#viewer")).to_be_visible()
    expect(p.locator("#viewer-actions button").first).to_have_text("Save")
    p.keyboard.press("Escape")
    it.close("#grid-sheet")
    # A stack opens as a deck, turns, and leads to its day.
    stacks.first.dispatch_event("click")
    expect(p.locator("#place-sheet")).to_be_visible()
    title = p.inner_text("#deck-title") + p.inner_text("#deck-meta")
    if p.locator("#deck-next").is_visible():
        p.click("#deck-next")
        it.until("(was) => document.querySelector('#deck-title').innerText + document.querySelector('#deck-meta').innerText !== was", arg=title)
    it.close("#place-sheet")
    # The story runs and can be left.
    p.click("#map-play")
    expect(p.locator("#story")).to_be_visible()
    p.click("#story-close")
    expect(p.locator("#story")).to_be_hidden()
    # A short one is saved at the end card. Only browsers with their own video and sound encoders can.
    if p.evaluate("reel.has()"):
        p.evaluate("() => { const make = journey.create; journey.create = (plan) => { plan.stops = plan.stops.slice(0, 1); return make(plan); }; }")
        p.click("#map-play")
        card = p.locator("#story-card")
        with p.expect_download(timeout=60000) as saved:
            card.get_by_role("button", name="Save video").click(timeout=40000)
            expect(card.get_by_text("Your video is ready.")).to_be_visible(timeout=50000)
            # It saves by itself if it was ready at the tap. Otherwise the phone wants a second one.
            if not card.get_by_text("Saved to your downloads.").count():
                card.get_by_role("button", name="Save video").click()
        movie = Path(saved.value.path()).read_bytes()
        assert movie[4:8] == b"ftyp" and b"avc1" in movie[:200000] and b"mp4a" in movie[:200000], "Not a video with sound"
        assert len(movie) > 300000, len(movie)
        card.get_by_role("button", name="Done").click()
        expect(p.locator("#story")).to_be_hidden()
    # A photo without a place waits for a finger.
    p.click("#map-place")
    expect(p.locator("#placer")).to_be_visible()
    # "I'm there now" waits for a good answer and doesn't take the first rough one.
    p.evaluate("""() => { const geo = navigator.geolocation; geo.watchPosition = (yes) => { setTimeout(() => yes({ coords: { latitude: 14.5, longitude: 121, accuracy: 900 } }), 20); setTimeout(() => yes({ coords: { latitude: 14.55123, longitude: 121.05123, accuracy: 9 } }), 250); return 1; }; geo.clearWatch = () => {}; }""")
    p.click("#placer-here")
    expect(p.locator("#placer-count")).to_have_text("Finding you…")
    expect(p.locator("#placer-count")).to_have_text(re.compile("to go$"))
    expect(p.locator("#placer-here")).to_be_enabled()
    p.click("#placer-close")
    expect(p.locator("#placer")).to_be_hidden()
    it.end()


def asks(browser):
    it = Preview(browser, 375, 812)
    p = it.page
    # Theirs waits on Today and is answered with one tap.
    it.send("#open-ask")
    expect(p.locator("#answer-sheet")).to_be_visible()
    p.click("#answer-yes")
    it.until("client.state.db.asks.some((row) => row.answer === 'yes')")
    expect(p.locator("#answer-message")).not_to_be_empty()
    expect(p.locator("#answer-yes")).to_be_hidden()
    it.close("#answer-sheet")
    # A note: read theirs, answer with my own, and a half-written one is kept.
    it.send("#open-note")
    expect(p.locator("#answer-sheet")).to_contain_text("jacket")
    p.click("#answer-later")
    p.fill("#letter-text", "Keep it")
    it.close("#letter-sheet")
    it.send("#open-note")
    expect(p.locator("#letter-text")).to_have_value("Keep it")
    p.click("#send-letter")
    it.until("client.state.db.asks.some((row) => row.kind === 'note' && row.body === 'Keep it')")
    # It folds up, flies off and leaves nothing behind.
    expect(p.locator(".folding")).to_have_count(0)
    # The tray is ready for the next one.
    expect(p.locator("#letter-text")).to_have_value("")
    it.close("#letter-sheet")
    # Mine goes out with one tap, and my own words work too.
    before = p.evaluate("client.state.db.asks.length")
    it.send("#open-ask")
    p.locator("#ask-kinds button").first.click()
    it.until("(many) => client.state.db.asks.length === many + 1", arg=before)
    expect(p.locator("#ask-sheet")).to_be_visible()
    # Their own words get an emoji: guessed from the words, or typed with the phone's own emoji keys, and it leads the ask.
    p.fill("#ask-own", "Back rub")
    expect(p.locator("#ask-emoji")).to_have_value("💆")
    expect(p.locator("#ask-emoji-how")).to_be_hidden()
    p.keyboard.press("Enter")
    it.until("client.state.db.asks.some((row) => row.body === '💆 Back rub')")
    expect(p.locator("#ask-own")).to_have_value("")
    p.fill("#ask-own", "Tacos tonight")
    # Nothing in these words asks for an emoji, so the field is empty. A letter doesn't fit, any emoji does, and the last one counts.
    expect(p.locator("#ask-emoji")).to_have_value("")
    p.click("#ask-emoji")
    expect(p.locator("#ask-emoji-how")).to_contain_text("keyboard")
    p.keyboard.insert_text("x")
    expect(p.locator("#ask-emoji")).to_have_value("")
    expect(p.locator("#ask-emoji-how")).to_contain_text("Only an emoji")
    for typed in ["🇵🇭", "👨‍👩‍👧‍👦", "1️⃣", "👍🏽", "🌮"]:
        p.keyboard.insert_text(typed)
        expect(p.locator("#ask-emoji")).to_have_value(typed)
    # New words don't take it away. Emptied, it follows the words again.
    p.fill("#ask-own", "Tacos and a movie")
    expect(p.locator("#ask-emoji")).to_have_value("🌮")
    p.fill("#ask-emoji", "")
    p.focus("#ask-own")
    expect(p.locator("#ask-emoji")).to_have_value("🎬")
    p.fill("#ask-emoji", "🎁")
    p.fill("#ask-own", "Tacos tonight")
    p.keyboard.press("Enter")
    it.until("client.state.db.asks.some((row) => row.body === '🎁 Tacos tonight')")
    expect(p.locator("#ask-emoji")).to_have_value("")
    # The longest words with the longest emoji still fit what the project takes.
    p.fill("#ask-emoji", "👩🏽‍❤️‍💋‍👨🏽")
    p.fill("#ask-own", "a" * 68)
    p.keyboard.press("Enter")
    it.until("client.state.db.asks.some((row) => row.body.endsWith('aaaa') && row.body.startsWith('👩🏽‍❤️‍💋‍👨🏽 ') && [...row.body].length <= 80)")
    expect(p.locator('#ask-list [data-ask] strong', has_text="Tacos tonight").first).to_have_text("“Tacos tonight”")
    it.end()


def widget(browser):
    it = Preview(browser, 375, 812)
    p = it.page
    it.post()
    it.nav("style")
    it.group("#open-widgets")
    p.click("#open-widgets")
    # One style for everyone, one for a Nothing phone, and a script or an app for each phone.
    expect(p.locator("#widget-styles button")).to_have_count(2)
    kinds, sides, saved = p.locator("#widget-kinds button"), p.locator("#widget-sides button"), lambda layout: it.until("(layout) => client.rpc('widget_look').then(({ data }) => data[0].layout === layout)", layout)
    kind = lambda words: p.locator("#widget-kinds button", has_text=words)
    expect(kinds).to_have_count(10)
    # All of them stand on the screen at once, without scrolling.
    it.until("[...document.querySelectorAll('#widget-kinds button')].every((one) => one.getBoundingClientRect().bottom < innerHeight)")
    # Left, then right: the first pick leads on by itself, and what stands next to it stays.
    expect(sides).to_have_text(["Left", "Right"])
    expect(kind("Both photos")).to_have_attribute("aria-pressed", "true")
    kind("Their note").click()
    saved("note-them")
    expect(sides.nth(1)).to_have_attribute("aria-pressed", "true")
    expect(kind("Their photo")).to_have_attribute("aria-pressed", "true")
    expect(kind("Their note")).to_be_disabled()
    kind("This month").click()
    saved("note-days")
    # Back on the left it stays there, so one can be tried after the other. The picture picks a side too.
    p.locator("#widget-view").click(position={"x": 40, "y": 60})
    expect(sides.nth(0)).to_have_attribute("aria-pressed", "true")
    kind("Last song").click()
    saved("song-days")
    expect(sides.nth(0)).to_have_attribute("aria-pressed", "true")
    sides.nth(1).click()
    kind("Nothing").click()
    saved("song")
    # A photo on the right of both photos is just both photos.
    sides.nth(0).click()
    kind("Both photos").click()
    saved("pair")
    expect(kind("Nothing")).to_be_disabled()
    sides.nth(1).click()
    expect(kind("Their photo")).to_have_attribute("aria-pressed", "true")
    expect(kind("Nothing")).to_be_disabled()
    kind("Promise").click()
    saved("pair-promise")
    kind("Their photo").click()
    saved("pair")
    it.group("#widget-styles")
    expect(p.locator("#phone-iphone")).to_be_visible()
    p.click('#widget-phone [data-phone="android"]')
    expect(p.locator("#phone-iphone")).to_be_hidden()
    p.locator("#widget-styles button", has_text="Dots").click()
    view = p.locator("#widget-view")
    expect(view).to_have_attribute("aria-label", re.compile("You: photo is in"))
    picture = lambda: p.evaluate("document.querySelector('#widget-view').toDataURL().length")
    # Photos stay out of the preview until asked for.
    it.until("document.querySelector('#widget-view').width > 100")
    hidden = picture()
    p.uncheck("#hide-photos")
    it.until("(was) => document.querySelector('#widget-view').toDataURL().length !== was", arg=hidden)
    p.check("#hide-photos")
    # What is picked is kept.
    p.locator("#widget-feet button", has_text="Promise").click()
    sides.nth(0).click()
    kind("Next date").click()
    saved("count-them")
    expect(p.locator("#widget-feet")).to_be_hidden()
    sides.nth(1).click()
    kind("Nothing").click()
    p.fill("#widget-title", "ours")
    it.until("client.rpc('widget_look').then(({ data }) => data[0].title === 'ours')")
    expect(p.locator("#widget-message")).to_contain_text("Saved")
    look = p.evaluate("client.rpc('widget_look').then(({ data }) => data[0])")
    assert (look["layout"], look["foot"], look["title"], look["style"]) == ("count", "promise", "ours", "dots"), look
    expect(view).to_have_attribute("aria-label", re.compile("days? to"))
    p.click('#widget-size button[data-size="small"]')
    expect(view).to_have_class(re.compile("small"))
    expect(sides).to_have_text(["Top", "Bottom"])
    # See-through lets the background of the preview come through.
    opaque = "[...document.querySelector('#widget-view').getContext('2d').getImageData(12, 60, 1, 1).data][3]"
    assert p.evaluate(opaque) == 255
    p.locator("#widget-veils button", has_text="A lot").click()
    it.until("client.rpc('widget_look').then(({ data }) => data[0].ground.endsWith('-clear'))")
    assert p.evaluate(opaque) < 255
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    # Two things in one widget, and whole looks for one tap.
    p.click('#widget-size button[data-size="wide"]')
    expect(sides).to_have_text(["Left", "Right"])
    kind("Their note").click()
    saved("note")
    expect(p.locator("#widget-feet")).to_be_visible()
    expect(sides.nth(1)).to_have_attribute("aria-pressed", "true")
    kind("Last song").click()
    it.until("client.rpc('widget_look').then(({ data }) => data[0].layout === 'note-song')")
    expect(p.locator("#widget-feet")).to_be_hidden()
    sides.nth(0).click()
    kind("Last song").click()
    saved("song")
    it.group("#widget-sets")
    p.locator("#widget-sets button", has_text="Love letter").click()
    it.until("client.rpc('widget_look').then(({ data }) => data[0].layout === 'them-note' && data[0].ground === 'paper')")
    expect(p.locator("#widget-sets [aria-pressed=true]")).to_have_text("Love letter")
    expect(p.locator("#widget-kinds [aria-pressed=true]")).to_have_text("Their photo")
    sides.nth(1).click()
    expect(p.locator("#widget-kinds [aria-pressed=true]")).to_have_text("Their note")
    # Pictures further along are drawn a moment later, without anyone scrolling there. An untouched canvas is 300 wide.
    it.until("[...document.querySelectorAll('#widget-sheet button canvas')].every((one) => one.width && one.width !== 300)")
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    # Each one-tap widget does its thing right here.
    it.group("#widget-buttons")
    p.locator("#widget-buttons button").nth(1).click()
    expect(p.locator("#widget-sheet")).to_be_hidden()
    expect(p.locator("dialog[open]")).to_have_count(1)
    # A button on the home screen lands on its own thing, even with a tray left open in the app. The words in it wait as a draft.
    for place, tray in [("note", "#letter-sheet"), ("song", "#song-sheet"), ("plan", "#plan-editor"), ("asks", "#ask-sheet")]:
        p.evaluate("document.querySelectorAll('dialog[open]').forEach((one) => one.close()); document.querySelector('#open-widgets').click()")
        expect(p.locator("#widget-sheet")).to_be_visible()
        p.evaluate("(where) => { location.hash = 'open=' + where }", place)
        expect(p.locator(tray)).to_be_visible()
        expect(p.locator("#widget-sheet")).to_be_hidden()
        expect(p.locator("dialog[open]")).to_have_count(1)
    # The photo button: a page can't open the camera by itself, so it is one tap away.
    p.evaluate("location.hash = 'open=shoot'")
    expect(p.locator("dialog[open]")).to_have_count(0)
    expect(p.locator("#toast button")).to_have_text("Open the camera")
    # The Android part names the widgets that show one thing. A browser has no app to add them with.
    p.evaluate("document.querySelector('#open-widgets').click()")
    expect(p.locator("#more-widgets a")).to_have_count(7)
    assert p.evaluate("[...document.querySelectorAll('#more-widgets a')].every((a) => /^us-here:\\/\\/widgets\\?add=show-(them|count|since|days|note|song|promise)$/.test(a.getAttribute('href')))")
    p.keyboard.press("Escape")
    several(browser)
    # Signing out empties every picture, also those that were still waiting to be drawn.
    p.evaluate("() => { document.querySelectorAll('dialog[open]').forEach((one) => one.close()); document.querySelector('#open-widgets').click(); widget.paint(); widget.clear(); }")
    p.wait_for_timeout(1500)
    assert p.evaluate("[...document.querySelectorAll('#widget-sheet canvas')].every((one) => one.width === 0)")
    it.end()


def several(browser):
    """More than one widget, each with a look of its own and a number the home screen knows it by."""
    it = Preview(browser, 375, 812)
    p = it.page
    # The Android app from 1.9 on, as the page sees it.
    p.evaluate("window.said = '1.9'; native.version = () => said")
    it.nav("style")
    it.group("#open-widgets")
    p.click("#open-widgets")
    shelf, more, drop, kind = p.locator("#widget-mine [data-slot]"), p.locator("#widget-more"), p.locator("#widget-drop"), lambda words: p.locator("#widget-kinds button", has_text=words)
    kept = lambda words, arg=None: it.until("(arg) => client.rpc('widget_extra_looks').then(({ data }) => (" + words + ")(Object.fromEntries(data.map((one) => [one.slot, one])), arg))", arg)
    expect(shelf).to_have_count(1)
    expect(drop).to_be_hidden()
    expect(p.locator("#widget-number")).to_be_hidden()
    first = p.evaluate("client.rpc('widget_look').then(({ data }) => data[0].layout)")
    # A new one is there and saved at once, looks different, and is the one being changed.
    more.click()
    expect(shelf).to_have_count(2)
    expect(shelf.nth(1)).to_have_attribute("aria-pressed", "true")
    kept("(all, first) => all[2] && all[2].layout !== first", first)
    expect(p.locator("#widget-number")).to_contain_text("widget 2")
    assert p.locator("#add-widget").get_attribute("href") == "us-here://widgets?add=look-2"
    kind("Last song").click()
    # Switching right away loses nothing: what was picked belongs to the one it was picked for.
    more.click()
    expect(shelf).to_have_count(3)
    kind("This month").click()
    p.locator("#widget-sides button").nth(1).click()
    kind("Nothing").click()
    shelf.nth(0).click()
    kept("(all) => all[2].layout.startsWith('song') && all[3].layout === 'days'")
    assert p.evaluate("client.rpc('widget_look').then(({ data }) => data[0].layout)") == first
    expect(kind("Both photos")).to_have_attribute("aria-pressed", "true")
    assert p.locator("#add-widget").get_attribute("href") == "us-here://widgets?add=pair"
    # Every small picture shows its own widget.
    it.until("new Set([...document.querySelectorAll('#widget-mine canvas')].map((one) => one.toDataURL())).size === 3")
    # Four stand in one row, and all kinds are still on the screen with them.
    it.until("new Set([...document.querySelectorAll('#widget-mine button')].map((one) => Math.round(one.getBoundingClientRect().top))).size === 1")
    # Removing one keeps the others' numbers, and it can come back.
    shelf.nth(1).click()
    expect(drop).to_have_text("Remove widget 2")
    drop.click()
    expect(shelf).to_have_count(2)
    expect(shelf.nth(1)).to_have_attribute("data-slot", "3")
    kept("(all) => !all[2] && all[3]")
    expect(drop).to_have_text("Bring widget 2 back")
    drop.click()
    expect(shelf).to_have_count(3)
    kept("(all) => all[2]?.layout.startsWith('song')")
    # Six at most.
    for _ in range(3): more.click()
    expect(shelf).to_have_count(6)
    expect(more).to_have_count(0)
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    # They are there again the next time.
    p.evaluate("widget.clear()")
    expect(p.locator("#widget-mine")).to_be_hidden()
    p.evaluate("widget.start(user.id)")
    expect(shelf).to_have_count(6)
    # No connection when the app started: they are asked for again when the tray opens.
    p.keyboard.press("Escape")
    p.evaluate("widget.clear(); window.answer = client.rpc; client.rpc = () => Promise.reject(new Error('offline')); widget.start(user.id).then(() => { client.rpc = answer; })")
    it.until("client.rpc === answer")
    p.click("#open-widgets")
    expect(shelf).to_have_count(6)
    # A project without widget-6.sql has one widget and says nothing about more.
    p.evaluate("widget.clear(); const ask = client.rpc; client.rpc = (name, body) => /extra/.test(name) ? Promise.resolve({ error: { code: 'PGRST202' } }) : ask.call(client, name, body); widget.start(user.id)")
    expect(p.locator("#widget-editor")).to_be_visible()
    expect(p.locator("#widget-mine")).to_be_hidden()
    expect(p.locator("#widget-more-iphone")).to_be_hidden()
    it.end()


def question(browser):
    it = Preview(browser, 375)
    p = it.page
    it.send("#open-question")
    expect(p.locator("#question-title")).not_to_be_empty()
    # They answered already. Their words aren't on this phone until yours are in.
    expect(p.locator("#question-wait")).to_contain_text("Yours opens it")
    assert p.locator("#question-pair .said").count() == 0
    assert p.evaluate("client.rpc('read_answers', { p_from: coupleDay(), p_to: coupleDay() }).then(({ data }) => data[0].body)") is None
    # A half-written answer is still there after closing.
    p.fill("#question-text", "Under the")
    it.close("#question-sheet")
    it.send("#open-question")
    expect(p.locator("#question-text")).to_have_value("Under the")
    p.fill("#question-text", "Under the bridge, in the rain")
    p.click("#send-answer")
    expect(p.locator("#question-pair .said")).to_have_count(2)
    expect(p.locator("#question-pair .said.me")).to_contain_text("in the rain")
    expect(p.locator("#question-form")).to_be_hidden()
    it.close("#question-sheet")
    expect(p.locator("#question-chip")).to_have_text("Answers")
    it.end()


def past(browser):
    it = Preview(browser, 375)
    p = it.page
    rows = p.locator("#past-list .past-item, #past-list .song")
    # Each tray leads to all of its own kind.
    it.send("#open-song")
    expect(p.locator("#music-list .song")).to_have_count(1)
    p.click('#song-sheet [data-past="song"]')
    expect(p.locator("#song-sheet")).to_be_hidden()
    expect(p.locator('#past-kinds [aria-pressed="true"]')).to_have_text("Songs")
    expect(p.locator("#past-list .song")).to_have_count(1)
    it.close("#past-sheet")
    # Everything together, then a word from a note.
    it.nav("gallery")
    p.click("#open-past")
    p.click('#past-kinds [data-kind="all"]')
    expect(p.locator("#past-list")).to_contain_text("Your jacket")
    expect(p.locator("#past-list")).not_to_contain_text("Sunset picnic")
    p.fill("#past-search", "JACKET keeping")
    expect(rows).to_have_count(1)
    expect(p.locator("#past-list mark").first).to_have_text("jacket")
    expect(p.locator("#past-count")).to_have_text("1 found")
    # A word in the note of a plan is found as well, and the line says why.
    p.fill("#past-search", "bring a jacket")
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text("Bring a jacket.")
    p.fill("#past-search", "JACKET keeping")
    expect(rows.first).to_contain_text("keeping it")
    # A note opens in its place, and a heart goes out from there.
    rows.first.locator(".past-main").click()
    p.click('#past-list button:text-is("Send a heart")')
    expect(p.locator("#past-list")).to_contain_text("got a heart")
    # Words inside an answer are found too, and shown right away.
    p.fill("#past-search", "pigeon")
    expect(p.locator("#past-list .said")).to_have_count(2)
    # An accent doesn't have to be typed.
    p.fill("#past-search", "gymnopedie")
    expect(p.locator("#past-list .song")).to_have_count(1)
    # Theirs stays closed until yours is in, here as well.
    p.fill("#past-search", "hum when you think")
    expect(p.locator("#past-list")).to_contain_text("Nothing with")
    assert "nobody hears" not in p.locator("#past-sheet").inner_text()
    p.click('#past-kinds [data-kind="song"]')
    p.click('#past-list button:text-is("Look in everything")')
    expect(p.locator('#past-kinds [aria-pressed="true"]')).to_have_text("All")
    # Hundreds arrive a page at a time, and coming back from a date finds the same spot.
    p.evaluate("""async () => { for (let n = 0; n < 130; n += 1) await client.from("memories").insert({ title: "Walk " + n, date: coupleDay(new Date(Date.now() - n * 6e8)), place: "", note: "", created_by: "a" }); await loadMemories(); }""")
    p.fill("#past-search", "")
    p.click('#past-kinds [data-kind="date"]')
    expect(p.locator("#past-list")).to_contain_text("Walk 3")
    assert rows.count() < 60, rows.count()
    p.evaluate("document.querySelector('#past-list').scrollTop = 2200")
    it.until("() => document.querySelectorAll('#past-list .past-item').length > 60")
    p.evaluate("document.querySelector('#past-list').scrollTop = 3000")
    p.locator('#past-list :text("Walk 41")').first.evaluate("(node) => node.closest('button').click()")
    expect(p.locator("#memory-title, #memory-dialog h2").first).to_have_text("Walk 41")
    it.close("#memory-dialog")
    p.click("#open-past")
    it.until("() => document.querySelector('#past-list').scrollTop === 3000")
    it.close("#past-sheet")
    # The album list and the months hold just as much.
    assert p.locator("#gallery .album").count() < 40
    p.click("#month-title")
    expect(p.locator("#month-years h3").first).to_be_visible()
    p.locator("#month-years section").last.locator("button:enabled").first.click()
    expect(p.locator("#month-sheet")).to_be_hidden()
    expect(p.locator("#month-title")).not_to_contain_text(p.evaluate("coupleDay().slice(0, 4)"))
    # A promise leads to its card.
    p.click("#open-past")
    p.click('#past-kinds [data-kind="promise"]')
    p.locator('#past-list :text("Always text when you land")').click()
    expect(p.locator("#promises-view")).to_be_visible()
    expect(p.locator('#promise-list :text("Always text when you land")')).to_be_visible()
    it.end()


def garden(browser):
    it = Preview(browser, 375)
    p = it.page
    it.nav("promises")
    expect(p.locator("#garden .plant")).to_have_count(5)
    p.evaluate("""async () => { for (let n = 0; n < 40; n += 1) await client.from("promises").insert({ body: "Promise " + n, made_by: "both", created_by: "a", kind: n % 3 ? "keep" : "forever", target_date: null, created_at: new Date(Date.now() - (50 - n) * 864e5).toISOString() }); await promiseBook.refresh(); }""")
    it.until("() => document.querySelectorAll('#garden .bed').length > 3")
    # Every promise has a plant, and no plant stands in front of another.
    beds = p.evaluate("""() => [...document.querySelectorAll("#garden .bed")].map(({ bed }) => bed.map(({ x, kind }) => [x, kind]))""")
    assert sum(len(bed) for bed in beds) == 45, beds
    wide = {"keep": 34, "kept": 44, "forever": 62}
    for bed in beds:
        for (x, kind), (after, next_kind) in zip(bed, bed[1:]):
            assert after - x >= (wide[kind] + wide[next_kind]) / 2, bed
        assert bed[0][0] - wide[bed[0][1]] / 2 >= 0 and bed[-1][0] + wide[bed[-1][1]] / 2 <= 400, bed
    # It opens at the newest, and only what is near is drawn.
    assert p.evaluate("(({ scrollLeft, clientWidth, scrollWidth }) => scrollWidth - clientWidth - scrollLeft)(document.querySelector('#garden'))") < 2
    assert p.locator("#garden .plant").count() < 45
    p.evaluate("document.querySelector('#garden').scrollLeft = 0")
    it.until('''() => document.querySelector('#garden .plant[data-n="2"]')''')
    # A tap on a plant leads to its promise.
    spot = p.evaluate("""() => { const seat = document.querySelector('#garden .plant[data-n="2"]').getBoundingClientRect(); return [seat.x + seat.width / 2, seat.y + seat.height * .7] }""")
    said = p.evaluate("client.from('promises').select('*').order('created_at').then(({ data }) => data.sort((a, b) => a.created_at.localeCompare(b.created_at))[2].body)")
    p.mouse.click(*spot)
    it.until("(said) => { const card = [...document.querySelectorAll('#promise-list .promise-card')].find((one) => one.textContent.includes(said)); const box = card?.getBoundingClientRect(); return box && box.top > 0 && box.top < 400; }", said)
    # Keeping one. The change comes back from the project while the seed is in the air, and nothing may be drawn again under it.
    p.click("#open-promises")
    it.until("() => document.querySelectorAll('#promise-list .promise-card').length > 3")
    flowers = "document.querySelectorAll('#garden .heartwood').length"
    was = p.evaluate("[document.querySelector('#kept-promises small').textContent, " + flowers + "]")
    kept = p.evaluate("document.querySelector('#promise-list .promise-card').dataset.id")
    p.locator("#promise-list .promise-card").first.get_by_text("Mark kept").click()
    it.until("() => document.querySelector('.seed')")
    p.evaluate("promiseBook.refresh()")
    p.wait_for_timeout(150)
    assert p.evaluate("Boolean(document.querySelector('.seed'))"), "The flight was cut short"
    assert p.evaluate("[document.querySelector('#kept-promises small').textContent, " + flowers + "]") == was, "The flower opened before the seed landed"
    it.until("() => !document.querySelector('.seed')")
    expect(p.locator("#kept-promises small")).to_have_text(str(int(was[0] or 0) + 1))
    assert p.evaluate("(id) => ![...document.querySelectorAll('#promise-list .promise-card')].some((card) => card.dataset.id === id)", kept)
    # The flower is in view, and it is still a flower after the garden went away and came back.
    it.until("() => document.querySelector('#garden .heartwood')")
    flower = p.evaluate("document.querySelector('#garden .heartwood').closest('.plant').dataset.n")
    p.evaluate("document.querySelector('#garden').scrollLeft = 0")
    it.until("(n) => !document.querySelector('#garden .plant[data-n=\"' + n + '\"]')", flower)
    p.evaluate("document.querySelector('#garden').scrollLeft = 1e5")
    it.until("(n) => document.querySelector('#garden .plant[data-n=\"' + n + '\"] .heartwood')", flower)
    assert not p.evaluate("document.querySelector('#promise-list').style.minHeight"), "The list keeps the room it held"
    # Two in a row, and away to another screen while both are in the air.
    p.evaluate("document.querySelector('#garden').scrollLeft = 1e5")
    many = int(p.locator("#kept-promises small").text_content())
    p.evaluate("[...document.querySelectorAll('#promise-list button')].filter((one) => one.textContent === 'Mark kept').slice(0, 2).forEach((one) => one.click())")
    it.until("() => document.querySelector('.seed')")
    it.nav("today")
    p.wait_for_timeout(1600)
    it.nav("promises")
    expect(p.locator("#kept-promises small")).to_have_text(str(many + 2))
    assert p.locator(".seed").count() == 0
    p.evaluate("document.querySelector('#garden').scrollLeft = 1e5")
    it.until("() => [...document.querySelectorAll('#garden .bed')].at(-1).bed.filter(({ kind }) => kind === 'kept').length >= 3 && document.querySelectorAll('#garden .heartwood').length >= 3")
    it.end()


def back(browser):
    # The back gesture of an Android phone: a tray closes first, every other screen leads to Today, and only Today leaves the app.
    it = Preview(browser, 412, 915, user_agent="Mozilla/5.0 (Linux; Android 16; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36")
    p = it.page
    here = "() => document.querySelector('nav [aria-pressed=true]').dataset.view"
    long = p.evaluate("history.length")
    for view in ["map", "promises", "gallery"]:
        it.nav(view)
    assert p.evaluate("history.length") == long + 1, "Screens must not pile up"
    p.go_back()
    it.until("() => (" + here + ")() === 'today'")
    it.nav("style")
    it.nav("today")
    it.until("() => !history.state?.away")
    # Quicker than the step back to Today takes.
    it.nav("map")
    p.evaluate("() => { document.querySelector('nav [data-view=today]').click(); document.querySelector('nav [data-view=promises]').click(); }")
    it.until("() => history.state?.away && !stepBack.homing")
    assert p.evaluate(here) == "promises"
    # With a tray open the tray goes and the screen stays.
    p.click("#new-promise")
    expect(p.locator("#promise-sheet")).to_be_visible()
    p.go_back()
    expect(p.locator("#promise-sheet")).to_be_hidden()
    assert p.evaluate(here) == "promises"
    p.go_back()
    it.until("() => (" + here + ")() === 'today'")
    it.end()
    # An iPhone keeps its history as it is.
    it = Preview(browser, 375)
    long = it.page.evaluate("history.length")
    it.nav("map")
    it.nav("promises")
    assert it.page.evaluate("history.length") == long
    it.end()


def letters(browser):
    # Somebody who set larger letters in the phone's browser: nothing runs off the side, and no heading runs under its button.
    if browser.browser_type.name != "chromium":
        return
    large = browser.browser_type.launch(channel="chrome", args=["--blink-settings=defaultFontSize=21"])
    try:
        for width in (320, 360, 412):
            it = Preview(large, width)
            assert it.page.evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)") > 20
            for view in ["today", "gallery", "map", "promises", "style"]:
                it.nav(view)
                it.page.wait_for_timeout(250)
                found = it.page.evaluate("""() => {
                  const head = [...document.querySelectorAll('.view-head')].find((one) => one.offsetParent), button = head && [...head.children].find((one) => one.matches('button') && one.offsetParent);
                  const words = document.createRange();
                  if (button) words.selectNodeContents(head.querySelector('h1'));
                  const a = button && words.getBoundingClientRect(), b = button?.getBoundingClientRect();
                  return { wide: document.documentElement.scrollWidth - innerWidth, under: Boolean(a && a.right > b.left + 1 && a.left < b.right && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 14) };
                }""")
                assert found == {"wide": 0, "under": False}, (width, view, found)
            it.end()
    finally:
        large.close()


def linking(browser):
    """Two people and a code, against a stand-in for the sign-in library. No preview here."""
    config = 'window.US_HERE = { supabaseUrl: "https://pair-test.supabase.co", supabaseKey: "sb_publishable_test", pushKey: "", storageGb: 1, moreStorageGb: 0, pairTimeZone: "Asia/Manila" };'
    library = "\n".join((path.read_text(encoding="utf-8") for path in [root / "preview.js", root.parent / "tests" / "standin.js"]))

    def project(route):
        url = route.request.url.split("#")[0].split("?")[0]
        known = {"config.js": config, "vendor/supabase.js": library}.get(url.replace("https://pair.test/", ""))
        return route.fulfill(body=known, content_type="text/javascript") if known else serve(route)

    def phone(address, before=""):
        errors = []
        context = browser.new_context(viewport={"width": 375, "height": 740}, service_workers="block")
        context.route("https://**/*", project)
        # As if it were opened from the home screen, so WebKit doesn't ask for that first.
        context.add_init_script("Object.defineProperty(navigator, 'standalone', { get: () => true });" + before)
        page = context.new_page()
        page.set_default_timeout(15000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(address)
        return context, page, errors

    # The invited one: the link fills the code in, and still nobody joins without tapping.
    context, p, errors = phone("https://pair.test/#join=k7qm-2xpa")
    expect(p.locator("#intro")).to_be_visible()
    assert "join" not in p.url
    # Each tap goes one page on. The last one leads to the code.
    pages = p.locator("#intro-track .page").count()
    for at in range(1, pages):
        p.click("#intro-next")
        until(p, "(at) => { const track = document.querySelector('#intro-track'); return Math.abs(track.scrollLeft / track.clientWidth - at) < .02 }", at)
    p.click("#intro-next")
    expect(p.locator("#intro")).to_be_hidden()
    expect(p.locator("#join-code")).to_have_value("K7QM 2XPA")
    assert p.evaluate("standin.members.size") == 1
    p.fill('#join [name="email"]', "new@pair.test")
    p.fill('#join [name="password"]', "long enough")
    p.fill("#join-code", "AAAA AAAA")
    p.click("#join-now")
    expect(p.locator("#gate")).to_contain_text("That code isn’t right")
    assert p.evaluate("standin.members.size") == 1
    p.fill("#join-code", "k7qm2xpa")
    p.click("#join-now")
    expect(p.locator("#gate")).to_be_hidden()
    assert p.evaluate("standin.members.size") == 2
    assert not errors, errors
    context.close()

    # The first one, alone: the other is drawn in the color they will get, and arriving says so.
    context, p, errors = phone("https://pair.test/", "try { for (const key of ['us-here-intro', 'us-here-welcomed-b']) localStorage.setItem(key, 'yes') } catch {}")
    p.fill('#login [name="email"]', "in@pair.test")
    p.fill('#login [name="password"]', "their password")
    p.click("#login .primary")
    expect(p.locator("#gate")).to_be_hidden()
    if p.locator("#welcome").is_visible():
        p.click("#welcome-skip")
    expect(p.locator("#today-line")).to_contain_text("Just you so far")
    colors = p.evaluate("[people.me.color, people.them.color]")
    assert colors[0] != colors[1], colors
    p.click('nav button[data-view="style"]')
    p.click("#invite")
    expect(p.locator("#invite-sheet")).to_contain_text("type this in")
    p.click("#invite-sheet .close")
    p.evaluate("() => { standin.members.add('a'); standin.db.member_profiles.push({ user_id: 'a', name: '', color: '#f78b64', hair: 'tuft' }); return loadPeople(); }")
    expect(p.locator("#toast")).to_contain_text("two of you now")
    expect(p.locator("#invite")).to_be_hidden()
    assert p.evaluate("people.them.color") == colors[1]
    assert not errors, errors
    context.close()



def sample(browser):
    """The word PEEK opens the sample on the real site: made-up people, no account, and nothing kept on the phone."""
    config = 'window.US_HERE = { supabaseUrl: "https://pair-test.supabase.co", supabaseKey: "sb_publishable_test", pushKey: "", storageGb: 1, moreStorageGb: 0, pairTimeZone: "Asia/Manila" };'
    library = "\n".join((path.read_text(encoding="utf-8") for path in [root / "preview.js", root.parent / "tests" / "standin.js"]))
    asked = []

    def project(route):
        url = route.request.url.split("#")[0].split("?")[0]
        if "supabase.co" in url:
            asked.append(url)
        known = {"config.js": config, "vendor/supabase.js": library}.get(url.replace("https://pair.test/", ""))
        return route.fulfill(body=known, content_type="text/javascript") if known else serve(route)

    def phone(address):
        errors = []
        context = browser.new_context(viewport={"width": 375, "height": 740}, service_workers="block")
        context.route("https://**/*", project)
        context.add_init_script("Object.defineProperty(navigator, 'standalone', { get: () => true }); try { localStorage.setItem('us-here-intro', 'yes') } catch {}")
        page = context.new_page()
        page.set_default_timeout(15000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(address)
        return context, page, errors

    def inside(page):
        # A phone that never saw the sample gets its welcome first.
        expect(page.locator("#welcome")).to_be_visible()
        page.click("#welcome-skip")
        expect(page.locator("#demo-note")).to_be_visible()
        expect(page.locator("#pair-count")).to_have_text("1 of 2")
        assert "peek" not in page.url.lower(), page.url
        assert page.evaluate("typeof standin") == "undefined"

    # Typed by hand, in any case. A real code brings the account fields back.
    context, p, errors = phone("https://pair.test/")
    kept = p.evaluate("JSON.stringify(localStorage)")
    p.locator("#gate button", has_text="code").first.click()
    p.fill("#join-code", "peek")
    expect(p.locator("#join-now")).to_have_text("Look around")
    expect(p.locator('#join [name="email"]')).to_be_hidden()
    p.fill("#join-code", "K7QM 2XPA")
    expect(p.locator("#join-now")).to_have_text("Make my account")
    expect(p.locator('#join [name="email"]')).to_be_visible()
    p.fill("#join-code", " Peek ")
    p.click("#join-now")
    inside(p)
    # What is changed in the sample stays in the sample.
    p.click('nav button[data-view="style"]')
    p.evaluate("remember('theme', 'dark')")
    assert p.evaluate("preference('theme', '')") == "dark"
    assert p.evaluate("JSON.stringify(localStorage)") == kept
    # A reload goes back to the real door.
    p.reload()
    expect(p.locator("#gate")).to_be_visible()
    expect(p.locator("#demo-note")).to_be_hidden()
    assert p.evaluate("preference('theme', '')") != "dark"
    assert not errors, errors
    context.close()

    # The link does the same by itself, and leaving it leads to the real door too.
    context, p, errors = phone("https://pair.test/#peek")
    inside(p)
    p.click('nav button[data-view="style"]')
    p.locator("details", has=p.locator("#logout")).locator("summary").click()
    p.click("#logout")
    expect(p.locator("#gate")).to_be_visible()
    expect(p.locator("#login")).to_be_visible()
    assert not errors, errors
    assert not asked, asked
    context.close()


def comfort(browser):
    """Size, a still background, taking a color off, the same answer twice, where a photo was taken, and getting the app."""
    phone = dict(has_touch=True, is_mobile=True, device_scale_factor=2)
    it = Preview(browser, 375, 812, **phone)
    p = it.page
    it.nav("style")
    it.group("#app-size")
    # The whole page grows or shrinks, keeps its choice, and never scrolls sideways.
    normal = p.evaluate("innerWidth")
    for name, wider in [("small", True), ("large", False)]:
        p.locator('#app-size label', has=p.locator('[value="' + name + '"]')).click()
        until(p, "([was, wider]) => wider ? innerWidth > was : innerWidth < was", [normal, wider])
        assert p.evaluate("innerWidth") >= 320
        for view in views:
            it.nav(view)
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), (name, view)
        it.nav("style")
    p.reload()
    it.enter()
    until(p, "(was) => innerWidth < was", normal)
    it.nav("style")
    it.group("#app-size")
    p.locator('#app-size label', has=p.locator('[value=""]')).click()
    until(p, "(was) => innerWidth === was", normal)
    # A still background: nothing on any screen moves without end.
    p.locator("label.row", has=p.locator("#calm-scenery")).click()
    expect(p.locator("html")).to_have_attribute("data-still", "")
    for view in views:
        it.nav(view)
        p.wait_for_timeout(500)
        endless = p.evaluate("document.getAnimations().filter((one) => one.playState === 'running' && one.effect.getComputedTiming().iterations === Infinity).map((one) => one.animationName + ' ' + one.effect.target.className)")
        assert not endless, (view, endless)
    it.end()

    # A computer doesn't scale the page, so there the words grow.
    it = Preview(browser, 1280, 800)
    p = it.page
    it.nav("style")
    it.group("#app-size")
    tall = "document.querySelector('label.row').getBoundingClientRect().height + parseFloat(getComputedStyle(document.querySelector('label.row')).fontSize)"
    normal = p.evaluate(tall)
    for name, bigger in [("small", False), ("large", True)]:
        p.locator('#app-size label', has=p.locator('[value="' + name + '"]')).click()
        until(p, "([was, bigger]) => { const now = " + tall + "; return bigger ? now > was : now < was; }", [normal, bigger])
        for view in views:
            it.nav(view)
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), (name, view)
        it.nav("style")
    p.reload()
    it.enter()
    it.nav("style")
    it.group("#app-size")
    assert p.evaluate(tall) > normal, "The size is gone after a reload"
    p.locator('#app-size label', has=p.locator('[value=""]')).click()
    until(p, "(was) => " + tall + " === was", normal)
    it.end()

    it = Preview(browser, 375, 812)
    p = it.page
    # A color can be taken off, and any color puts the piece back.
    it.nav("style")
    p.evaluate("dresser.open(['Face', 'Cheeks'])")
    none = p.locator("#dress-sheet .no-color")
    expect(none).to_be_visible()
    none.click()
    expect(none).to_have_attribute("aria-pressed", "true")
    p.locator("#dress-sheet .no-color ~ button, #dress-sheet button:has(+ .no-color)").first.click()
    expect(none).to_have_attribute("aria-pressed", "false")
    it.close("#dress-sheet")
    # Writing the same thing they wrote is worth a moment. It waits until the tray is closed, and comes once.
    it.nav("today")
    said = p.evaluate("client.state.db.asks.find((row) => row.kind === 'note' && row.from_user === 'b').body")
    it.send("#open-note")
    p.click("#answer-later")
    p.fill("#letter-text", said.upper() + "!!")
    p.click("#send-letter")
    expect(p.locator("#letter-text")).to_have_value("")
    expect(p.locator("#match-sheet")).to_be_hidden()
    it.close("#letter-sheet")
    expect(p.locator("#match-sheet")).to_be_visible()
    expect(p.locator("#match-pair .match-card")).to_have_count(2)
    p.click("#match-five")
    it.close("#match-sheet")
    p.evaluate("matches.check()")
    p.wait_for_timeout(1300)
    expect(p.locator("#match-sheet")).to_be_hidden()
    it.end()

    # Where a photo was taken: asked once, then the exact spot by itself.
    it = Preview(browser, 375, 812, geolocation={"latitude": 14.5571234, "longitude": 121.0234567, "accuracy": 8}, permissions=["geolocation"])
    p = it.page
    p.set_input_files("#daily-camera", root / "icon-192.png")
    expect(p.locator("#where-sheet")).to_be_visible()
    p.click("#where-yes")
    expect(p.locator("#where-sheet")).to_be_hidden()
    it.until("client.state.db.daily_photos.some((row) => row.user_id === 'a' && row.day === coupleDay() && Math.abs(row.latitude - 14.5571234) < .0001 && Math.abs(row.longitude - 121.0234567) < .0001)")
    p.set_input_files("#daily-camera", root / "icon-512.png")
    it.until("client.state.db.day_shots.filter((row) => row.user_id === 'a').length === 1 && client.state.db.daily_photos.some((row) => row.user_id === 'a' && row.day === coupleDay() && row.latitude)")
    expect(p.locator("#where-sheet")).to_be_hidden()
    it.end()

    # Getting the app, in the words of the phone that asks.
    for agent, shown, hidden in [("Mozilla/5.0 (Linux; Android 15; A059P) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36", "#about-android", "#about-iphone"),
                                 ("Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 Version/26.1 Mobile/15E148 Safari/604.1", "#about-iphone", "#about-android")]:
        it = Preview(browser, 375, 740, user_agent=agent)
        p = it.page
        it.nav("style")
        it.group("#install")
        p.click("#install")
        expect(p.locator(shown)).to_be_visible()
        expect(p.locator(hidden)).to_be_hidden()
        p.locator("#about-phone button[aria-pressed=false]").click()
        expect(p.locator(hidden)).to_be_visible()
        it.end()


def calm(browser):
    """One thing at a time: Today names one, the rest is behind one button, and the map and Us stay folded."""
    it = Preview(browser, 375, 812)
    p = it.page
    card, words, more = p.locator("#next-thing"), p.locator("#next-words"), p.locator("#next-more")
    asked = lambda: p.locator("#today-view button:visible").count()
    expect(words).to_have_text("Your person wants a hug.")
    expect(more).to_have_text("+3")
    expect(p.locator("#today-chip")).to_be_hidden()
    # Two photos, two ways to send mine, one thing from them and one way to send the rest.
    assert asked() == 6, asked()
    # Not now is fine too: the hug goes to the back of the line and the note is next.
    card.click()
    it.close("#answer-sheet")
    expect(words).to_have_text(re.compile("left you a note$"))
    expect(more).to_have_text("+3")
    card.click()
    expect(p.locator("#answer-sheet")).to_contain_text("jacket")
    it.close("#answer-sheet")
    expect(words).to_have_text(re.compile("sent a song$"))
    card.click()
    it.close("#song-sheet")
    expect(words).to_have_text(re.compile("answered. Your turn.$"))
    expect(more).to_have_text("+1")
    card.click()
    p.fill("#question-text", "The rain")
    p.click("#send-answer")
    expect(p.locator("#question-pair .said")).to_have_count(2)
    it.close("#question-sheet")
    expect(words).to_have_text("Your person wants a hug.")
    expect(more).to_be_hidden()
    card.click()
    p.click("#answer-yes")
    expect(p.locator("#answer-message")).not_to_be_empty()
    it.close("#answer-sheet")
    # With nothing waiting, Send is the long button and the next date the small one beside it, under the two for a photo.
    expect(card).to_be_hidden()
    chip, send = p.locator("#today-chip"), p.locator("#open-send")
    expect(chip).to_have_text(re.compile(r"^\s*\d+\s*days$"))
    expect(chip).to_have_attribute("aria-label", re.compile("days to Night market"))
    expect(send).to_have_text("Send something")
    long, small, photos = send.bounding_box(), chip.bounding_box(), p.locator("#pick-daily").bounding_box()
    assert abs(small["x"] - photos["x"]) < 1 and abs(small["width"] - photos["width"]) < 1 and long["width"] > small["width"] * 3 and asked() == 6, (long, small, photos, asked())
    chip.click()
    expect(p.locator("#plan-facts")).to_be_visible()
    p.keyboard.press("Escape")
    it.nav("today")
    # And without a date, it is as wide as the screen.
    p.evaluate("document.querySelector('#chip-number').textContent = ''; nextUp.draw()")
    expect(send).to_have_text("Send something")
    assert send.bounding_box()["width"] > 300 and asked() == 5, asked()
    p.click("#open-send")
    expect(p.locator("#send-sheet .do:visible")).to_have_count(6)
    p.click("#send-plan")
    expect(p.locator("#send-sheet")).to_be_hidden()
    expect(p.locator("dialog[open]")).to_have_count(1)
    p.keyboard.press("Escape")
    expect(p.locator("dialog[open]")).to_have_count(0)
    # Every button of the map is in sight, each one round and with a name of its own.
    it.nav("map")
    tools = p.locator(".map-tools button:visible")
    expect(tools).to_have_count(6)
    assert all(tools.nth(at).get_attribute("aria-label") for at in range(6))
    # Us is one short list, and every setting is in one of its groups.
    it.nav("style")
    assert p.locator(".home details[open]").count() == 0
    assert p.locator(".home .row:visible").count() <= 7
    assert p.evaluate("[...document.querySelectorAll('.home .row')].every((row) => row.closest('details') || row.id === 'invite')")
    for name in ["#theme", "#open-widgets", "#wait-mine", "#song-app", "#open-account"]:
        it.group(name)
        expect(p.locator(name)).to_be_visible()
    it.end()


def landing(browser):
    # The page about the app lies beside it, so it is served from the top of the checkout.
    top = root.parent

    def file(route):
        found = (top / route.request.url.split("#")[0].split("?")[0].split("/", 3)[3]).resolve()
        if found.is_dir():
            found = found / "index.html"
        if top not in found.parents or found.parts[len(top.parts)] not in ("landing", "site") or not found.is_file():
            return route.abort()
        route.fulfill(path=found)

    def tap(node):
        # A focused control is never left under the next part, and a finger only taps what it sees.
        node.focus()
        node.page.wait_for_timeout(100)
        node.click()

    for width, height in [(320, 640), (375, 812), (768, 1024), (1440, 900)]:
        errors = []
        context = browser.new_context(viewport={"width": width, "height": height}, reduced_motion="no-preference" if width == 375 else "reduce")
        context.route("https://**/*", file)
        p = context.new_page()
        p.on("pageerror", lambda error: errors.append(str(error)))
        p.on("console", lambda said: errors.append(said.text) if said.type == "error" else None)
        p.goto("https://pair.test/landing/")
        until(p, "() => document.querySelectorAll('#looks button').length === 6")
        assert p.evaluate("document.documentElement.scrollWidth - innerWidth") <= 0, width
        # Everything to tap is large enough, and no words run out of the screen.
        small = p.evaluate("[...document.querySelectorAll('main button, main a')].filter(n => n.getClientRects().length && Math.min(n.offsetWidth, n.offsetHeight) < 44).map(n => n.outerHTML.slice(0, 80))")
        assert not small, small
        cut = p.evaluate("[...document.querySelectorAll('h1,h2,.lead,.small,#colors,.model,.phone canvas,.thing,.code')].filter(n => { const r = n.getBoundingClientRect(); return r.left < -1 || r.right > innerWidth + 1; }).map(n => n.className + n.tagName + n.id)")
        assert not cut, (width, cut)
        # Theirs stays covered until yours is in.
        assert p.locator("#daily-theirs[data-covered]").count() == 1
        tap(p.locator("#daily-mine"))
        assert p.locator("#daily-theirs[data-covered]").count() == 0
        assert p.locator("#daily-mine img").count() == 1
        # Two colors, and the land, the characters and the widgets follow. Both may be the same.
        before = p.evaluate("[document.querySelector('.hero').style.getPropertyValue('--sky'), document.getElementById('widget-round').toDataURL()]")
        for who in ("them", "me"):
            choice = p.locator("#colors [data-who=" + who + "] input").nth(4)
            choice.focus()
            p.keyboard.press("Space")
            expect(choice).to_be_checked()
        after = p.evaluate("[document.querySelector('.hero').style.getPropertyValue('--sky'), document.documentElement.style.getPropertyValue('--them'), document.documentElement.style.getPropertyValue('--me')]")
        assert after[0] != before[0] and after[1] != after[2], after
        for who in ("them", "me"):
            model = p.locator("#model-" + who)
            look = model.inner_html()
            tap(model)
            assert model.inner_html() != look
        tap(p.locator("#trip"))
        expect(p.locator("#trip")).to_have_text(re.compile("Travelling|Play it again"))
        shown = p.evaluate("document.getElementById('widget-dots').toDataURL()")
        tap(p.locator("#looks button").nth(2))
        assert p.locator("#looks [aria-pressed=true]").count() == 1
        assert p.evaluate("document.getElementById('widget-dots').toDataURL()") != shown
        tap(p.locator(".thing.song"))
        expect(p.locator(".thing.song small")).to_have_text("Playing")
        tap(p.locator(".thing.note"))
        expect(p.locator(".thing.note small")).to_have_text("Leave a note")
        sprouts = p.locator("#bed .plant[role=button]")
        count = sprouts.count()
        sprouts.nth(count // 2).focus()
        p.keyboard.press("Enter")
        expect(sprouts).to_have_count(count - 1)
        assert p.evaluate("document.activeElement.matches('#bed .plant[role=button]')")
        expect(p.locator("#trip")).to_have_text("Play it again")
        # A finger leaves no focus ring on the garden.
        sprouts.nth(0).click(force=True)
        assert not p.evaluate("document.activeElement.matches('#bed .plant')")
        # Questions open one at a time, the Android app is one tap away, and the sound can be turned off.
        questions = p.locator(".talk details")
        tap(questions.nth(2).locator("summary"))
        expect(p.locator(".talk details[open]")).to_have_count(1)
        assert questions.nth(2).evaluate("n => n.open")
        assert p.locator("a.get").get_attribute("href").endswith("us-here.apk")
        tap(p.locator("#sound"))
        expect(p.locator("#sound")).to_have_attribute("aria-pressed", "false")
        tap(p.locator("#sound"))
        expect(p.locator("#sound")).to_have_attribute("aria-pressed", "true")
        # With the Tab key, forward and back, nothing that has the focus lies under the next part.
        for key in ("Tab", "Shift+Tab") if width in (320, 1440) else ():
            p.evaluate("scrollTo(0, " + ("0" if key == "Tab" else "document.body.scrollHeight") + ")")
            p.locator("main a").nth(0 if key == "Tab" else 1).focus()
            for _ in range(24):
                p.keyboard.press(key)
                seen = """() => {
                    const n = document.activeElement, r = n.getBoundingClientRect(), on = document.elementFromPoint(r.x + r.width / 2, Math.min(innerHeight - 1, Math.max(0, r.y + r.height / 2)));
                    return !n.closest("main") || Boolean(on) && on.closest(".hour") === n.closest(".hour");
                }"""
                p.wait_for_timeout(40)
                try:
                    p.evaluate(seen) or until(p, seen)
                except AssertionError:
                    raise AssertionError((width, key, "is covered", p.evaluate("document.activeElement.outerHTML.slice(0, 90)")))
        # Every part can be read to its end before the next one covers it.
        assert p.evaluate("[...document.querySelectorAll('.hour')].every(n => Math.abs(parseFloat(n.style.getPropertyValue('--stick')) - Math.min(0, innerHeight - n.offsetHeight)) < 2)")
        assert not errors, errors
        context.close()


parts = {"layout": layout, "looks": looks, "days": days, "people": people, "plans": plans, "dress": dress, "lazy": lazy, "welcome": welcome, "allow": allow, "access": access, "offline": offline, "photomap": photomap, "asks": asks, "widget": widget, "notes": notes, "question": question, "past": past, "garden": garden, "back": back, "letters": letters, "linking": linking, "sample": sample, "comfort": comfort, "calm": calm, "landing": landing}
with sync_playwright() as pw:
    expect.set_options(timeout=15000)
    engine = os.getenv("ENGINE", "chrome")
    chosen = os.getenv("PART")
    browser = pw.webkit.launch() if engine == "webkit" else pw.chromium.launch(channel=engine)
    try:
        for name in [chosen] if chosen else parts:
            parts[name](browser)
            print("Passed", name, engine, browser.version, flush=True)
    finally:
        browser.close()
