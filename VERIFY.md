# Verification

## Automated

- Chrome 159 and WebKit 26.6 on Windows passed the Playwright preview smoke test. These were isolated browser contexts using sample data and intercepted requests. They do not validate a production Supabase session.
- The suite covers the five views at 320px, the main flow at 390px, music link cleanup, adding a daily photo, saving a pair with a song, retaking and checking the old photo path, keeping and reopening a promise, adding two gallery JPEGs, the pinned-date list, widget privacy, local preferences, preview exit and re-entry, and reduced motion.
- Run from the repository root with Node 22+ and Python Playwright. The default test uses installed Google Chrome. Set ENGINE to webkit after installing Playwright WebKit to exercise that engine.

```sh
node --test tests/music.test.js
python -m pip install playwright
python -m playwright install webkit
python tests/smoke.py
```

## Required before gifting

No live database, hosted URL, physical device or native widget was tested in this checkout. Record device and OS versions on signoff.

1. On a disposable project run all scripts in README order. On a second copy seed a gallery, files, pin, promises, daily photos and music before applying save-day.sql. Compare legacy downloads and pins after upgrade.
2. Use two invited accounts in separate browsers. Post one JPEG each and add a promise. Create an unlisted user, then run tests/access.sql on the disposable project. Also test signed-out reads, including private object downloads. Check sign-out and switching accounts clear all visible content.
3. Add an “I promised” entry, check the other phone sees “Your partner promised”, edit from the other phone, keep and reopen it. Check multiple pages of kept entries.
4. Save concurrently on both devices and verify one album. Retake, change songs, reload both devices and compare saved bytes and music. Check retry after disconnect and a capture across Manila midnight. Check reconnect and background resume.
5. Install on iPhone Safari and Nothing Phone Chrome. Check camera cancel, denial, picker fallback, share-to-draft, clipboard denial, map tiles and overlapping pins, manual pin placement, location denial and original HEIC downloads. Test a GPS-tagged image in both upload modes and inspect downloaded metadata. Exercise large text, reduced motion, VoiceOver and TalkBack.
6. Native widgets, notifications, EXIF suggestions, resumable large uploads and automated backup or cleanup are outside this web build. The in-app widget preview only updates while the app is running.
