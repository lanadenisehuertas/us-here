"""Lets the real app draw its widgets and one-tap buttons with the film's made-up day, and saves them in assets/stills.
Run from the reel folder: python capture/stills.py"""
import base64
import threading
from playwright.sync_api import sync_playwright
import serve
from capture import Film, dusk, morning, night

out = serve.reel / "assets/stills"
paint = """async () => {
  await document.fonts.load("850 40px Gabarito"); await document.fonts.load("650 40px Gabarito");
  const picture = async (blob) => { const image = new Image(); image.src = URL.createObjectURL(blob); await image.decode(); return image; };
  const cast = reelCast, day = (n) => new Date(Date.parse(cast.today) + n * 864e5).toISOString().slice(0, 10);
  const flowers = await picture(samplePhoto(cast.photos.her)), coffee = await picture(samplePhoto(cast.photos.him)), sleepy = await picture(await moodFile({ ...cast.him, look: { ...starterLook, ...cast.him.look } }, moods.find((mood) => mood.id === "sleepy")));
  const month = { days: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [day(n - 9), n % 4 === 0 ? 1 : 3])) };
  const shared = { today: cast.today, date: "Sat, Jan 9", next: { title: cast.date, day: day(cast.dateIn) }, kept: 13, since: day(-cast.together), promise: cast.promise, their_name: "" };
  const his = { ...shared, mine: true, theirs: true, photos: { mine: coffee, theirs: flowers }, my_color: cast.him.color, their_color: cast.her.color, note: cast.note, song: { title: cast.song.title, mine: false } };
  const hers = { ...shared, mine: true, theirs: true, photos: { mine: flowers, theirs: coffee }, my_color: cast.her.color, their_color: cast.him.color, note: cast.reply, song: { title: cast.song.title, mine: true } };
  const look = (name) => ({ ...widgetStart, ...widgetSets.find(([one]) => one === name)[1] }), made = {};
  const draw = (name, data, w = 338, h = 158, button) => { const canvas = document.createElement("canvas"); drawWidget(canvas, w, h, data, button); made[name] = canvas.toDataURL("image/png"); };
  for (const [file, name] of [["daily", "Daily"], ["letter", "Love letter"], ["mixtape", "Mixtape"], ["next", "Next up"]]) draw("his-" + file, { ...his, look: look(name) });
  draw("her-dots", { ...hers, look: { ...look("Daily"), style: "dots" } });
  draw("end-his", { ...his, photos: { mine: sleepy, theirs: flowers }, look: look("Daily") });
  draw("end-her", { ...hers, photos: { mine: flowers, theirs: sleepy }, look: look("Daily") });
  for (const kind of Object.keys(widgetButtons)) { draw("his-" + kind, { ...his, look: widgetStart }, 62, 62, kind); draw("her-" + kind, { ...hers, look: { ...widgetStart, style: "dots" } }, 62, 62, kind); }
  return made;
}"""


class Still(Film):
    def __init__(self, *given, **more):
        super().__init__(*given, **more)
        self.pipe.stdin.close()
        self.pipe.wait()


if __name__ == "__main__":
    out.mkdir(parents=True, exist_ok=True)
    phone = serve.Server(("127.0.0.1", 0), serve.Phone)
    threading.Thread(target=phone.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        for who, at in (("her", morning), ("him", dusk)):
            it = Still(browser, phone.server_port, "still", who=who, at=at)
            it.enter()
            (out / f"today-{who}.png").write_bytes(base64.b64decode(it.eye.send("Page.captureScreenshot", {"format": "png"})["data"]))
            if who == "her":
                for name, data in it.js(paint).items():
                    (out / (name + ".png")).write_bytes(base64.b64decode(data.split(",")[1]))
            print(who, it.errors)
            it.context.close()
        browser.close()
    (serve.reel / "assets/clips/still.mp4").unlink(missing_ok=True)
