# Build plan: avatars, plans, links, notifications, widgets

Each stage works on its own. A stage is done when its tests pass and its real-device checks in [VERIFY.md](../../VERIFY.md) are signed off. Deadline: January 5, 2027.

| Stage | Database | Code | Tests | Still to check by hand |
| --- | --- | --- | --- | --- |
| 0. Redesign | together.sql | site/scene.js, motion.js, days.js | smoke: layout, days, access, offline | Both phones, airplane mode, password reset link |
| 1. Avatars | avatars.sql | site/avatar.js | smoke: people. database: only the other person can dress you | Dress each other on two phones |
| 2. Date plans | plans.sql | site/plans.js | smoke: plans. database: second save is warned | Edit one plan on two phones |
| 3. Read a link | plans.sql (daily limit) | site/plan-links.js, supabase/functions/read-link | tests/read-link.test.mjs | One real post from each service |
| 4. Notifications | notices.sql | site/notices.js, supabase/functions/notify | tests/notify.test.mjs, smoke: people | Real delivery on both phones |
| 5a. Android widget | widget.sql | android/ | android WidgetTest | Build it, install it on the Nothing Phone |
| 5b. iPhone widget | widget.sql (ready) | not started | none | Needs a Mac and Apple's paid developer program |
| 6. Easier every day | avatars-2.sql, promises-2.sql, notices-2.sql | site/wardrobe.js, dresser.js, welcome.js, mood.js, feel.js | smoke: dress, lazy, welcome, people. database: kinds, hours, nudge | The welcome on both phones, one nudge each way |
| Extras | storage.sql | site/backup.js, site/app.js | smoke: people, access. database: storage | Open one real backup on a computer |

## Order to go live

1. Download the photos and database you already have.
2. Run the SQL files that haven't run yet: save-day, together, avatars, plans, notices, widget, storage.
3. Deploy the `site` folder. Test signing in on both phones.
4. Set up notifications, then the link reader. The app works without either.
5. Build and install the Android widget.
6. Keep January 4 for testing everything on both phones.

## If something breaks

Put back the previous `site` folder. The SQL files only add things, so the older site keeps working with them.
