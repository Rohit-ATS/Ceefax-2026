# Nullwave 2.91 — Kiroween 2026 submission

Paste-ready copy for the Devpost form. Replace the three bracketed URLs.

---

## Project name

**Nullwave 2.91**

## Elevator pitch (200 characters)

> A skinnable player and MilkDrop visualiser rebuilt from the file formats up.
> Loads real .wsz skins, runs real .milk presets, zero runtime dependencies,
> and no borrowed pixel or sample.

*(184 characters.)*

---

## About the project

### Inspiration

Two file formats outlived the software that read them. There are folders of
`.wsz` skins and `.milk` presets on hard drives all over the world that
nothing opens any more.

Neither format was ever specified. What exists is the set of files people
actually made between 1998 and 2005, with every accident of the authoring
tools of that era baked in. That makes "just read the format" a genuinely hard
problem, and a much more interesting one than drawing something that looks
like the old software.

So Nullwave is not a tribute skin over a modern player. It is the formats,
implemented.

### What it does

**Loads real Winamp 2.x skins.** Drop a `.wsz` on the window. Underneath it is
a ZIP of BMPs at fixed sprite coordinates, and it is a mess: mixed-case
filenames within one archive, bottom-up rows, four-byte row padding, BGRA
palettes, 12-byte `BITMAPCOREHEADER`s, and 32-bit sheets whose fourth byte is
zero and is *not* alpha — honour it and the entire skin goes invisible. All of
that is handled, and a missing sheet falls back **per sheet**, so a skin that
only ever shipped four files out of thirteen still works.

**Runs real MilkDrop presets.** Drop a `.milk` file on the page. Its ns-eel
equations are lexed, parsed and compiled to closures over a `Float64Array`,
then run per frame and per vertex across a 48×36 warp mesh with frame
feedback.

**Generates its own default skin.** `npm run make:skin` writes a genuine
12.8 kB `.wsz` from 582.8 kB of procedurally painted bitmaps, then reads it
back through the same loader a downloaded skin goes through and asserts 13
sheets, 24 colours, zero warnings.

**Composes presets from a phrase.** "Slow underwater drift" becomes a preset
that runs. Claude if a key is bound, Workers AI if that binding exists, and a
seeded deterministic generator if neither — so it works with no key, no
account and no network.

**Contains no borrowed assets at all.** No image files, no audio files. The
skin is generated, the 67-glyph font is hand-cut as `'#'`/`'.'` strings, the
music is synthesised, the eight presets were written here.

### How I built it

TypeScript in strict mode, Vite, Vitest, fast-check, Cloudflare Workers.
**Zero runtime dependencies** — the BMP codec, the ZIP reader and writer, the
PNG writer, the ns-eel compiler and the synthesiser are all written in this
repository. A project whose claim is that it reads the real format cannot
outsource reading the real format.

The architectural decision everything else follows from: **the sprite atlas is
data, used in both directions** — to cut sprites out of a downloaded skin, and
to place them when generating the built-in one. The built-in skin is therefore
not a privileged internal path. It is an ordinary `.wsz` that goes through
`Skin.fromArchive` exactly as a stranger's does, so the format reader is
exercised on every page load instead of only when somebody drops a file in.

### Challenges

**Every failure in this project is silent.** Nothing crashes. The bugs are a
frame that renders black, a skin that loads upside down, a control that looks
right and is clickable two pixels to the left, a preset that renders as a
still image. Three of those four produce a picture that looks deliberate.

Two things follow.

*Layout is verified by rendering and looking.* `src/ui/render.ts` is pure —
state in, blits out, no clock and no DOM — specifically so a Node process can
render the real interface to PNG with no browser. That is how every layout bug
here was found, and none would have been caught by a unit test: a ghost digit
from a previous frame; `STEREO` rendering as `STEREC`, because six glyphs at
five pixels is thirty and the cell was twenty-nine; equaliser labels merging
into `170310600`; `1411` truncating to `141`.

*Semantics are verified by properties, not examples.* Four sources of
untrusted text reach the expression compiler. The key property — a compiled
program returns a finite double for **any** register contents — is tested by
poisoning the register file with NaN and infinities before every run. That
immediately showed that guarding every variable *write* was not enough,
because the register file is shared mutable state. Every *read* is guarded
too. Written as "handle NaN properly", that would have been a passing test and
a false claim.

And the one that decided whether anything moved at all: `bass`, `mid`, `treb`
and `vol` are divided by a twelve-second running average, so typical music
sits near **1.0**, not in 0..1. Every preset ever written assumes it — it is
why they are full of `max(0, bass - 1)`, reacting to the delta from normal
rather than to the volume knob. The entire bundled corpus had to be rewritten
once I understood this, because presets written for a 0..1 range render as a
still image, with no error anywhere.

### What I learned

That a format with no specification has no invalid files — only files some
readers rejected. And that when a subsystem has no visible failures, the test
strategy has to be chosen before the code, not after.

### What's next

Reading the `.wal` and modern skin variants; a playlist editor window; and an
honest attempt at MilkDrop 2 HLSL, which Nullwave currently parses, reports,
and deliberately does not execute.

---

## Built with

`typescript` `vite` `vitest` `fast-check` `webgl2` `web-audio-api`
`cloudflare-workers` `kiro` `zero-dependencies`

---

## How Kiro was used

**`/.kiro` contains 6 steering documents, 4 specs, 5 agent hooks, 3 custom
agents and an MCP configuration.** The full write-up is at
[docs/KIRO.md](docs/KIRO.md).

**Steering.** Three documents load always; three load only when a matching
file is open. The conditional ones carry the rules that an assistant gets
wrong by default, because the default is sensible and these formats are not —
division by zero yields zero; bands normalise to ~1.0 and not 0..1;
`parseFloat('0.97*bass')` silently returns `0.97`. Putting those in a file
that loads automatically whenever anyone opens `src/milkdrop/` is the
difference between a correct engine and a plausible one.

**Specs.** Four features in requirements → design → tasks form, EARS
acceptance criteria, and each design opens with a **named risk** and justifies
its decisions against it, rejected alternatives included.

These are not documentation written afterwards. The test suite cites them *by
path*, because the named risk is why those tests exist:

> The named risk in `.kiro/specs/skin-engine/design.md` is a control that
> LOOKS right and is clickable two pixels to the left.
> — `tests/layout.test.ts`

**Hooks.** Five, each guarding a class of silent failure. The atlas guard
refuses to let a passing test count as evidence about layout:

> Run `npm run make:shots`, then read the PNGs and describe what you actually
> see. Do not report success from the tests alone — every layout bug in this
> project was invisible to the tests and obvious in the screenshot.

The claims audit exists because of a real failure: a "19 kB gzipped" figure
was once published here that covered JavaScript only, against a real total of
24.0 kB. The hook now names that mistake so it cannot repeat.

**Agents.** `format-archaeologist`, `preset-wright`, `pixel-inspector` — each
a working posture with a narrow tool set and a scoped resource list.

**Property-based testing**, which the judging guidance asks about
specifically, is specified in `.kiro/steering/testing.md` and implemented in
`tests/properties.test.ts`: twelve properties at 300–500 runs each, over
arbitrary ASCII and a poisoned register file.

---

## Verifiable claims

Every figure below is reproduced by the command next to it.

| Claim | Command | Value |
|---|---|---|
| Tests | `npm test` | 68 passing |
| Bundle, gzipped | `npm run build` | 34.2 kB total |
| Runtime dependencies | `cat package.json` | 0 |
| Generated skin | `npm run make:skin` | 12.8 kB `.wsz` from 582.8 kB of bitmaps |
| Round trip | `npm run make:skin` | 13 sheets, 24 colours, 0 warnings |
| Presets | — | 8, all original |
| Font | — | 67 glyphs, 5×6, hand-cut |

The generated `.wsz` has also been verified externally with Python's
`zipfile`: 16 of 16 CRCs valid, `MAIN.BMP` reads as 275×116 24bpp.

---

## Links

- **Live:** `[APP URL]`
- **Repository:** `[REPO URL]`
- **Video:** `[YOUTUBE URL]`

## Licence

MIT.

---

## Trademark note

Nullwave is an independent tribute, unaffiliated with and unendorsed by
Nullsoft, Winamp, Llama Group, or Ryan Geiss, who wrote MilkDrop. No code,
artwork or audio from those projects appears in this repository. The formats
are read from the public behaviour of the files themselves. This note is in
the README and in the application's own colophon.
