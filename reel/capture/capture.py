"""Films the real app in its preview, frame by frame, into assets/clips. Needs Python Playwright, Google Chrome and ffmpeg.
Run from the reel folder: python capture/capture.py [shot ...]. Without names, every shot is made."""
import base64
import json
import os
import subprocess
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
import serve

clips = Path(os.environ.get("REEL_CLIPS") or serve.reel / "assets/clips").resolve()
frame = 1000 / 30
# 9 January 2027 in Manila: the hour decides which light the app has.
morning, dusk, night = 1799461800000, 1799489700000, 1799502000000
size = {"width": 390, "height": 760}


class Film:
    def __init__(self, browser, port, name, who="her", at=morning, linking=False, address=""):
        self.name, self.count, self.taps, self.marks = name, 0, [], {}
        self.context = browser.new_context(viewport=size, device_scale_factor=3, is_mobile=True, has_touch=True, service_workers="block")
        self.context.route("https://**/*", lambda route: route.abort())
        if linking:
            self.context.add_init_script("Object.defineProperty(navigator, 'standalone', { get: () => true })")
        self.page = self.context.new_page()
        self.errors = []
        # Playwright's own screenshot waits for fonts and frames each time, which is forty times slower.
        self.eye = self.context.new_cdp_session(self.page)
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.on("requestfailed", lambda request: "127.0.0.1" in request.url and self.errors.append("not loaded: " + request.url))
        self.page.goto(f"http://127.0.0.1:{port}/?who={who}&at={at}" + ("&linking=1" if linking else "") + address)
        self.page.wait_for_load_state("load")
        self.page.evaluate("document.fonts.ready.then(() => 0)")
        # The preview says that it is one. That line is about the sample and not about the app.
        self.page.add_style_tag(content="#demo-note,#day-ends{display:none!important}")
        clips.mkdir(parents=True, exist_ok=True)
        self.pipe = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-crf", "15", "-preset", "medium",
                                      "-g", "15", "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", str(clips / (name + ".mp4"))], stdin=subprocess.PIPE)

    def js(self, words, arg=None):
        return self.page.evaluate(words, arg)

    def skip(self, ms):
        self.js("(ms) => stillTime.run(ms)", ms)

    def enter(self):
        self.js("window.reelSplash = document.querySelector('#splash').cloneNode(true); 0")
        self.skip(500)
        self.js("document.querySelector('#demo').click()")
        self.skip(3600)

    def until(self, what, press=""):
        # On a busy computer something can come later than the film's clock expects, or a press gets lost: then press again.
        for turn in range(60):
            if self.js("(what) => [...document.querySelectorAll(what)].some((one) => one.getClientRects().length)", what):
                return
            if press and turn % 10 == 9:
                self.js("(what) => document.querySelector(what).click()", press)
            self.page.wait_for_timeout(100)
            self.skip(50)
        raise SystemExit(self.name + ": " + what + " never came")

    def look(self):
        return base64.b64decode(self.eye.send("Page.captureScreenshot", {"format": "jpeg", "quality": 95, "optimizeForSpeed": True})["data"])

    def roll(self, count, speed=1):
        if not self.count:
            # After a skip the first pictures can still be of how the screen was before it.
            for _ in range(3):
                self.look()
        for _ in range(count):
            self.js("(ms) => stillTime.step(ms)", frame * speed)
            self.pipe.stdin.write(self.look())
            self.count += 1

    def tap(self, what, after=0, press=True):
        # The dot of the finger is drawn in the film, so only its place and its frame are kept here.
        x, y, w, h = self.js("(what) => stillTime." + ("tap" if press else "spot") + "(what)", what)
        self.taps.append({"at": round(self.count / 30, 3), "x": round(x, 1), "y": round(y, 1), "w": round(w, 1), "h": round(h, 1)})
        self.roll(after)

    def type(self, what, text, count):
        for n in range(1, count + 1):
            self.js("([what, text]) => stillTime.type(what, text)", [what, text[:round(len(text) * n / count)]])
            self.roll(1)

    def mark(self, name, what=None):
        self.marks[name] = {"at": round(self.count / 30, 3)}
        if what:
            self.marks[name]["box"] = [round(value, 1) for value in self.js("(what) => stillTime.spot(what)", what)]

    def end(self):
        self.pipe.stdin.close()
        self.pipe.wait()
        self.context.close()
        told = {"seconds": round(self.count / 30, 3), "taps": self.taps, "marks": self.marks}
        (clips / (self.name + ".json")).write_text(json.dumps(told, indent=1) + "\n", encoding="utf-8")
        print(self.name, told["seconds"], "errors:", self.errors[:3])


def opened(it):
    it.enter()
    it.js("(() => { const cover = window.reelSplash; for (const node of [cover, ...cover.querySelectorAll('*')]) node.style.animation = 'none'; document.body.prepend(cover); })()")
    it.roll(4)
    it.js("document.querySelector('#splash').classList.add('open')")
    it.roll(56)


def photo(it):
    it.enter()
    it.mark("tile", "#daily-mine")
    it.roll(5)
    it.tap("#pick-daily", press=False)
    it.roll(3)
    it.js("stillTime.photo(reelCast.photos.her)")
    it.roll(58, 1.55)
    it.roll(16)


def note(it):
    it.enter()
    it.roll(3)
    it.tap("#open-note", 12, True)
    it.mark("field", "#letter-text")
    it.type("#letter-text", it.js("reelCast.note"), 16)
    it.roll(5)
    it.tap("#send-letter")
    it.roll(34, 1.1)


def song(it):
    it.enter()
    it.roll(3)
    it.tap("#open-song", 13)
    it.mark("disc", "#player-disc")
    # The record starts by itself when the tray opens.
    it.roll(48)


def plan(it):
    it.enter()
    it.until("nav [data-view=gallery]")
    it.js("document.querySelector('nav [data-view=gallery]').click()")
    it.skip(900)
    it.until("#show-ahead", "nav [data-view=gallery]")
    it.js("document.querySelector('#show-ahead').click()")
    it.skip(900)
    it.until("#new-plan", "#show-ahead")
    it.roll(3)
    it.tap("#new-plan", 12)
    it.mark("what", '#plan-form [name="title"]')
    it.type('#plan-form [name="title"]', it.js("reelCast.date"), 13)
    it.js("stillTime.type('#plan-form [name=day]', new Date(Date.parse(reelCast.today) + reelCast.dateIn * 864e5).toISOString().slice(0, 10))")
    it.roll(3)
    it.js("stillTime.type('#plan-form [name=starts]', '19:00')")
    it.roll(5)
    it.tap("#save-plan")
    it.roll(34, 1.2)


def mood(it):
    it.enter()
    it.mark("tile", "#daily-mine")
    it.roll(14)
    it.tap("#mood-daily", 30)
    it.mark("sleepy", "#mood-list button:nth-child(4)")
    it.roll(8)
    it.tap("#mood-list button:nth-child(4)")
    it.roll(34)
    it.mark("sent")
    it.tap("#mood-sheet .close", 20)
    it.mark("in", "#daily-mine")
    it.roll(40)


def join(it):
    it.skip(1200)
    it.roll(26)
    it.mark("code", "#join-code")
    it.type('#join [name="email"]', "you@example.com", 9)
    it.type('#join [name="password"]', "just us two", 6)
    it.roll(4)
    it.tap("#join-now")
    it.roll(70)


def widgets(it):
    # Chrome doesn't paint what a solid tray hides, and in a picture its round corners would come out black.
    it.page.add_style_tag(content="#widget-sheet{opacity:.999!important}")
    it.enter()
    it.js("document.querySelector('nav [data-view=style]').click()")
    it.skip(1200)
    it.js("document.querySelector('#open-widgets').scrollIntoView({ block: 'center' })")
    it.skip(600)
    it.roll(8)
    it.tap("#open-widgets", 26)
    it.skip(300)
    it.mark("view", "#widget-view")
    it.roll(8)
    it.tap("#widget-sets button:nth-child(2)")
    it.roll(18)
    # On down to where it is put on the phone, iPhone or Android.
    far = it.js("(() => { const body = document.querySelector('#widget-phone').closest('.tray-body'), box = [body, body.parentElement].find((one) => one.scrollHeight > one.clientHeight + 4 && getComputedStyle(one).overflowY !== 'visible') ?? body; window.reelBox = box; return document.querySelector('#widget-phone').getBoundingClientRect().top - 250; })()")
    for n in range(1, 17):
        it.js("(to) => { window.reelBox.scrollTop = to; }", far * (1 - (1 - n / 16) ** 3))
        it.roll(1)
    it.mark("phone", "#widget-phone")
    it.roll(26)


shots = {"open": (opened, {}), "photo": (photo, {}), "note": (note, {}), "song": (song, {}), "plan": (plan, {}), "mood": (mood, {"who": "him", "at": night}),
         "join": (join, {"linking": True, "at": dusk, "address": "#join=K7QM2XPA"}), "widgets": (widgets, {"who": "him", "at": dusk})}

if __name__ == "__main__":
    os.chdir(serve.reel)
    phone = serve.Server(("127.0.0.1", 0), serve.Phone)
    threading.Thread(target=phone.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        for name in sys.argv[1:] or shots:
            run, how = shots[name]
            it = Film(browser, phone.server_port, name, **how)
            try:
                run(it)
            finally:
                it.end()
            if it.errors:
                sys.exit(name + ": the page had an error, so this film can't be used: " + it.errors[0])
        browser.close()
