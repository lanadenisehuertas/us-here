# Design system

The rules for how Us, Here looks. Extend this file in the same change when something new needs a color, a font or a component.

## Direction
A private app for two people, where two flat characters larger than the screen hold the day between them. Around them is one quiet landscape in one light. The characters are the playful part; everything else is calm, tonal and precise, so the app reads as made for adults.

It has to be easy for someone with ADHD: one clear next step on a screen, few things to press at once, a picture with every word, and the same thing always in the same spot. What isn't needed now is one tap away, behind a button that says so in words. Before adding a button to a screen, look for the tray or the group it belongs in.

Each tab is a place, drawn flat, and the two of them are in it. The drawing always carries something true: the road is this month, the garden is every promise, the light shows the hour. If a drawing says nothing, leave it out.

## Tokens
```json
{
  "colors": {
    "them": "#8636ce",
    "me": "#f78b64",
    "page": "#eeebfe",
    "page-dawn": "#f8e3f6",
    "page-dusk": "#f2cdf0",
    "page-night": "#bcc2fe",
    "ink": "#291241",
    "muted": "#534367",
    "card": "#ffffff",
    "field": "#f5f2fa",
    "line": "#dcd6e6",
    "bar": "#ffffff",
    "land": "#fecbc2",
    "them-sheet": "#f2eafe",
    "them-key": "#e3d1fe",
    "them-tile": "#d7bbff",
    "me-sheet": "#feeae3",
    "me-key": "#fecfbe",
    "me-tile": "#ffb79d",
    "dots-key": "#37323b",
    "danger": "#b3261e",
    "dots-page": "#0c0b0d",
    "dots-ink": "#f8f4f6",
    "dots-muted": "#c6bfc8",
    "dots-card": "#1e1b20",
    "dots-field": "#2d2930",
    "dots-line": "#5a535f",
    "dots-bar": "#2d2930",
    "dots-danger": "#ff9a8f",
    "shadow": "#000000",
    "scrim": "#170626",
    "viewer": "#0a0410",
    "widget": "#0c0b0d",
    "widget-tile": "#2f2a33",
    "print": "#fffdfa",
    "print-empty": "#e9e2dc",
    "print-developing": "#efe5da",
    "print-button": "#f1e7ee",
    "welcome-night": "#3a2c7d",
    "wheel-1": "#ff6666",
    "wheel-2": "#ffcc55",
    "wheel-3": "#66cc88",
    "wheel-4": "#55aaff",
    "wheel-5": "#aa55ff",
    "dock": "#211331",
    "on-dock": "#d6cbe2",
    "sky": "#d3c9fd",
    "low": "#fff0ed",
    "sunlight": "#ffe08a",
    "sky-dawn": "#edc1e8",
    "low-dawn": "#fef0ef",
    "land-dawn": "#ffcfce",
    "sunlight-dawn": "#ffe59a",
    "sky-dusk": "#dc9ada",
    "low-dusk": "#fdd9d9",
    "land-dusk": "#ffb6b9",
    "sunlight-dusk": "#ffd86f",
    "sky-night": "#a2a7f1",
    "low-night": "#fdd1d8",
    "land-night": "#ed9bab",
    "sunlight-night": "#fff5d6",
    "dots-dock": "#1e1b20",
    "dots-on-dock": "#d8d1da",
    "dots-low": "#1d1722",
    "dots-land": "#17151a",
    "dots-tree": "#6b6373",
    "dots-lane": "#3f3a45",
    "dots-lane-edge": "#26222a"
  },
  "fonts": {
    "heading": "Gabarito",
    "body": "Gabarito",
    "dots": "Doto"
  }
}
```

The colors above are the ones for the two starting colors. Everything from `page` to `sunlight`, and the sheets, keys and tiles, follows the pair, so never write one of them into a rule by hand.

Characters, avatar parts, sample pictures and the color picker have their own palettes in art.js, avatar.js and app.js. Those are drawing colors, so they stay out of the interface.

### Colors that follow the pair
- **The place**: `scenery()` in art.js mixes it from the two colors. Their color gives the sky, the far ridges and the words. Yours gives the ground. `hours` says how light and how strong each part is at dawn, by day, at dusk and at night, and pulls the hues a little toward that hour's light. `sceneryRules()` writes the result into `<style id="scenery">`.
- **A color always means one of the two.** There is no third accent. Something from them is in their color, something you do is in yours, and what belongs to nobody is white, cream or ink. Only the red of deleting stands outside.
- **Trays**: `tones()` in art.js makes three light shades of a person: `sheet` for the paper of a tray, `key` for its buttons, `tile` for a picture on it. They are equally light for every color. A tray is on the paper of whoever holds it. Fields and lists on it are white, so what you fill in never looks like what you press.
- **Hard colors**: black, white and gray have no hue, so they borrow the hour's. A faint color gives a faint sky. Two colors close together are pushed apart, so the sky is never the ground.
- **People**: `fit()` makes a chosen color show against the cards and keeps the words on it readable. If both picked the same color, `pairColors()` draws one of them a shade away. The ids decide which one, so both phones agree. The widget gets the chosen colors and does its own fitting.
- **Words**: `ink` or white on a person, whichever reads better (`onColor`). A light button on a person's color uses `--tint`.
- **Four looks**: light or dark, each plain or in dots. They are two switches on the page, `data-dark` and `data-dots`, so a rule for the dark belongs to `[data-dark]` and a rule about dots or Doto to `[data-dots]`. `data-hour` colors the two plain looks only.
- **Dark** is the same place with the lights out: `scenery(…, true)` keeps the order of the parts and puts them far down, so the two people are what glows. Warm hues lean to wine there (`byNight`), because a dark orange is brown. `tones(color, true)` does the same for a tray.
- **Dots** keeps its own ground at every hour, black in the dark and white paper by day. Only the ridges, the rug and the people take the pair's colors. By day the dots on a person are a deeper shade of the same color, like print.

Text is 4.5:1 or more in every pair, at every hour and in all four looks. `tests/colors.test.js` checks about 900 pairs, so run it after any change to a shade. If a pair fails, change the rule in art.js, never one pair.

Type: Gabarito for everything. Doto 900 replaces it in the titles of Dots and on the widget. One scale: .8, .9, 1, 1.12, 1.32, 1.6, 2.3 and 3.9 rem. Three weights: 500 for reading, 700 for what can be pressed, 800 for titles and counts. Short lines are balanced, so no word is left alone. No dots between words, two lines instead.
Corners: 16, 22, 28, 36 and 44 px, buttons are pills, fields 22 px, cards and trays rounder than what they hold, so the corners stay concentric. `tests/scale.test.mjs` fails on a size, weight or corner that is not on the scale. Characters, days and round tools are circles. Nothing is a box.
Layout: one column up to 480 px, 18 to 20 px at the sides. The two photos stay side by side at 320 px.
Motion: transform and opacity only, 140 ms for presses, about 460 ms for trays. A sent photo is the one long moment, about two seconds, and a tap hurries it. Reduced motion shows the finished position.
A photo just taken: it settles in the middle for about 0.8 seconds over a shade, then the same card flies into its tile in 0.56 seconds, sideways and down on two clocks so it curves. The tile's own picture is painted before the card lets go. Nothing fades into the background and nothing is swapped halfway.

Depth: layers you can see through, not dark shadows. Things that float use `--glass` or `--veil` with `--frost`, and one faint, wide shadow. Buttons have a bright top edge (`--lift`), fields a hairline (`--sunk`). A press shrinks to 97 %. In the dark a shadow can't show, so the edges carry the light. With reduced transparency every layer is solid, and the tab bar is frosted and much whiter. Never put words on a see-through layer over a photo or a busy drawing without checking the contrast, and never put one see-through layer on another. A selected segment is always ink on white or white on ink, never a person's color.
Background: `worlds.js` draws ridges at three distances in one hue, with mist between them, thin clouds and one light. Things further away are paler. The hour changes the whole set of tones together. In the dark the same land is drawn at night.
Moving background: ridges and clouds drift slowly and grass sways. It never stops by itself, but it does under a tray and with reduced motion. Measured idle: 4 to 16 % of one processor core in the app, up to 31 % in the welcome.
It also waits while something else moves: `data-moving` on the page while it scrolls, changes tabs or shows a photo, `data-tray` while a tray is open, `data-map-busy` while the map plays. With **Keep the background still** (`data-still`), which a slow phone gets by itself, the scenery stands and see-through layers are solid. Characters and trays still move.
Sizes: **Small, Normal, Large** in Us lay the page out 12 % wider or 13 % narrower than the phone, and the phone scales it to fit (fit.js). Every part keeps its proportions, and the page is never narrower than 320 px. So a screen that works from 320 to 480 px works in every size. Computers and tablets don't scale a page that way. There the words get 10 % smaller or 18 % larger, and everything measured in rem goes with them.
Characters: they blink, breathe and look at what is touched, one short movement at a time.

## Components
- **Bodies**: one per person, larger than the screen. Purple comes from the top, orange from the bottom.
- **Trays**: the only popup, on the paper of whoever holds them. They rise from the bottom and close with a swipe, a tap outside or Escape.
- **Places** (worlds.js): a horizon behind the two people (`.vista`), then ground in front of them that holds the content. They hold the edge of the ground. `data-crest` gives the height of a rounded hill, so their hands follow the curve.
- **The road**: the days of a month as stones, five to a row, winding back from today. Sky is them, hill is you, a ring means kept, a flag in ink is a date. There is no key to learn: a tap on a stone says it in words. Search is the round button at the top. Below it lie the kept days, which can be pushed around.
- **The garden**: a leafy stem is a promise to keep, a flower is a kept one, a tree in both colors is forever. Every promise has its own, with room around it. When a screen is full another bed starts, and swiping goes back to the first promise. A tap leads to the promise.
- **Look back**: one tall tray for everything from before, by month, newest first. A row is a round picture, up to two lines of words and who and when. The other trays stay short and lead here. Plan every new screen for three years of use: a page at a time, a way to jump, a way to search.
- **The terrace**: both people on one rug, under string lights. Below each stand their name and color in plain words, and one button: to dress the other one.
- **Navigation**: one floating bar of frosted glass (`--veil`, `--mist`) with five tabs. The open one has your color behind it. The page goes on under it as soft color. The veil is as thin as it can be while the labels still read over black and over white; tests/colors.test.js works that out. It keeps its blur with a still background.
- **Map buttons**: always in sight, in one column of round icons: add photos, place photos, show everything, gallery, zoom in and zoom out. Each has a name for screen readers. A number on the pin says how many photos still need a place. On a very short screen the two for zooming go, because fingers do that.
- **Photos in view** (the map): the two hold a string across the map and the photos hang on it, each by a peg in the color of whoever took it. No panel and no heading, so the map goes on behind. A new set swings itself still. Nothing in view is a paper tag on the empty string.
- **One thing on Today** (next.js): your photo first, taken or picked, and one row under it, built the same way: a long button and a small one. While something waits from them, the long one is its card, the most pressing first, with their head looking over its edge and a number for how many come after, and the small one is **Send**. With nothing waiting, **Send something** is the long one and the next date the small one: a page of a calendar with the days left on it. Without a date, Send is as wide as the row. The row never goes away, so nothing above it moves.
- **The send tray**: six round pictures with one word each, three to a row: ask, note, song, question, date, mood. The word is the state, such as Asked, On it or Answered.
- **Photo tiles**: white-edged prints held by hands, with a name tag at the bottom. States: empty, sending, in, couldn't load. With more than one photo that day a number sits in the outer top corner.
- **Same brain**: when both send the same thing, one tray shows the two next to each other, each with its sender on top. A high five is the whole celebration. It waits until no other tray is open.
- **Steps**: a how-to is at most three numbered lines with the verb first and one short line under it (`.how`). The button that does it comes before the steps, never after.
- **No color**: parts that can go without a color offer a crossed-out circle first, with the word None for screen readers.
- **Passwords**: every password field has an open or crossed-out eye at its end.
- **After sending**: a tray stays open and says it was sent. The person closes it.
- **Promise cards**: cards in the maker's color that stack while scrolling. A shared promise shows both. Keeping one makes its flower in the garden open, and that is the whole celebration: the card presses in at the tap, melts into a round seed in its colors with a pale rim, flies one arc into the garden, and the sprout ducks and opens as the flower. It is a single path of sampled frames, so nothing stops halfway, and it takes under two seconds.
- **Songs**: a record that spins only while it plays.
- **Buttons**: 48 px high or more. One primary per screen. The words change in place while something happens.
- **Settings**: a short list of groups, words with an icon, straight on the ground. All start folded. An open one is a white sheet under its name.
- **Switches**: on and off settings, colored with the owner of the phone.
- **Intro**: a few pages to swipe before signing in, made of the app's own parts.
- **Welcome**: one scene that runs through every step. The people move, the card below changes.
- **Avatar parts**: flat shapes with round ends. Lashes and liner follow the eyelid (`lidPoint` in avatar.js). Lashes are always dark, eyeliner has its own colors. Eyeliner is makeup, not an outline: a wide eye lowers a lid of skin, and each style is one tapered stroke along that lid that runs on into its wing (`linerStyles`). Never a ring around the eye, and never a wing that is a separate shape. The closet comes close to a face and steps back for clothes. In the closet, a face tile hides hair, hats, glasses and beard, so the part itself is what shows.
- **Sounds**: two short recordings in site/sounds, never generated tones: a round boop and a tiny bell. They are cute and light. A note is one clean clip near its own pitch, never a stack, with no knocks, no drum and no room noise, because that is what sounds rough. There are two voices, because there are two people: yours is the boop, which hops up into its note, theirs is the bell, with one quiet answer behind it. Most things get one or two notes. feel.js keeps them in one scale, D major pentatonic, and knows the pitch each clip has of its own, so nothing is off key. Picks walk up and down the scale, so trying things on turns into a tune. Saving hops up and ends in the bell. Sending floats up and lands with the other person. Moving around is the quietest and closing something is silent. Something that went wrong is two low boops, a step down. The first sound waits for the first touch.
- **Sending** (printer.js, motion.js): everything leaves the way the real thing would. A photo is an instant print: the phone pushes it out of its top edge in three steps, two hands in your color's line catch it, shake it while the picture comes up from gray, and toss it into its tile, where the paper turns into the tile's own edge. A second photo right behind it skips the shaking. Their sheet drops off like the backing of a print once yours is in, and a new photo of theirs is pushed into its tile the same way. A note folds into a paper plane. A song drops onto the record. No confetti, and nothing waits for the animation: the photo is already on its way.
- **The map film** (journey.js): the two hop from place to place, photos jump out where they were taken and stay on the map. Every frame comes from the time alone, so the screen and the saved video are the same. Quick moves, then a rest long enough to see the photos. The video is made while the story plays, so saving it is one tap at the end and no second showing.
- **Notes**: words with a photo sit under it, and a small speech mark on the name tag says there is one. An empty note is a quiet "Add a note", never a box.
- **Landing page** (landing/): one day in seven parts, each a tray that one of the two pulls up over the last. The words are as short as in the app, the type is larger because a computer is wider, and everything that looks tappable does something. Without a color of theirs, nothing on it has one.
- **Widget**: near-black ground with clearly lighter tiles, dot faces, one line for the next date. A face sleeps until that photo is in. On a person's color the tiles are a deep shade of it. A note stands on their color, a promise and the five buttons on yours. Each of the four grounds also comes see-through. **A little** keeps a thin ground, only as solid as its words need. **A lot** has no ground: every line of words sits on a small pill of its own, and faces let the wallpaper in. Both are measured against a white and a black wallpaper. An iPhone widget without a picture of the wallpaper stays solid and asks for it. A widget shows one thing or two. Two stand side by side, or one above the other where it is narrow, each in its own tile and without a bottom line. A number or a song gets the plain tile, because it is about both. The picker works the way the widget reads: **Left**, then **Right**, or **Top**, then **Bottom** for a small one. Ten pictures fit on one screen and keep their places on both sides, so what can't stand there is only paler. The first pick leads on to the other side by itself, once. A row at the top holds up to six widgets, small and with their numbers, and **+** makes another, dressed in a ready-made look that isn't there yet. Removing one can be taken back in the same place, so it asks nothing. Style, color, ready-made looks and one-tap buttons are folded below. **Ready-made** looks are whole sets for one tap: a new one has to differ from the others in what it shows and in how it looks. The Android app and the preview in Us must match.

## Do
- Let the characters do a job: hold, look, react.
- Say it in under eight words.

## Do not
- Fill a screen with white cards on an empty pale page. Give it a place first.
- Add rainbow gradients, 3D or emoji icons. Gradients are only for sky, mist and falling light.
- Use confetti, rubber stamps, badges or sparkles to celebrate. Let the thing itself move.
- Draw toy shapes: lollipop trees, houses, fences, heart-shaped plants, striped walls.
- Add scenery that only decorates, or put text on a busy part of a drawing.
- Use a person's color for something that isn't theirs, except the main button.
- Put a photo where someone else could see it without asking first.
