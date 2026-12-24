# Sounds

Seven short recordings. Four (tap, key, wood, ping) are by [Kenney](https://kenney.nl) from [Interface Sounds](https://kenney.nl/assets/interface-sounds) and [UI Audio](https://kenney.nl/assets/ui-audio), which are [CC0](https://creativecommons.org/publicdomain/zero/1.0/): free for anything, no credit needed. Three (pop, swoosh, thud) come from [Pixabay](https://pixabay.com/sound-effects/) under the [Pixabay Content License](https://pixabay.com/service/license-summary/). That one allows free use and changes but not passing the files on by themselves, so don't take those three out of the app.

| File | What it is | Where you hear it |
| --- | --- | --- |
| tap | a soft knock | tabs, trays, switches, the shutter, turning a card |
| key | a tiny click | the shutter, the pen of a note |
| wood | a small bright bar, played low | your voice: picks, saving, sending, the quick tunes |
| pop | a round bubble | the round note under every wooden one, anything that jumps or laughs, the low beat under Our story |
| ping | a glass drop, played low | their voice: their photo coming in, a day kept, a question, the tune under Our story |
| swoosh | a quick sweep | sending, clothes, traveling over the map |
| thud | a soft drum | prints landing, footsteps, a heartbeat, something that went wrong. The knock plays with it, because a drum alone is lost on a phone's speaker |

The tunes are quick little runs, like an old handheld game, in one small room: `feel.js` adds a short echo so that notes don't stop dead.

They are meant to be soft. Sharp clips have most of their sound above 2 kHz, where the ear hurts first. Everything also passes a gentle filter in `feel.js` that rounds off what is left up there.

To change one, replace the file and keep its name. Any mp3 works: silence at the start is skipped and the loudness is evened out in `feel.js`. If the new sound has a pitch, write that pitch into `own` in `feel.js`, in piano steps above the D in the middle (294 Hz), or it will sound off next to the others. Use only sounds whose license lets you.
