# Sounds

Two short recordings, both by [Kenney](https://kenney.nl) from [Interface Sounds](https://kenney.nl/assets/interface-sounds), which is [CC0](https://creativecommons.org/publicdomain/zero/1.0/): free for anything, no credit needed.

| File | What it is | Where you hear it |
| --- | --- | --- |
| boop | a round, soft hum of a quarter second (question_004) | your voice: taps, picks, saving, sending, anything that jumps, slides or lands, the melody of Our story |
| ping | a glass drop, played low | their voice: their photo coming in, a day kept, a question, the last note of something saved or sent |

They are meant to be cute and light. That comes from what is left out: every note is one clip, close to the pitch it was recorded at. Notes made of several clips, clips played far too slowly, knocks, drums and an echo made of noise all sound rough on a phone. The bell gets one quiet repeat of itself, nothing else has an echo. Everything also passes a gentle filter in `feel.js` that rounds off what is above 3.6 kHz, where the ear hurts first.

To change one, replace the file and keep its name. Any mp3 works: silence at the start is skipped and the loudness is evened out in `feel.js`. If the new sound has a pitch, write that pitch into `own` in `feel.js`, in piano steps above the D in the middle (294 Hz), or it will sound off next to the other. Use only sounds whose license lets you.
