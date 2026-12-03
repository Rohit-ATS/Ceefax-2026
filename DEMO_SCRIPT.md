# Demo video script

**Hard requirement: under 3 minutes, public on YouTube, no third-party
copyrighted material.**

The autopilot tour runs **158 seconds** (2:38). With a 10-second cold open you
land at **2:48**. That is the whole video. You do not edit anything.

## How to record it

1. `npm run build && npm run preview` (or open the deployed URL). Full screen,
   browser chrome hidden (`F11`).
2. Start your screen recorder. **Record system audio off, microphone on** — the
   page's own audio is muted by default and should stay muted; the CRT whistle
   is a nice touch live but it fights your voice on a recording.
3. Let the title screen sit for the cold open, then click **"Play the tour"**.
4. Talk over it using the script below. The captions under the television say
   roughly the same thing, so if you fumble a line, keep going — the viewer is
   reading as well as listening.
5. Stop recording when page 100 comes back and the caption reads *"The signal
   never died."*

If you would rather not narrate live: record it silent and read the script into
the video afterwards, or just upload it with the captions doing the work. The
captions were written to carry the video on their own. **A silent screen capture
with on-screen captions is an acceptable submission; no video at all is not.**

## Timing marks

Narration is timed at about 2.5 words per second. Each block is sized to fit its
slot with a beat of silence at the end — do not rush to fill the gaps, the
screen is doing work.

| Mark | On screen | Say |
|---|---|---|
| **0:00** | Title / page 100 | "Ceefax went off the air at half past eleven at night, on the twenty-third of October 2012. It had run for thirty-eight years. At its peak, twenty million people a week read it." |
| **0:10** | *(click Play the tour)* Page 100, the index | "This is not a CSS theme. This is broadcast teletext, rebuilt from the standard up, and it is transmitting live right now." |
| **0:19** | Page 900, engineering test page | "Every glyph you are looking at is a five-by-nine bitmap, hand-cut from the Mullard SAA5050 data sheet and checked into source. There is no webfont. There are no images. Here is the entire character ROM and all sixty-four block mosaics on one page — including the character rounding that makes teletext capitals look curved." |
| **0:35** | Page 101, news | "Live news. And here is the idea the project is actually built on: an agent is working the sub-editor's desk. It does not write the news — it *typesets* it. Forty columns exactly, and control codes occupy columns, so it has to count while it composes. Every line it produces is compiled by the same code that drives the renderer. If a line does not compile, that line is replaced. Never the page." |
| **0:56** | Page 302, world monitor | "Real earthquakes, from USGS, in the last twenty-four hours — plotted by latitude and longitude onto a world map drawn in two-by-three sixels. The coastlines are a data table, not ASCII art." |
| **1:10** | Page 201, markets | "Market moves as separated block mosaics. The same chart a BBC graphics operator would have drawn in 1983, except the bitmap is in git." |
| **1:20** | Page 401, the Oracle | "Page 401 never existed. Teletext was broadcast-only — there was no way to ask it anything." |
| **1:26** | *(question typed)* | "So you type a question on the keypad. And then you wait for the answer to come round in the carousel, like any other page. Nothing here is fetched." |
| **1:44** | Page 666, the dead channel | "Magazine six is the dead channel. Nothing in it is drawn. The decay is modelled inside the decoder rather than filtered over the top — so cells are dropped *after* their background has painted, because a decoder loses data, not pixels." |
| **2:00** | *(reveal)* | "And the bit flips land in the character codes, not the pixels. So the ROM renders a real glyph, and the text decays into other text. Every factual claim on this page is true. That is where the dread comes from." |
| **2:11** | *(ghost rows)* | "Rows that fail to arrive keep the previous page's content, exactly as a real decoder did." |
| **2:22** | Page 700, about | "Why bother. A modern news homepage is three to six megabytes. A teletext page is under a kilobyte. This entire application is twenty-four kilobytes gzipped. It needs no DNS, no TLS and no account, it works with the network off, and because it is literally a character grid, it reads aloud losslessly." |
| **2:36** | *(subpage)* | "Every page round-trips through Hamming eight-four packets and dot-tee-tee-eye files. A page an agent composed in 2026 can be handed to a 1980s inserter, unmodified." |
| **2:46** | Page 100 | "CEEFAX 2026. The signal never died." |

## Things to get right

- **Do not narrate over the caption changes.** Pause when a new caption appears.
- **Say "an agent typesets it, it does not write it"** out loud. It is the single
  most distinctive technical claim in the submission and judges are scoring
  technological implementation at 20%.
- **Mention the 24 kB and the no-DNS-no-TLS-no-account line.** That is the
  potential-impact criterion, also 20%.
- The title and the last line are the same page. That is deliberate.

## YouTube upload checklist

- [ ] Visibility: **Public** (not Unlisted — the rules say public)
- [ ] Title: `CEEFAX 2026 — broadcast teletext, resurrected as a live AI service | Kiroween 2026`
- [ ] Description: one-paragraph pitch, the live URL, the GitHub URL, and the
      line "Built for Kiroween 2026. Category: Resurrection."
- [ ] Confirm duration is **under 3:00** before submitting
- [ ] No copyrighted music. All audio in the app is synthesised; if you add
      music, you reintroduce a rules problem you do not currently have.
