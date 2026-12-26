# Verification

## Automated

- Chrome 159 and WebKit 26.6 on Windows passed the Playwright preview smoke test. These were isolated browser contexts using sample data and intercepted requests. They do not validate a production Supabase session.
- The suite covers the five views at 320px, the main flow at 390px, music link cleanup, adding a daily photo, saving a pair with a song, adding more photos to the same day and putting another one on top, keeping and reopening a promise, adding two gallery JPEGs, the photo map and its story, placing photos, asks and their answers, filling a plan from a link, searching for a place, a date that comes early, a date added ahead of time, the widget editor and its privacy and local preferences, the question of the day, and linking up with a code against a stand-in for the sign-in library.
- PART runs one part of the smoke test: layout, looks, days, people, plans, dress, lazy, welcome, allow, access, offline, photomap, asks, widget, notes, question, past, garden, back, letters, linking, sample, comfort, calm or landing. Letters needs Chrome. Comfort covers the app's size on a phone and on a computer, the still background, the empty color, matches, the location question and the download screen. Calm walks through what is waiting on Today one by one, the send tray, the map buttons and the folded settings. The parts don't depend on each other, so two or three can run at the same time.
- Run from the repository root with Node 24+ and Python Playwright. The default test uses installed Google Chrome. Set ENGINE to webkit after installing Playwright WebKit to exercise that engine.

```sh
node --test tests/*.test.js tests/*.test.mjs
npm install --no-save @electric-sql/pglite
node tests/database.mjs
python -m pip install playwright
python -m playwright install webkit
python tests/smoke.py
python tests/pair.py
```

`tests/pair.py` is the closest thing to two real phones: WebKit and Chrome, each with an account of its own, against a local copy of the project with every SQL file. It has its own parts and takes PART and PORT, so several can run at once: linking, people, today, shots, asks, promises, plans, albums, trouble, leaving and account. Account changes an email and a password and deletes accounts both ways, which the preview can't do. ENGINE=chrome gives both phones Chrome, for a computer where the two browsers crash side by side.

The Node tests also check about 900 color pairs for readable words, that every called function exists, and that `tools/stage.mjs` refuses placeholders and secret keys. For the page about the app they check that its staged folder is complete, that it names no outside address and that its words can be read in any two colors.

The Android app has its own tests. They need the Android SDK and an `android/us-here.properties` file. Run them from the `android` folder with `gradlew.bat testDebugUnitTest`. One of them opens the app the way a phone does, with everything the browser library switches on by itself. Version 1.0 closed at once on every phone because one of those parts was missing from the manifest, and only starting it shows that.

To try the finished APK, make an emulator with Android 14 and little memory: `avdmanager create avd -n weak -k "system-images;android-34;google_apis_playstore;x86_64"`, then set `hw.ramSize=3072` in its config.ini. Install with `adb install`, start with `adb shell monkey -p us.here.app 1`, and read `adb logcat -b crash`. It has to stay empty.

For a slow phone, open the preview in Chrome's developer tools with the processor slowed down 6 times and record going from tab to tab and opening trays. With **Keep the background still** on, both should stay above 50 pictures a second. The longest pause while entering was about 0.7 seconds.

## Required before gifting

No live database, hosted URL, physical device or native widget was tested in this checkout. Record device and OS versions on signoff.

1. On a disposable project run all scripts in README order. On a second copy seed a gallery, files, pin, promises, daily photos and music before applying save-day.sql. Compare legacy downloads and pins after upgrade.
2. Use two invited accounts in separate browsers. Post one JPEG each and add a promise. Create an unlisted user, then run tests/access.sql on the disposable project. Also test signed-out reads, including private object downloads. Check sign-out and switching accounts clear all visible content.
3. Add an “I promised” entry, check the other phone sees “Your partner promised”, edit from the other phone, keep and reopen it. Check multiple pages of kept entries.
4. Save concurrently on both devices and verify one album. Retake, change songs, reload both devices and compare saved bytes and music. Check retry after disconnect and a capture across Manila midnight. Check reconnect and background resume.
5. Install on iPhone Safari and Android Chrome. Check camera cancel, denial, picker fallback, share-to-draft, clipboard denial, map tiles and overlapping pins, manual pin placement, location denial and original HEIC downloads. Test a GPS-tagged image in both upload modes and inspect downloaded metadata. Exercise large text, reduced motion, VoiceOver and TalkBack.
6. Turn on airplane mode on each phone, open the installed app and check the offline screen. WebKit's test tool cannot check this.
7. Go through the welcome on each phone from the start. Check the sounds and the taps you can feel. An iPhone web app may not vibrate at all. On the Nothing Phone share a picture from the gallery and use the icon shortcut.
8. Open a password reset link on each phone. Dress each other and check the look appears on the other phone.
9. With the link reader deployed, try one real post from each service, one pasted caption, one screenshot, one YouTube link and one video saved from TikTok. It has only been tested with stand-ins.
10. Turn on notifications on both phones. Post a photo and check the other phone hears once, and a second photo stays quiet. Tap the notification. Set a different reminder hour on each phone and wait for both. Nudge from one phone and check the second nudge that day is refused. Sign out and check that phone stops receiving. In the Android app, also refuse the permission once, then twice, and check the second tap opens the phone's notification settings; turn notifications off for the app in those settings and check Us shows them as off after the app is opened again. No message has been sent through Apple's or Google's real service yet.
11. Build the Android app, stage the site and download the app from it on the Nothing Phone. Check that no address bar shows, that a link inside opens in the browser, that the camera and notifications work, and that sharing a photo or a song to it fills a draft. If version 1.0 was on that phone, check the new file goes over it. Then add a widget with **Add this widget** in Us. Check it at two sizes and see-through, the row of buttons and a single button, with the photo switch off and on, after midnight in Manila, after a restart and in airplane mode. Tap each half. Sign out there and check nothing of yours is left on the widget. It was built with placeholder settings and tested on a simulated Android, never run on a phone.
12. In Us, tap Download everything on each phone, save the file, open it on a computer and count the photos. Compare the storage number with the one in the Supabase dashboard.
13. Set one phone to another time zone. Today should say when the day ends there.
14. Set up the iPhone widget from README. Go through the whole menu. Check it signed out, in airplane mode, with photos on and off, and in both sizes. Its calls were checked against Scriptable's published types, but it has never run on an iPhone.
15. Ask for something from each phone and answer it. Leave one for later and check it arrives within five minutes of its time and not before. Give both people the same color and check you can still tell who is who.
16. With a second photo store set up, add a photo over 10 MB from each phone. Check it lands there, opens, and is in the zip. Turn the store's key off and check a new photo still saves. With two stores, set the first one's `STORE_GB` very low and check the next photo goes to the second. Try **Make room**. It has only been tested with a stand-in and Amazon's published signing example.
17. Write a note on a photo from each phone, before and after keeping the day, and check the other phone shows it. Keep the same day from both phones with a note each: both notes stay.
18. Take a daily photo with **Put my photos on the map** switched on and check it appears on the map. This never worked against a real project before, because the save failed silently.
19. Link up from nothing: make the first code in SQL Editor, join with it on one phone, tap **Invite them** and check it shows the same code, join with it on the other. Check that a third account can't join, that a wrong code says so, and that no account can be made when no code is waiting.
20. Open `https://YOUR-SITE/.well-known/assetlinks.json` and look at the site's headers. Both should match the staged folder. Publish a small change and check both phones pick it up after being closed once.
21. Use **Sign out my other phones** on one phone and check the other one and the widget ask for a password within an hour. Change the email and the password, sign out and sign in with the new ones.
22. On the Nothing Phone, swipe back from every screen and with a tray open. A tray closes first, a screen leads to Today, and Today leaves the app. Set the largest letters in the phone's settings and look at all five screens. Turn on Battery Saver, wait an hour and check how old the widget is.
23. Open **Look back** on both phones. Search with the keyboard open, open a note, a song and a date, and come back to the same place in the list.
24. Play **Our story** on each phone with real photos, then save it as a video, with sound, and send it to the other. Check it opens on the title and that each print lands on its note. Save it once at the end card, where it should be ready within a few seconds, and once in the middle, where a bar shows how far it is. An older phone films it while it plays instead, which takes as long as the story. It was only made in desktop browsers.
25. Search for a place near you, paste a short map link from the phone's own map app, and add photos taken with location on. Check the name, the pin and the day.
26. On the iPhone, set a wallpaper picture for a see-through widget and check it lines up in each spot.
27. Answer the question of the day on one phone and check the other shows only that an answer is in, until it has its own.
28. Take three photos in a row on one phone. Check the other one shows the newest with a 3 on it, and that keeping the day keeps all of them. Say yes to the location question outdoors and compare the pin with where you stood.
29. On a disposable project, delete one account and leave the memories, then come back with a new code. Delete it again and erase everything. The other phone should say so both times and keep working.
30. Resumable large uploads and automatic backups are outside this build.
31. On the Nothing Phone, leave a tray open, go home and tap each of the five buttons: each lands on its own thing, and Photo opens the camera, then asks to send it. Add two photo widgets and two that show one thing, and resize them. Run widget-5.sql first, or those show what the app picked. On the iPhone, give two widgets of one size the words month and letter in Parameter. Then make two more widgets with **+** (widget-6.sql and the Android app 1.9). On the Nothing Phone add widget 2 and 3 from the app, hold one, tap its pencil and swap it, and remove one in the app: it turns into the first. On the iPhone copy the script again and type 2 in Parameter.
32. Install the Android app 1.8 over 1.7 with **Get it** from the update notice. On the Nothing Phone add a gallery photo taken with location on, from Today and from a new date: allow the media location question once, then check the day and the pin. On the iPhone pick one with **Options → Location** on, then once with it off: the form should say how to give it a place. Pick five photos for one date and check they keep their order. Open a song from each phone: Spotify by default, Apple Music after switching in **Us → Every day → Songs**.
