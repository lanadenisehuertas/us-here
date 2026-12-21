"""Run from the repo root with Python Playwright. All requests are intercepted."""
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import os

root = Path("site").resolve()
def serve(route):
    url = route.request.url
    if not url.startswith("https://pair.test/"):
        return route.abort()
    file = (root / (url.split("/", 3)[3] or "index.html")).resolve()
    if root not in file.parents or not file.is_file():
        return route.abort()
    route.fulfill(path=file)

def run(browser):
    expect.set_options(timeout=15000)
    errors = []
    def open_page(width):
        ctx = browser.new_context(viewport={"width":width,"height":850},service_workers="block")
        ctx.route("https://**/*",serve)
        page = ctx.new_page()
        page.on("pageerror",lambda error: (print(error),errors.append(error)))
        page.set_default_timeout(20000)
        page.goto("https://pair.test/")
        expect(page.locator("#demo-note")).to_be_visible()
        page.evaluate("document.fonts.ready.then(()=>document.querySelector('#today-view img').decode())")
        expect(page.locator("#pair-count")).to_have_text("1 of 2")
        return page
    p = open_page(390)
    other = open_page(320)
    def snap(key):
        if os.getenv("CAPTURE"):
            p.screenshot(path="../work/"+key+".png",full_page=True)
    def nav(key):
        p.click('[data-view="'+key+'"]')
    snap("today")
    if os.getenv("CAPTURE"):
        p.set_viewport_size({"width":1120,"height":950})
        snap("desktop")
        p.set_viewport_size({"width":390,"height":850})
    for key in ["today","promises","gallery","map","style"]:
        other.click('[data-view="'+key+'"]')
        other.evaluate("Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished.catch(()=>{})))")
        assert other.evaluate("document.documentElement.scrollWidth<=innerWidth"),key
    other.close()
    p.bring_to_front()
    p.click("#compose")
    p.fill("#music-link","Listen https://open.spotify.com/track/abc?si=tracking")
    p.fill("#music-label","Our song")
    p.click("#send-music")
    expect(p.locator(".music-link").first).to_have_attribute("href","https://open.spotify.com/track/abc")
    p.set_input_files("#daily-file",root/"icon-192.png")
    p.wait_for_function("!document.querySelector('#take-daily').disabled")
    print(p.inner_text("#daily-message"))
    expect(p.locator("#pair-count")).to_have_text("2 of 2")
    p.select_option("#archive-song",index=1)
    p.click("#save-day")
    expect(p.locator("#memory-song")).to_contain_text("Our song")
    expect(p.locator("#memory-photos .photo")).to_have_count(2)
    original=p.locator("#memory-photos img").first.get_attribute("data-path")
    p.click("#memory-dialog .close")
    p.set_input_files("#daily-file",root/"icon-512.png")
    p.wait_for_function("!document.querySelector('#take-daily').disabled")
    p.click("#save-day")
    expect(p.locator("#memory-photos img").first).to_have_attribute("data-path",original)
    p.click("#memory-dialog .close")
    nav("promises")
    p.click("#new-promise")
    p.fill("#promise-body","Dinner")
    p.select_option("#promise-who","self")
    p.click("#save-promise")
    item=p.locator(".promise-card").filter(has_text="Dinner")
    expect(item).to_contain_text("You promised")
    item.get_by_text("Mark kept").click()
    expect(item).to_have_count(0)
    p.click("#kept-promises")
    item.get_by_text("Reopen").click()
    expect(item).to_have_count(0)
    p.click("#open-promises")
    expect(item).to_have_count(1)
    nav("gallery")
    expect(p.locator(".album")).to_have_count(3)
    p.click("#new-memory")
    p.fill('[name="title"]',"New Year's Eve")
    p.set_input_files("#files",[root/"icon-192.png",root/"icon-512.png"])
    p.select_option("#quality","clean")
    p.click("#save-memory")
    expect(p.locator("#memory-photos .photo")).to_have_count(2)
    p.click("#memory-dialog .close")
    snap("gallery")
    nav("map")
    p.click("#places button")
    expect(p.locator("#memory-title")).to_have_text("Sunset picnic")
    p.click("#memory-dialog .close")
    nav("style")
    p.select_option("#theme","nothing")
    p.uncheck("#hide-photos")
    expect(p.locator(".slots img")).to_have_count(2)
    snap("dark")
    p.check("#hide-photos")
    expect(p.locator(".slots img")).to_have_count(0)
    p.select_option("#accent","blue")
    p.reload()
    expect(p.locator("#demo-note")).to_be_visible()
    expect(p.locator("#theme")).to_have_value("nothing")
    expect(p.locator("#accent")).to_have_value("blue")
    expect(p.locator("#pair-count")).to_have_text("1 of 2")
    nav("style")
    p.click("#logout")
    expect(p.locator("#demo")).to_be_visible()
    p.emulate_media(reduced_motion="reduce")
    p.click("#demo")
    expect(p.locator("#pair-count")).to_have_text("1 of 2")
    nav("gallery")
    expect(p.locator(".album")).to_have_count(2)
    assert p.evaluate("document.getAnimations().length===0")
    assert not errors, errors
    print("Passed",browser.version)

with sync_playwright() as pw:
    engine=os.getenv("ENGINE","chrome")
    browser=pw.webkit.launch() if engine=="webkit" else pw.chromium.launch(channel=engine)
    try:
        run(browser)
    finally:
        browser.close()
