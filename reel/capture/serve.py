"""Serves the app from ../site for the capture, on this computer only. Nothing in site/ is changed: the film's clock and
made-up people are added on the way out. Run it from the reel folder: python capture/serve.py [port]"""
import http.server
import os
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
reel = here.parent
# REEL_SITE films another copy of the app, for example a branch that changes a screen the film shows.
site = Path(os.environ.get("REEL_SITE") or reel.parent / "site").resolve()
types = {".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".png": "image/png", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".webmanifest": "application/json", ".svg": "image/svg+xml"}
config = 'window.US_HERE = { supabaseUrl: "https://pair-test.supabase.co", supabaseKey: "sb_publishable_test", pushKey: "", storageGb: 1, moreStorageGb: 0, pairTimeZone: "Asia/Manila" };'


def read(path):
    return path.read_text(encoding="utf-8")


class Server(http.server.ThreadingHTTPServer):
    # The page asks for some forty files at once. The usual queue of five drops a few of them on a busy computer.
    request_queue_size = 128


class Phone(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split("?")[0].lstrip("/") or "index.html"
        linking = "linking=1" in (self.headers.get("Referer") or "") + self.path
        body = None
        if path == "index.html":
            body = read(site / path).replace("<head>", '<head><script src="./reel-cast.js"></script><script src="./reel-clock.js"></script>', 1)
        elif path == "reel-cast.js":
            body = read(reel / "assets/cast.js")
        elif path == "reel-clock.js":
            body = read(here / "clock.js")
        elif path == "preview.js":
            body = read(site / path) + "\n" + read(here / "seed.js")
        elif linking and path == "config.js":
            body = config
        elif linking and path == "vendor/supabase.js":
            # He is the one who joins here, so the new person gets his color and the one waiting gets hers.
            body = read(site / "preview.js").replace("starterColors[0]", "reelCast.her.color") + "\n" + read(site.parent / "tests/standin.js").replace('"#f78b64"', "reelCast.him.color")
        elif path == "share-worker.js":
            return self.send_error(404)
        file = (site / path).resolve()
        if body is None and (site not in file.parents or not file.is_file()):
            return self.send_error(404)
        data = body.encode("utf-8") if body is not None else file.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", types.get(Path(path).suffix, "application/octet-stream"))
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, *_):
        pass


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    Server(("127.0.0.1", port), Phone).serve_forever()
