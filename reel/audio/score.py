"""An original little tune and the film's sounds, made from numbers. Two sounds are the app's own recordings (assets/sounds, CC0).
Run from the reel folder: python audio/score.py. It writes assets/sounds/music.mp3 and assets/sounds/effects.mp3.
100 beats a minute, so a beat is .6 seconds and the film is 17 bars long."""
import subprocess
import wave
from pathlib import Path
import numpy as np

rate, beat, long = 44100, .6, 40.8
out = Path(__file__).resolve().parent.parent / "assets/sounds"
size = int(rate * long)
rng = np.random.default_rng(12)
note = lambda midi: 440 * 2 ** ((midi - 69) / 12)


def low(sound, cut, times=1):
    """Everything above cut gets softer, without touching when things happen."""
    count = 2 ** int(np.ceil(np.log2(len(sound))))
    shape = np.fft.rfftfreq(count, 1 / rate)
    return np.fft.irfft(np.fft.rfft(sound, count) / (1 + (shape / cut) ** 2) ** times, count)[:len(sound)]


def band(sound, start, end):
    count = 2 ** int(np.ceil(np.log2(len(sound))))
    shape = np.fft.rfftfreq(count, 1 / rate)
    return np.fft.irfft(np.fft.rfft(sound, count) * np.exp(-((np.log(np.maximum(shape, 1)) - np.log((start * end) ** .5)) / np.log(end / start)) ** 2 * 2.4), count)[:len(sound)]


def fade(sound, start=.003, end=.03):
    a, b = int(rate * start), int(rate * end)
    sound[:a] *= np.linspace(0, 1, a)
    sound[-b:] *= np.linspace(1, 0, b)
    return sound


def pluck(midi, seconds=1.3, bright=.5):
    """A plucked string: noise that goes round and loses its edge, as in a small nylon guitar."""
    period = rate / note(midi)
    n, count = int(period), int(rate * seconds)
    ring = low(rng.uniform(-1, 1, n * 8), 1200 + 3800 * bright)[:n]
    ring -= ring.mean()
    made = np.empty(count)
    for start in range(0, count, n):
        part = min(n, count - start)
        made[start:start + part] = ring[:part]
        ring = (.5 * ring + .5 * np.roll(ring, 1)) * .994
    # The ring is a whole number of samples long. Stretching the result puts it in tune.
    made = np.interp(np.arange(count) * n / period * (1 + .5 / n), np.arange(count), made, right=0)
    return fade(made / (np.abs(made).max() + 1e-9), .002, .12)


def felt(midi, seconds=2.4, force=.6):
    """A soft piano with felt on the strings."""
    t, f = np.arange(int(rate * seconds)) / rate, note(midi)
    made = sum(a * np.sin(2 * np.pi * f * k * (1 + .0004 * k * k) * t + k) * np.exp(-t * (1.5 + k * 1.1) * (f / 330) ** .4) for k, a in ((1, 1), (2, .42 * force), (3, .2 * force), (4, .08 * force), (5, .04 * force)))
    thud = low(rng.normal(0, 1, len(t)), 500) * np.exp(-t * 60) * .5
    return fade(made + thud * .12, .006, .2)


def bass(midi, seconds=.55):
    t, f = np.arange(int(rate * seconds)) / rate, note(midi)
    return fade((np.sin(2 * np.pi * f * t) + .45 * np.sin(4 * np.pi * f * t) + .16 * np.sin(6 * np.pi * f * t)) * np.exp(-t * 3.2), .008, .08)


def snap():
    t = np.arange(int(rate * .16)) / rate
    return fade(band(rng.normal(0, 1, len(t)), 1300, 3600) * (np.exp(-t * 55) + .6 * np.exp(-np.abs(t - .012) * 260)), .001, .03)


def brush():
    t = np.arange(int(rate * .13)) / rate
    return fade(band(rng.normal(0, 1, len(t)), 4500, 10000) * np.exp(-t * 34), .008, .03)


def kick():
    t = np.arange(int(rate * .24)) / rate
    return fade(np.sin(2 * np.pi * (52 * t + 5.5 * (1 - np.exp(-t * 34)))) * np.exp(-t * 15), .002, .04)


def pop(height=1.0, soft=1.0):
    """A bubble: a round tone that slides up and is gone."""
    t = np.arange(int(rate * .12)) / rate
    f = 260 * height * (1 + 1.5 * t / .12)
    return fade(np.sin(2 * np.pi * np.cumsum(f) / rate) * np.exp(-t * 34 * soft), .003, .03)


def whoosh(seconds=.45, start=500, end=2600, peak=.6):
    t = np.arange(int(rate * seconds)) / rate / seconds
    air = rng.normal(0, 1, len(t))
    parts = [band(air, f, f * 2.2) * np.exp(-((t - k) / .3) ** 2) for k, f in zip((0, .33, .66, 1), np.geomspace(start, end, 4))]
    return fade(sum(parts) * np.where(t < peak, (t / peak) ** 2, ((1 - t) / (1 - peak)) ** 1.5), .01, .05)


def thump():
    t = np.arange(int(rate * .38)) / rate
    return fade(np.sin(2 * np.pi * (74 * t + 6 * (1 - np.exp(-t * 26)))) * np.exp(-t * 11) + .25 * pad(pop(.8), len(t)), .002, .06)


def pad(sound, count):
    return np.pad(sound, (0, max(0, count - len(sound))))[:count]


class Track:
    def __init__(self):
        self.data = np.zeros((size, 2))

    def add(self, at, sound, level=1., side=0.):
        start = int(round(at * rate))
        end = min(size, start + len(sound))
        if start < size:
            self.data[start:end, 0] += sound[:end - start] * level * min(1, 1 - side)
            self.data[start:end, 1] += sound[:end - start] * level * min(1, 1 + side)

    def room(self, amount):
        """The same small room for everything: early walls, no metallic tail."""
        wet, near, far = np.zeros_like(self.data), low(self.data.mean(1), 2600), low(self.data.mean(1), 2000)
        for n, (gap, much) in enumerate(((.017, .5), (.029, .42), (.043, .34), (.061, .26), (.083, .2), (.113, .14), (.151, .1), (.197, .07))):
            step = int(gap * rate)
            wet[step:, n % 2] += near[:-step] * much
            wet[step:, 1 - n % 2] += far[:-step] * much * .55
        self.data += wet * amount

    def save(self, name, loud):
        peak = np.abs(self.data).max()
        data = np.tanh(self.data / peak * 1.15) / np.tanh(1.15) * loud
        data[-int(rate * .02):] *= np.linspace(1, 0, int(rate * .02))[:, None]
        with wave.open(str(out / name), "wb") as file:
            file.setnchannels(2); file.setsampwidth(2); file.setframerate(rate)
            file.writeframes((data * 32767).astype("<i2").tobytes())
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(out / name), "-c:a", "libmp3lame", "-b:a", "256k", str(out / name).replace(".wav", ".mp3")], check=True)
        (out / name).unlink()


def recording(name):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(out / name), "-f", "f32le", "-ac", "1", "-ar", str(rate), "-"], capture_output=True, check=True).stdout
    sound = np.frombuffer(raw, "<f4").astype(float)
    return sound / np.abs(sound).max()


def at_pitch(sound, by):
    return np.interp(np.arange(0, len(sound), 2 ** (by / 12)), np.arange(len(sound)), sound)


# ---- The tune. D, B minor, G, A, two beats to a bar of its own when it hurries.
chords = {"D": (50, 62, 66, 69), "Bm": (47, 62, 66, 71), "G": (43, 62, 67, 71), "A": (45, 61, 64, 69), "Em": (40, 59, 64, 67), "Gm": (43, 62, 67, 70)}
music = Track()


def sleepy(start, beats, tune, bed="D G"):
    """Only the piano, half asleep."""
    for n, name in enumerate(bed.split()):
        root, *rest = chords[name]
        music.add(start + n * 4 * beat, felt(root, 2.6, .3), .3)
        for k, one in enumerate(rest):
            music.add(start + n * 4 * beat + .02 + k * .035, felt(one, 2.4, .25), .15, -.2 + .2 * k)
    for when, midi in tune:
        if when < beats:
            music.add(start + when * beat, felt(midi, 1.7, .5), .34, .12)


def groove(start, bars, tune, full=1.):
    """Strummed little guitar, walking bass, snaps on two and four."""
    for n, name in enumerate(bars):
        root, *rest = chords[name]
        bar = start + n * 4 * beat
        for when, much in ((0, 1), (1, .55), (1.5, .8), (2.5, .85), (3, .6), (3.5, .7)):
            for k, one in enumerate(rest if when != 1.5 else rest[::-1]):
                music.add(bar + when * beat + k * .014, pluck(one, .8, .35), .13 * much * full, -.3 + .16 * k)
        for when, up in ((0, 0), (1.5, 7), (2, 12 if n % 2 else 0), (3.5, 7)):
            music.add(bar + when * beat, bass(root + (up if root < 48 else up - 12 if up > 7 else up)), .3 * full)
        for when in (0, 2, 2.5):
            music.add(bar + when * beat, kick(), .3 * full)
        for when in (1, 3):
            music.add(bar + when * beat, snap(), .17 * full, .1)
        for when in np.arange(0, 4, .5):
            music.add(bar + when * beat + (.02 if when % 1 else 0), brush(), (.035 if when % 1 else .05) * full, .28)
    for when, midi in tune:
        music.add(start + when * beat, pluck(midi, .9, .8), .27, .16)
        music.add(start + when * beat, felt(midi, .9, .4), .12, .16)


opening = [(0, 78), (1, 81), (1.5, 78), (2.5, 76), (4, 74)]
sleepy(0, 5, opening, "D")
# The apps arrive, faster and faster, up the scale.
music.add(3, felt(43, 1.8, .4), .28)
for n, when in enumerate(np.cumsum([0] + list(np.linspace(.34, .11, 15)))):
    if 3 + when < 5.95:
        music.add(3 + when, pluck([62, 66, 67, 69, 71, 74, 76, 78, 79, 81, 83, 85, 86, 88, 90, 91][n], .4, .6), .17 + n * .006, (-1) ** n * .25)
for n in range(5):
    music.add(3 + n * beat, bass([43, 43, 45, 45, 46][n]), .22)
# "the most reasonable thing possible": a tiptoe, then nothing at all.
for when, midi in ((0, 62), (.5, 66), (1, 69), (2, 68), (2.5, 69)):
    music.add(6 + when * beat * .9, pluck(midi, .3, .5), .25)
# After the plop: one very dry comment, then she has to explain.
for when, midi in ((8.4, 57), (8.62, 56), (9.0, 74), (9.15, 75), (9.3, 74), (9.45, 75), (9.6, 74), (9.75, 75), (9.9, 74)):
    music.add(when, pluck(midi, .28, .55), .23)
# Everything goes into one icon, and the tune opens up.
for n in range(12):
    music.add(10.2 + n * .1, pluck(62 + [0, 4, 7, 12, 16, 19, 14, 12, 16, 19, 24, 26][n], .5, .6), .15 + n * .008, (-1) ** n * .3)
for k, one in enumerate((45, 57, 61, 64, 67)):
    music.add(11.4 + k * .03, felt(one, 1.4, .6), .2)
music.add(12, snap(), .2); music.add(12.3, snap(), .16)
groove(12.6, ["D", "Bm", "G"], [(1, 78), (1.5, 81), (2, 83), (3, 81), (4, 78), (4.5, 76), (5, 74), (6, 78), (7, 76), (8, 79), (8.5, 83), (9, 86), (10, 83), (10.5, 81), (11, 79), (11.5, 78)])
music.add(19.8, felt(45, 1.2, .5), .25)
for k, one in enumerate((61, 64, 69, 73)):
    music.add(19.8 + k * .05, felt(one, 1., .5), .15)
# The favorite part: the piano takes over, and it is allowed to be sweet.
for n, name in enumerate(["G", "D", "Em"]):
    bar = 20.4 + n * 2.4
    if bar < 26.3:
        root, *rest = chords[name]
        music.add(bar, felt(root, 3.2, .4), .32); music.add(bar, bass(root, 1.6), .16)
        for step in range(8):
            if bar + step * beat / 2 < 26.35:
                music.add(bar + step * beat / 2, felt((rest + [rest[0] + 12])[[0, 1, 2, 3, 2, 1, 2, 1][step]], 1.6, .35), .15, -.2 + .1 * (step % 4))
        for when in (1, 3):
            if bar + when * beat < 26.35:
                music.add(bar + when * beat, snap(), .07, .1); music.add(bar + when * beat, brush(), .05, .25)
for when, midi in ((0, 74), (1, 79), (2, 78), (2.5, 76), (3, 74), (4, 78), (5, 81), (6, 86), (7, 85), (7.5, 83), (8, 79), (9, 78)):
    music.add(20.4 + when * beat, felt(midi, 2.2, .75), .33, .1)
# The sleepy little guy gets a lullaby, plucked and small.
for n, name in enumerate(["G", "A"]):
    root, *rest = chords[name]
    for when in range(4):
        music.add(26.4 + (n * 4 + when) * beat, pluck(rest[when % 3], .9, .25), .17, -.2); 
    music.add(26.4 + n * 2.4, bass(root, 1.3), .2)
for when, midi in ((0, 83), (.5, 81), (1, 79), (2, 78), (2.5, 79), (3, 81), (4, 85), (4.5, 83), (5, 81), (6, 78), (7, 76)):
    music.add(26.4 + when * beat, felt(midi + 0, 1.5, .8), .25, .15)
groove(31.2, ["D", "A"], [(0, 78), (.5, 81), (1, 86), (2, 81), (2.5, 78), (3.5, 76), (4, 76), (4.5, 81), (5, 85), (6, 81), (6.5, 78), (7, 76)], .8)
# Home again. The last note leads back to the first.
sleepy(36, 8, [(0, 78), (1, 81), (1.5, 78), (2.5, 76), (4.35, 74), (5, 78), (5.75, 81), (6.75, 86)], "G D")
music.room(.5)
music.save("music.wav", .72)

# ---- Sounds, each with something on screen that makes it.
effects = Track()
boop, ping = recording("boop.mp3"), recording("ping.mp3")
effects.add(2.52, whoosh(.5, 300, 1500), .12)
for n in range(16):
    effects.add(3 + .12 + 1.15 * (1 - (1 - n / 16) ** 1.7) + .03, pop(.9 + n * .055), .2, -.3 + .2 * (n % 4))
for n in range(26):
    effects.add(3 + 1.77 + 1.7 * (n / 26) ** .8, pop(.55 + rng.random() * .5, 1.3), .1 + .1 * rng.random(), rng.uniform(-.5, .5))
effects.add(7.82, thump(), .95); effects.add(7.84, at_pitch(boop, -5), .5)
effects.add(8.96, whoosh(.2, 700, 2000), .1)
effects.add(10.2, whoosh(1.25, 260, 3200, .85), .24)
for n in range(18):
    effects.add(10.62 + n * .042, pop(.8 + n * .09, 1.4), .13, rng.uniform(-.3, .3))
effects.add(11.36, thump(), .5); effects.add(11.38, pop(1.1), .3)
effects.add(11.6, whoosh(.45, 350, 2200, .5), .17)
tap = at_pitch(boop, 0)
for when in (13.33, 16.63, 19.54, 26.867, 28.11, 29.24, 32.4, 33.43, 34.48, 35.61):
    effects.add(when, tap, .34)
effects.add(13.45, whoosh(.35, 600, 1500), .1)
effects.add(14.72, pop(.8), .3); effects.add(14.95, at_pitch(ping, 0), .22)
effects.add(16.85, whoosh(.5, 900, 3400, .4), .15)
effects.add(19.98, at_pitch(ping, 2), .2)
effects.add(20.76, whoosh(.42, 2000, 400, .4), .15); effects.add(21.19, pop(.8), .24)
effects.add(21.26, pop(1.0), .3)
for n in range(5):
    effects.add(21.46 + n * .06, pop(1.2 + n * .13, 1.4), .14, -.3 + n * .15)
for n, when in enumerate((22.5, 23.4, 24.0, 24.6)):
    effects.add(when + .01, pop(1.0 + n * .12), .28)
effects.add(24.64, whoosh(.3, 500, 1500), .1); effects.add(24.88, pop(.7), .22)
effects.add(29.62, at_pitch(ping, -3), .24); effects.add(30.08, at_pitch(boop, -7), .3)
for when in (31.35, 32.72, 34.22):
    effects.add(when, pop(.95), .2)
effects.add(36.4, whoosh(.3, 500, 1200), .07); effects.add(36.62, pop(.75), .16); effects.add(36.68, pop(.9), .16)
effects.add(38.64, at_pitch(ping, 0), .22)
effects.room(.22)
effects.save("effects.wav", .7)
print("music.mp3 and effects.mp3 written,", long, "seconds each")
