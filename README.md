# Nullwave 2.91

A skinnable audio player and a MilkDrop-class visualiser, rebuilt from the
**file formats up**, in TypeScript, with **zero runtime dependencies**.

It loads real `.wsz` skins. It runs real `.milk` presets. The BMP codec, the
ZIP container reader, the ns-eel compiler, the warp-mesh renderer and the
synthesiser are all written in this repository, because a project whose claim
is that it reads the real format cannot outsource reading the real format.
(DEFLATE itself is the platform's — `DecompressionStream('deflate-raw')` in
the browser, `node:zlib` in the build tool. The container format is ours.)

![The player and the equaliser](docs/shots/stacked.png)

> **Nullwave is not Winamp.** It is an independent tribute, unaffiliated with
> and unendorsed by Nullsoft, Winamp, Llama Group, or Ryan Geiss, who wrote
> MilkDrop. No code, artwork or audio from those projects appears here. The
> formats are read from the public behaviour of the files themselves.

---

## What is actually here

**A Winamp 2.x skin loader.** Drop a `.wsz` on the window. It is a ZIP of BMPs
at fixed sprite coordinates, and it is a mess — mixed-case filenames within a
single archive, bottom-up rows, four-byte row padding, BGRA palettes, 12-byte
`BITMAPCOREHEADER`s, and 32-bit sheets whose fourth byte is zero and is *not*
alpha. All of that is handled, and a missing sheet falls back **per sheet**,
so a skin that shipped four files out of thirteen still works.

**A MilkDrop preset engine.** Drop a `.milk` file on the page. Its ns-eel
equations are lexed, parsed and compiled to closures over a `Float64Array`,
then run per frame and per vertex across a 48×36 warp mesh with frame
feedback. Division by zero yields zero, because that is what ns-eel does and
the entire historical corpus depends on it.

**A default skin that is generated, not drawn.** `npm run make:skin` writes a
genuine 12.8 kB `.wsz` from 582.8 kB of procedurally painted bitmaps — then
reads it **back through the same loader a downloaded skin goes through** and
asserts 13 sheets, 24 colours, zero warnings.

**A preset composer.** Describe what you want — "slow underwater drift" — and
get a preset that runs. It will use Claude if a key is bound, Workers AI if
that binding exists, and a seeded deterministic generator if neither. **No key
is required**; the site works as pure static files.

**No borrowed assets.** No image and no audio file is an *input* to this
project. The skin is generated, the 67-glyph font is hand-cut as `'#'`/`'.'`
strings, the music is synthesised, the eight presets were written here. The
only images in the repository are the PNGs under `docs/shots/`, which
`npm run make:shots` renders from the generated skin and which nothing at
runtime reads.

---

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
```

```bash
npm test             # 71 tests
npm run typecheck    # both tsconfigs, strict
npm run build
npm run make:skin    # writes docs/skins/nullwave-classic.wsz, then re-reads it
npm run make:shots   # renders the interface to PNG, with no browser
```

### Try it with your own files

- Drag a `.wsz` skin onto the player window.
- Drag a `.milk` preset onto the page.
- Drag an audio file onto the player.

Or press **nothing at all** — the tour runs itself.

---

## Every number in this README, and how to check it

| Claim | Command | Value |
|---|---|---|
| Tests | `npm test` | 71 passing, 4 files |
| ↳ expression compiler | | 24 |
| ↳ layout | | 19 |
| ↳ composer | | 13 |
| ↳ properties (fast-check) | | 12 |
| Bundle, gzipped | `npm run build` | **34.3 kB** total: 31.06 JS + 1.93 HTML + 1.28 CSS |
| Bundle, raw | | 95.8 kB |
| Runtime dependencies | `cat package.json` | **0** |
| Generated skin | `npm run make:skin` | 12.8 kB `.wsz` from 582.8 kB of bitmaps |
| Skin round trip | `npm run make:skin` | 13 sheets, 24 colours, 0 warnings |
| Font | `src/skin/font5x6.ts` | 67 glyphs, 5×6 |
| Presets | `src/milkdrop/corpus.ts` | 8, all original |
| Equaliser | `src/skin/sprites.ts` | 10 bands, 60 Hz – 16 kHz |
| Warp mesh | `src/milkdrop/engine.ts` | 48 × 36 |
| TypeScript | | ~7,500 lines |

The `.wsz` this repository generates has also been verified **externally**,
with Python's `zipfile`: 16 of 16 CRCs valid, and `MAIN.BMP` reads as a
275×116 24bpp bitmap. A reader tested only against its own writer proves that
the two agree and nothing else.

---

## The parts that were hard

### Every failure in this project is silent

Nothing crashes. The bugs are a frame that renders black, a skin that loads
upside down, a control that looks right and is clickable two pixels to the
left, a preset that renders as a still image. There is no stack trace for any
of them, and three of the four produce a picture that looks deliberate.

That single fact determined how the project is built and how it is tested.

### So layout is verified by rendering and looking

`src/ui/render.ts` is pure — state in, blits out, no clock and no DOM —
specifically so a Node process can render the real interface to PNG with no
browser. `npm run make:shots` does it.

This is how **every** layout bug here was found, and none would have been
caught by a unit test: a ghost digit left from a previous frame; kbps and kHz
drawn over bare chrome; `STEREO` rendering as `STEREC`, because six glyphs at
five pixels is thirty and the cell was twenty-nine; equaliser labels merging
into `170310600`; the response curve missing entirely; `1411` truncating to
`141`. Each is now pinned in `tests/layout.test.ts`.

### And semantics are verified by properties, not examples

Four sources of untrusted text reach the expression compiler: a preset a user
drops in, the bundled corpus, equations a language model wrote, and whatever
is in a `.milk` file from the internet. Example-based tests only check the
inputs you thought of.

The properties, over arbitrary ASCII at 300–500 runs each:

1. `compile` returns a program or throws `ExprError` — **never any other error
   type, for any input string**.
2. A compiled program returns a **finite double** for any register contents,
   NaN and both infinities included. One non-finite value reaching a GPU
   uniform blacks out the frame with nothing in the console.
3. Division and modulo by zero yield zero, at every level of the grammar.
4. BMP encode→decode reproduces every pixel at any width — the widths that are
   not multiples of four being the interesting case.
5. The deterministic composer emits a preset that parses with zero warnings,
   for any prompt at all.
6. `marquee()` returns exactly the requested width for any offset.

Property 2 is tested by **poisoning the register file** with NaN and
infinities before running. That is what forced every variable *read* to be
guarded, not just every write — the register file is shared mutable state, so
guarding writes alone makes the totality claim false in exactly the case that
matters.

### The one detail that decides whether anything moves

`bass`, `mid`, `treb` and `vol` are divided by a twelve-second running
average, so typical music sits near **1.0** and the range runs to about 8.

They are not 0 to 1. Every preset ever written assumes this, which is why they
are full of `max(0, bass - 1)`: they react to the *delta from normal*, which is
what makes a visualiser respond to a kick drum instead of to the volume knob.

Get it wrong in either direction and there is no error. The picture just
doesn't move. The entire bundled corpus had to be rewritten once this was
understood.

### The divergence I could not resolve

`-2^2` evaluates to `4` here: unary minus binds tighter than `^`, as in C.
Other languages resolve it the other way. I could not verify ns-eel's own
answer against a reference implementation, so this is **a documented choice
pinned by a test**, not a claim of parity. If anyone establishes the real
answer, change the test first.

### What this deliberately does not do

MilkDrop 2 presets carry HLSL pixel shaders. Nullwave parses them, reports
`hasShaders: true`, and **does not execute them**. Translating HLSL to GLSL is
a compiler, not a feature, and a half-working one would render those presets
wrong while claiming to support them.

---

## Built with Kiro

`/.kiro` is the record of how this was specified and built: 6 steering
documents, 4 specs in requirements → design → tasks form, 5 agent hooks, 3
custom agents, and an MCP configuration.

The specs are not documentation written afterwards. `tests/expr.test.ts` and
`tests/layout.test.ts` cite their design documents **by path**, because the
"named risk" in each design is the thing those tests exist to catch:

> The named risk in `.kiro/specs/skin-engine/design.md` is a control that
> LOOKS right and is clickable two pixels to the left.

The full account is in **[docs/KIRO.md](docs/KIRO.md)**.

---

## Layout

```
src/core/      bitmap · zip · paint          depends on nothing
src/skin/      sprites · font5x6 · builtin · skin
src/milkdrop/  expr · preset · compose · corpus · engine
src/audio/     compose · engine
src/ui/        render · hotspots · canvas · autopilot
worker/        one endpoint; imports only src/milkdrop
tools/         make-skin · shots · png
tests/         expr · layout · compose · properties
.kiro/         steering · specs · hooks · agents · settings
```

`src/skin/sprites.ts` is the sprite atlas, and it is **data used in both
directions** — to cut sprites out of a downloaded skin, and to place them when
generating the built-in one. So the built-in skin is not a privileged internal
path: it is an ordinary `.wsz` that goes through `Skin.fromArchive` exactly as
a stranger's does, which means the format reader is exercised on every page
load rather than only when someone drops a file in.

`src/milkdrop/expr.ts`, `preset.ts` and `compose.ts` are DOM-free, enforced by
a separate `tsconfig.worker.json` with no DOM lib rather than by discipline.

---

## Licence

MIT. See [LICENSE](LICENSE).

Nullwave is an independent work. Winamp and Nullsoft are trademarks of their
respective owners; MilkDrop was written by Ryan Geiss. Nothing here is
affiliated with or endorsed by any of them.
