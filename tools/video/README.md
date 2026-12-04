# The demo video pipeline

Produces `nullwave-demo.mp4`: a real screen capture of the live deployment,
with a synthesised music bed and a text-to-speech narration.

**Nothing in the output can be claimed by Content ID.** The capture is our own
site, the music is the player's own generator rendered by `npm run make:track`,
and the voice is synthesised. That is not an aesthetic choice: a demo video is
a hard submission requirement, and a borrowed track gets it muted or blocked.

## Running it

Needs `ffmpeg` on PATH, Python with `edge-tts`, and Node with `playwright`.

```bash
npm install -g                     # or locally
pip install edge-tts
npm i playwright && npx playwright install ffmpeg chrome

npm run make:track                 # .build/nullwave-track.wav -> music.wav
python narrate.py                  # vo/*.mp3     (see narration.json)
python mix.py                      # audio.wav + mix.json
node record.mjs                    # video/*.webm -- 166s of the live site
node cards.mjs                     # cards/*.png  -- real test output
python assemble.py                 # nullwave-demo.mp4
node gallery.mjs                   # gallery/*.png -- 3:2 stills for Devpost
```

`mix.py` is where the video's timing is decided, not `assemble.py`.
`assemble.py` reads the segment start times out of `mix.json` and places the
evidence cards on them, so a card lands on the sentence that describes it
without anybody holding a stopwatch. Change the narration and the cards
follow it.

## Why it is built this way

**The recording is driven, not improvised.** `record.mjs` fires seventeen
timed actions against the live site, and the times were chosen to land inside
the narration segments that describe them. The composer is typed into at 98s
because the narrator starts talking about composing at 95s.

**The cards are real output, captured at record time.** `npm test` really ran;
the property on card two is the one in `tests/properties.test.ts`; the tree on
card three is the real `.kiro` listing. They are rendered rather than
screen-recorded only because a terminal at 720p is not legible.

## Two bugs this pipeline had, both worth knowing

**`overlay` aligns its inputs by timestamp.** A card trimmed to `0..18s` has
already ended by the time the main video reaches 107s, so `overlay` holds its
final frame — which, after a fade-out, is transparent. The result is the card
ghosted over the app at about 50%, which looks like a rendering bug in the
*app*. `enable=` gates *when* compositing happens, not *which* frame is used;
the card has to be shifted onto the output timeline with `setpts=PTS+start/TB`.

**`fade` with `alpha=1` needs a pixel format that has an alpha plane.** Insert
`format=yuva420p` before it, or it silently does nothing useful.

Both produced a plausible-looking picture with no error — which is the same
failure mode as the rest of this project, so `cards.mjs` now asserts that a
card does not overflow its frame rather than cropping it quietly.
