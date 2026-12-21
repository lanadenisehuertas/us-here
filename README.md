# Us, Here

A private, mobile-first web app for one pair. Take a photo each, send a song, save the day in a shared gallery, remember your promises, and pin the places you visited.

## Try the preview

Serve the static app from this checkout.

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open [localhost:8000](http://localhost:8000) to land directly on Today. Add a sample photo, save a day, and try **Style → Dark Dot**. This unconfigured build has an in-memory example partner and gallery. A reload clears preview content. Theme choices stay local. **Exit preview** under **Style** returns to the welcome screen. Map tiles and the optional HEIC decoder require internet access. Preview mode is unavailable through the normal UI once Supabase is configured.

## Connect your private pair

Use a dedicated [Supabase](https://supabase.com/dashboard) project. Keep personal details, backups, photos and real configuration out of this public repository. Never put a secret or service-role key in the app.

1. For a fresh project, run these scripts once each in SQL Editor, in order.
   1. [private-gallery.sql](private-gallery.sql) creates the allowlist, gallery, private date-photos bucket and policies.
   2. [today-and-music.sql](today-and-music.sql) adds the current daily photos and song history.
   3. [promises.sql](promises.sql) adds the shared promise log.
   4. [save-day.sql](save-day.sql) adds immutable day snapshots, rendition labels and gallery updates.
2. Enable email and password sign-in. Turn off public signups. Under Authentication → Users, create and confirm two accounts. Use a different password for each. Add only these two user IDs in SQL Editor.

```sql
insert into public.gallery_members (user_id)
values ('FIRST-USER-UUID'), ('SECOND-USER-UUID')
on conflict do nothing;
select count(*) from public.gallery_members; -- expect 2
```

3. Confirm the bucket is private and no other policies grant access. A deployment serves one pair. Everyone on its allowlist shares the same space. Use separate projects for other couples.
4. Copy the **site** folder to a private staging directory outside the checkout. Replace the two placeholders in the staging copy of **config.js** with the project URL and **publishable** key. Keep Asia/Manila in sync with the SQL functions. Custom map providers may set tileUrl and tileAttribution in the same object.
5. Publish just that staged folder to your HTTPS static host. For [Netlify Drop](https://app.netlify.com/drop), drag the folder onto the deploy screen. For updates use the existing project's Deploys page so the URL stays the same. For an automated build inject the two values into the deployment copy only. A QR code should contain only the HTTPS site URL.
6. Test with disposable images before sharing the URL. See [verification](VERIFY.md).

### Existing installations

Back up the database and Storage files first. Keep the project, members and URL. Skip scripts already installed. If you have the supplied Promises starter with all three initial scripts, run **only save-day.sql** before deploying the new site. The new migration adds fields, restricts writes to daily pointers and removes client deletion rights for daily images. It never deletes an image or renames a legacy path. If an upgrade fails, restore the previous static deployment with the same config. Leave additive database changes and saved content in place. Older clients can still post daily photos through the existing RPC.

## On your phones

- **iPhone** — In Safari, Share → Add to Home Screen. Enable Open as Web App when offered. Open the icon and sign in.
- **Nothing Phone** — In Chrome, open the menu and choose Install app or Add to Home screen. Open the installed app and sign in.
- **Style** — Warm Paper and Dark Dot are per-device. Choose two colors using the You and Partner swatches. The interactive widget preview hides pictures by default. The web install provides an icon. Native home screen widgets are a separate release.

### Today

Take or choose a photo. You are always on the left. Tap a photo to see it uncropped. The day is assigned on picker acceptance in Manila time, including retries that complete after midnight. Daily photos are resized JPEGs, up to 900 pixels on the long edge. The backend accepts today and yesterday to allow a pending upload to finish. Reloading discards unsent photo drafts.

Tap **Send a song** and paste a Spotify, Apple Music or YouTube Music link. Give it a title or a note if you like. On supported installed Android browsers, share to Us, Here from the music app. Incoming shares fill a draft. Tap **Send** to publish. On iPhone use Copy link → Paste link → Send. Recent songs show the latest eight shares.

When both photos arrive, tap **Save this day**. Optionally choose a song from today's recent shares first. The first successful save wins. Retakes point Today at new files while the original two JPEGs remain pinned in the album. A saved song is a link and label, not an audio download. Edit the title, note or pin from the album.

### Promises, Gallery and Map

- Record who promised what, with an optional target date. Either person can edit, mark kept or reopen. The maker is relative to the author and flips for the other account.
- Add a date with a place, note and multiple photos. Exact file keeps the bytes supplied by the picker, potentially including GPS. The picker may have converted the camera original. Full-size JPEG redraws a still image without source metadata and can lose transparency, animation or HDR. If conversion fails, choose a different file or explicitly select exact file. No silent fallback to sharing metadata.
- The 50 MB per-file limit is subject to lower project limits. Uploads run sequentially. Use Wi-Fi for larger files. HEIC files without a preview remain downloadable. Failed files have individual retries while the album is open.
- Place a pin manually or request your current position in the editor. No background tracking. Tap overlapping dates to choose one, or browse the list below the map. The tile provider receives requests for the visible map area.

## Ownership and recovery

The private bucket uses short-lived signed preview URLs. Holders can use a link until it expires, even after revocation. Sign out on shared devices. Remove a member from gallery_members to revoke future database and storage reads. Also invalidate their Auth sessions. Revocation does not erase uploaded files or existing downloads.

The owner should export the database and separately copy the private bucket with its original paths using authorized Storage tools. Verify restored row counts and open a sample file on a disposable restore. If the project is paused, restore it through the project dashboard and recheck access before gifting. Keep a recent offline backup.

Daily object paths are write-once. The migration also retains displaced and failed daily uploads, so monitor storage. There is no automatic deletion. For owner cleanup, pause writes and back up first. Compare every path with daily_photos.photo_path and both photos path columns. Remove only verified unreferenced objects using the Storage API. Never delete Storage catalog rows directly.

[Supabase private storage](https://supabase.com/docs/guides/storage/buckets/fundamentals) · [Database backups](https://supabase.com/docs/guides/platform/backups) · [Developer notes](CLAUDE.md)
