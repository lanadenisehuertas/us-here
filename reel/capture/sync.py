"""Copies the app's own drawing files, font and icon into assets/, so the film draws with the real thing.
python capture/sync.py copies, python capture/sync.py --check only says whether a copy is out of date."""
import sys
from pathlib import Path

reel = Path(__file__).resolve().parent.parent
site = reel.parent / "site"
files = {"assets/app/" + name: name for name in ("art.js", "wardrobe.js", "avatar.js", "mood.js", "worlds.js")}
files |= {"assets/fonts/gabarito.woff2": "vendor/gabarito.woff2", "assets/fonts/OFL-gabarito.txt": "vendor/OFL-gabarito.txt", "assets/icon.png": "icon-512.png",
          "assets/sounds/boop.mp3": "sounds/boop.mp3", "assets/sounds/ping.mp3": "sounds/ping.mp3"}


def copy(name):
    """The file as it is. Only a chance pick, which the film never asks for, becomes a fixed one, because every frame has to come out the same."""
    data = (site / name).read_bytes()
    return data.replace(b"Math.random()", b".5") if name.endswith(".js") else data


old = []
for to, name in files.items():
    if (reel / to).is_file() and (reel / to).read_bytes() == copy(name):
        continue
    old.append(to)
    if "--check" not in sys.argv:
        (reel / to).parent.mkdir(parents=True, exist_ok=True)
        (reel / to).write_bytes(copy(name))
print(("Out of date: " if "--check" in sys.argv else "Copied: ") + ", ".join(old) if old else "Everything is up to date.")
sys.exit(1 if old and "--check" in sys.argv else 0)
