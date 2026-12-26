# The film about the app

A 41-second vertical film, 1080 x 1920, made with [HyperFrames](https://hyperframes.heygen.com). It stands apart from the app: nothing in `site/` loads anything from here.

- `index.html` puts the scenes in order. `compositions/` has one file per scene and `captions.html` with every word.
- `assets/cast.js` holds the two people, their colors, the note, the date and the song. All of it is made up. Change it, run the captures again, and the whole film follows. A version with real people in it belongs in a copy outside this repository: set `REEL_SITE` to the `site` folder there, so the captures still find the app.
- `assets/film.js` moves people, hills and the camera. `assets/night.js` is the sofa at the beginning and the end.
- `assets/app/` holds copies of the app's own drawing code. `python capture/sync.py` copies them again, and `--check` says when they are out of date.
- `capture/capture.py` films the real app in its preview, one frame at a time, with a clock that stands still in between. `capture/stills.py` lets the app draw its widgets. Both work on this computer only and never sign in anywhere.
- `audio/score.py` makes the tune and the sounds. Two of the sounds are the app's own, listed in `site/sounds/README.md`. To use other music, put a file in `assets/sounds` and name it in `index.html`.

Look at it with `npm run dev`, check it with `npm run check`, and render it with `npm run render -- --quality delivery -o renders/us-here.mp4`. The captures need Python with Playwright and NumPy, Google Chrome and ffmpeg.

`SPEC.md` has the plan in numbers and `REVIEW.md` what was looked at.
