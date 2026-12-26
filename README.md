# Us, Here

A private, mobile-first web app for one pair. Take a photo each, send a song, answer one question a day, keep the day in a shared gallery, remember your promises, and watch your story travel over a map.

## Try the preview

Serve the static app from this checkout.

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open [localhost:8000](http://localhost:8000) and select **Explore the preview**. Use a sample photo, keep the day, and try **Us → How it looks → Dots dark**. This unconfigured build has an in-memory example partner and gallery. A reload clears preview content. Theme choices stay local. Map tiles and the optional HEIC decoder require internet access. Once Supabase is configured, the same preview opens with the word **PEEK** in place of a code, under **I have a code**, or with `/#peek` at the end of the address. It has made-up people and photos, asks the project nothing, and keeps nothing on the phone. A reload or **Us → Exit preview** leads back to the real sign-in.

## Connect your private pair

Use a dedicated [Supabase](https://supabase.com/dashboard) project. Keep personal details, backups, photos and real configuration out of this public repository. Never put a secret or service-role key in the app.

1. For a fresh project, run these scripts once each in SQL Editor, in order.
   1. [private-gallery.sql](private-gallery.sql) creates the allowlist, gallery, private date-photos bucket and policies.
   2. [today-and-music.sql](today-and-music.sql) adds the current daily photos and song history.
   3. [promises.sql](promises.sql) adds the shared promise log.
   4. [save-day.sql](save-day.sql) adds immutable day snapshots, rendition labels and gallery updates.
   5. [together.sql](together.sql) adds names and colors for each person, and deleting with undo.
   6. [avatars.sql](avatars.sql) adds avatars. Each person can dress only the other.
   7. [plans.sql](plans.sql) adds date plans and the daily limit for reading links.
   8. [notices.sql](notices.sql) adds notifications. Nothing is sent until the steps below are done.
   9. [widget.sql](widget.sql) gives the home-screen widget its one small answer: today's pair and the next date.
   10. [storage.sql](storage.sql) lets the app show how full the photo storage is.
   11. [avatars-2.sql](avatars-2.sql) makes room for the larger wardrobe.
   12. [promises-2.sql](promises-2.sql) adds forever promises.
   13. [notices-2.sql](notices-2.sql) adds a reminder hour for each phone and a nudge once a day.
   14. [places.sql](places.sql) gives each photo a place of its own, for the map.
   15. [notices-3.sql](notices-3.sql) lets the reminder come at any time, not only on the hour.
   16. [asks.sql](asks.sql) adds asks and small reminders between the two of you.
   17. [widget-2.sql](widget-2.sql) saves how each person's widget looks.
   18. [storage-2.sql](storage-2.sql) prepares a second photo store. Nothing uses it until you set one up below.
   19. [notes.sql](notes.sql) adds notes on photos and kept days, and keeps the invite list to two people.
   20. [since.sql](since.sql) adds the day you got together.
   21. [widget-3.sql](widget-3.sql) adds short notes to each other, songs you can hear in the app and more kinds of widget.
   22. [link.sql](link.sql) lets the two of you link up with a code.
   23. [questions.sql](questions.sql) adds the question of the day.
   24. [room.sql](room.sql) lets several photo stores stand in a row.
   25. [glass.sql](glass.sql) adds see-through widgets.
   26. [shots.sql](shots.sql) lets each of you send up to twelve photos a day.
   27. [link-2.sql](link-2.sql) makes one code enough for both of you.
   28. [account.sql](account.sql) lets a person delete their own account.
   29. [widget-4.sql](widget-4.sql) lets a widget show two things at once.
   30. [notices-4.sql](notices-4.sql) tells the other phone about each song, plan, promise, answer, note, outfit and photo.
   31. [widget-5.sql](widget-5.sql) lets each widget on a phone show one thing of its own. Without it, those widgets show what the app picked.
   32. [widget-6.sql](widget-6.sql) lets each of you have up to six widgets, each with its own two sides, colors and name. Without it there is one.
2. Open Authentication in the Supabase dashboard and set up who may come in.
   1. Under Sign In / Providers, keep email and password on and allow new users to sign up.
   2. Under Hooks, add a **Before User Created** hook with the Postgres function `public.guard_signups`. An account can then only be made while a code of yours is waiting.
   3. Turn **Confirm email** off, or set up custom SMTP. Supabase's own mail only reaches addresses on your project team.
3. Confirm the date-photos bucket is private and no other policies grant access. A deployment serves one pair. Use separate projects for other couples.
4. Make the folder that goes online. Copy `android/us-here.example.properties` to `android/us-here.properties`, which git ignores, and fill in the project address, the **publishable** key and the address your site will have. If there is no address yet, make the site on your host with any small page first and give it a name. Then run this with Node 24 or newer, naming a folder outside the checkout:

```sh
node tools/stage.mjs ../us-here-live/site
```

   It copies the site, writes your settings into it, lets the page talk to your project only, and gives the version a fingerprint so both phones update by themselves. It stops if it finds a placeholder, a secret key or an Android app built for another address. If the Android app below was built, it adds the download too.
5. Put it online. The site is made for [Vercel](https://vercel.com), and any other HTTPS static host works too.
   - **Vercel:** the project's Root Directory is `site`, so stage into a folder of that name: `node tools/stage.mjs ../us-here-live/site`. Then, inside `us-here-live`, run `vercel link` once and `vercel deploy --prod` for every update. [site/vercel.json](site/vercel.json) holds the security headers. It also turns off publishing on every push, because the checkout only has placeholders in it.
   - **Another host:** upload everything inside the staged folder. Netlify and Cloudflare Pages read the headers from `_headers`. Anywhere else, set the same ones by hand.
   - Keep the address the same afterwards. The app icons, the Android app and the notifications all belong to it. A QR code should contain only the site address.
6. Test with disposable images before sharing the URL. See [verification](VERIFY.md).

### Link up with a code

Nobody copies user IDs. One code lets both of you in. It works for seven days, and once two people are in it is used up. Wrong guesses are limited.

1. Run `select public.new_pair_code();` in SQL Editor. It shows a code of eight letters and numbers.
2. Open the site, choose **I have a code**, make your account and type the code.
3. Tap **Invite them** on Today or in Us. It shows the same code again. Send the link or read the code to your partner. They do the same on their phone.

Once two people are in, no code works any more. If the code is lost before that, **Invite them** makes a new one and the old one stops working.

### Email, password and leaving

**Us → Account → Email and password** changes either one, signs out your other phones and deletes your account. Each of them asks for the password, because an unlocked phone in the wrong hands is not enough. If a phone is lost, sign in on another one, sign out your other phones there and change the password.

Whoever deletes their account chooses what happens to what they sent: leave it for the other person, or erase it first. Dates, plans and promises belong to both and always stay. The other person keeps the app and can make a new code. Coming back with it takes the old place again, with everything that was left. Originals in an extra photo store are erased too, if the `photo-store` function there is the current one.

There is no sign-in with a phone number. Supabase sends those codes through a paid SMS service.

### Password resets

Under Authentication → URL Configuration, add the site URL to the redirect list. Supabase's built-in email only reaches addresses on your project team. For the other person, set up custom SMTP or change their password from the dashboard.

### Reading a link (optional)

Plans work without this. To let the app fill in a plan from a TikTok, Instagram, Facebook or YouTube post, or from a video saved from one, add one key. Gemini's is free and the only one that watches videos.

1. Open [Google AI Studio](https://aistudio.google.com/apikey), sign in and choose Create API key. No card is needed. A Gemini app plan (like Google AI Plus or Pro) is separate and doesn't give API keys more.
2. In Supabase, open Edge Functions → Secrets and add the key as `GEMINI_API_KEY`. Never put it in the app or this repository.
3. Under Edge Functions, deploy a new function named `read-link` through the editor. Paste [index.ts](supabase/functions/read-link/index.ts) and keep JWT verification on.

A Claude key works too, as `ANTHROPIC_API_KEY` with credit from the [Claude Console](https://platform.claude.com), but it reads only words and pictures. When both are set, Gemini is used. `GEMINI_MODEL` names another Gemini model if the default one is ever retired.

A post is read as soon as its link is pasted, and only empty fields are filled. With Gemini, a YouTube link is watched and listened to. TikTok and Instagram don't let other apps open their videos, so for those the app reads the caption and offers A video: save the video in TikTok (Share → Save video) or Instagram, or record the screen, and pick it there. Menus, posters and booking pages work as pictures. Only that link, caption, picture or video is sent, never your own photos. A video is uploaded to Google, read once and deleted right away. Google may use what is sent on the free tier to improve its products, so don't send anything private. Each person can read 20 posts or videos a day. A map link is opened without a model and doesn't count.

If you deployed an earlier version of this function, deploy it again.

### Notifications (optional)

A phone hears when the other person's photo is in, and about each photo after it. It gets one reminder about tomorrow's plan or a missing photo at the time that phone picked (7 PM Manila time at first), and one nudge a day if the other person sends it. Asks and their answers come on top of that, and so do songs, new date plans, promises, answers to the question of the day, notes on photos, a new outfit and photos added to a day. Each kind has its own switch in Us. Photos and someone's own words never appear in a notification, only plan and day titles. On iPhone the app has to be on the Home Screen first.

The quick way: with the Supabase CLI signed in, run `node tools/push-keys.mjs` from the repository root. It does steps 1, 2 and 4 below without showing or saving a secret, then deploy the function (step 3) and stage the site again. The long way is below.

1. Run `npx web-push@4.0.0 generate-vapid-keys` on your own computer. Put the public key in `pushKey` in `android/us-here.properties` and stage the site again.
2. In Edge Functions → Secrets, add `PUSH_PUBLIC_KEY` and `PUSH_PRIVATE_KEY` from that command, `PUSH_SITE` with the app's https address, and `NOTIFY_SECRET` with a random password of 24 characters or more. Only the public key ever goes in the app.
3. Deploy a new function named `notify` from [index.ts](supabase/functions/notify/index.ts). Turn **Verify JWT** off for this one, because it checks its callers itself.
4. For the reminder, turn on the `pg_cron` and `pg_net` extensions under Database → Extensions. Then run this in SQL Editor with your own two values. It runs every five minutes, and the database picks who is due.

```sql
select vault.create_secret('https://YOUR-PROJECT.supabase.co', 'project_url');
select vault.create_secret('YOUR-NOTIFY-SECRET', 'notify_secret');
select cron.schedule('us-here-evening', '*/5 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
```

5. On each phone, tap **Allow notifications** in the welcome, or open **Us → Reminders** and tap **Turn on notifications**. A phone that skips the welcome is asked once, the first time someone signs in there.

#### In the Android app

The Android app draws the site in its own web view, and a web view can't take web pushes. So the same notices go to the app through Firebase Cloud Messaging. The steps above are still needed: they decide who hears what.

1. At [console.firebase.google.com](https://console.firebase.google.com), make a project (Google Analytics can stay off). Add an Android app to it with the package name `us.here.app`, download `google-services.json` and put it in `android/`. Git ignores it. Skip the other steps Firebase shows.
2. In the Firebase project, open Project settings → Service accounts → Generate new private key. Then run `node tools/app-key.mjs` from the repository root: it hands the key to Supabase as the secret `FCM_SERVICE_ACCOUNT` and deletes the download. It is a real secret: never put it in the app or the repository.
3. Run [notices-5.sql](notices-5.sql) once, deploy `notify` again, build the app and stage the site again.

The app asks the phone for permission when someone taps **Turn on notifications**, and only then makes a token. Turning them off deletes it. A build without `google-services.json` works as before and says it can't show notifications. The app's notifications say the same as the web ones and never show a photo. A notification also tells the widgets to fetch again.

To stop the reminder, run `select cron.unschedule('us-here-evening');`. If you scheduled the hourly version earlier, run that first and then schedule it again.

### More room for photos (optional)

Supabase's free plan holds 1 GB. Other stores can hold the full-size originals, up to five in a row, so their free room adds up. Small versions stay in Supabase, so the gallery works the same. When one store is full or down, the next one is used, and Supabase after that. **Us → Make room** moves older originals over and gives Supabase its space back.

| Store | Free | After that | Good to know |
|---|---|---|---|
| [Backblaze B2](https://www.backblaze.com/cloud-storage/pricing) | 10 GB | $6.95 per TB a month, so about 7 cents per 10 GB | You can set a [spending limit](https://www.backblaze.com/docs/cloud-storage-data-caps-and-alerts). The simplest first choice. |
| [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/) | 10 GB | $0.015 per GB a month, $0.0185 for new accounts from January 1, 2027 | Needs a payment method to start. Downloads are free. |
| [Tigris](https://www.tigrisdata.com/pricing/) | 5 GB | $0.02 per GB a month | No card needed to start. |
| [Oracle Cloud](https://docs.oracle.com/en-us/iaas/Content/FreeTier/resourceref.htm) | 20 GB | | The most free room and the hardest to set up. |
| [Supabase Pro](https://supabase.com/pricing) | | $25 a month with 100 GB | No second store needed. Raise `storageGb`. |

Prices were read in December 2026. Check them before you pay for anything. Use one account per service.

New date photos are saved in **Phone size** at first, which is sharp on any phone and takes a fraction of the room. **Exact file** keeps every byte.

1. Create a private bucket in one of them.
2. Create a key that can read and write only that bucket.
3. Let the app's address use the bucket. In R2, open the bucket's Settings → CORS policy and paste the rule below with your own address. In B2, the web page can only allow fetching, not sending, so use the tool instead:
   1. Under Application Keys, make a second key for **all** buckets with Read and Write. Backblaze doesn't let a key for one bucket change this rule.
   2. In your own terminal, run `node tools/store-rules.mjs BUCKET-NAME https://YOUR-SITE` and paste the two parts of that key. They stay hidden and aren't saved.
   3. Delete that second key again.

```json
[{ "AllowedOrigins": ["https://YOUR-SITE"], "AllowedMethods": ["GET", "PUT"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 3600 }]
```

4. In Supabase, open Edge Functions → Secrets and add these. Never put them in the app or this repository.

| Secret | Cloudflare R2 | Backblaze B2 |
|---|---|---|
| `STORE_ENDPOINT` | `https://ACCOUNT-ID.r2.cloudflarestorage.com` | `https://s3.REGION.backblazeb2.com` |
| `STORE_REGION` | `auto` | the region in that address |
| `STORE_BUCKET` | the bucket's name | the bucket's name |
| `STORE_KEY_ID` and `STORE_KEY` | the key's two parts | the key's two parts |
| `STORE_GB` | where uploads stop, 10 if left out | the same |

For another store, add the same secrets with a number: `STORE_2_ENDPOINT`, `STORE_2_KEY` and so on, up to `STORE_5_`. Never renumber a store that already holds photos.

5. Deploy a new function named `photo-store` from [index.ts](supabase/functions/photo-store/index.ts). Turn **Verify JWT** off for this one, because it checks its callers itself. If you deployed an earlier version, deploy it again.
6. In `android/us-here.properties`, set `moreStorageGb` to the room of all stores together and `storeHosts` to the `STORE_ENDPOINT` addresses without `https://`, separated by commas. The page may only talk to the addresses listed there. Stage the site again.

One file can be 50 MB either way.

### iPhone, without paying

A real iPhone app needs a paid Apple developer account. This doesn't: **Share → Add to Home Screen** in Safari gives the site its own icon, full screen and notifications. The welcome asks for that first.

The widget runs in [Scriptable](https://apps.apple.com/app/scriptable/id1405459188), a free app.

1. Install Scriptable on the iPhone.
2. In the app, open **Us → Widgets and app → Widgets**, pick what goes on the left and what goes on the right, and tap **Copy the widget**. A small widget has a top and a bottom instead. Colors and ready-made looks are folded below. Want more than one? Tap **+** at the top. Each has a number and a look of its own.
3. In Scriptable tap +, paste, and tap play. Sign in once. It keeps the session in the phone's Keychain, never the password.
4. The script then shows a menu. **Choose what it shows** sets each size from a list: one of your widgets, one button or all five. Nothing has to be typed.
5. Hold the Home Screen, add a Scriptable widget, hold it, tap **Edit Widget** and choose the script.
6. A see-through widget needs a picture of your wallpaper, because iPhones don't let widgets look behind themselves. Until then it stays solid and says so. Open the script once and it asks, or tap **See-through: set your wallpaper** in the same menu. It asks where the widget sits. The picture stays on the phone.

Play the script again for the same menu. Only two widgets of the same size that differ need something typed in **Parameter**: the widget's number, like `2`, or one of the words `photo`, `note`, `song`, `date` and `ask` for a button. A script copied before widgets had numbers has to be copied once more.

Tapping an iPhone widget opens the site in Safari, not the icon on the home screen. iOS gives widgets no way to open a site that was added there. Signing in once in Safari makes the tap land in the right place.

iOS decides when a widget refreshes and allows some 40 to 70 refreshes a day, so it can be a while behind. The script asks every 15 minutes while a photo is missing, every 30 once both are in, every hour at night, and right after midnight. It helps to keep Scriptable up to date, to leave **Settings → General → Background App Refresh** on for it, and to stay out of Low Power Mode. **Add a refresh button** in the script's menu puts a button on the widget that refreshes it at once. That needs iOS 17.

The script on the iPhone is a copy. After a change here, copy it again and paste it over the old one. The sign-in stays.

### Android app

One small app holds the whole site, full screen, and the home-screen widgets. It isn't in the Play Store: your partner downloads it from your own site. The site inside always updates by itself, so the app only has to be built again when something in [android](android) changes. When the staged site holds a newer app than the phone, the app says **A new version of the app is ready** once a day. **Get it** opens the download in the phone's browser, and Android asks once to install it over the old one.

1. Install [Android Studio](https://developer.android.com/studio) with the Android 16 (API 36) SDK.
2. Fill in `android/us-here.properties` as above. `siteUrl` has to be the final address.
3. In the `android` folder run `gradlew.bat assembleRelease` on Windows or `./gradlew assembleRelease` elsewhere.
4. Run `node tools/stage.mjs ../us-here-live/site` again and put the folder online. It now holds `us-here.apk` and `.well-known/assetlinks.json`, which tells the phone that the app and the site belong together. Set `ANDROID_HOME` and `JAVA_HOME` first if it can't find them. Check that `https://YOUR-SITE/.well-known/assetlinks.json` opens in a browser. Without it the app shows an address bar at the top.
5. On the Android phone, open the site and tap **Us → Widgets and app → Get the app → Download for Android**. Open the file. Android asks once whether the browser may install apps.
6. Open **Us, Here** and sign in. For a widget, open **Us → Widgets and app → Widgets**, pick one and tap **Add this widget**. Android asks where to put it. The first time, sign in there too. The widget keeps its own sign-in, so signing out of one doesn't sign out the other. Holding the home screen and choosing Widgets works as well. Each comes solid, a little see-through or very see-through. For several that differ, tap **+** at the top, pick what the new one shows and tap **Add this widget** again. To swap one that is already there, hold it on the home screen, tap its pencil and pick another. That needs the Android app 1.9. Without widget-6.sql, or in an older app, each name under the two big buttons adds a widget that shows only that one thing. The photo button opens the camera straight away in the Android app 1.7 and later.

Photos stay off the widget, and off the phone, until **Show the photos** is on. Signing out there erases everything it saved. The widget asks for news about every half hour, and Android may stretch that to save battery.

The app needs Android 8 or newer. On an older phone, use the site from Chrome.

Build updates on the same computer, because the phone only accepts an update signed with the same key. That key is `.android/debug.keystore` in your home folder. Keep a copy of it somewhere private.

### Your copy

**Us → Photos → Download everything** makes one zip on the phone with every photo and all the words. Do this now and then, and always before running SQL on an existing project. The free storage holds 1 GB. Set `storageGb` in `android/us-here.properties` if yours is larger, or add stores as above.

### The page about the app

[landing](landing) is one page that shows what the app does, from morning to night. It draws with the app's own files, so the characters, the clothes, the garden and the widgets on it are the real ones, and a visitor's two colors change all of it. It has made-up people and photos only. Its button opens the sample on your site.

```sh
node tools/stage-landing.mjs ../us-here-landing/site
```

That folder is a site of its own. Put it online under its own address, never over the app.

### Existing installations

Back up the database and Storage files first. Keep the project, members and URL. Skip scripts already installed. If you have the supplied Promises starter with all three initial scripts, run save-day.sql, together.sql, avatars.sql, plans.sql, notices.sql, widget.sql, storage.sql, avatars-2.sql, promises-2.sql, notices-2.sql, places.sql, notices-3.sql, asks.sql, widget-2.sql, storage-2.sql, notes.sql, since.sql, widget-3.sql, link.sql, questions.sql, room.sql, glass.sql, shots.sql, link-2.sql, account.sql, widget-4.sql, notices-4.sql, notices-5.sql, widget-5.sql and widget-6.sql, in that order, before deploying the new site. The new migration adds fields, restricts writes to daily pointers and removes client deletion rights for daily images. It never deletes an image or renames a legacy path. If an upgrade fails, restore the previous static deployment with the same config. Leave additive database changes and saved content in place. Older clients can still post daily photos through the existing RPC.

## On your phones

- **iPhone** — In Safari, Share → Add to Home Screen. Enable Open as Web App when offered. Open the icon and sign in.
- **Android** — Download the app from the site, as above. Without it, open the menu in Chrome and choose Install app or Add to Home screen.
- **Us** — the settings are folded into six groups: How it looks, Reminders, Widgets and app, Photos, Sounds and songs, and Account. **How it looks** has Light, Dark, Dots light and Dots dark, and **Match my phone** goes light or dark together with the phone. All of it is per device. Names and colors belong to each person and show on both phones. The whole place follows the pair: the sky takes your partner's color and the ground takes yours, at every hour of the day. Tap **Dress them** to dress your partner's avatar. Only you can. The interactive widget preview hides pictures by default. **Size** makes everything on this phone smaller or larger, on top of the size set in the phone itself. **Keep the background still** stops the moving scenery. A slow phone gets that by itself, and the switch turns it back.

### The welcome

Before signing in, a few pages show what the app does and lead to a new account, a code or signing in. After that, the first time on each phone, a few screens set your name and color, let you dress your partner, put the app on the home screen, pick a reminder time and open the camera. Every screen can be skipped. **Us → See the welcome again** brings it back. On an iPhone it asks for the home-screen icon first, because reminders only work from there.

### Today

Their photo stays blurred until you send yours. That is a per-phone choice in **Us → Photos**, not a lock: the photo is already on the phone. When yours is in and theirs isn't, tap their empty tile to nudge them once that day.

No photo in you? **Send → Mood** sends a drawing of your avatar in one of six moods. It counts as that day's photo. On Android, sharing a picture to Us, Here offers it as today's photo. Holding the app icon has a **Take today's photo** shortcut.

Take or choose a photo, and then another whenever you like, up to twelve a day. The newest one is on top, and a number says how many there are. Tap it to go through them, to put another one on top, to write on one or to delete it. You are always on the left. Photos open uncropped. The day is assigned on picker acceptance in Manila time, including retries that complete after midnight. Daily photos are resized JPEGs, up to 900 pixels on the long edge. The backend accepts today and yesterday to allow a pending upload to finish. Reloading discards unsent photo drafts.

Under the photos stands one thing at a time: what is waiting from your partner, with a number for how many come after it. Something you open and leave goes to the back of the line. With nothing waiting, **Send something** takes the place and the days to your next date stand beside it. **Send** has everything you can send: an ask, a note, a song, an answer to the question of the day, a date or a mood. A question has the same 90 questions on both phones, one a day, and neither answer shows until both are in.

Search for a song or paste a Spotify, Apple Music or YouTube Music link. The record in the song tray plays a 30-second preview from Apple, if Apple has that song. The song's title and artist are sent to Apple to find it. A song opens in Spotify, or in Apple Music if you choose that in **Us → Sounds and songs → Songs**. A link from the other service opens as a search for the same title and artist. Give it a title or a note if you like. On supported installed Android browsers, share to Us, Here from the music app. Incoming shares fill a draft. Tap **Send** to publish. On iPhone use Copy link → Paste link → Send. Recent songs show the latest eight shares.

When both photos are in, tap **Keep today**. Add a caption or one of today's songs if you like. The first successful save wins. Every photo of that day goes into the album, and ones sent later join it. A saved song is a link and label, not an audio download. Edit the title, note or pin from the album.

### Promises, Gallery and Map

- Record who promised what, with an optional target date. A promise is either one to keep, which can be marked kept, or a forever promise, which has no date and never finishes. Either person can edit, mark kept or reopen. The maker is relative to the author and flips for the other account.
- Add a date with a place, note and multiple photos. Exact file keeps the bytes supplied by the picker, potentially including GPS. The picker may have converted the camera original. Full-size JPEG redraws a still image without source metadata and can lose transparency, animation or HDR. If conversion fails, choose a different file or explicitly select exact file. No silent fallback to sharing metadata.
- The 50 MB per-file limit is subject to lower project limits. Three photos upload at once, and the album keeps the order you picked them in. Use Wi-Fi for larger files. HEIC files without a preview remain downloadable. Failed files have individual retries while the album is open.
- In both date forms, type a place to search for it, paste a map link, use where you are, or tap the map. The search sends the words you typed and a rough area of about 10 km to [Photon](https://photon.komoot.io/), a free service over OpenStreetMap, and to [Nominatim](https://operations.osmfoundation.org/policies/nominatim/) if that is down. A photo's own place never leaves your phones for a search.
- Adding photos to a date fills in its day and its place from the photos, if they carry them. A date with a day still ahead becomes a plan. A plan you did earlier than planned asks when you went.
- No background tracking. After the first photo taken in the app, it asks once whether to use your location, and the phone asks too. Then each photo you take lands where you are, as exactly as the phone knows. **Us → Photos → Photos on the map** changes that. Photos taken with location on carry their own place into the map. A date photo keeps its exact place, unless you untick that in the date’s form. A daily photo keeps the exact place too, unless that switch is off in Us. "Not now" only skips where the phone is: a photo's own place still counts. Only the two of you can read it. The Android app 1.8 picks photos through the phone's files and asks once whether it may read where photos were taken, so their place comes along. On an iPhone, tap **Options** at the top of the photo picker and turn on **Location**; without it the iPhone leaves the place out. Photos without a place can be dropped on the map by hand. Tap a pile to open it, or browse the shelf below the map. **Our story** plays all of it as a short film, and **Save video** records that film on the phone. Recording takes as long as the film, up to about 40 seconds, and the app has to stay open. The tile provider receives requests for the visible map area.

When the two of you send the same or nearly the same note, answer, ask or song, a small screen puts both next to each other. Notes have two days to meet, songs a week, asks half a day, and answers have to be to the same question. The phone compares them itself, and each match is shown once.

## Ownership and recovery

The private bucket uses short-lived signed preview URLs. Holders can use a link until it expires, even after revocation. Sign out on shared devices. Remove a member from gallery_members to revoke future database and storage reads. Also invalidate their Auth sessions. Revocation does not erase uploaded files or existing downloads.

The owner should export the database and separately copy the private bucket with its original paths using authorized Storage tools. Verify restored row counts and open a sample file on a disposable restore. If the project is paused, restore it through the project dashboard and recheck access before gifting. Keep a recent offline backup.

Daily object paths are write-once. The migration also retains displaced and failed daily uploads, so monitor storage. There is no automatic deletion. For owner cleanup, pause writes and back up first. Compare every path with daily_photos.photo_path and both photos path columns. Remove only verified unreferenced objects using the Storage API. Never delete Storage catalog rows directly.

[Supabase private storage](https://supabase.com/docs/guides/storage/buckets/fundamentals) · [Database backups](https://supabase.com/docs/guides/platform/backups) · [Developer notes](CLAUDE.md)
