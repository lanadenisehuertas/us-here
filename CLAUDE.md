# Editing Us, Here

Read README.md and VERIFY.md. The static PWA lives in site/. No bundler, no build and no service secrets. Keep the production URL and the allowlisted single-pair model intact. Ship additive migrations separately. Never run scripts against a live project from a test.

- index.html owns accessible forms, dialogs and navigation. IDs are part of the JS contract.
- styles.css holds the responsive layout and both themes. The two user colors drive the heart mark, tape, captions, buttons and folders. Keep the violet rabbit and tangerine bear consistent across both themes. Maintain the two-up photo pair at 320 CSS pixels.
- app.js owns auth, session cleanup, storage, Leaflet, widget preview and Today. The daily date and save-day.sql timezone must agree. Never overwrite or remove a referenced daily object. The archive RPC resolves retries by pair_day.
- moments.js starts the app after scripts load and handles the Today promise excerpt, song dialog, theme shortcuts and transitions. Respect reduced motion in JS and CSS.
- art.js draws the icon set. art/duet.webp is the wide hero illustration. art/keepsakes.webp is a transparent 3 by 3 sprite sheet with positions in styles.css. The separate bunny and bear images are preview photos. Fonts and their OFL licenses live under type/.
- promises.js stores the maker relative to the creator. Never swap creator IDs on edit.
- share-worker.js receives POST shares. music-links.js is shared with the page. Incoming links require confirmation. Avoid caching signed URLs or private data.
- preview.js is a disposable in-memory adapter for local design work. Keep auth tests and preview tests separate.
- Start with the smoke commands in VERIFY.md. For native widgets later, share only a minimal private thumbnail snapshot, timestamp and deep links. Clear it on sign-out and keep the widget independent of the web icon.

Before committing, inspect the staged diff for private data. Keep placeholder values in the tracked config. Deploy only the static folder with deployment-specific settings.
